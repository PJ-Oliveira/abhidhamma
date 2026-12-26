import { t } from "./i18n.js";
import { settings } from "./state.js";
import { createLogger } from "./logger.js";
import { makeActivatable } from "./a11y.js";
import type { SearchHit, SearchIndex, SearchPostings, SearchRecord } from "./types.js";

const log = createLogger("search");

const MAX_RESULTS = 50;
const MAX_QUERY_TOKENS = 6;

// Files of the index already requested. A failed request is forgotten, so the next search tries again.
const files = new Map<string, Promise<unknown>>();

function loadFile<T>(name: string): Promise<T> {
  let pending = files.get(name);
  if (!pending) {
    pending = fetch(`data/search/${name}`).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${name}`);
      return res.json();
    });
    files.set(name, pending);
    pending.catch(() => files.delete(name));
  }
  return pending as Promise<T>;
}

/** Lower-case text without diacritics. Mirrors fold() in scripts/build_search_index.py. */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "");
}

// How well an indexed word matches a typed one; lower is better.
const enum Rank {
  Exact,
  ExactWithoutDiacritics,
  Prefix,
  PrefixWithoutDiacritics,
}

/** Best rank per segment number for one typed word. */
async function matchToken(index: SearchIndex, token: string): Promise<Map<number, number>> {
  const best = new Map<number, number>();
  const folded = fold(token);
  const file = Object.hasOwn(index.shards, folded[0]!) ? index.shards[folded[0]!] : undefined;
  if (!file) return best;
  const postings = await loadFile<SearchPostings>(file);
  for (const [word, gaps] of Object.entries(postings)) {
    const plain = fold(word);
    if (!plain.startsWith(folded)) continue;
    let rank = Rank.PrefixWithoutDiacritics;
    if (word === token) rank = Rank.Exact;
    else if (plain === folded) rank = Rank.ExactWithoutDiacritics;
    else if (word.startsWith(token)) rank = Rank.Prefix;
    let segment = 0;
    for (const gap of gaps) {
      segment += gap;
      const previous = best.get(segment);
      if (previous === undefined || rank < previous) best.set(segment, rank);
    }
  }
  return best;
}

interface Results {
  hits: SearchHit[];
  total: number;
}

async function searchQuery(index: SearchIndex, query: string): Promise<Results> {
  const words = query
    .normalize("NFC")
    .toLowerCase()
    .split(/[^\p{L}\p{M}]+/u)
    .filter((w) => fold(w).length > 0);
  // A single letter next to real words ("a citta") would match nearly everything or nothing.
  const long = words.filter((w) => w.length > 1);
  const tokens = [...new Set(long.length > 0 ? long : words)].slice(0, MAX_QUERY_TOKENS);
  if (tokens.length === 0) return { hits: [], total: 0 };

  const perToken = await Promise.all(tokens.map((token) => matchToken(index, token)));
  const scores = new Map<number, { words: number; rank: number }>();
  for (const matches of perToken) {
    for (const [segment, rank] of matches) {
      const score = scores.get(segment);
      if (score) {
        score.words += 1;
        score.rank += rank;
      } else {
        scores.set(segment, { words: 1, rank });
      }
    }
  }

  // Segments with every word; only when there are none, those with some of them, most words first.
  const all = [...scores].filter(([, score]) => score.words === tokens.length);
  const ranked = (all.length > 0 ? all : [...scores]).sort(
    ([a, x], [b, y]) => y.words - x.words || x.rank - y.rank || a - b
  );
  const hits = await Promise.all(
    ranked.slice(0, MAX_RESULTS).map(async ([segment]): Promise<SearchHit> => {
      const block = await loadFile<SearchRecord[]>(`segments_${Math.floor(segment / index.blockSize)}.json`);
      const [part, chunk, segId, snippet] = block[segment % index.blockSize]!;
      const [workId, partKey] = index.parts[part]!;
      return { workId, partKey, chunk, segId, snippet };
    })
  );
  return { hits, total: ranked.length };
}

export function initSearchPanel(
  inputEl: HTMLInputElement,
  resultsEl: HTMLElement,
  onOpenResult: (hit: SearchHit) => void,
  describeHit?: (hit: SearchHit) => string
): void {
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let searchSeq = 0;

  const renderMessage = (text: string) => {
    resultsEl.innerHTML = "";
    const p = document.createElement("p");
    p.className = "side-empty";
    p.textContent = text;
    resultsEl.appendChild(p);
  };

  const run = async () => {
    const reqSeq = ++searchSeq;
    const query = inputEl.value.trim();
    const lang = settings.uiLang;
    if (query) renderMessage(t("loading", lang));
    let results: Results | null = null;
    try {
      const index = await loadFile<SearchIndex>("index.json");
      if (query) results = await searchQuery(index, query);
    } catch (err) {
      log.warn("search index not available", err);
      if (reqSeq === searchSeq) renderMessage(t("searchUnavailable", lang));
      return;
    }
    if (reqSeq !== searchSeq) return;
    if (!results) return renderMessage(t("typeToSearch", lang));
    if (results.hits.length === 0) return renderMessage(t("noResults", lang));

    resultsEl.innerHTML = "";
    if (results.total > results.hits.length) {
      const count = document.createElement("p");
      count.className = "side-count";
      count.textContent = t("searchShowing", lang)
        .replace("{shown}", String(results.hits.length))
        .replace("{total}", results.total.toLocaleString(lang));
      resultsEl.appendChild(count);
    }
    for (const hit of results.hits) {
      const div = document.createElement("div");
      div.className = "side-item";
      makeActivatable(div);
      div.textContent = hit.snippet;
      if (describeHit) {
        const meta = document.createElement("div");
        meta.className = "meta";
        meta.textContent = describeHit(hit);
        div.appendChild(meta);
      }
      div.addEventListener("click", () => onOpenResult(hit));
      resultsEl.appendChild(div);
    }
  };

  inputEl.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(run, 250);
  });
  window.addEventListener("languageChanged", () => void run());
  void run();
}
