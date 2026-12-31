import type * as AlphaTab from "@coderline/alphatab";
import { currentLang } from "../i18n";

export interface SheetCredits {
  composer: string;
  arranger: string;
  transcriber?: string;
}

/** Readable credit lines even when the sheet is scaled down to fit a landscape screen. */
export const SHEET_CREDIT_FONTS = {
  ScoreArtist: "26px Georgia, serif",
  ScoreWords: "26px Georgia, serif",
  ScoreMusic: "26px Georgia, serif",
  ScoreWordsAndMusic: "26px Georgia, serif",
};

/** Credits of a MusicXML score that names an arranger; null for other scores. */
export function readSheetCredits(data: Uint8Array): SheetCredits | null {
  const start = new TextDecoder().decode(data.subarray(0, 64));
  if (!/^\uFEFF?\s*</.test(start)) return null; // compressed .mxl or binary score
  const xml = new TextDecoder().decode(data);
  const identification = xml.match(/<identification\b[^>]*>([\s\S]*?)<\/identification>/)?.[1];
  if (
    !identification ||
    (!identification.includes("arranger") && !identification.includes("transcriber"))
  )
    return null;
  const doc = new DOMParser().parseFromString(
    "<identification>" + identification + "</identification>",
    "application/xml"
  );
  if (doc.querySelector("parsererror")) return null;
  const creators = [...doc.documentElement.children].filter((e) => e.localName === "creator");
  const get = (type: string) =>
    creators
      .filter((e) => e.getAttribute("type") === type)
      .map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join(", ");
  const arranger = get("arranger");
  const transcriber = get("transcriber");
  if (!arranger && !transcriber) return null;
  return { composer: get("composer"), arranger, ...(transcriber ? { transcriber } : {}) };
}

export function applySheetCredits(
  alphaTab: typeof AlphaTab,
  score: AlphaTab.model.Score,
  credits: SheetCredits | null
) {
  if (!credits) return;
  const { ScoreStyle, HeaderFooterStyle, ScoreSubElement } = alphaTab.model;
  score.artist = credits.composer;
  const isFr = currentLang() === "fr";
  if (credits.transcriber) {
    score.music = isFr ? credits.transcriber.replace(/\bafter\b/i, "d'après") : credits.transcriber;
  } else {
    score.music = credits.arranger;
  }
  const template = credits.transcriber
    ? isFr
      ? "Transcription : %MUSIC%"
      : "Transcription: %MUSIC%"
    : isFr
      ? "Arrangement : %MUSIC%"
      : "Arrangement: %MUSIC%";
  score.style ??= new ScoreStyle();
  score.style.headerAndFooter.set(
    ScoreSubElement.Music,
    new HeaderFooterStyle(template, void 0, 2)
  );
  score.style.headerAndFooter.set(
    ScoreSubElement.WordsAndMusic,
    new HeaderFooterStyle(template, void 0, 2)
  );
}
