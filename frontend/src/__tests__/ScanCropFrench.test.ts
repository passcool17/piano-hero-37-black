import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { FR } from "../i18n/fr";

describe("French photo crop dialog", () => {
  it("translates every label and error of the crop dialog", () => {
    const dialog = readFileSync(
      resolve(__dirname, "../components/ScanCrop/ScanCropDialog.tsx"),
      "utf8"
    );
    const labels = [
      "Select the music to read",
      "Drag over the piece you want. Leaving out other exercises, titles and text reads better.",
      "Cancel",
      "Use whole image",
      "Read selection",
      "Cropping…",
      "Couldn't crop the image.",
    ];
    for (const label of labels.slice(0, -1)) expect(dialog).toContain(label);
    const missing = labels.filter((label) => !FR[label] || FR[label] === label);
    expect(missing).toEqual([]);
    expect(FR["Read selection"]).toBe("Lire la sélection");
  });
});
