import { t } from "./i18n.js";
import { settings } from "./state.js";
import { createLogger } from "./logger.js";
import type { Manifest, Segment, WorkEntry, TocEntry } from "./types.js";

const log = createLogger("export");

// ── Glossary types ───────────────────────────────────────────────────────────

export interface GlossEntry {
  h: string;
  pos?: string;
  en: string;
  pt: string;
  es?: string;
  usage?: string;
  root?: string;
  entry?: GlossEntry;
}

let glossaryData: GlossEntry[] | null = null;

async function loadGlossary(): Promise<GlossEntry[]> {
  if (glossaryData) return glossaryData;
  try {
    const res = await fetch("data/dictionary/common_pali.json");
    if (!res.ok) return [];
    const data = await res.json();
    glossaryData = (data.entries ?? []) as GlossEntry[];
    return glossaryData;
  } catch {
    return [];
  }
}

export function collectUsedTerms(segs: Segment[], glossary: GlossEntry[], isCommentary: boolean = false): GlossEntry[] {
  const found = new Set<string>();
  const wordRegex = /[\p{L}\p{M}]+/gu;
  const allPaliWords = new Set<string>();

  for (const seg of segs) {
    const paliText = (seg.pali || "").toLowerCase().normalize("NFC");
    const matches = paliText.match(wordRegex) || [];
    for (const w of matches) {
      allPaliWords.add(w.toLowerCase());
    }
  }

  const paliWordList = [...allPaliWords];

  for (const entry of glossary) {
    const key = entry.h.toLowerCase().normalize("NFC");
    if (found.has(key)) continue;
    const headwordBase = key.split(" / ")[0]!.split(" ")[0]!.trim();
    if (!headwordBase) continue;
    if (isCommentary && !isSafeTranslationGlossaryTerm(headwordBase)) continue;
    if (
      allPaliWords.has(headwordBase) ||
      (!isCommentary && headwordBase.length >= 3 && paliWordList.some((w) => w.startsWith(headwordBase)))
    ) {
      found.add(key);
    }
  }

  return glossary
    .filter((g) => found.has(g.h.toLowerCase().normalize("NFC")))
    .sort((a, b) => a.h.localeCompare(b.h, "pi"))
    .map((g) => ({ ...g, entry: g }));
}

const XML_INVALID_CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFD\uFFFE\uFFFF]/g;

export function stripInvalidXmlChars(s: string): string {
  return s.replace(XML_INVALID_CTRL_RE, "");
}

function getDocLangCode(langMode: LangMode): "pt" | "en" | "es" {
  if (langMode.includes("pt")) return "pt";
  if (langMode.includes("es")) return "es";
  return "en";
}

interface ExportDocLabels {
  docLang: "pt" | "en" | "es";
  glossaryTitle: string;
  tocTitleSingle: string;
  tocTitleFull: string;
  navAnalyticalTitle: string;
  navFullAnalyticalTitle: string;
  navShortOverviewTitle: string;
  localPartTocTitle: string;
  goToToc: string;
  backToToc: string;
  goToFullToc: string;
  backToFullToc: string;
  coverSubtitleSingle: string;
  coverSubtitleTranslation: string;
  coverTitleFull: string;
  coverSubtitleFull: string;
  landmarkToc: string;
  landmarkStart: string;
  landmarkStartCorpus: string;
}

function getExportDocLabels(langMode: LangMode): ExportDocLabels {
  const docLang = getDocLangCode(langMode);
  if (docLang === "en") {
    return {
      docLang,
      glossaryTitle: "Pāḷi Glossary",
      tocTitleSingle: "Table of Contents (Parts, Chapters & Sections)",
      tocTitleFull: "General Table of Contents — Treatises, Works, Commentaries, Chapters & Sections",
      navAnalyticalTitle: "Analytical Index (Parts, Chapters & Subchapters)",
      navFullAnalyticalTitle: "Complete Analytical Index (Treatises, Works, Commentaries, Chapters & Subchapters)",
      navShortOverviewTitle: "Quick Overview of Treatises, Works & Commentaries",
      localPartTocTitle: "Contents of this Part (Chapters & Subchapters)",
      goToToc: "↑ Go to Table of Contents",
      backToToc: "↑ Back to Table of Contents",
      goToFullToc: "↑ Go to General Index",
      backToFullToc: "↑ Back to General Index",
      coverSubtitleSingle: "Tipiṭaka Chaṭṭha Saṅgāyana Edition — Pāḷi & Translation",
      coverSubtitleTranslation: "Tipiṭaka Chaṭṭha Saṅgāyana Edition — Translation",
      coverTitleFull: "Abhidhamma Piṭaka — Complete Collection",
      coverSubtitleFull: "Canonical Texts (Mūla), Commentaries (Aṭṭhakathā), Subcommentaries (Ṭīkā & Anuṭīkā), Treatises & Visuddhimagga",
      landmarkToc: "Table of Contents",
      landmarkStart: "Start of Text",
      landmarkStartCorpus: "Start of Corpus",
    };
  }
  if (docLang === "es") {
    return {
      docLang,
      glossaryTitle: "Glosario Pāḷi",
      tocTitleSingle: "Índice General (Partes, Capítulos y Subcapítulos)",
      tocTitleFull: "Índice General — Tratados, Obras, Comentarios, Capítulos y Subcapítulos",
      navAnalyticalTitle: "Índice Analítico (Partes, Capítulos y Subcapítulos)",
      navFullAnalyticalTitle: "Índice Analítico Completo (Tratados, Obras, Comentarios, Capítulos y Subcapítulos)",
      navShortOverviewTitle: "Vista Rápida de Tratados, Obras y Comentarios",
      localPartTocTitle: "Sumario de esta Parte (Capítulos y Subcapítulos)",
      goToToc: "↑ Ir al Índice General",
      backToToc: "↑ Volver al Índice General",
      goToFullToc: "↑ Ir al Índice General de la Colección",
      backToFullToc: "↑ Volver al Índice General de la Colección",
      coverSubtitleSingle: "Edición Tipiṭaka Chaṭṭha Saṅgāyana — Pāḷi y Traducción",
      coverSubtitleTranslation: "Edición Tipiṭaka Chaṭṭha Saṅgāyana — Traducción",
      coverTitleFull: "Abhidhamma Piṭaka — Colección Completa",
      coverSubtitleFull: "Textos Canónicos (Mūla), Comentarios (Aṭṭhakathā), Subcomentarios (Ṭīkā y Anuṭīkā), Tratados y Visuddhimagga",
      landmarkToc: "Índice",
      landmarkStart: "Inicio del Texto",
      landmarkStartCorpus: "Inicio del Corpus",
    };
  }
  return {
    docLang,
    glossaryTitle: "Glossário Pāḷi",
    tocTitleSingle: "Índice Geral (Partes, Capítulos e Subcapítulos)",
    tocTitleFull: "Índice Geral — Tratados, Obras, Comentários, Capítulos e Subcapítulos",
    navAnalyticalTitle: "Índice Analítico (Partes, Capítulos e Subcapítulos)",
    navFullAnalyticalTitle: "Índice Analítico Completo (Tratados, Obras, Comentários, Capítulos e Subcapítulos)",
    navShortOverviewTitle: "Visão Rápida de Tratados, Obras e Comentários",
    localPartTocTitle: "Sumário desta Parte (Capítulos e Subcapítulos)",
    goToToc: "↑ Ir para o Índice Geral",
    backToToc: "↑ Voltar ao Índice Geral",
    goToFullToc: "↑ Ir para o Índice Geral da Coleção",
    backToFullToc: "↑ Voltar ao Índice Geral da Coleção",
    coverSubtitleSingle: "Edição Tipiṭaka Chaṭṭha Saṅgāyana — Pāḷi & Tradução",
      coverSubtitleTranslation: "Edição Tipiṭaka Chaṭṭha Saṅgāyana — Tradução",
    coverTitleFull: "Abhidhamma Piṭaka — Coleção Completa",
    coverSubtitleFull: "Textos Canônicos (Mūla), Comentários (Aṭṭhakathā), Subcomentários (Ṭīkā & Anuṭīkā), Tratados e Visuddhimagga",
    landmarkToc: "Índice",
    landmarkStart: "Início do Texto",
    landmarkStartCorpus: "Início do Corpus",
  };
}

function coverSubtitle(langMode: LangMode, group: string | undefined): string {
  const labels = getExportDocLabels(langMode);
  // Modern books are neither from the Tipiṭaka nor in Pāḷi.
  if (group === "comentarios") return getGroupDisplayTitle(group, labels.docLang);
  return langMode.startsWith("pali") ? labels.coverSubtitleSingle : labels.coverSubtitleTranslation;
}

export function buildGlossaryHtml(
  terms: GlossEntry[],
  langMode: LangMode,
  termsMap: Map<string, string>
): string {
  if (terms.length === 0) return "";
  const labels = getExportDocLabels(langMode);
  const mode = langMode as string;
  const showEn = mode.includes("en");
  const showPt = mode.includes("pt");
  const showEs = mode.includes("es");
  const usedIds = new Set<string>();
  const rows = terms.map((term, idx) => {
    const headwordBase = term.h.split(" / ")[0]!.split(" ")[0]!.toLowerCase().normalize("NFC");
    let tId = termsMap.get(headwordBase);
    if (!tId || usedIds.has(tId)) {
      tId = String(idx);
      let collisionCount = 0;
      while (usedIds.has(tId)) {
        collisionCount++;
        tId = `${String(idx)}_${collisionCount}`;
      }
      termsMap.set(headwordBase, tId);
    }
    usedIds.add(tId);
    const parts: string[] = [`<strong>${escHtml(term.h)}</strong>`];
    if (term.pos) parts.push(`<em>(${escHtml(term.pos)})</em>`);
    if (showEn || (!showPt && !showEs)) parts.push(escHtml(term.en));
    if (showPt) {
      const ptDef = term.pt || term.en;
      if (ptDef) parts.push(escHtml(ptDef));
    }
    if (showEs) {
      const esDef = term.es || term.en;
      if (esDef) parts.push(escHtml(esDef));
    }
    return `<p class="glossary-entry" id="dict_${tId}">${parts.join(" — ")}</p>`;
  });
  return `
<section class="glossary-appendix" epub:type="glossary" id="glossary_section">
<h2 class="chapter glossary-heading" id="glossary_title">${escHtml(labels.glossaryTitle)}</h2>
${rows.join("\n")}
</section>`;
}

export type LangMode =
  | "en"
  | "pali+en"
  | "pali+en+pt"
  | "pt"
  | "pali+pt"
  | "es"
  | "pali+es"
  | "pali+en+es";

// ── Canonical Group & Part Metadata ──────────────────────────────────────────

const CANONICAL_GROUP_ORDER = ["abhidhamma", "outros", "visuddhimagga", "comentarios"];
const CANONICAL_PART_ORDER = ["mula", "nidanakatha", "attha", "tika", "anutika", "texto"];

const GROUP_TITLES_BY_LANG: Record<"pt" | "en" | "es", Record<string, string>> = {
  pt: {
    abhidhamma: "Abhidhamma Piṭaka (Textos Canônicos, Comentários e Subcomentários)",
    outros: "Tratados e Compêndios de Abhidhamma",
    visuddhimagga: "Visuddhimagga (O Caminho da Purificação e Mahāṭīkā)",
    comentarios: "Comentários e Estudos Contemporâneos",
  },
  en: {
    abhidhamma: "Abhidhamma Piṭaka (Canonical Texts, Commentaries & Subcommentaries)",
    outros: "Abhidhamma Treatises & Compendia",
    visuddhimagga: "Visuddhimagga (The Path of Purification & Mahāṭīkā)",
    comentarios: "Contemporary Commentaries & Studies",
  },
  es: {
    abhidhamma: "Abhidhamma Piṭaka (Textos Canónicos, Comentarios y Subcomentarios)",
    outros: "Tratados y Compendios de Abhidhamma",
    visuddhimagga: "Visuddhimagga (El Camino de la Purificación y Mahāṭīkā)",
    comentarios: "Comentarios y Estudios Contemporáneos",
  },
};

const PART_TITLES_BY_LANG: Record<"pt" | "en" | "es", Record<string, string>> = {
  pt: {
    mula: "Mūla (Texto Raiz)",
    nidanakatha: "Nidānakathā (Introdução do Comentário)",
    attha: "Aṭṭhakathā (Comentário)",
    tika: "Ṭīkā (Subcomentário)",
    anutika: "Anuṭīkā (Sub-subcomentário)",
    texto: "Texto Integral",
  },
  en: {
    mula: "Mūla (Root Text)",
    nidanakatha: "Nidānakathā (Commentarial Introduction)",
    attha: "Aṭṭhakathā (Commentary)",
    tika: "Ṭīkā (Subcommentary)",
    anutika: "Anuṭīkā (Sub-subcommentary)",
    texto: "Full Text",
  },
  es: {
    mula: "Mūla (Texto Raíz)",
    nidanakatha: "Nidānakathā (Introducción del Comentario)",
    attha: "Aṭṭhakathā (Comentario)",
    tika: "Ṭīkā (Subcomentario)",
    anutika: "Anuṭīkā (Sub-subcomentario)",
    texto: "Texto Completo",
  },
};

export function getGroupDisplayTitle(group: string, docLang: "pt" | "en" | "es" = settings.uiLang): string {
  return GROUP_TITLES_BY_LANG[docLang]?.[group] || t(`groupTitle_${group}`, docLang) || group;
}

export function getPartDisplayTitle(
  partKey: string,
  fallbackLabel?: string,
  docLang: "pt" | "en" | "es" = settings.uiLang
): string {
  return PART_TITLES_BY_LANG[docLang]?.[partKey] || t(`part_${partKey}`, docLang) || fallbackLabel || partKey;
}

function orderedGroupEntries(manifest: Manifest): Array<[string, WorkEntry[]]> {
  const entries: Array<[string, WorkEntry[]]> = [];
  const seen = new Set<string>();
  for (const g of CANONICAL_GROUP_ORDER) {
    const works = manifest.groups[g];
    if (works && works.length > 0) {
      entries.push([g, works]);
      seen.add(g);
    }
  }
  for (const [g, works] of Object.entries(manifest.groups)) {
    if (!seen.has(g) && works && works.length > 0) {
      entries.push([g, works]);
    }
  }
  return entries;
}

function orderedPartKeys(parts: Record<string, unknown>): string[] {
  const keys = Object.keys(parts);
  return keys.sort((a, b) => {
    const ia = CANONICAL_PART_ORDER.indexOf(a);
    const ib = CANONICAL_PART_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

// ── Author mapping ───────────────────────────────────────────────────────────

const GROUP_AUTHORS: Record<string, string> = {
  abhidhamma: "Tipiṭaka (Chaṭṭha Saṅgāyana) · Ācariya Buddhaghosa · Ācariya Dhammapāla",
  visuddhimagga: "Bhadantācariya Buddhaghosa · Ācariya Dhammapāla",
  outros: "Ācariya Buddhadatta · Ācariya Anuruddha",
};

/** The manifest names the author of each modern book; the classical groups share theirs. */
function getAuthor(group: string, author?: string): string {
  return author ?? GROUP_AUTHORS[group] ?? "Abhidhamma Piṭaka Tradition";
}

function corpusAuthors(manifest: Manifest): string {
  const modern = (manifest.groups.comentarios ?? []).flatMap((work) => work.author ?? []);
  return [...new Set(["Buddha", "Buddhaghosa", "Dhammapāla", "Anuruddha", "Buddhadatta", ...modern])].join("; ");
}

// ── CRC32 & Minimal ZIP encoder ──────────────────────────────────────────────

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = (CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8)) >>> 0;
  return (~c) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
  compress?: boolean;
  compressed?: boolean;
}

export function writeUint16LE(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value, true);
}
export function writeUint32LE(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value, true);
}

/** Time and date in the MS-DOS form that ZIP headers use (local time, two-second steps, years from 1980). */
function dosTimeAndDate(when: Date): [time: number, date: number] {
  return [
    (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1),
    (Math.max(0, when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(),
  ];
}

export function buildZip(entries: ZipEntry[], when: Date = new Date()): Uint8Array {
  const [dosTime, dosDate] = dosTimeAndDate(when);
  const enc = new TextEncoder();
  const fileData: Array<{ name: Uint8Array; data: Uint8Array; crc: number; offset: number; flags: number }> = [];
  const parts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const isAsciiName = /^[\x20-\x7E]*$/.test(entry.name);
    const flags = isAsciiName ? 0x0000 : 0x0800; // OCF 3.2: mimetype must have 0 flags; UTF-8 flag only when needed
    const data = entry.data;
    const crc = crc32(data);
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    writeUint32LE(lv, 0, 0x04034b50);
    writeUint16LE(lv, 4, 20);
    writeUint16LE(lv, 6, flags);
    writeUint16LE(lv, 8, 0);      // store
    writeUint16LE(lv, 10, dosTime);
    writeUint16LE(lv, 12, dosDate);
    writeUint32LE(lv, 14, crc);
    writeUint32LE(lv, 18, data.length);
    writeUint32LE(lv, 22, data.length);
    writeUint16LE(lv, 26, nameBytes.length);
    writeUint16LE(lv, 28, 0);
    localHeader.set(nameBytes, 30);

    fileData.push({ name: nameBytes, data, crc, offset, flags });
    parts.push(localHeader, data);
    offset += localHeader.length + data.length;
  }

  const cdParts: Uint8Array[] = [];
  const cdStart = offset;
  for (const { name, data, crc, offset: fileOffset, flags } of fileData) {
    const cd = new Uint8Array(46 + name.length);
    const cv = new DataView(cd.buffer);
    writeUint32LE(cv, 0, 0x02014b50);
    writeUint16LE(cv, 4, 20);
    writeUint16LE(cv, 6, 20);
    writeUint16LE(cv, 8, flags);
    writeUint16LE(cv, 10, 0);
    writeUint16LE(cv, 12, dosTime);
    writeUint16LE(cv, 14, dosDate);
    writeUint32LE(cv, 16, crc);
    writeUint32LE(cv, 20, data.length);
    writeUint32LE(cv, 24, data.length);
    writeUint16LE(cv, 28, name.length);
    writeUint16LE(cv, 30, 0);
    writeUint16LE(cv, 32, 0);
    writeUint16LE(cv, 34, 0);
    writeUint16LE(cv, 36, 0);
    writeUint32LE(cv, 38, 0);
    writeUint32LE(cv, 42, fileOffset);
    cd.set(name, 46);
    cdParts.push(cd);
    offset += cd.length;
  }

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  writeUint32LE(ev, 0, 0x06054b50);
  writeUint16LE(ev, 4, 0);
  writeUint16LE(ev, 6, 0);
  writeUint16LE(ev, 8, fileData.length);
  writeUint16LE(ev, 10, fileData.length);
  writeUint32LE(ev, 12, offset - cdStart);
  writeUint32LE(ev, 16, cdStart);
  writeUint16LE(ev, 20, 0);

  const all = [...parts, ...cdParts, eocd];
  const total = all.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of all) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

// ── Segment → XHTML / HTML ───────────────────────────────────────────────────

export function escHtml(s: unknown): string {
  return stripInvalidXmlChars(String(s ?? ""))
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const TRANSLATION_GLOSSARY_SKIP = new Set([
  "mano", "tato", "sota", "nava", "pana", "dasa", "tena",
  "viya", "yadi", "catu", "deti", "ettha", "hoti", "idha", "atha",
]);
const PALI_DIACRITIC_RE = /[āīūṅñṭḍṇḷṃṁ]/;

function isSafeTranslationGlossaryTerm(lowerWord: string): boolean {
  if (PALI_DIACRITIC_RE.test(lowerWord)) return true;
  return lowerWord.length >= 4 && !TRANSLATION_GLOSSARY_SKIP.has(lowerWord);
}

export function linkifyText(
  text: string,
  termsMap?: Map<string, string>,
  linkPrefix: string = "glossary.xhtml",
  isTranslation: boolean = false
): string {
  if (!text) return "";
  if (!termsMap || termsMap.size === 0) return escHtml(text);

  const wordRegex = /([\p{L}\p{M}]+)/gu;
  const parts = text.split(wordRegex);
  let out = "";
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      out += escHtml(parts[i] || "");
    } else {
      const word = parts[i]!; // odd indexes of a split with a capturing group are always words
      const lower = word.toLowerCase().normalize("NFC");
      const termId = (!isTranslation || isSafeTranslationGlossaryTerm(lower)) ? termsMap.get(lower) : undefined;
      if (termId) {
        out += `<a epub:type="glossref" href="${linkPrefix}#dict_${termId}">${escHtml(word)}</a>`;
      } else {
        out += escHtml(word);
      }
    }
  }
  return out;
}

export function walkNode(
  node: Node,
  termsMap?: Map<string, string>,
  linkPrefix: string = "glossary.xhtml",
  isTranslation: boolean = false
): string {
  if (node.nodeType === Node.TEXT_NODE) return linkifyText(node.textContent ?? "", termsMap, linkPrefix, isTranslation);
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (el.classList?.contains("var-note")) return "";
  const inner = Array.from(el.childNodes)
    .map((n) => walkNode(n, termsMap, linkPrefix, isTranslation))
    .join("");
  if (tag === "b" || tag === "strong") return `<strong>${inner}</strong>`;
  if (tag === "i" || tag === "em") return `<em>${inner}</em>`;
  if (tag === "sup") return inner ? `<sup>${inner}</sup>` : "";
  if (tag === "br") return "<br/>";
  if (tag === "p") {
    const rend = el.getAttribute("rend");
    const cls = rend ? ` class="rend-${escHtml(rend)}"` : "";
    return inner ? `<br/><span${cls}>${inner}</span>` : "";
  }
  return inner;
}

export function fieldHtml(
  raw: string,
  termsMap?: Map<string, string>,
  linkPrefix: string = "glossary.xhtml",
  isTranslation: boolean = false
): string {
  if (!raw) return "";
  const cleaned = stripInvalidXmlChars(String(raw))
    .replace(/<sup[^>]*class=["']?var-note["']?[^>]*>[\s\S]*?<\/sup>/gi, "")
    .replace(/<p\s+rend=["'][^"']*["']\s*\/>/gi, "");
  if (!cleaned.includes("<")) return linkifyText(cleaned, termsMap, linkPrefix, isTranslation);

  // Strict stack-balanced inline XHTML sanitizer (guarantees well-formed XML 1.0)
  const tokenRegex = /(<\/?[a-zA-Z0-9]+[^>]*>)/g;
  const tokens = cleaned.split(tokenRegex);
  let out = "";
  const tagStack: string[] = [];

  const closeTag = (expected: string) => {
    const idx = tagStack.lastIndexOf(expected);
    if (idx === -1) return;
    while (tagStack.length > idx) {
      const popped = tagStack.pop()!;
      out += `</${popped}>`;
    }
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i] || "";
    if (i % 2 === 0) {
      out += linkifyText(tok, termsMap, linkPrefix, isTranslation);
    } else {
      const lowerTag = tok.toLowerCase();
      if (/^<(?:b|strong)(?:\s[^>]*)?>$/.test(lowerTag)) {
        out += "<strong>";
        tagStack.push("strong");
      } else if (lowerTag === "</b>" || lowerTag === "</strong>") {
        closeTag("strong");
      } else if (/^<(?:i|em)(?:\s[^>]*)?>$/.test(lowerTag)) {
        out += "<em>";
        tagStack.push("em");
      } else if (lowerTag === "</i>" || lowerTag === "</em>") {
        closeTag("em");
      } else if (/^<sup(?:\s[^>]*)?>$/.test(lowerTag)) {
        out += "<sup>";
        tagStack.push("sup");
      } else if (lowerTag === "</sup>") {
        closeTag("sup");
      } else if (/^<br\s*\/?>$/.test(lowerTag)) {
        out += "<br/>";
      } else if (/^<p(?:\s[^>]*)?>$/.test(lowerTag)) {
        const rendMatch = tok.match(/rend=["']([^"']+)["']/i);
        const cls = rendMatch ? ` class="rend-${escHtml(rendMatch[1])}"` : "";
        out += `<br/><span${cls}>`;
        tagStack.push("span");
      } else if (lowerTag === "</p>") {
        closeTag("span");
      }
    }
  }
  while (tagStack.length > 0) {
    const popped = tagStack.pop()!;
    out += `</${popped}>`;
  }
  return out;
}

function hasMappedTerm(text: string, termsMap?: Map<string, string>): boolean {
  if (!text || !termsMap || termsMap.size === 0 || termsMap.size > 3) return false;
  const words = text.toLowerCase().normalize("NFC").match(/[\p{L}\p{M}]+/gu) || [];
  return words.some((w) => termsMap.has(w));
}

export function segToHtml(
  seg: Segment,
  langMode: LangMode,
  termsMap?: Map<string, string>,
  linkPrefix: string = "glossary.xhtml",
  anchorId?: string,
  notePrefix: string = "",
  isCommentary: boolean = false
): string {
  const rend = seg.rend;
  const paliText = seg.pali != null ? String(seg.pali) : "";
  const enText = seg.en != null ? String(seg.en) : "";
  const ptText = seg.pt != null ? String(seg.pt) : "";
  const esText = seg.es != null ? String(seg.es) : "";

  // Modern books keep their English original in the "pali" field.
  const isEnglishBase = paliText !== "" && (isCommentary || paliText === enText);
  const forcePaliLinkTest = !isEnglishBase && !langMode.startsWith("pali") && hasMappedTerm(paliText, termsMap);
  const showPali = langMode.startsWith("pali") || forcePaliLinkTest;
  const showEn =
    langMode === "en" ||
    langMode === "pali+en" ||
    langMode === "pali+en+pt" ||
    langMode === "pali+en+es";
  const showPt = langMode === "pali+en+pt" || langMode === "pt" || langMode === "pali+pt";
  const showEs = langMode === "es" || langMode === "pali+es" || langMode === "pali+en+es";

  const isPhrasingContainer =
    rend === "book" ||
    rend === "title" ||
    rend === "nikaya" ||
    rend === "chapter" ||
    rend === "subhead" ||
    rend === "subsubhead" ||
    (rend !== "hangnum" &&
      rend !== "indent" &&
      rend !== "footnote" &&
      rend !== "centre" &&
      rend !== "glossary" &&
      !(rend && rend.startsWith("gatha")));
  const lineTag = isPhrasingContainer ? "span" : "div";

  let inner = "";
  const paranumPrefix =
    seg.paranum != null && String(seg.paranum) !== ""
      ? `<span class="paranum-badge">${escHtml(seg.paranum)}.</span> `
      : "";

  if (showPali && paliText) {
    const linkedPali = fieldHtml(paliText, forcePaliLinkTest ? termsMap : undefined, linkPrefix, isEnglishBase);
    const baseLangAttr = isEnglishBase ? "en" : "pi";
    inner += `<${lineTag} class="line pali" lang="${baseLangAttr}">${paranumPrefix}${linkedPali}</${lineTag}>`;
  }

  if (showEn) {
    const textToUse = enText || paliText;
    if (textToUse && !(showPali && textToUse === paliText)) {
      const prefix = !showPali ? paranumPrefix : "";
      inner += `<${lineTag} class="line en" lang="en">${prefix}${fieldHtml(textToUse, termsMap, linkPrefix, true)}</${lineTag}>`;
    }
  }

  if (showPt && ptText) {
    const prefix = !showPali && !showEn ? paranumPrefix : "";
    inner += `<${lineTag} class="line pt" lang="pt">${prefix}${fieldHtml(ptText, termsMap, linkPrefix, true)}</${lineTag}>`;
  }

  if (showEs && esText) {
    const prefix = !showPali && !showEn && !showPt ? paranumPrefix : "";
    inner += `<${lineTag} class="line es" lang="es">${prefix}${fieldHtml(esText, termsMap, linkPrefix, true)}</${lineTag}>`;
  }

  let asidesHtml = "";
  const own = showEs ? seg.notes_es : showPt ? undefined : seg.notes_en;
  const notes = own ?? seg.notes;
  if (notes && notes.length > 0) {
    const safeSegId = String(seg.id).replace(/[^a-zA-Z0-9_-]/g, "_");
    notes.forEach((note, idx) => {
      const noteId = notePrefix ? `${notePrefix}_note_${safeSegId}_${idx}` : `note_${safeSegId}_${idx}`;
      inner += ` <a epub:type="noteref" class="footnote-ref" href="#${noteId}"><sup>[${idx + 1}]</sup></a>`;
      asidesHtml += `\n<aside epub:type="footnote" id="${noteId}" class="epub-footnote"><p>${escHtml(note)}</p></aside>`;
    });
  }

  if (!inner) return "";

  const idAttr = anchorId ? ` id="${escHtml(anchorId)}"` : "";

  let block = "";
  if (rend === "book" || rend === "title" || rend === "nikaya")
    block = `<h1 class="seg title"${idAttr}>${inner}</h1>`;
  else if (rend === "chapter") block = `<h2 class="seg chapter"${idAttr}>${inner}</h2>`;
  else if (rend === "subhead") block = `<h3 class="seg subhead"${idAttr}>${inner}</h3>`;
  else if (rend === "subsubhead") block = `<h4 class="seg subsubhead"${idAttr}>${inner}</h4>`;
  else if (rend === "hangnum") block = `<div class="seg hangnum"${idAttr}>${inner}</div>`;
  else if (rend === "indent") block = `<blockquote class="seg indent"${idAttr}>${inner}</blockquote>`;
  else if (rend === "footnote") block = `<div class="seg footnote"${idAttr}>${inner}</div>`;
  else if (rend === "centre") block = `<div class="seg centre"${idAttr}>${inner}</div>`;
  else if (rend === "glossary") block = `<div class="seg glossary"${idAttr}>${inner}</div>`;
  else if (rend && rend.startsWith("gatha")) block = `<div class="seg gatha ${escHtml(rend)}"${idAttr}>${inner}</div>`;
  else block = `<p class="seg bodytext"${idAttr}><span class="seg-inner">${inner}</span></p>`;

  return block + asidesHtml;
}

// ── Heading extraction & Hierarchical TOC structures ─────────────────────────

export interface SubchapterTocNode {
  id: string;
  label: string;
  level: "subhead" | "subsubhead";
}

export interface ChapterTocNode {
  id: string;
  label: string;
  rend: string;
  subchapters: SubchapterTocNode[];
}

export interface PartExportSection {
  partKey: string;
  partTitle: string;
  fileId: string;
  href: string;
  chapters: ChapterTocNode[];
  bodyHtml: string;
}

export interface WorkExportSection {
  workId: string;
  workTitle: string;
  group: string;
  groupTitle: string;
  author: string;
  parts: PartExportSection[];
}

function cleanPlainLabel(raw: string | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/<sup[^>]*class="var-note"[^>]*>[\s\S]*?<\/sup>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractHeadingLabel(seg: Segment, langMode: LangMode): string {
  const paliClean = cleanPlainLabel(seg.pali);
  const ptClean = cleanPlainLabel(seg.pt);
  const enClean = cleanPlainLabel(seg.en);
  const esClean = cleanPlainLabel(seg.es);

  const showPali = langMode.startsWith("pali");
  const showPt = langMode.includes("pt");
  const showEn = langMode.includes("en");
  const showEs = langMode.includes("es");

  let primary = "";
  let secondary = "";

  if (showPali && paliClean) {
    primary = paliClean;
    if (showPt && ptClean && ptClean.toLowerCase() !== paliClean.toLowerCase()) {
      secondary = ptClean;
    } else if (showEn && enClean && enClean.toLowerCase() !== paliClean.toLowerCase()) {
      secondary = enClean;
    } else if (showEs && esClean && esClean.toLowerCase() !== paliClean.toLowerCase()) {
      secondary = esClean;
    }
  } else if (showPt && ptClean) {
    primary = ptClean;
  } else if (showEn && enClean) {
    primary = enClean;
  } else if (showEs && esClean) {
    primary = esClean;
  } else {
    primary = paliClean || ptClean || enClean || esClean;
  }

  const combined = secondary ? `${primary} — ${secondary}` : primary;
  return combined.length > 120 ? combined.slice(0, 117) + "…" : combined;
}

/** Small roman-numeral formatter used to qualify recurring chapter titles in the TOC (II, III, IV…). */
export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return String(n);
  const table: Array<[number, string]> = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let out = "";
  let rest = n;
  for (const [v, sym] of table) {
    while (rest >= v) {
      out += sym;
      rest -= v;
    }
  }
  return out;
}

export function buildSectionBodyAndToc(
  segs: Segment[],
  langMode: LangMode,
  termsMap: Map<string, string>,
  idPrefix: string,
  linkPrefix: string,
  isCommentary: boolean = false
): { bodyHtml: string; chapters: ChapterTocNode[] } {
  const chapters: ChapterTocNode[] = [];
  const bodyParts: string[] = [];
  let chCounter = 0;
  let subCounter = 0;
  // Raw (un-qualified) label of the last emitted chapter: used to detect consecutive running headers.
  let lastRawLabel = "";
  // Occurrence counter per raw chapter label. Several works bundle more than one treatise in a
  // single part (e.g. Abhidhammāvatāra + Nāmarūpapariccheda + Paramatthavinicchaya), so labels such
  // as "1. Paṭhamo paricchedo" legitimately recur; the TOC entry must be disambiguated.
  const labelOccurrences = new Map<string, number>();

  for (let segIdx = 0; segIdx < segs.length; segIdx++) {
    const seg = segs[segIdx]!;
    const rend = seg.rend;
    const isChapter =
      rend === "chapter" || rend === "book" || rend === "title" || rend === "nikaya";
    const isSubchapter = rend === "subhead" || rend === "subsubhead";

    let anchorId: string | undefined;
    if (isChapter) {
      const label = extractHeadingLabel(seg, langMode);
      const prevChapter = chapters[chapters.length - 1];
      // Skip consecutive duplicate running headers (e.g., Chaṭṭha Saṅgāyana repeated vagga/title headers in Kathāvatthu/Paṭṭhāna)
      const isDuplicateRunningTitle =
        rend === "title" &&
        prevChapter != null &&
        label !== "" &&
        lastRawLabel.toLowerCase() === label.toLowerCase();

      if (label && !isDuplicateRunningTitle) {
        chCounter++;
        anchorId = `${idPrefix}_ch${chCounter}`;
        const key = label.toLowerCase();
        const occurrence = (labelOccurrences.get(key) ?? 0) + 1;
        labelOccurrences.set(key, occurrence);
        lastRawLabel = label;
        chapters.push({
          id: anchorId,
          label: occurrence > 1 ? `${label} (${toRoman(occurrence)})` : label,
          rend,
          subchapters: [],
        });
      }
    } else if (isSubchapter) {
      const label = extractHeadingLabel(seg, langMode);
      if (label) {
        if (chapters.length === 0) {
          // Create an implicit opening section if a subhead appears before any chapter tag
          chCounter++;
          const implicitId = `${idPrefix}_ch${chCounter}`;
          lastRawLabel = label;
          labelOccurrences.set(label.toLowerCase(), 1);
          chapters.push({
            id: implicitId,
            label,
            rend: "chapter",
            subchapters: [],
          });
          anchorId = implicitId;
        } else {
          subCounter++;
          anchorId = `${idPrefix}_sub${subCounter}`;
          chapters[chapters.length - 1]!.subchapters.push({
            id: anchorId,
            label,
            level: rend as "subhead" | "subsubhead",
          });
        }
      }
    }

    const html = segToHtml(seg, langMode, termsMap, linkPrefix, anchorId, `${idPrefix}_s${segIdx}`, isCommentary);
    if (html) bodyParts.push(html);
  }

  return { bodyHtml: bodyParts.join("\n"), chapters };
}

// ── Shared Typographic Styles (13pt Pāli-ready font, justified, read-friendly) ──

function getBaseHref(): string {
  if (typeof window !== "undefined" && window.location && window.location.href.startsWith("http")) {
    const clean = window.location.origin + window.location.pathname.replace(/\/[^/]*$/, "/");
    return clean;
  }
  return "./";
}

export interface EmbeddedPrintFonts {
  regDataUri?: string;
  itaDataUri?: string;
}

let cachedPrintFonts: EmbeddedPrintFonts | null = null;

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

async function loadEmbeddedPrintFonts(): Promise<EmbeddedPrintFonts> {
  if (cachedPrintFonts) return cachedPrintFonts;
  const result: EmbeddedPrintFonts = {};
  try {
    const [regRes, itaRes] = await Promise.all([
      fetch("fonts/GentiumBookPlus-Regular.ttf"),
      fetch("fonts/GentiumBookPlus-Italic.ttf"),
    ]);
    if (regRes.ok && typeof regRes.arrayBuffer === "function") {
      const regBytes = new Uint8Array(await regRes.arrayBuffer());
      if (regBytes.length > 0 && regBytes[0] === 0x00 && regBytes[1] === 0x01) {
        result.regDataUri = `data:font/ttf;base64,${uint8ToBase64(regBytes)}`;
      }
    }
    if (itaRes.ok && typeof itaRes.arrayBuffer === "function") {
      const itaBytes = new Uint8Array(await itaRes.arrayBuffer());
      if (itaBytes.length > 0 && itaBytes[0] === 0x00 && itaBytes[1] === 0x01) {
        result.itaDataUri = `data:font/ttf;base64,${uint8ToBase64(itaBytes)}`;
      }
    }
  } catch (e) {
    console.warn("Could not embed print fonts as base64:", e);
  }
  if (result.regDataUri || result.itaDataUri) {
    cachedPrintFonts = result;
  }
  return result;
}

function buildPrintCss(baseHref: string, embeddedFonts?: EmbeddedPrintFonts): string {
  const regSrc = embeddedFonts?.regDataUri || `${baseHref}fonts/GentiumBookPlus-Regular.ttf`;
  const itaSrc = embeddedFonts?.itaDataUri || `${baseHref}fonts/GentiumBookPlus-Italic.ttf`;
  return `
@font-face {
  font-family: 'Gentium Book Plus';
  src: url('${regSrc}') format('truetype');
  font-weight: normal;
  font-style: normal;
}
@font-face {
  font-family: 'Gentium Book Plus';
  src: url('${itaSrc}') format('truetype');
  font-weight: normal;
  font-style: italic;
}

@page {
  size: A4;
  margin: 2.2cm 2cm 2.2cm 2cm;
  @bottom-center {
    content: counter(page);
    font-size: 9.5pt;
    color: #555;
    font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  }
}

html, body {
  margin: 0;
  padding: 0;
  font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  font-size: 13pt;
  line-height: 1.68;
  color: #181410;
  background: #ffffff;
  text-align: justify;
  -webkit-hyphens: auto;
  -moz-hyphens: auto;
  hyphens: auto;
  font-kerning: normal;
  text-rendering: optimizeLegibility;
}

.print-cover {
  text-align: center;
  padding: 2.5cm 1cm 2cm 1cm;
  margin-bottom: 1.5cm;
  border-bottom: 2px solid #8b4513;
  page-break-after: always;
}
.print-cover h1 {
  font-size: 24pt;
  font-weight: 700;
  color: #2b1d0e;
  margin: 0 0 0.4em 0;
  line-height: 1.25;
  hyphens: none;
}
.print-cover .subtitle {
  font-size: 13pt;
  font-style: italic;
  color: #5c4632;
  margin: 0.4em 0;
}
.print-cover .author {
  font-size: 13pt;
  font-weight: 600;
  color: #3d2c1e;
  margin-top: 1.2em;
}

nav.print-toc {
  margin: 0 0 2cm 0;
  padding: 0.5cm 0;
  page-break-after: always;
  text-align: left;
  hyphens: none;
}
nav.print-toc h1 {
  text-align: center;
  font-size: 18pt;
  color: #2b1d0e;
  border-bottom: 1.5px solid #bfa588;
  padding-bottom: 0.35em;
  margin-bottom: 1em;
}
nav.print-toc ol {
  list-style: none;
  padding-left: 0;
  margin: 0.35em 0;
}
nav.print-toc ol ol {
  padding-left: 1.35em;
  border-left: 1px solid #e2d5c3;
  margin: 0.25em 0 0.45em 0.35em;
}
nav.print-toc li {
  margin: 0.28em 0;
  line-height: 1.45;
  font-size: 12pt;
}
nav.print-toc .toc-group-title {
  font-size: 13.5pt;
  font-weight: 700;
  color: #7a3e18;
  margin-top: 1em;
  display: block;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
nav.print-toc .toc-work-title {
  font-size: 13pt;
  font-weight: 700;
  color: #2b1d0e;
}
nav.print-toc .toc-part-title {
  font-size: 12.5pt;
  font-weight: 600;
  color: #4a3520;
}
nav.print-toc .toc-ch-link {
  font-size: 12pt;
  color: #1f1914;
}
nav.print-toc .toc-sub-link {
  font-size: 11.5pt;
  font-style: italic;
  color: #4f4236;
}
nav.print-toc a {
  color: inherit;
  text-decoration: none;
}
nav.print-toc a:hover {
  text-decoration: underline;
}

.group-banner {
  page-break-before: always;
  break-before: page;
  page-break-after: avoid;
  break-after: avoid;
  text-align: center;
  padding: 1.4cm 0.5cm 0.8cm 0.5cm;
  border-bottom: 2px solid #8b4513;
  margin-bottom: 0.8cm;
  hyphens: none;
}
.group-banner h1 {
  font-size: 20pt;
  color: #7a3e18;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin: 0;
}

.work-banner {
  page-break-before: always;
  break-before: page;
  page-break-after: avoid;
  break-after: avoid;
  text-align: center;
  padding: 0.8cm 0 0.5cm 0;
  border-bottom: 1.5px solid #bfa588;
  margin-bottom: 0.8cm;
  hyphens: none;
}
.group-banner + .work-banner {
  page-break-before: auto;
  break-before: auto;
}
.work-banner h1 {
  font-size: 18pt;
  color: #2b1d0e;
  margin: 0 0 0.25em 0;
}

.part-banner {
  page-break-before: always;
  break-before: page;
  text-align: center;
  padding: 0.6cm 0.4cm;
  margin: 1.2em 0 1em 0;
  background: #f9f4ec;
  border-top: 1.5px solid #cbb396;
  border-bottom: 1.5px solid #cbb396;
  page-break-after: avoid;
  break-after: avoid;
  hyphens: none;
}
.work-banner + .part-section .part-banner,
main > .part-section:first-child .part-banner {
  page-break-before: auto;
  break-before: auto;
}
.part-banner h2 {
  font-size: 15.5pt;
  color: #6b3614;
  margin: 0;
}
.part-banner .part-meta {
  font-size: 11pt;
  color: #5c4632;
  margin-top: 0.2em;
}

h1.title {
  text-align: center;
  font-size: 17pt;
  font-weight: 700;
  color: #2b1d0e;
  border-bottom: 1px solid #d8c8b4;
  padding-bottom: 0.35em;
  margin: 1.4em 0 0.9em 0;
  line-height: 1.35;
  page-break-after: avoid;
  break-after: avoid;
  hyphens: none;
}
h2.chapter {
  page-break-before: always;
  break-before: page;
  font-size: 15pt;
  font-weight: 700;
  color: #6b3614;
  margin-top: 1.4em;
  margin-bottom: 0.8em;
  padding-bottom: 0.25em;
  border-bottom: 1px solid #e6d8c5;
  line-height: 1.38;
  page-break-after: avoid;
  break-after: avoid;
  hyphens: none;
}
h2.chapter:first-of-type,
h2.glossary-heading {
  page-break-before: auto;
  break-before: auto;
}
h3.subhead {
  font-size: 13.5pt;
  font-weight: 700;
  color: #3a2718;
  margin-top: 1.3em;
  margin-bottom: 0.5em;
  line-height: 1.4;
  page-break-after: avoid;
  break-after: avoid;
  hyphens: none;
}
h4.subsubhead {
  font-size: 13pt;
  font-weight: 600;
  font-style: italic;
  color: #4f3a28;
  margin-top: 1.1em;
  margin-bottom: 0.4em;
  line-height: 1.4;
  page-break-after: avoid;
  break-after: avoid;
  hyphens: none;
}

p.bodytext, div.seg {
  font-size: 13pt;
  line-height: 1.68;
  margin: 0.65em 0;
  text-align: justify;
  orphans: 3;
  widows: 3;
}
.seg-inner {
  display: block;
}
.paranum-badge {
  font-weight: 700;
  color: #7a3e18;
  font-style: normal;
  margin-right: 0.25em;
}
.line {
  display: block;
  font-size: 13pt;
  line-height: 1.68;
  text-align: justify;
  margin-bottom: 0.25em;
}
.line.pali {
  font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  font-size: 13pt;
  font-style: italic;
  color: #2b2118;
  margin-bottom: 0.25em;
}
.line.en, .line.pt, .line.es {
  font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  font-size: 13pt;
  color: #181410;
  margin-top: 0.12em;
  margin-bottom: 0.55em;
  text-align: justify;
}
a[href*="#dict_"] {
  color: inherit;
  text-decoration: none;
  border-bottom: 1px dotted #9e8870;
}
a.footnote-ref {
  color: #7a3e18;
  text-decoration: none;
}
.line.pali + .line.en,
.line.pali + .line.pt,
.line.pali + .line.es {
  border-left: 2.5px solid #5a7a5f;
  padding-left: 0.7em;
}

blockquote.indent {
  margin: 0.9em 1.6em;
  border-left: 3px solid #cbb396;
  padding-left: 1em;
  font-style: italic;
  color: #2c2219;
  text-align: justify;
}
div.hangnum {
  margin: 0.55em 0 0.55em 1.5em;
  text-indent: -1.5em;
  text-align: justify;
}
div.footnote, aside.epub-footnote {
  font-size: 11pt;
  color: #4d4033;
  margin: 0.35em 0;
  padding-left: 0.8em;
  border-left: 2px solid #dfd2c0;
}
div.centre {
  text-align: center;
  margin: 0.65em 0;
  hyphens: none;
}
div.gatha {
  margin: 0.6em 0 0.6em 1.8em;
  font-style: italic;
}
div.glossary {
  margin: 0.65em 0;
}
div.glossary .line.pali {
  font-weight: 700;
}
span.rend-gathalast { margin-left: 1.8em; display: block; }
span.rend-gatha1, span.rend-gatha2, span.rend-gatha3 { margin-left: 1em; display: block; }

.glossary-appendix {
  page-break-before: always;
}
.glossary-entry {
  margin: 0.45em 0;
  font-size: 12.5pt;
  line-height: 1.58;
  text-align: justify;
}
.glossary-entry strong { color: #2b1d0e; }
.glossary-entry em { color: #5c4632; }
`;
}

export const EPUB_CSS = `
@font-face {
  font-family: 'Gentium Book Plus';
  src: url('fonts/GentiumBookPlus-Regular.ttf') format('truetype');
  font-weight: normal;
  font-style: normal;
}
@font-face {
  font-family: 'Gentium Book Plus';
  src: url('fonts/GentiumBookPlus-Italic.ttf') format('truetype');
  font-weight: normal;
  font-style: italic;
}

html, body {
  font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  font-size: 13pt;
  line-height: 1.68;
  margin: 4% 5%;
  padding: 0;
  color: #181410;
  background: #ffffff;
  text-align: justify;
  -webkit-hyphens: auto;
  -moz-hyphens: auto;
  hyphens: auto;
  adobe-hyphenate: auto;
  font-kerning: normal;
  text-rendering: optimizeLegibility;
}

/* The page margin belongs to <body> only; applying it to <html> as well doubled the side margins. */
html {
  margin: 0;
}

h1, h2, h3, h4 {
  font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  hyphens: none;
  -webkit-hyphens: none;
  page-break-after: avoid;
  break-after: avoid;
  page-break-inside: avoid;
  break-inside: avoid;
}

h1 {
  text-align: center;
  font-size: 17pt;
  font-weight: 700;
  color: #2b1d0e;
  border-bottom: 1.5px solid #bfa588;
  padding-bottom: 0.4em;
  margin: 1.2em 0 0.9em 0;
  line-height: 1.32;
}

h2, h2.chapter {
  font-size: 15pt;
  font-weight: 700;
  color: #6b3614;
  margin-top: 1.6em;
  margin-bottom: 0.75em;
  padding-top: 0.45em;
  border-top: 1px solid #dfd0bc;
  line-height: 1.36;
  text-align: left;
  page-break-before: always;
  break-before: page;
}

h2.chapter:first-of-type,
h2.glossary-heading,
.local-toc h2,
.toc-header h2 {
  page-break-before: auto;
  break-before: auto;
}

h3, h3.subhead {
  font-size: 13.5pt;
  font-weight: 700;
  color: #3a2718;
  margin-top: 1.25em;
  margin-bottom: 0.45em;
  line-height: 1.4;
  text-align: left;
}

h4, h4.subsubhead {
  font-size: 13pt;
  font-weight: 600;
  font-style: italic;
  color: #4f3a28;
  margin-top: 1.05em;
  margin-bottom: 0.35em;
  line-height: 1.4;
  text-align: left;
}

p, p.bodytext, div.seg {
  font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  font-size: 13pt;
  line-height: 1.68;
  margin: 0.68em 0;
  text-align: justify;
  orphans: 2;
  widows: 2;
}

.seg-inner {
  display: block;
}

.paranum-badge {
  font-weight: 700;
  color: #7a3e18;
  font-style: normal;
  margin-right: 0.25em;
}

.line {
  display: block;
  font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  font-size: 13pt;
  line-height: 1.68;
  text-align: justify;
  margin-bottom: 0.24em;
}

.line.pali {
  font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  font-size: 13pt;
  font-style: italic;
  color: #2b2118;
  margin-bottom: 0.24em;
}

.line.en, .line.pt, .line.es {
  font-family: 'Gentium Book Plus', 'Noto Serif', Georgia, serif;
  font-size: 13pt;
  color: #181410;
  margin-top: 0.12em;
  margin-bottom: 0.55em;
  text-align: justify;
}

.line.pali + .line.en,
.line.pali + .line.pt,
.line.pali + .line.es {
  border-left: 2.5px solid #5a7a5f;
  padding-left: 0.7em;
}

div.centre {
  text-align: center;
  margin: 0.65em 0;
  hyphens: none;
}

div.hangnum {
  margin: 0.55em 0 0.55em 1.4em;
  text-indent: -1.4em;
  text-align: justify;
}

div.gatha {
  margin: 0.6em 0 0.6em 1.6em;
  font-style: italic;
}

div.glossary .line.pali {
  font-weight: 700;
}

blockquote, blockquote.indent {
  margin: 0.9em 4%;
  padding-left: 0.9em;
  border-left: 3px solid #cbb396;
  font-style: italic;
  text-align: justify;
}

div.footnote, aside.epub-footnote {
  font-size: 11.5pt;
  line-height: 1.5;
  color: #4d4033;
  margin: 0.4em 0;
  padding: 0.3em 0.7em;
  background: #faf6f0;
  border-left: 2px solid #cbb396;
}

.part-header-box {
  text-align: center;
  padding: 0.7em 0.5em;
  margin: 0.5em 0 1.2em 0;
  background: #faf5ed;
  border-top: 1.5px solid #cbb396;
  border-bottom: 1.5px solid #cbb396;
  hyphens: none;
}
.part-header-box .breadcrumb-line {
  font-size: 11pt;
  color: #6b533b;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 0.25em;
}
.part-header-box h1 {
  margin: 0.15em 0;
  border-bottom: none;
  padding-bottom: 0;
}
.part-header-box .part-subtitle {
  font-size: 13pt;
  font-weight: 600;
  color: #7a3e18;
  margin-top: 0.2em;
}

.local-toc {
  background: #fcf9f4;
  border: 1px solid #dfd0bc;
  border-radius: 6px;
  padding: 0.8em 1.1em;
  margin: 0.8em 0 1.4em 0;
  text-align: left;
  hyphens: none;
}
.local-toc h2 {
  font-size: 13pt;
  margin: 0 0 0.5em 0;
  padding: 0;
  border: none;
  color: #6b3614;
}
.local-toc ol {
  list-style: none;
  padding-left: 0;
  margin: 0;
}
.local-toc ol ol {
  padding-left: 1.2em;
  border-left: 1px solid #e2d5c3;
  margin: 0.2em 0 0.35em 0.3em;
}
.local-toc li {
  margin: 0.24em 0;
  font-size: 12pt;
  line-height: 1.42;
}
.local-toc a {
  color: #2b1d0e;
  text-decoration: none;
}

.back-to-toc {
  display: block;
  text-align: center;
  margin-top: 1.8em;
  font-size: 11.5pt;
  text-decoration: none;
  color: #6b3614;
  border-top: 1px dashed #cbb396;
  padding-top: 0.8em;
  hyphens: none;
}

.toc-header {
  text-align: left;
  hyphens: none;
}
.toc-header h1 {
  margin-bottom: 0.5em;
}
nav#toc {
  text-align: left;
  hyphens: none;
}
nav#toc ol, .toc-short {
  list-style-type: none;
  padding-left: 0;
}
nav#toc ol ol, .toc-short ol {
  list-style-type: none;
  padding-left: 1.25em;
  border-left: 1px solid #dfd0bc;
  margin: 0.25em 0 0.5em 0.3em;
}
nav#toc li, .toc-short li {
  margin: 0.3em 0;
  line-height: 1.45;
  font-size: 12.5pt;
}
nav#toc a, .toc-short a {
  color: #2b1d0e;
  text-decoration: none;
}
.toc-grp-label {
  font-weight: 700;
  color: #7a3e18;
  font-size: 13.5pt;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
.toc-work-label {
  font-weight: 700;
  color: #2b1d0e;
  font-size: 13pt;
}
.toc-part-label {
  font-weight: 600;
  color: #5a3d24;
  font-size: 12.5pt;
}
.toc-sub-label {
  font-style: italic;
  color: #4f4236;
  font-size: 12pt;
}

.glossary-entry {
  margin: 0.45em 0;
  font-size: 12.5pt;
  line-height: 1.58;
  text-align: justify;
}
a[href*="#dict_"] {
  color: inherit;
  text-decoration: none;
  border-bottom: 1px dotted #9e8870;
}
a.footnote-ref {
  color: #7a3e18;
  text-decoration: none;
}
`;

export function buildEpubCss(hasRegFont: boolean, hasItaFont: boolean): string {
  let css = EPUB_CSS;
  if (!hasRegFont) {
    css = css.replace(/@font-face\s*\{[^}]*GentiumBookPlus-Regular\.ttf[^}]*\}\s*/g, "");
  }
  if (!hasItaFont) {
    css = css.replace(/@font-face\s*\{[^}]*GentiumBookPlus-Italic\.ttf[^}]*\}\s*/g, "");
  }
  return css;
}

// ── Render Hierarchical TOC HTML for Print/PDF & EPUB ────────────────────────

function renderChaptersTocListHtml(
  chapters: ChapterTocNode[],
  hrefPrefix: string
): string {
  if (chapters.length === 0) return "";
  const items = chapters.map((ch) => {
    const chUrl = `${hrefPrefix}#${ch.id}`;
    if (ch.subchapters.length === 0) {
      return `<li><a class="toc-ch-link" href="${chUrl}">${escHtml(ch.label)}</a></li>`;
    }
    const subLis = ch.subchapters
      .map(
        (sub) =>
          `<li><a class="toc-sub-link toc-sub-label" href="${hrefPrefix}#${sub.id}">${escHtml(sub.label)}</a></li>`
      )
      .join("\n");
    return `<li><a class="toc-ch-link" href="${chUrl}">${escHtml(ch.label)}</a>\n<ol>\n${subLis}\n</ol>\n</li>`;
  });
  return `<ol>\n${items.join("\n")}\n</ol>`;
}

// ── Loading the text ─────────────────────────────────────────────────────────

const LOAD_ATTEMPTS = 3;

/** Part of a book that could not be loaded; the export stops instead of producing a book with a hole in it. */
class MissingTextError extends Error {
  constructor(readonly place: string, cause: unknown) {
    super(`Could not load ${place}`, { cause });
  }
}

async function loadPartSegments(workId: string, files: string[], place: string): Promise<Segment[]> {
  const segments: Segment[] = [];
  for (const file of files) {
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(`data/works/${workId}/${file}`);
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${file}`);
        segments.push(...((await res.json()) as Segment[]));
        break;
      } catch (err) {
        if (attempt === LOAD_ATTEMPTS) throw new MissingTextError(place, err);
        await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
      }
    }
  }
  return segments;
}

function failureMessage(err: unknown): string {
  return err instanceof MissingTextError
    ? t("exportMissingText", settings.uiLang).replace("{place}", err.place)
    : t("exportFailed", settings.uiLang);
}

// ── PDF Builder (Single Work & Full Corpus) ──────────────────────────────────

export function buildPrintHtml(
  segs: Segment[],
  title: string,
  langMode: LangMode,
  glossaryHtml: string,
  termsMap: Map<string, string>,
  author?: string,
  group?: string,
  partSections?: PartExportSection[],
  embeddedFonts?: EmbeddedPrintFonts
): string {
  const authorName = getAuthor(group ?? "", author);
  const baseHref = getBaseHref();
  const css = buildPrintCss(baseHref, embeddedFonts);
  const labels = getExportDocLabels(langMode);

  let tocInnerHtml = "";
  let mainBodyHtml = "";

  if (partSections && partSections.length > 0) {
    const partTocItems: string[] = [];
    const bodyBlocks: string[] = [];

    for (const part of partSections) {
      const partAnchor = `${part.fileId}_top`;
      const chListHtml = renderChaptersTocListHtml(part.chapters, "");
      partTocItems.push(
        `<li><a class="toc-part-title" href="#${partAnchor}">${escHtml(part.partTitle)}</a>${chListHtml ? "\n" + chListHtml : ""}</li>`
      );
      bodyBlocks.push(
        `<section class="part-section" id="${partAnchor}">
          <div class="part-banner">
            <h2>${escHtml(part.partTitle)}</h2>
            <div class="part-meta">${escHtml(title)}</div>
          </div>
          ${part.bodyHtml}
        </section>`
      );
    }

    if (glossaryHtml) {
      partTocItems.push(`<li><a class="toc-part-title" href="#glossary_title">${escHtml(labels.glossaryTitle)}</a></li>`);
    }
    tocInnerHtml = `<ol>\n${partTocItems.join("\n")}\n</ol>`;
    mainBodyHtml = bodyBlocks.join("\n");
  } else {
    const { bodyHtml, chapters } = buildSectionBodyAndToc(
      segs,
      langMode,
      termsMap,
      "doc",
      "",
      group === "comentarios"
    );
    const chListHtml = renderChaptersTocListHtml(chapters, "");
    tocInnerHtml = chListHtml;
    if (glossaryHtml) {
      tocInnerHtml += `\n<ol><li><a class="toc-part-title" href="#glossary_title">${escHtml(labels.glossaryTitle)}</a></li></ol>`;
    }
    mainBodyHtml = bodyHtml;
  }

  return `<!DOCTYPE html>
<html lang="${labels.docLang}">
<head>
<meta charset="utf-8"/>
<meta name="author" content="${escHtml(authorName)}"/>
<title>${escHtml(title)}</title>
<style>${css}</style>
</head>
<body>
<div class="print-cover">
  <h1>${escHtml(title)}</h1>
  <p class="subtitle">${escHtml(coverSubtitle(langMode, group))}</p>
  <p class="author">${escHtml(authorName)}</p>
</div>
<nav class="print-toc" id="toc_top">
  <h1>${escHtml(labels.tocTitleSingle)}</h1>
  ${tocInnerHtml}
</nav>
<main>
${mainBodyHtml}
</main>
${glossaryHtml}
<script>
window.addEventListener("load", function() {
  var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
  ready.then(function() {
    setTimeout(function() { window.print(); }, 450);
  });
});
<\/script>
</body>
</html>`;
}

export async function buildFullCorpusPrintHtml(
  manifest: Manifest,
  langMode: LangMode,
  onProgress: (msg: string) => void,
  embeddedFonts?: EmbeddedPrintFonts
): Promise<string> {
  const baseHref = getBaseHref();
  const fonts = embeddedFonts ?? (await loadEmbeddedPrintFonts());
  const css = buildPrintCss(baseHref, fonts);
  const labels = getExportDocLabels(langMode);
  const rawGlossary = await loadGlossary();
  const termsMap = new Map<string, string>();
  rawGlossary.forEach((entry, idx) => {
    const headword = entry.h.split(" / ")[0]!.split(" ")[0]!.toLowerCase().normalize("NFC");
    if (!termsMap.has(headword)) termsMap.set(headword, String(idx));
  });

  const groupTocLis: string[] = [];
  const bodyBlocks: string[] = [];
  let workCounter = 0;

  for (const [group, works] of orderedGroupEntries(manifest)) {
    const grpTitle = getGroupDisplayTitle(group, labels.docLang);
    const grpAnchor = `grp_${group}`;
    const workTocLis: string[] = [];
    const isCommentaryGroup = group === "comentarios";

    bodyBlocks.push(`<div class="group-banner" id="${grpAnchor}"><h1>${escHtml(grpTitle)}</h1></div>`);

    for (const work of works) {
      workCounter++;
      const workPrefix = `w${String(workCounter).padStart(2, "0")}`;
      const workAnchor = `${workPrefix}_top`;
      onProgress(`${t("exportPreparingPdf", settings.uiLang)} ${work.title}…`);
      await new Promise((r) => setTimeout(r, 10));

      bodyBlocks.push(`<div class="work-banner" id="${workAnchor}"><h1>${escHtml(work.title)}</h1></div>`);

      const partTocLis: string[] = [];
      for (const partKey of orderedPartKeys(work.parts)) {
        const part = work.parts[partKey];
        if (!part) continue;
        const partPrefix = `${workPrefix}_${partKey}`;
        const partAnchor = `${partPrefix}_top`;
        const partTitle = getPartDisplayTitle(partKey, part.label, labels.docLang);

        const segs = await loadPartSegments(work.id, part.files, `${work.title} — ${partTitle}`);
        if (segs.length === 0) continue;

        const { bodyHtml, chapters } = buildSectionBodyAndToc(
          segs,
          langMode,
          termsMap,
          partPrefix,
          "",
          isCommentaryGroup
        );

        const chListHtml = renderChaptersTocListHtml(chapters, "");
        partTocLis.push(
          `<li><a class="toc-part-title" href="#${partAnchor}">${escHtml(partTitle)}</a>${chListHtml ? "\n" + chListHtml : ""}</li>`
        );

        bodyBlocks.push(
          `<section class="part-section" id="${partAnchor}">
            <div class="part-banner">
              <h2>${escHtml(work.title)} — ${escHtml(partTitle)}</h2>
              <div class="part-meta">${escHtml(grpTitle)}</div>
            </div>
            ${bodyHtml}
          </section>`
        );
      }

      workTocLis.push(
        `<li><a class="toc-work-title" href="#${workAnchor}">${escHtml(work.title)}</a>${
          partTocLis.length ? `\n<ol>\n${partTocLis.join("\n")}\n</ol>` : ""
        }</li>`
      );
    }

    groupTocLis.push(
      `<li><a class="toc-group-title" href="#${grpAnchor}">${escHtml(grpTitle)}</a>\n<ol>\n${workTocLis.join("\n")}\n</ol>\n</li>`
    );
  }

  const glossaryHtml = buildGlossaryHtml(rawGlossary, langMode, termsMap);
  if (glossaryHtml) {
    groupTocLis.push(`<li><a class="toc-group-title" href="#glossary_title">${escHtml(labels.glossaryTitle)}</a></li>`);
  }

  return `<!DOCTYPE html>
<html lang="${labels.docLang}">
<head>
<meta charset="utf-8"/>
<title>${escHtml(labels.coverTitleFull)}</title>
<style>${css}</style>
</head>
<body>
<div class="print-cover">
  <h1>${escHtml(labels.coverTitleFull)}</h1>
  <p class="subtitle">${escHtml(labels.coverSubtitleFull)}</p>
  <p class="author">Tipiṭaka Chaṭṭha Saṅgāyana · Buddhaghosa · Dhammapāla · Anuruddha · Buddhadatta</p>
</div>
<nav class="print-toc" id="toc_top">
  <h1>${escHtml(labels.tocTitleFull)}</h1>
  <ol>
    ${groupTocLis.join("\n")}
  </ol>
</nav>
<main>
${bodyBlocks.join("\n")}
</main>
${glossaryHtml}
<script>
window.addEventListener("load", function() {
  var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
  ready.then(function() {
    setTimeout(function() { window.print(); }, 500);
  });
});
<\/script>
</body>
</html>`;
}

function openPrintWindow(html: string, title: string): void {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, "_blank");
  if (!w) {
    const a = document.createElement("a");
    a.href = url;
    // "Dhammasaṅgaṇī" becomes "dhammasangani", not "dhammasaga".
    const plain = title.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\w\s-]/g, "");
    const slug = plain.trim().replace(/[\s_]+/g, "_").toLowerCase();
    a.download = (slug || "export") + ".html";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    alert(t("exportPopupBlocked", settings.uiLang));
    return;
  }
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

// ── EPUB 3 Builder (Single Work & Multi-Part) ────────────────────────────────

function renderNcxChapterPoints(
  chapters: ChapterTocNode[],
  hrefPrefix: string,
  nextPlayOrder: () => number,
  indent: string = "      "
): string {
  return chapters
    .map((ch) => {
      const po = nextPlayOrder();
      const subPoints = ch.subchapters
        .map((sub) => {
          const spo = nextPlayOrder();
          return `${indent}  <navPoint id="${sub.id}" playOrder="${spo}">
${indent}    <navLabel><text>${escHtml(sub.label)}</text></navLabel>
${indent}    <content src="${hrefPrefix}#${sub.id}"/>
${indent}  </navPoint>`;
        })
        .join("\n");
      return `${indent}<navPoint id="${ch.id}" playOrder="${po}">
${indent}  <navLabel><text>${escHtml(ch.label)}</text></navLabel>
${indent}  <content src="${hrefPrefix}#${ch.id}"/>
${subPoints ? subPoints + "\n" : ""}${indent}</navPoint>`;
    })
    .join("\n");
}

function renderLocalPartTocXhtml(
  chapters: ChapterTocNode[],
  hrefPrefix: string,
  headingTitle: string
): string {
  if (chapters.length === 0) return "";
  return `<div class="local-toc">
  <h2>${escHtml(headingTitle)}</h2>
  ${renderChaptersTocListHtml(chapters, hrefPrefix)}
</div>`;
}

export function buildEpub(
  segs: Segment[],
  title: string,
  langMode: LangMode,
  glossaryHtml: string,
  termsMap: Map<string, string>,
  fontReg: Uint8Array,
  fontIta: Uint8Array,
  author?: string,
  group?: string,
  partSections?: PartExportSection[]
): Uint8Array {
  const enc = new TextEncoder();
  const authorName = getAuthor(group ?? "", author);
  const labels = getExportDocLabels(langMode);
  const grpTitle = group ? getGroupDisplayTitle(group, labels.docLang) : "Abhidhamma Piṭaka";
  const bookUid = `abhidhamma-export-${Date.now()}`;
  const hasGlossary = glossaryHtml.trim().length > 0;

  const sections: PartExportSection[] =
    partSections && partSections.length > 0
      ? partSections
      : (() => {
          const { bodyHtml, chapters } = buildSectionBodyAndToc(
            segs,
            langMode,
            termsMap,
            "content",
            hasGlossary ? "glossary.xhtml" : "",
            group === "comentarios"
          );
          return [
            {
              partKey: "mula",
              partTitle: title,
              fileId: "content",
              href: "content.xhtml",
              chapters,
              bodyHtml,
            },
          ];
        })();

  const xhtmlFiles: Array<{ id: string; href: string; content: string }> = [];
  const navPartLis: string[] = [];

  for (const sec of sections) {
    const localToc = renderLocalPartTocXhtml(sec.chapters, "", labels.localPartTocTitle);
    const pageXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${labels.docLang}" xml:lang="${labels.docLang}">
<head>
<meta charset="utf-8"/>
<title>${escHtml(title)} — ${escHtml(sec.partTitle)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body epub:type="bodymatter">
<section epub:type="part" id="${sec.fileId}_top">
  <div class="part-header-box">
    <div class="breadcrumb-line">${escHtml(grpTitle)}</div>
    <h1 id="title_header">${escHtml(title)}</h1>
    <div class="part-subtitle">${escHtml(sec.partTitle)}</div>
  </div>
  <p style="text-align:center;margin:0.4em 0 1em 0;"><a class="back-to-toc" style="margin-top:0;border-top:none;padding-top:0;" href="nav.xhtml">${escHtml(labels.goToToc)}</a></p>
  ${localToc}
  ${sec.bodyHtml}
  <a class="back-to-toc" href="nav.xhtml">${escHtml(labels.backToToc)}</a>
</section>
</body>
</html>`;
    xhtmlFiles.push({ id: sec.fileId, href: sec.href, content: pageXhtml });

    const chTree = renderChaptersTocListHtml(sec.chapters, sec.href);
    navPartLis.push(
      `    <li><a class="toc-part-label" href="${sec.href}">${escHtml(sec.partTitle)}</a>${
        chTree ? "\n" + chTree : ""
      }</li>`
    );
  }

  const glossaryXhtml = hasGlossary
    ? `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${labels.docLang}" xml:lang="${labels.docLang}">
<head>
<meta charset="utf-8"/>
<title>${escHtml(labels.glossaryTitle)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body epub:type="backmatter">
${glossaryHtml}
<a class="back-to-toc" href="nav.xhtml">${escHtml(labels.backToToc)}</a>
</body>
</html>`
    : "";

  const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${labels.docLang}" xml:lang="${labels.docLang}">
<head>
<meta charset="utf-8"/>
<title>${escHtml(title)} — ${escHtml(labels.landmarkToc)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body epub:type="frontmatter">
<div class="part-header-box">
  <div class="breadcrumb-line">${escHtml(grpTitle)}</div>
  <h1>${escHtml(title)}</h1>
  <div class="part-subtitle">${escHtml(authorName)}</div>
</div>
<nav epub:type="toc" id="toc">
  <h1>${escHtml(labels.navAnalyticalTitle)}</h1>
  <ol>
${navPartLis.join("\n")}
${hasGlossary ? `    <li><a class="toc-part-label" href="glossary.xhtml">${escHtml(labels.glossaryTitle)}</a></li>` : ""}
  </ol>
</nav>
<nav epub:type="landmarks" hidden="hidden">
  <ol>
    <li><a epub:type="toc" href="nav.xhtml">${escHtml(labels.landmarkToc)}</a></li>
    <li><a epub:type="bodymatter" href="${sections[0]!.href}">${escHtml(labels.landmarkStart)}</a></li>
${hasGlossary ? `    <li><a epub:type="glossary" href="glossary.xhtml">${escHtml(labels.glossaryTitle)}</a></li>` : ""}
  </ol>
</nav>
</body>
</html>`;

  const fontManifestLines: string[] = [];
  if (fontReg.length > 0) {
    fontManifestLines.push(`  <item id="font-reg" href="fonts/GentiumBookPlus-Regular.ttf" media-type="font/ttf"/>`);
  }
  if (fontIta.length > 0) {
    fontManifestLines.push(`  <item id="font-ita" href="fonts/GentiumBookPlus-Italic.ttf" media-type="font/ttf"/>`);
  }

  const manifestItems = xhtmlFiles
    .map((f) => `  <item id="${f.id}" href="${f.href}" media-type="application/xhtml+xml"/>`)
    .join("\n");
  const spineItems = xhtmlFiles.map((f) => `  <itemref idref="${f.id}"/>`).join("\n");

  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="uid" version="3.0">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${escHtml(title)}</dc:title>
  <dc:creator>${escHtml(authorName)}</dc:creator>
  <dc:language>${labels.docLang}</dc:language>
  <dc:identifier id="uid">${bookUid}</dc:identifier>
  <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>
</metadata>
<manifest>
${fontManifestLines.join("\n")}
  <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  <item id="css" href="style.css" media-type="text/css"/>
  <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
${manifestItems}
${hasGlossary ? `  <item id="glossary" href="glossary.xhtml" media-type="application/xhtml+xml"/>` : ""}
</manifest>
<spine toc="ncx">
  <itemref idref="nav"/>
${spineItems}
${hasGlossary ? `  <itemref idref="glossary"/>` : ""}
</spine>
</package>`;

  let playOrder = 0;
  const nextPlayOrder = () => ++playOrder;

  const ncxPartPoints = sections
    .map((sec) => {
      const po = nextPlayOrder();
      const chPoints = renderNcxChapterPoints(sec.chapters, sec.href, nextPlayOrder, "      ");
      return `    <navPoint id="nav_${sec.fileId}" playOrder="${po}">
      <navLabel><text>${escHtml(sec.partTitle)}</text></navLabel>
      <content src="${sec.href}"/>
${chPoints ? chPoints + "\n" : ""}    </navPoint>`;
    })
    .join("\n");

  const glossNcxPoint = hasGlossary
    ? `  <navPoint id="nav_glossary" playOrder="${nextPlayOrder()}">
    <navLabel><text>${escHtml(labels.glossaryTitle)}</text></navLabel>
    <content src="glossary.xhtml"/>
  </navPoint>`
    : "";

  const ncx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head>
  <meta name="dtb:uid" content="${bookUid}"/>
  <meta name="dtb:depth" content="3"/>
  <meta name="dtb:totalPageCount" content="0"/>
  <meta name="dtb:maxPageNumber" content="0"/>
</head>
<docTitle><text>${escHtml(title)}</text></docTitle>
<navMap>
${ncxPartPoints}
${glossNcxPoint}
</navMap>
</ncx>`;

  const container = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles>
  <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
</rootfiles>
</container>`;

  const zipEntries: ZipEntry[] = [
    { name: "mimetype", data: enc.encode("application/epub+zip") },
    { name: "META-INF/container.xml", data: enc.encode(container) },
    { name: "OEBPS/content.opf", data: enc.encode(opf) },
    { name: "OEBPS/toc.ncx", data: enc.encode(ncx) },
    { name: "OEBPS/nav.xhtml", data: enc.encode(navXhtml) },
    { name: "OEBPS/style.css", data: enc.encode(buildEpubCss(fontReg.length > 0, fontIta.length > 0)) },
  ];
  for (const f of xhtmlFiles) {
    zipEntries.push({ name: `OEBPS/${f.href}`, data: enc.encode(f.content) });
  }
  if (hasGlossary) {
    zipEntries.push({ name: "OEBPS/glossary.xhtml", data: enc.encode(glossaryXhtml) });
  }
  if (fontReg.length > 0) zipEntries.push({ name: "OEBPS/fonts/GentiumBookPlus-Regular.ttf", data: fontReg });
  if (fontIta.length > 0) zipEntries.push({ name: "OEBPS/fonts/GentiumBookPlus-Italic.ttf", data: fontIta });

  return buildZip(zipEntries);
}

function downloadBlob(bytes: Uint8Array, filename: string, mimeType: string): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ── Full Corpus EPUB 3 Builder (5-level hierarchical TOC: Group → Work → Part → Chapter → Subchapter) ──

interface CorpusPartChapterFile {
  fileId: string;
  href: string;
  workId: string;
  workTitle: string;
  partKey: string;
  partTitle: string;
  group: string;
  groupTitle: string;
  chapters: ChapterTocNode[];
  xhtml: string;
}

export async function buildFullCorpusEpub(
  manifest: Manifest,
  langMode: LangMode,
  onProgress: (msg: string) => void
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const labels = getExportDocLabels(langMode);
  const bookUid = `abhidhamma-full-${Date.now()}`;
  const partFiles: CorpusPartChapterFile[] = [];
  let workIdx = 0;

  onProgress(t("exportEmbeddingFont", settings.uiLang));
  let fontReg = new Uint8Array();
  let fontIta = new Uint8Array();
  try {
    const regRes = await fetch("fonts/GentiumBookPlus-Regular.ttf");
    if (regRes.ok) fontReg = new Uint8Array(await regRes.arrayBuffer());
    const itaRes = await fetch("fonts/GentiumBookPlus-Italic.ttf");
    if (itaRes.ok) fontIta = new Uint8Array(await itaRes.arrayBuffer());
  } catch (e) {
    console.warn("Fonts not found", e);
  }

  const rawGlossary = await loadGlossary();
  const termsMap = new Map<string, string>();
  rawGlossary.forEach((entry, idx) => {
    const headword = entry.h.split(" / ")[0]!.split(" ")[0]!.toLowerCase().normalize("NFC");
    if (!termsMap.has(headword)) termsMap.set(headword, String(idx));
  });
  const glossaryInnerHtml = buildGlossaryHtml(rawGlossary, langMode, termsMap);
  const hasGlossary = glossaryInnerHtml.trim().length > 0;

  for (const [group, works] of orderedGroupEntries(manifest)) {
    const groupTitle = getGroupDisplayTitle(group, labels.docLang);
    const isCommentaryGroup = group === "comentarios";
    for (const work of works) {
      workIdx++;
      const workCode = `work_${String(workIdx).padStart(3, "0")}`;
      onProgress(`${t("exportProcessingWork", settings.uiLang)} ${work.title}…`);
      await new Promise((r) => setTimeout(r, 10));

      for (const partKey of orderedPartKeys(work.parts)) {
        const part = work.parts[partKey];
        if (!part) continue;
        const fileId = `${workCode}_${partKey}`;
        const href = `${fileId}.xhtml`;
        const partTitle = getPartDisplayTitle(partKey, part.label, labels.docLang);

        const partSegs = await loadPartSegments(work.id, part.files, `${work.title} — ${partTitle}`);
        if (partSegs.length === 0) continue;

        const { bodyHtml, chapters } = buildSectionBodyAndToc(
          partSegs,
          langMode,
          termsMap,
          fileId,
          hasGlossary ? "glossary.xhtml" : "",
          isCommentaryGroup
        );

        const localToc = renderLocalPartTocXhtml(chapters, "", labels.localPartTocTitle);

        const xhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${labels.docLang}" xml:lang="${labels.docLang}">
<head>
<meta charset="utf-8"/>
<title>${escHtml(work.title)} — ${escHtml(partTitle)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body epub:type="bodymatter">
<section epub:type="part" id="${fileId}">
  <div class="part-header-box">
    <div class="breadcrumb-line">${escHtml(groupTitle)}</div>
    <h1>${escHtml(work.title)}</h1>
    <div class="part-subtitle">${escHtml(partTitle)}</div>
  </div>
  <p style="text-align:center;margin:0.4em 0 1em 0;"><a class="back-to-toc" style="margin-top:0;border-top:none;padding-top:0;" href="nav.xhtml">${escHtml(labels.goToFullToc)}</a></p>
  ${localToc}
  ${bodyHtml}
  <a class="back-to-toc" href="nav.xhtml">${escHtml(labels.backToFullToc)}</a>
</section>
</body>
</html>`;

        partFiles.push({
          fileId,
          href,
          workId: work.id,
          workTitle: work.title,
          partKey,
          partTitle,
          group,
          groupTitle,
          chapters,
          xhtml,
        });
      }
    }
  }

  // ── Build Glossary XHTML (respecting langMode & unique IDs) ──
  const glossaryXhtml = hasGlossary
    ? `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${labels.docLang}" xml:lang="${labels.docLang}">
<head><meta charset="utf-8"/><title>${escHtml(labels.glossaryTitle)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/></head>
<body epub:type="backmatter">
${glossaryInnerHtml}
<a class="back-to-toc" href="nav.xhtml">${escHtml(labels.backToToc)}</a>
</body></html>`
    : "";

  // ── Group partFiles by Group → Work → Part ──
  const groupMap = new Map<string, { groupTitle: string; works: Map<string, { workTitle: string; parts: CorpusPartChapterFile[] }> }>();
  for (const pf of partFiles) {
    if (!groupMap.has(pf.group)) {
      groupMap.set(pf.group, { groupTitle: pf.groupTitle, works: new Map() });
    }
    const gEntry = groupMap.get(pf.group)!;
    if (!gEntry.works.has(pf.workId)) {
      gEntry.works.set(pf.workId, { workTitle: pf.workTitle, parts: [] });
    }
    gEntry.works.get(pf.workId)!.parts.push(pf);
  }

  // ── Build hierarchical NCX (Group → Work → Part → Chapter → Subchapter) ──
  let playOrder = 0;
  const nextPlayOrder = () => ++playOrder;
  const ncxGroupPoints: string[] = [];

  for (const [grp, gData] of groupMap) {
    const grpPo = nextPlayOrder();
    const firstGroupHref = gData.works.values().next().value!.parts[0]!.href;
    const ncxWorkPoints: string[] = [];

    for (const [workId, wData] of gData.works) {
      const workPo = nextPlayOrder();
      const firstWorkHref = wData.parts[0]!.href;
      const ncxPartPoints: string[] = [];

      for (const pf of wData.parts) {
        const partPo = nextPlayOrder();
        const chPoints = renderNcxChapterPoints(pf.chapters, pf.href, nextPlayOrder, "          ");
        ncxPartPoints.push(`        <navPoint id="ncx_${pf.fileId}" playOrder="${partPo}">
          <navLabel><text>${escHtml(pf.partTitle)}</text></navLabel>
          <content src="${pf.href}"/>
${chPoints ? chPoints + "\n" : ""}        </navPoint>`);
      }

      ncxWorkPoints.push(`      <navPoint id="ncx_work_${workId}" playOrder="${workPo}">
        <navLabel><text>${escHtml(wData.workTitle)}</text></navLabel>
        <content src="${firstWorkHref}"/>
${ncxPartPoints.join("\n")}
      </navPoint>`);
    }

    ncxGroupPoints.push(`    <navPoint id="ncx_grp_${grp}" playOrder="${grpPo}">
      <navLabel><text>${escHtml(gData.groupTitle)}</text></navLabel>
      <content src="${firstGroupHref}"/>
${ncxWorkPoints.join("\n")}
    </navPoint>`);
  }

  const glossNcxPoint = hasGlossary
    ? `  <navPoint id="ncx_glossary" playOrder="${nextPlayOrder()}">
    <navLabel><text>${escHtml(labels.glossaryTitle)}</text></navLabel>
    <content src="glossary.xhtml"/>
  </navPoint>`
    : "";

  const ncx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head>
  <meta name="dtb:uid" content="${bookUid}"/>
  <meta name="dtb:depth" content="5"/>
  <meta name="dtb:totalPageCount" content="0"/>
  <meta name="dtb:maxPageNumber" content="0"/>
</head>
<docTitle><text>${escHtml(labels.coverTitleFull)}</text></docTitle>
<navMap>
${ncxGroupPoints.join("\n")}
${glossNcxPoint}
</navMap>
</ncx>`;

  // ── Build EPUB 3 nav.xhtml (Short Summary Index + Full 5-Level Analytical Index) ──
  const shortNavLists: string[] = [];
  const fullNavLists: string[] = [];

  for (const [, gData] of groupMap) {
    const firstGroupHref = gData.works.values().next().value!.parts[0]!.href;
    const shortWorkLis: string[] = [];
    const fullWorkLis: string[] = [];

    for (const [, wData] of gData.works) {
      const firstWorkHref = wData.parts[0]!.href;
      const shortPartLinks = wData.parts
        .map((pf) => `<a href="${pf.href}">${escHtml(pf.partTitle)}</a>`)
        .join(" · ");
      shortWorkLis.push(
        `        <li><a class="toc-work-label" href="${firstWorkHref}">${escHtml(wData.workTitle)}</a> — <span>${shortPartLinks}</span></li>`
      );

      const fullPartLis = wData.parts
        .map((pf) => {
          const chTree = renderChaptersTocListHtml(pf.chapters, pf.href);
          return `          <li><a class="toc-part-label" href="${pf.href}">${escHtml(pf.partTitle)}</a>${
            chTree ? "\n" + chTree : ""
          }</li>`;
        })
        .join("\n");

      fullWorkLis.push(
        `        <li><a class="toc-work-label" href="${firstWorkHref}">${escHtml(wData.workTitle)}</a>
          <ol>
${fullPartLis}
          </ol>
        </li>`
      );
    }

    shortNavLists.push(
      `      <li><a class="toc-grp-label" href="${firstGroupHref}">${escHtml(gData.groupTitle)}</a>
        <ol>
${shortWorkLis.join("\n")}
        </ol>
      </li>`
    );

    fullNavLists.push(
      `      <li><a class="toc-grp-label" href="${firstGroupHref}">${escHtml(gData.groupTitle)}</a>
        <ol>
${fullWorkLis.join("\n")}
        </ol>
      </li>`
    );
  }

  const firstBodyHref = partFiles[0]?.href ?? (hasGlossary ? "glossary.xhtml" : "nav.xhtml");
  const navTocFallbackLi =
    fullNavLists.length === 0 && !hasGlossary
      ? `    <li><a href="nav.xhtml">${escHtml(labels.landmarkToc)}</a></li>`
      : "";
  const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${labels.docLang}" xml:lang="${labels.docLang}">
<head>
<meta charset="utf-8"/>
<title>${escHtml(labels.coverTitleFull)} — ${escHtml(labels.landmarkToc)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body epub:type="frontmatter">
<div class="part-header-box">
  <div class="breadcrumb-line">Tipiṭaka Chaṭṭha Saṅgāyana</div>
  <h1>${escHtml(labels.coverTitleFull)}</h1>
  <div class="part-subtitle">Mūla · Aṭṭhakathā · Ṭīkā · Anuṭīkā · Visuddhimagga</div>
</div>
<div class="toc-header">
  <h2>${escHtml(labels.navShortOverviewTitle)}</h2>
  <ol class="toc-short">
${shortNavLists.join("\n")}
${hasGlossary ? `    <li><a class="toc-grp-label" href="glossary.xhtml">${escHtml(labels.glossaryTitle)}</a></li>` : ""}
${navTocFallbackLi}
  </ol>
</div>
<hr/>
<nav epub:type="toc" id="toc">
  <h1>${escHtml(labels.navFullAnalyticalTitle)}</h1>
  <ol>
${fullNavLists.join("\n")}
${hasGlossary ? `    <li><a class="toc-grp-label" href="glossary.xhtml">${escHtml(labels.glossaryTitle)}</a></li>` : ""}
${navTocFallbackLi}
  </ol>
</nav>
<nav epub:type="landmarks" hidden="hidden">
  <ol>
    <li><a epub:type="toc" href="nav.xhtml">${escHtml(labels.landmarkToc)}</a></li>
    <li><a epub:type="bodymatter" href="${firstBodyHref}">${escHtml(labels.landmarkStartCorpus)}</a></li>
${hasGlossary ? `    <li><a epub:type="glossary" href="glossary.xhtml">${escHtml(labels.glossaryTitle)}</a></li>` : ""}
  </ol>
</nav>
</body>
</html>`;

  // ── Build OPF manifest + spine ──
  const fontManifestLines: string[] = [];
  if (fontReg.length > 0) {
    fontManifestLines.push(`  <item id="font-reg" href="fonts/GentiumBookPlus-Regular.ttf" media-type="font/ttf"/>`);
  }
  if (fontIta.length > 0) {
    fontManifestLines.push(`  <item id="font-ita" href="fonts/GentiumBookPlus-Italic.ttf" media-type="font/ttf"/>`);
  }
  const manifestItems = partFiles
    .map((c) => `  <item id="${c.fileId}" href="${c.href}" media-type="application/xhtml+xml"/>`)
    .join("\n");
  const spineItems = partFiles.map((c) => `  <itemref idref="${c.fileId}"/>`).join("\n");

  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="uid" version="3.0">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${escHtml(labels.coverTitleFull)}</dc:title>
  <dc:creator>${escHtml(corpusAuthors(manifest))}</dc:creator>
  <dc:language>${labels.docLang}</dc:language>
  <dc:identifier id="uid">${bookUid}</dc:identifier>
  <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>
</metadata>
<manifest>
${fontManifestLines.join("\n")}
  <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  <item id="css" href="style.css" media-type="text/css"/>
  <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
${hasGlossary ? `  <item id="glossary" href="glossary.xhtml" media-type="application/xhtml+xml"/>` : ""}
${manifestItems}
</manifest>
<spine toc="ncx">
  <itemref idref="nav"/>
${spineItems}
${hasGlossary ? `  <itemref idref="glossary"/>` : ""}
</spine>
</package>`;

  const container = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles>
  <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
</rootfiles>
</container>`;

  const zipEntries: ZipEntry[] = [
    { name: "mimetype", data: enc.encode("application/epub+zip") },
    { name: "META-INF/container.xml", data: enc.encode(container) },
    { name: "OEBPS/content.opf", data: enc.encode(opf) },
    { name: "OEBPS/toc.ncx", data: enc.encode(ncx) },
    { name: "OEBPS/nav.xhtml", data: enc.encode(navXhtml) },
    { name: "OEBPS/style.css", data: enc.encode(buildEpubCss(fontReg.length > 0, fontIta.length > 0)) },
  ];
  if (hasGlossary) {
    zipEntries.push({ name: "OEBPS/glossary.xhtml", data: enc.encode(glossaryXhtml) });
  }
  if (fontReg.length > 0) zipEntries.push({ name: "OEBPS/fonts/GentiumBookPlus-Regular.ttf", data: fontReg });
  if (fontIta.length > 0) zipEntries.push({ name: "OEBPS/fonts/GentiumBookPlus-Italic.ttf", data: fontIta });

  for (const pf of partFiles) {
    zipEntries.push({ name: `OEBPS/${pf.href}`, data: enc.encode(pf.xhtml) });
  }

  onProgress(t("exportFinalizingEpub", settings.uiLang));
  await new Promise((r) => setTimeout(r, 40));

  return buildZip(zipEntries);
}

// ── Fetch & Slice Segments (Position-based, immune to multi-volume ID resets) ─

export function sliceSegmentsByChapterRange(
  all: Segment[],
  chapters: TocEntry[],
  fromChapIdx: number | null,
  toChapIdx: number | null
): Segment[] {
  if (fromChapIdx == null && toChapIdx == null) return all;
  if (chapters.length === 0 || all.length === 0) return all;

  // Locate the exact sequential array index of each TOC chapter in `all`,
  // advancing monotonically so multi-volume ID resets (Yamaka, Paṭṭhāna, Visuddhimagga)
  // and chunk ID overlaps (Buddhism in Daily Life) never mix or omit sections.
  const chapterPositions: number[] = [];
  let cursor = 0;
  for (const ch of chapters) {
    let found = -1;
    for (let i = cursor; i < all.length; i++) {
      const seg = all[i]!;
      if (String(seg.id) === String(ch.id) && seg.rend === ch.rend) {
        found = i;
        break;
      }
    }
    if (found === -1) {
      for (let i = cursor; i < all.length; i++) {
        if (String(all[i]!.id) === String(ch.id)) {
          found = i;
          break;
        }
      }
    }
    chapterPositions.push(found);
    if (found !== -1) cursor = found + 1;
  }

  let effFrom = fromChapIdx;
  let effTo = toChapIdx;
  if (effFrom != null && effTo != null && effFrom > effTo) {
    const tmp = effFrom;
    effFrom = effTo;
    effTo = tmp;
  }

  const startPos =
    effFrom != null && effFrom >= 0 && effFrom < chapterPositions.length && chapterPositions[effFrom]! >= 0
      ? chapterPositions[effFrom]!
      : 0;

  let endPos = all.length;
  if (effTo != null && effTo >= 0 && effTo + 1 < chapterPositions.length) {
    const nextPos = chapterPositions[effTo + 1]!;
    if (nextPos >= startPos) endPos = nextPos;
  }

  return all.slice(startPos, endPos);
}

// ── UI helpers ────────────────────────────────────────────────────────────────

function makeSelect(id: string): HTMLSelectElement {
  const s = document.createElement("select");
  s.id = id;
  s.style.cssText =
    "width:100%;margin:.4em 0 .8em;padding:6px 8px;border-radius:5px;border:1px solid var(--border);background:var(--bg-content);color:var(--text);";
  return s;
}

const LABEL_CSS = "font-size:.85em;color:var(--text-muted);display:block;margin-top:.6em;";

function makeLabel(text: string, forId: string): HTMLLabelElement {
  const l = document.createElement("label");
  l.htmlFor = forId;
  l.style.cssText = LABEL_CSS;
  l.textContent = text;
  return l;
}

function makeButton(text: string, id: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.id = id;
  b.className = "export-btn";
  b.textContent = text;
  b.style.cssText =
    "width:100%;padding:8px;margin:.4em 0;background:var(--accent);color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:.95em;";
  return b;
}

// ── Panel init ────────────────────────────────────────────────────────────────

export function initExportPanel(
  manifest: Manifest,
  container: HTMLElement,
  getCurrentWorkId: () => string | null
): void {
  const allWorks: Array<{ group: string; work: WorkEntry }> = [];
  for (const [group, works] of orderedGroupEntries(manifest)) {
    for (const work of works) allWorks.push({ group, work });
  }

  container.appendChild(makeLabel(t("exportWork", settings.uiLang), "export-work"));
  const workSel = makeSelect("export-work");

  const optAll = document.createElement("option");
  optAll.value = "all_works";
  optAll.textContent = "📚 " + t("exportAllWorks", settings.uiLang);
  workSel.appendChild(optAll);

  const sep = document.createElement("option");
  sep.disabled = true;
  sep.textContent = "────────────────────";
  workSel.appendChild(sep);

  for (const { group, work } of allWorks) {
    const opt = document.createElement("option");
    opt.value = work.id;
    opt.textContent = `${t(`groupTitle_${group}`, settings.uiLang)}: ${work.title}`;
    workSel.appendChild(opt);
  }
  container.appendChild(workSel);

  const partsTitle = document.createElement("div");
  partsTitle.id = "export-parts-title";
  partsTitle.style.cssText = LABEL_CSS;
  partsTitle.textContent = t("exportPart", settings.uiLang);
  container.appendChild(partsTitle);
  const partsDiv = document.createElement("div");
  partsDiv.id = "export-parts";
  partsDiv.setAttribute("role", "group");
  partsDiv.setAttribute("aria-labelledby", partsTitle.id);
  partsDiv.style.cssText = "margin-bottom:.8em;";
  container.appendChild(partsDiv);

  const chapDiv = document.createElement("div");
  chapDiv.id = "export-chapters";
  const chapFromLabel = makeLabel(t("exportChaptersFrom", settings.uiLang), "export-from");
  const chapFromSel = makeSelect("export-from");
  const chapToLabel = makeLabel(t("exportChaptersTo", settings.uiLang), "export-to");
  const chapToSel = makeSelect("export-to");
  chapDiv.appendChild(chapFromLabel);
  chapDiv.appendChild(chapFromSel);
  chapDiv.appendChild(chapToLabel);
  chapDiv.appendChild(chapToSel);
  container.appendChild(chapDiv);

  container.appendChild(makeLabel(t("exportLang", settings.uiLang), "export-lang"));
  const langSel = makeSelect("export-lang");
  const canonicalLangOptions: Array<[LangMode, string]> = [
    ["en", t("exportLangEn", settings.uiLang)],
    ["pali+en", t("exportLangPaliEn", settings.uiLang)],
    ["pali+en+pt", t("exportLangPaliEnPt", settings.uiLang)],
    ["pt", t("exportLangPt", settings.uiLang)],
    ["pali+pt", t("exportLangPaliPt", settings.uiLang)],
    ["es", t("exportLangEs", settings.uiLang)],
    ["pali+es", t("exportLangPaliEs", settings.uiLang)],
    ["pali+en+es", t("exportLangPaliEnEs", settings.uiLang)],
  ];
  const commentaryTrilingualOptions: Array<[LangMode, string]> = [
    ["en", t("exportCommentaryEn", settings.uiLang)],
    ["pali+pt", t("exportCommentaryEnPt", settings.uiLang)],
    ["pali+es", t("exportCommentaryEnEs", settings.uiLang)],
    ["pt", t("exportCommentaryPt", settings.uiLang)],
    ["es", t("exportCommentaryEs", settings.uiLang)],
  ];
  const commentaryBilingualOptions: Array<[LangMode, string]> = [
    ["en", t("exportCommentaryEn", settings.uiLang)],
    ["pali+pt", t("exportCommentaryEnPt", settings.uiLang)],
    ["pt", t("exportCommentaryPt", settings.uiLang)],
  ];

  function refreshLangOptions(entry: { group: string; work: WorkEntry } | null): void {
    const prevVal = langSel.value as LangMode | "";
    const isCommentary = entry?.group === "comentarios";
    const hasEs = Boolean(entry?.work.languages?.includes("es"));
    const opts = isCommentary
      ? hasEs
        ? commentaryTrilingualOptions
        : commentaryBilingualOptions
      : canonicalLangOptions;

    langSel.innerHTML = "";
    for (const [value, label] of opts) {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      langSel.appendChild(opt);
    }

    if (isCommentary) {
      const commMode = settings.commentaryMode;
      const mappedFromReader: LangMode | null =
        commMode === "en"
          ? "en"
          : commMode === "en+es" && hasEs
            ? "pali+es"
            : commMode === "es" && hasEs
              ? "es"
              : commMode === "pt"
                ? "pt"
                : commMode === "en+pt"
                  ? "pali+pt"
                  : null;
      if (prevVal && opts.some(([v]) => v === prevVal)) {
        langSel.value = prevVal;
      } else if (mappedFromReader && opts.some(([v]) => v === mappedFromReader)) {
        langSel.value = mappedFromReader;
      } else {
        langSel.value = "pali+pt";
      }
    } else {
      langSel.value = opts.some(([v]) => v === prevVal) ? prevVal : `pali+${settings.translationLang}`;
    }
  }

  refreshLangOptions(null);
  container.appendChild(langSel);

  const pdfBtn = makeButton(t("exportPdf", settings.uiLang), "export-btn-pdf");
  const epubBtn = makeButton(t("exportEpub", settings.uiLang), "export-btn-epub");
  epubBtn.style.background = "var(--translation-bar)";
  container.appendChild(pdfBtn);
  container.appendChild(epubBtn);

  const statusDiv = document.createElement("div");
  statusDiv.setAttribute("role", "status");
  statusDiv.style.cssText = "font-size:.8em;color:var(--text-muted);margin-top:.5em;min-height:1.2em;";
  container.appendChild(statusDiv);

  function getSelectedWork(): WorkEntry | null {
    const id = workSel.value;
    return allWorks.find((w) => w.work.id === id)?.work ?? null;
  }

  function getSelectedPartKeys(): string[] {
    return Array.from(partsDiv.querySelectorAll<HTMLInputElement>("input[type=checkbox]:checked")).map(
      (cb) => cb.value
    );
  }

  function getChapterToc(work: WorkEntry, partKey: string): TocEntry[] {
    return (work.parts[partKey]?.toc ?? []).filter((e) => e.rend === "chapter");
  }

  function refreshChapterRange(work: WorkEntry, partKeys: string[]): void {
    if (partKeys.length !== 1) {
      chapDiv.style.display = "none";
      return;
    }
    const key = partKeys[0]!;
    const chapters = getChapterToc(work, key);
    if (chapters.length === 0) {
      chapDiv.style.display = "none";
      return;
    }
    chapDiv.style.display = "block";

    function fillSelect(sel: HTMLSelectElement): void {
      sel.innerHTML = "";
      const allOpt = document.createElement("option");
      allOpt.value = "";
      allOpt.textContent = t("exportAllChapters", settings.uiLang);
      sel.appendChild(allOpt);
      for (let i = 0; i < chapters.length; i++) {
        const ch = chapters[i]!;
        const opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = ch.text.slice(0, 60);
        sel.appendChild(opt);
      }
    }
    fillSelect(chapFromSel);
    fillSelect(chapToSel);
    chapToSel.selectedIndex = chapToSel.options.length - 1;
  }

  function refreshParts(work: WorkEntry): void {
    partsDiv.innerHTML = "";
    for (const partKey of orderedPartKeys(work.parts)) {
      const label = document.createElement("label");
      label.style.cssText = "display:flex;align-items:center;gap:6px;margin:.25em 0;min-height:24px;cursor:pointer;";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = partKey;
      cb.checked = true;
      cb.addEventListener("change", () => {
        const keys = getSelectedPartKeys();
        refreshChapterRange(work, keys);
      });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(t(`part_${partKey}`, settings.uiLang) || partKey));
      partsDiv.appendChild(label);
    }
    const allKeys = getSelectedPartKeys();
    refreshChapterRange(work, allKeys);
  }

  workSel.addEventListener("change", () => {
    const isAll = workSel.value === "all_works";
    const selectedEntry = isAll ? null : (allWorks.find((w) => w.work.id === workSel.value) ?? null);
    refreshLangOptions(selectedEntry);
    partsDiv.style.display = isAll ? "none" : "";
    chapDiv.style.display = isAll ? "none" : "";
    pdfBtn.style.display = "";
    if (!isAll && selectedEntry) {
      refreshParts(selectedEntry.work);
    }
  });

  const currentId = getCurrentWorkId();
  if (currentId) {
    const opt = Array.from(workSel.options).find((o) => o.value === currentId);
    if (opt) workSel.value = currentId;
  }
  workSel.dispatchEvent(new Event("change"));

  async function runExport(format: "pdf" | "epub"): Promise<void> {
    const langMode = (langSel.value || langSel.options[0]?.value || "pali+pt") as LangMode;

    // ── Full Corpus Export (EPUB or PDF) ──
    if (workSel.value === "all_works") {
      statusDiv.textContent = t("exportBuilding", settings.uiLang);
      pdfBtn.disabled = true;
      epubBtn.disabled = true;
      const fullBaseName = t("exportFullFilename", getDocLangCode(langMode));
      try {
        if (format === "epub") {
          const bytes = await buildFullCorpusEpub(manifest, langMode, (msg) => {
            statusDiv.textContent = msg;
          });
          downloadBlob(bytes, `${fullBaseName}.epub`, "application/epub+zip");
        } else {
          const html = await buildFullCorpusPrintHtml(manifest, langMode, (msg) => {
            statusDiv.textContent = msg;
          });
          openPrintWindow(html, fullBaseName);
        }
        statusDiv.textContent = "";
      } catch (err) {
        log.error("full corpus export failed", err);
        statusDiv.textContent = failureMessage(err);
      } finally {
        pdfBtn.disabled = false;
        epubBtn.disabled = false;
      }
      return;
    }

    // ── Single Work Export ──
    const work = getSelectedWork();
    if (!work) return;
    const partKeys = getSelectedPartKeys();
    if (partKeys.length === 0) {
      statusDiv.textContent = t("exportSelectPart", settings.uiLang);
      return;
    }

    let fromChapIdx: number | null = null;
    let toChapIdx: number | null = null;
    if (partKeys.length === 1 && chapDiv.style.display !== "none") {
      const fromVal = chapFromSel.value;
      const toVal = chapToSel.value;
      if (fromVal !== "") fromChapIdx = Number(fromVal);
      if (toVal !== "") toChapIdx = Number(toVal);
    }

    statusDiv.textContent = t("exportBuilding", settings.uiLang);
    pdfBtn.disabled = true;
    epubBtn.disabled = true;

    try {
      const docLang = getDocLangCode(langMode);
      let allSegs: Segment[] = [];
      let partLabel = "";
      const partSegsList: Array<{ partKey: string; partTitle: string; segs: Segment[] }> = [];

      for (const partKey of partKeys) {
        const part = work.parts[partKey];
        if (!part) continue;
        const pTitle = getPartDisplayTitle(partKey, part.label, docLang);
        partLabel += (partLabel ? " + " : "") + pTitle;
        const partChapters = getChapterToc(work, partKey);
        // The chapter range is only offered, and so only set, when a single part is selected.
        const segs = sliceSegmentsByChapterRange(
          await loadPartSegments(work.id, part.files, `${work.title} — ${pTitle}`),
          partChapters,
          fromChapIdx,
          toChapIdx
        );
        allSegs = allSegs.concat(segs);
        partSegsList.push({ partKey, partTitle: pTitle, segs });
      }

      const title =
        partKeys.length === 1
          ? `${work.title} — ${partLabel}`
          : work.title;

      const workGroup = allWorks.find((w) => w.work.id === work.id)!.group;
      const isCommentaryWork = workGroup === "comentarios";

      const glossary = await loadGlossary();
      const usedTerms = collectUsedTerms(allSegs, glossary, isCommentaryWork);
      const termsMap = new Map<string, string>();
      usedTerms.forEach((entry, idx) => {
        const headword = entry.h.split(" / ")[0]!.split(" ")[0]!.toLowerCase().normalize("NFC");
        if (!termsMap.has(headword)) termsMap.set(headword, String(idx));
      });
      const glossaryHtml = buildGlossaryHtml(usedTerms, langMode, termsMap);

      const linkTarget = format === "pdf" ? "" : glossaryHtml ? "glossary.xhtml" : "";
      const partSections: PartExportSection[] = partSegsList.map((item) => {
        const fileId = `part_${item.partKey}`;
        const { bodyHtml, chapters } = buildSectionBodyAndToc(
          item.segs,
          langMode,
          termsMap,
          fileId,
          linkTarget,
          isCommentaryWork
        );
        return {
          partKey: item.partKey,
          partTitle: item.partTitle,
          fileId,
          href: `${fileId}.xhtml`,
          chapters,
          bodyHtml,
        };
      });

      if (format === "pdf") {
        statusDiv.textContent = t("exportEmbeddingFont", settings.uiLang);
        const embeddedFonts = await loadEmbeddedPrintFonts();
        statusDiv.textContent = t("exportPreparingPdf", settings.uiLang);
        const html = buildPrintHtml(
          allSegs,
          title,
          langMode,
          glossaryHtml,
          termsMap,
          work.author,
          workGroup,
          partSections,
          embeddedFonts
        );
        openPrintWindow(html, title);
      } else {
        statusDiv.textContent = t("exportEmbeddingFont", settings.uiLang);
        let fontReg = new Uint8Array();
        let fontIta = new Uint8Array();
        try {
          const regRes = await fetch("fonts/GentiumBookPlus-Regular.ttf");
          if (regRes.ok) fontReg = new Uint8Array(await regRes.arrayBuffer());
          const itaRes = await fetch("fonts/GentiumBookPlus-Italic.ttf");
          if (itaRes.ok) fontIta = new Uint8Array(await itaRes.arrayBuffer());
        } catch (e) {
          console.warn("Fonts not found", e);
        }
        statusDiv.textContent = t("exportGeneratingEpub", settings.uiLang);
        const bytes = buildEpub(
          allSegs,
          title,
          langMode,
          glossaryHtml,
          termsMap,
          fontReg,
          fontIta,
          work.author,
          workGroup,
          partSections
        );
        const slug = work.id.replace(/[^a-z0-9]/gi, "-");
        downloadBlob(bytes, `${slug}.epub`, "application/epub+zip");
      }
      statusDiv.textContent = "";
    } catch (err) {
      log.error("export failed", err);
      statusDiv.textContent = failureMessage(err);
    } finally {
      pdfBtn.disabled = false;
      epubBtn.disabled = false;
    }
  }

  pdfBtn.addEventListener("click", () => void runExport("pdf"));
  epubBtn.addEventListener("click", () => void runExport("epub"));
}
