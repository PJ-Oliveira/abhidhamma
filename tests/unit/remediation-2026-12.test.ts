/**
 * Regression tests for docs/REMEDIATION_PLAN_2026-12_en.md. The ids in the titles (C1, D1, …) are the plan's.
 * These run against the real data files, so they fail if a later import brings a defect back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { IN_BROWSER } from "../setup/environment.js";

const ROOT = path.resolve(__dirname, "../..");
const read = (p: string): string => fs.readFileSync(path.join(ROOT, p), "utf8");
const json = (p: string): any => JSON.parse(read(p));

interface Seg {
  id: number | string;
  pali: string;
  en: string;
  pt: string;
  es: string;
}

const manifest = json("data/manifest.json");
const works: any[] = Object.values(manifest.groups).flat();
const CONTEMPORARY = new Set(
  works.filter((w) => w.parts.texto).map((w) => w.id),
);

function* segments(): Generator<{ work: string; file: string; seg: Seg }> {
  for (const work of works) {
    for (const part of Object.values<any>(work.parts)) {
      for (const file of part.files) {
        for (const seg of json(`data/works/${work.id}/${file}`)) yield { work: work.id, file, seg };
      }
    }
  }
}

const strip = (s: string): string => s.replace(/<[^>]+>/g, "");

describe("C1–C8 corpus text", () => {
  it("no translation keeps a corrupted accent, a placeholder or an OCR stand-in", () => {
    const issues: string[] = [];
    for (const { work, file, seg } of segments()) {
      for (const lang of ["pt", "en", "es"] as const) {
        const text = strip(seg[lang] ?? "")
          .replace(/https?:\/\/\S+|\d ?%/g, "")
          // "Lesson #2" and "Aung & Mrs Rhys Davids" are the English originals' own wording.
          .replace(lang === "en" ? /#(?=\d)|&(?= )/g : /(?!)/, "");
        const at = `${work}/${file}:${seg.id}.${lang}`;
        if (/[~`#±%]|&(?!amp;|lt;|gt;|quot;)|\\["\d]|\u00ad|ı/.test(text)) {
          issues.push(`${at} symbol: ${text.match(/.{0,20}[~`#±%&\\\u00adı].{0,20}/)?.[0]}`);
        }
        if (/proofread_translation/.test(text) || (seg.pali.length > 20 && /^(?:\W|\d)*id\W*$/.test(text))) {
          issues.push(`${at} placeholder: ${text}`);
        }
      }
    }
    expect(issues).toEqual([]);
  });

  it("the translations follow the terminology rules for PT and ES", () => {
    const issues: string[] = [];
    const banned = {
      pt: /\b(?:abhidharma|abidharma|sabhāvadharma|karma|nirvana|dharmas?)\b/i,
      es: /\b(?:abhidharma|abidharma|sabhāvadharma|karma|nirvana|dharmas?|delusión|deflamentos?)\b/i,
    };
    const plain = /\b(?:jhanas?|kasinas?|vipaka|nibbana|samadhi|vipassana|citta?s? ?vithi)\b/i;
    for (const { work, file, seg } of segments()) {
      for (const lang of ["pt", "es"] as const) {
        const text = strip(seg[lang] ?? "").replace(/https?:\/\/\S+|\S+@\S+|www\.\S+/g, "");
        const hit = text.match(banned[lang]) ?? (CONTEMPORARY.has(work) ? null : text.match(plain));
        if (hit) issues.push(`${work}/${file}:${seg.id}.${lang}: ${hit[0]}`);
      }
    }
    expect(issues).toEqual([]);
  });

  it.skipIf(IN_BROWSER)("the repair script has nothing left to change", async () => {
    const { execFileSync } = await import("node:child_process");
    const out = execFileSync("python3", [path.join(ROOT, "scripts/repair_corpus_2026_12.py"), "--check"], { encoding: "utf8" });
    expect(out).toMatch(/^0 segments would change/);
  }, 60_000);

  it("every table-of-contents entry points at the chunk that holds its segment; counts and chunk starts match", () => {
    const issues: string[] = [];
    for (const work of works) {
      for (const [key, part] of Object.entries<any>(work.parts)) {
        const chunks: Seg[][] = part.files.map((f: string) => json(`data/works/${work.id}/${f}`));
        if (part.count !== chunks.flat().length) issues.push(`${work.id}/${key} count`);
        if (JSON.stringify(part.chunkStarts) !== JSON.stringify(chunks.map((c) => c[0]!.id))) issues.push(`${work.id}/${key} chunkStarts`);
        for (const entry of part.toc) {
          if (!chunks[entry.chunk]?.some((s) => s.id === entry.id)) issues.push(`${work.id}/${key} toc ${entry.id}`);
        }
      }
    }
    expect(issues).toEqual([]);
  });

  it("Physical Phenomena has no running page headers in the text or its contents", () => {
    const id = "the-buddhist-teaching-on-physical-phenomena";
    const header = /^(?:\d+|[ivxl]+) (?:CHAPTER|GLOSSARY|PREFACE)/;
    const segs: Seg[] = json(`data/works/${id}/texto.json`);
    expect(segs.filter((s) => header.test(s.pali))).toEqual([]);
    expect(json(`data/works/${id}/index.json`).parts.texto.toc.filter((e: any) => header.test(e.text))).toEqual([]);
    expect(segs.filter((s) => s.pali === "Glossary").map((s) => [s.pt, s.es])).toEqual([["Glossário", "Glosario"]]);
  });
});

describe("modern books: structure and languages", () => {
  const books = works.filter((w) => CONTEMPORARY.has(w.id));
  const textOf = (w: any): Seg[] => w.parts.texto.files.flatMap((f: string) => json(`data/works/${w.id}/${f}`));

  it("all three translations are complete and announced to the reader", () => {
    expect(books.length).toBeGreaterThan(10);
    for (const work of books) {
      expect([work.id, work.languages]).toEqual([work.id, ["en", "pt", "es"]]);
      expect(json(`data/works/${work.id}/index.json`).languages).toEqual(["en", "pt", "es"]);
      const missing = textOf(work).filter((s) => s.pali.trim() && (!s.pt?.trim() || !s.es?.trim()));
      expect([work.id, missing.map((s) => s.id)]).toEqual([work.id, []]);
    }
  });

  it("contents entries name a heading of the text, in the three languages, without page numbers", () => {
    const issues: string[] = [];
    for (const work of books) {
      const byId = new Map(textOf(work).map((s: any) => [s.id, s]));
      for (const entry of work.parts.texto.toc) {
        const at = `${work.id} ${entry.id}`;
        const seg: any = byId.get(entry.id);
        // The glossary of "The Buddha's Path" is one paragraph that begins with its own title.
        if (seg.rend === "bodytext" && !/^Chapter \d+ /.test(seg.pali)) issues.push(`${at} is not a heading`);
        for (const key of ["text", "pt", "es"]) {
          if (!entry[key]?.trim()) issues.push(`${at} ${key} is empty`);
          if (/\S\s*(?:\.{3,}|…)\s*\d+$/.test(entry[key] ?? "")) issues.push(`${at} ${key}: ${entry[key]}`);
        }
      }
    }
    expect(issues).toEqual([]);
  });
});

describe("C6 study data", () => {
  it("the verse bank carries exactly the corpus translations", () => {
    const text = [...segments()]
      .filter((s) => s.work === "abhidhammavatara")
      .map((s) => strip(s.seg.es).replace(/\s+/g, " "))
      .join("\n");
    const verse = json("data/srs/abhidhammavatara_verses.json").verses.find((v: any) => v.n === 542);
    expect(verse.t.es).toContain("La avidez, la aversión y la ilusión");
    expect(text).toContain("La avidez, la aversión y la ilusión, así como los tres");
  });

  it("games and cards use kamma, dhamma/realidade and the fixed hetu names", () => {
    const issues: string[] = [];
    const banned = /\b(?:fen[ôoó]menos?|fenómenos?|c[áa]rmic[oa]s?|k[áa]rmic[oa]s?|karma|karmic|ganância|delusión|comentaria(?:l|is))\b/i;
    const walk = (v: unknown, at: string): void => {
      if (typeof v === "string") {
        const hit = v.match(banned);
        if (hit) issues.push(`${at}: ${hit[0]}`);
      } else if (v && typeof v === "object") {
        for (const [k, x] of Object.entries(v)) walk(x, `${at}/${k}`);
      }
    };
    for (const f of ["dataset", "words", "hints", "verses"]) walk(json(`data/srs/abhidhammavatara_${f}.json`), f);
    expect(issues.filter((i) => !/\/(?:synonyms|accept)/.test(i))).toEqual([]);
  });
});

describe("D1–D3 dictionary lookup on the real dictionary", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", async (url: string) => ({ ok: true, json: async () => json(url) }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("resolves case endings, numerals and negated Paṭṭhāna terms to the right entry", async () => {
    const { lookupPali } = await import("../../src/dictionary.js");
    const expected: Record<string, string> = {
      jhānaṃ: "jhāna", nibbānaṃ: "nibbāna", kilesaṃ: "kilesa", visesaṃ: "visesa", avasesaṃ: "avasesa", kāyaṃ: "kāya",
      dānaṃ: "dāna", sesaṃ: "sesa", jātiyā: "jāti", diṭṭhiyā: "diṭṭhi", pavattiyaṃ: "pavatti", vedanaṃ: "vedanā",
      vedanānaṃ: "vedanā", dhammānaṃ: "dhamma", cittānaṃ: "citta", sesānaṃ: "sesa", taṇhāya: "taṇhā", kāyo: "kāya",
      arahato: "arahant", navahi: "nava", navannaṃ: "nava", navadhā: "nava", bhikkhūnaṃ: "bhikkhu",
    };
    for (const [word, head] of Object.entries(expected)) expect([word, (await lookupPali(word))?.h]).toEqual([word, head]);
    const grammar: Record<string, string> = {
      naupanissaye: "na + upanissaya", najhāne: "na + jhāna", naanantare: "na + anantara", naniyato: "na + niyata",
      naadhipatipaccayā: "na + adhipatipaccaya",
    };
    for (const [word, parts] of Object.entries(grammar)) {
      const entry = (await lookupPali(word)) as any;
      expect([word, entry.h, entry.senses[0].grammar]).toEqual([word, word, parts]);
    }
  }, 60_000);

  it("defines the three akusala hetus with the project's PT and ES names first", () => {
    const entries: any[] = json("data/dictionary/pali_core.json").entries;
    const first = (h: string, lang: string): string => entries.find((e) => e.h === h).senses[0][lang].split(";")[0];
    expect(["lobha", "dosa", "moha"].map((h) => first(h, "pt"))).toEqual(["avidez", "aversão", "ilusão"]);
    expect(["lobha", "dosa", "moha"].map((h) => first(h, "es"))).toEqual(["avidez", "aversión", "ilusión"]);
  });
});
