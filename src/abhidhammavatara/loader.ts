import type { AvataraDataset } from "./types.js";

export const AVATARA_DATASET_URL = "./data/srs/abhidhammavatara_dataset.json";

export type DatasetLoadResult =
  | { readonly ok: true; readonly dataset: AvataraDataset }
  | { readonly ok: false; readonly reason: "fetch_failed" | "invalid_schema" };

export type DatasetFetcher = () => Promise<DatasetLoadResult>;

export function isValidAvataraDataset(value: unknown): value is AvataraDataset {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  const games = obj.games as Record<string, unknown> | undefined;
  return (
    obj.schemaVersion === 1 &&
    Array.isArray(obj.acts) &&
    Array.isArray(obj.chapters) &&
    obj.chapters.length > 0 &&
    Array.isArray(obj.units) &&
    Array.isArray(obj.cards) &&
    Boolean(games) &&
    Array.isArray(games?.gathaForge) &&
    Array.isArray(games?.ekavidhadiMatrix) &&
    Array.isArray(games?.codanaArena) &&
    Array.isArray(games?.lakkhanaUpama)
  );
}

export async function defaultDatasetFetcher(
  url: string = AVATARA_DATASET_URL
): Promise<DatasetLoadResult> {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      return { ok: false, reason: "fetch_failed" };
    }
    const parsed: unknown = await res.json();
    if (!isValidAvataraDataset(parsed)) {
      return { ok: false, reason: "invalid_schema" };
    }
    return { ok: true, dataset: parsed };
  } catch {
    return { ok: false, reason: "fetch_failed" };
  }
}

export class AvataraDatasetLoader {
  private cached: AvataraDataset | null = null;
  private inflight: Promise<DatasetLoadResult> | null = null;
  private readonly fetcher: DatasetFetcher;

  constructor(fetcher: DatasetFetcher = () => defaultDatasetFetcher()) {
    this.fetcher = fetcher;
  }

  public getCached(): AvataraDataset | null {
    return this.cached;
  }

  public async load(): Promise<DatasetLoadResult> {
    if (this.cached) {
      return { ok: true, dataset: this.cached };
    }
    if (this.inflight) {
      return this.inflight;
    }
    this.inflight = this.fetcher().then((res) => {
      this.inflight = null;
      if (res.ok) {
        this.cached = res.dataset;
      }
      return res;
    });
    return this.inflight;
  }

  public reset(): void {
    this.cached = null;
    this.inflight = null;
  }
}

export const avataraDatasetLoader = new AvataraDatasetLoader();
