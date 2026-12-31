import { currentLang, type Lang } from "../i18n";

export type TitleLevel = "very-easy" | "easy" | "intermediate";

const LABELS: Record<Lang, Record<TitleLevel, string>> = {
  en: { "very-easy": "Very Easy", easy: "Easy", intermediate: "Intermediate" },
  fr: { "very-easy": "Très facile", easy: "Facile", intermediate: "Intermédiaire" },
};

/** French names for arrangements whose base title is translated too. */
const FRENCH_BASES: Record<string, string> = {
  "Can't Remember to Forget You — Classic": "Can't Remember to Forget You — Classique",
  "Can't Remember to Forget You — Modern": "Can't Remember to Forget You — Moderne",
  "Can't Remember to Forget You — Original": "Can't Remember to Forget You — Originale",
  "Eternia — Original": "Eternia — Originale",
};

const STANDALONE_FR_TO_EN: Record<string, string> = {
  "Can't Remember to Forget You — Originale": "Can't Remember to Forget You — Original",
  "Eternia — Originale": "Eternia — Original",
};

/** "He's a Pirate" + "easy" -> "He's a Pirate (Easy)" / "He's a Pirate (Facile)" */
export function titleWithLevel(
  base: string,
  level: TitleLevel,
  lang: Lang = currentLang()
): string {
  return (lang === "fr" ? (FRENCH_BASES[base] ?? base) : base) + " (" + LABELS[lang][level] + ")";
}

/** Add the previous title of a saved built-in song so it still opens the renamed one. */
export function registerTitleAlias(previous: string, base: string, level: TitleLevel): void {
  known.set(previous, { base, level });
}

const known = new Map<string, { base: string; level: TitleLevel }>();

/** Remember both languages of a built-in title, so saved documents from either language still match. */
export function registerLeveledTitle(base: string, level: TitleLevel): void {
  for (const lang of ["en", "fr"] as const)
    known.set(titleWithLevel(base, level, lang), { base, level });
}

/** The title in the current language; unknown titles (the player's own files) are unchanged. */
export function localizedSongTitle(title: string, lang: Lang = currentLang()): string {
  const old = /^(.*) [(](old version|ancienne version)( [0-9]+)?[)]$/.exec(title);
  if (old) {
    const base = localizedSongTitle(old[1], lang);
    const label = lang === "fr" ? "ancienne version" : "old version";
    return base + " (" + label + (old[3] ?? "") + ")";
  }
  const k = known.get(title);
  if (k) return titleWithLevel(k.base, k.level, lang);
  const enBase = STANDALONE_FR_TO_EN[title] ?? (title in FRENCH_BASES ? title : null);
  if (enBase) return lang === "fr" ? FRENCH_BASES[enBase] : enBase;
  return title;
}

/** Localize the <work-title> of a built-in sheet before rendering it. */
export function localizedSheetXml(xml: string): string {
  return xml.replace(/<work-title>([^<]*)<\/work-title>/, (whole, raw: string) => {
    const decoded = raw.replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, "&");
    const k = known.get(decoded);
    if (!k) {
      const loc = localizedSongTitle(decoded);
      if (loc === decoded) return whole;
      return (
        "<work-title>" +
        loc.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") +
        "</work-title>"
      );
    }
    const base = FRENCH_BASES[k.base]
      ? titleWithLevel(k.base, k.level)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
      : null;
    if (base !== null) return "<work-title>" + base + "</work-title>";
    return (
      "<work-title>" +
      raw.slice(0, raw.lastIndexOf(" (")) +
      " (" +
      LABELS[currentLang()][k.level] +
      ")</work-title>"
    );
  });
}
