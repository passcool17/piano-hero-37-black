import { currentLang } from "../i18n";
import { tuningLabel, tuningOf } from "../utils/tuning";
import type { BuiltinSong } from "./builtinSongs";

export function TuningBadge({ song }: { song: Pick<BuiltinSong, "tuningA"> }) {
  const a = tuningOf(song);
  const lang = currentLang();
  return (
    <span
      data-testid="song-tuning"
      data-tuning={a}
      title={
        lang === "fr"
          ? "Accordage de la chanson : " + tuningLabel(a, lang)
          : "Song tuning: " + tuningLabel(a, lang)
      }
      style={{
        display: "inline-block",
        padding: "0 6px",
        borderRadius: 999,
        border: "1px solid " + (a === 440 ? "#f2c94c" : "var(--color-border)"),
        background: a === 440 ? "#ffe89a" : "transparent",
        color: a === 440 ? "#4d3900" : "var(--color-text-muted)",
        fontSize: 10,
        lineHeight: "16px",
        fontWeight: 700,
        whiteSpace: "nowrap",
      }}
    >
      {tuningLabel(a, lang)}
    </span>
  );
}
