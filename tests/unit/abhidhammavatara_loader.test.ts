import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AVATARA_DATASET_URL,
  AvataraDatasetLoader,
  defaultDatasetFetcher,
  isValidAvataraDataset,
} from "../../src/abhidhammavatara/loader.js";
import type { AvataraDataset } from "../../src/abhidhammavatara/types.js";

function makeMinimalDataset(): AvataraDataset {
  return {
    schemaVersion: 1,
    generatedAt: "2026-01-01T00:00:00Z",
    acts: [],
    chapters: [
      {
        chapter: 1,
        act: "act1_citta_matrix",
        paliTitle: "1. Paṭhamo paricchedo",
        paliSubhead: "Cittaniddeso",
        title: { pt: "Consciência", en: "Consciousness", es: "Conciencia" },
        focus: { pt: "89 cittas", en: "89 cittas", es: "89 cittas" },
        verseRange: "vv. 8–66",
        mulaSegStart: 18,
        mulaSegEnd: 184,
        puranaSegStart: 3,
        puranaSegEnd: 81,
        abhinavaSegStart: 834,
        abhinavaSegEnd: 1130,
        keyFeatures: [],
      },
    ],
    units: [],
    cards: [],
    games: {
      gathaForge: [],
      ekavidhadiMatrix: [],
      codanaArena: [],
      lakkhanaUpama: [],
    },
  };
}

describe("Abhidhammāvatāra Public Dataset Loader", () => {
  it("validates dataset schema strictly", () => {
    expect(isValidAvataraDataset(makeMinimalDataset())).toBe(true);
    expect(isValidAvataraDataset(null)).toBe(false);
    expect(isValidAvataraDataset({ schemaVersion: 2 })).toBe(false);
    expect(isValidAvataraDataset({ ...makeMinimalDataset(), chapters: [] })).toBe(false);
  });

  it("caches successful loads and supports reset after failure", async () => {
    const dataset = makeMinimalDataset();
    const fetcher = vi.fn(async () => ({ ok: true as const, dataset }));
    const loader = new AvataraDatasetLoader(fetcher);

    const first = await loader.load();
    const second = await loader.load();
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(loader.getCached()?.chapters[0]?.paliSubhead).toBe("Cittaniddeso");

    loader.reset();
    expect(loader.getCached()).toBeNull();
  });

  it("reports fetch failures without caching error results", async () => {
    let attempts = 0;
    const loader = new AvataraDatasetLoader(async () => {
      attempts += 1;
      if (attempts === 1) return { ok: false, reason: "fetch_failed" };
      return { ok: true, dataset: makeMinimalDataset() };
    });

    const res1 = await loader.load();
    expect(res1).toEqual({ ok: false, reason: "fetch_failed" });
    const res2 = await loader.load();
    expect(res2.ok).toBe(true);
    expect(attempts).toBe(2);
  });
});

describe("Abhidhammāvatāra loader: network and concurrency paths", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the dataset when the file is served and valid", async () => {
    const dataset = makeMinimalDataset();
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => dataset }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await defaultDatasetFetcher();
    expect(res).toEqual({ ok: true, dataset });
    expect(fetchMock).toHaveBeenCalledWith(AVATARA_DATASET_URL);
  });

  it("reports a bad HTTP status as a failed fetch", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false, json: async () => ({}) }));
    expect(await defaultDatasetFetcher("./x.json")).toEqual({ ok: false, reason: "fetch_failed" });
  });

  it("reports a served file with the wrong shape as an invalid schema", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({ schemaVersion: 9 }) }));
    expect(await defaultDatasetFetcher()).toEqual({ ok: false, reason: "invalid_schema" });
  });

  it("reports a network error or unreadable JSON as a failed fetch", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    expect(await defaultDatasetFetcher()).toEqual({ ok: false, reason: "fetch_failed" });
    vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => Promise.reject(new SyntaxError("bad")) }));
    expect(await defaultDatasetFetcher()).toEqual({ ok: false, reason: "fetch_failed" });
  });

  it("shares one in-flight request between concurrent callers", async () => {
    const dataset = makeMinimalDataset();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetcher = vi.fn(async () => {
      await gate;
      return { ok: true as const, dataset };
    });
    const loader = new AvataraDatasetLoader(fetcher);
    const a = loader.load();
    const b = loader.load();
    release();
    const [ra, rb] = await Promise.all([a, b]);
    expect(ra.ok && rb.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("uses the default network fetcher when none is injected", async () => {
    const dataset = makeMinimalDataset();
    vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => dataset }));
    const loader = new AvataraDatasetLoader();
    expect((await loader.load()).ok).toBe(true);
  });
});
