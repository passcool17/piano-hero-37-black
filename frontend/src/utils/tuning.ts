/** A4 reference pitch. Songs without tuning metadata keep the default 432 Hz. */
export type TuningA = 432 | 440;
export const DEFAULT_TUNING_A: TuningA = 432;

export function tuningOf(item: { tuningA?: TuningA } | null | undefined): TuningA {
  return item?.tuningA === 440 ? 440 : DEFAULT_TUNING_A;
}

export function tuningCents(item: { tuningA?: TuningA } | null | undefined): number {
  const a = tuningOf(item);
  return a === 440 ? 0 : 1200 * Math.log2(a / 440);
}

export function tuningLabel(a: TuningA, lang: string): string {
  return (lang === "fr" ? "La" : "A") + " = " + a + " Hz";
}

export function pssTuningText(a: TuningA, lang: string): string {
  return "Function → Tuning → " + a + (lang === "fr" ? ",0" : ".0") + " Hz";
}
