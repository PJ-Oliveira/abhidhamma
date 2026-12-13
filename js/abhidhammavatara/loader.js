export const AVATARA_DATASET_URL = "./data/srs/abhidhammavatara_dataset.json";
export function isValidAvataraDataset(value) {
    if (!value || typeof value !== "object")
        return false;
    const obj = value;
    const games = obj.games;
    return (obj.schemaVersion === 1 &&
        Array.isArray(obj.acts) &&
        Array.isArray(obj.chapters) &&
        obj.chapters.length > 0 &&
        Array.isArray(obj.units) &&
        Array.isArray(obj.cards) &&
        Boolean(games) &&
        Array.isArray(games?.gathaForge) &&
        Array.isArray(games?.ekavidhadiMatrix) &&
        Array.isArray(games?.codanaArena) &&
        Array.isArray(games?.lakkhanaUpama));
}
export async function defaultDatasetFetcher(url = AVATARA_DATASET_URL) {
    try {
        const res = await fetch(url);
        if (!res.ok) {
            return { ok: false, reason: "fetch_failed" };
        }
        const parsed = await res.json();
        if (!isValidAvataraDataset(parsed)) {
            return { ok: false, reason: "invalid_schema" };
        }
        return { ok: true, dataset: parsed };
    }
    catch {
        return { ok: false, reason: "fetch_failed" };
    }
}
export class AvataraDatasetLoader {
    cached = null;
    inflight = null;
    fetcher;
    constructor(fetcher = () => defaultDatasetFetcher()) {
        this.fetcher = fetcher;
    }
    getCached() {
        return this.cached;
    }
    async load() {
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
    reset() {
        this.cached = null;
        this.inflight = null;
    }
}
export const avataraDatasetLoader = new AvataraDatasetLoader();
//# sourceMappingURL=loader.js.map