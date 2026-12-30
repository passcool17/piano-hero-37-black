import { describe, expect, it } from "vitest";
import { BUILTIN_SONGS } from "../songs/builtinSongs";

const RAW = import.meta.glob("../../index.html", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

describe("share descriptions", () => {
  it.each(["og:description", "twitter:description"])(
    "%s gives the number of built-in songs",
    (key) => {
      const html = RAW["../../index.html"];
      const tag = (html.match(/<meta\b[^>]*>/g) ?? []).find((t) => t.includes('"' + key + '"'));
      const content = tag?.match(/\bcontent="([^"]*)"/)?.[1] ?? "";
      const count = content.match(/\b(\d+) songs\b/)?.[1];
      expect(Number(count)).toBe(BUILTIN_SONGS.length);
    }
  );
});
