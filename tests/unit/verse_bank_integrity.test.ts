import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface RawVerse {
  n: number;
  c: number;
  p: string[];
  t: { pt: string; en: string; es: string };
}

const bank = JSON.parse(readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8")) as {
  count: number;
  verses: RawVerse[];
};

describe("verse bank integrity (data/srs/abhidhammavatara_verses.json)", () => {
  it("has 1416 verses numbered 1..1416 without gaps", () => {
    expect(bank.count).toBe(1416);
    expect(bank.verses.map((v) => v.n)).toEqual(Array.from({ length: 1416 }, (_, i) => i + 1));
  });

  it("keeps every source line of verse 1033 (it spans two source segments)", () => {
    const v = bank.verses.find((x) => x.n === 1033)!;
    expect(v.p).toEqual(["Nevasaññī ca nāsaññī,", "Yāya saññāya hoti so;", "Na kevalaṃ tu saññāva,", "Edisī atha kho pana."]);
    expect(v.t.en).toContain("And it is not only perception");
  });

  it("has no markup, empty lines, or missing translations", () => {
    for (const v of bank.verses) {
      expect(v.p.length).toBeGreaterThan(0);
      for (const line of v.p) {
        expect(line).toBe(line.trim());
        expect(line).not.toMatch(/[<>&]/);
        expect(line.length).toBeGreaterThan(0);
      }
      expect(v.t.pt.length).toBeGreaterThan(0);
      expect(v.t.en.length).toBeGreaterThan(0);
      expect(v.t.es.length).toBeGreaterThan(0);
    }
  });
});
