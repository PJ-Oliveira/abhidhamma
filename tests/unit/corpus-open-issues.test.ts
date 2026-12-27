// Data checks for the content issues OI-007, OI-010 and OI-012.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

interface Seg { id: number; pali: string; en?: string; pt: string; es: string; notes?: string[]; notes_es?: string[]; notes_en?: string[] }

const load = (work: string): Seg[] => {
  const dir = join("data/works", work);
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json") && f !== "index.json" && f !== "toc.json")
    .flatMap((f) => {
      const j = JSON.parse(readFileSync(join(dir, f), "utf8"));
      return Array.isArray(j) ? j : (j.segments ?? []);
    });
};

describe("open content issues", () => {
  it("keeps every Physical Phenomena footnote as a note in three languages", () => {
    const segs = load("the-buddhist-teaching-on-physical-phenomena");
    const marked = segs.filter((s) => s.pali.includes('class="var-note"'));
    let markers = 0;
    for (const s of marked) {
      const n = s.pali.match(/class="var-note"/g)!.length;
      markers += n;
      expect([s.notes?.length, s.notes_es?.length, s.notes_en?.length], `segment ${s.id}`).toEqual([n, n, n]);
    }
    expect(markers).toBe(78);
  });

  it("has no untranslated wording for unwholesomeness in Path Without Ownership", () => {
    const text = load("path-without-ownership").map((s) => s.pt + s.es).join("\n");
    expect(text).not.toMatch(/insalutaridade|insalubridad/i);
  });

  it("adds no answer to the Yamaka outline questions", () => {
    for (const s of load("yamaka").filter((x) => x.id >= 423 && x.id <= 521 && x.en?.trim().endsWith("?") && x.pali.trim().endsWith("?"))) {
      expect(s.pt.trim().endsWith("?") && s.es.trim().endsWith("?"), `segment ${s.id}`).toBe(true);
    }
  });

  it("renders dosa as aversion where the source names only dosa", () => {
    const dir = readdirSync("data/works");
    const bad: string[] = [];
    for (const work of dir) {
      for (const s of load(work)) {
        const src = `${s.pali} ${s.en ?? ""}`;
        if (!/\b(ado|do)sa|\bdoso\b|aversion/i.test(src) || /vera|kodh|māy|anger|hatred|hate/i.test(src)) continue;
        if (/\bodio\b|\bódio\b|\bdelirio\b/i.test(`${s.es} ${s.pt}`)) bad.push(`${work}:${s.id}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
