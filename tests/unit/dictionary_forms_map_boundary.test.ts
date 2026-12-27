/** The forms map wins over the suffix rules for -aṃ when its lemma keeps the stem, down to four letters. */
import { describe, expect, it, vi } from "vitest";
import { lookupPali } from "../../src/dictionary.js";

const entry = (h: string) => ({ h, freq: 1, pct: 1, senses: [{ id: h, pos: "m.", en: h, pt: h, es: h }] });

describe("lookupPali", () => {
  it("a mapped lemma of exactly four letters is preferred to the form a suffix rule builds", async () => {
    vi.stubGlobal("fetch", async (url: string) => ({
      ok: true,
      json: async () => (url.includes("pali_core.json") ? { entries: [entry("kkkk"), entry("kkkka")], forms: { "kkkkaṃ": "kkkk" } } : { entries: [] }),
    }));
    expect((await lookupPali("kkkkaṃ"))?.h).toBe("kkkk");
  });
});
