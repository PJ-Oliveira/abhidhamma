import { settings } from "./state.js";
import { createLogger } from "./logger.js";
import { t } from "./i18n.js";
import type { Segment, TranslationLang } from "./types.js";

const log = createLogger("reader");

const chunkCache = new Map<string, Segment[]>();

export async function loadChunk(workId: string, partKey: string, fileName: string): Promise<Segment[]> {
  const cacheKey = `${workId}/${partKey}/${fileName}`;
  const cached = chunkCache.get(cacheKey);
  if (cached) return cached;

  const res = await fetch(`data/works/${workId}/${fileName}`);
  if (!res.ok) {
    log.error(`falha ao carregar fragmento ${cacheKey}`, res.status);
    throw new Error(`Falha ao carregar ${cacheKey}`);
  }
  const data = (await res.json()) as Segment[];
  chunkCache.set(cacheKey, data);
  return data;
}

export interface RenderSegmentsOptions {
  onNoteHover?: (evt: MouseEvent | null, text?: string) => void;
  onBookmarkToggle?: (seg: Segment) => boolean;
  isBookmarked?: (segId: number) => boolean;
  effectiveLang?: TranslationLang;
  isCommentary?: boolean;
  showPaliOverride?: boolean;
  showTranslationOverride?: boolean;
}

const PALI_WORD_RE = /[A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶçÇéáíóúüãõâêôÁÉÍÓÚÜÃÕÂÊÔ]+(?:[’'][A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶçÇéáíóúüãõâêôÁÉÍÓÚÜÃÕÂÊÔ]+)*/g;

function wrapPaliWords(root: HTMLElement): void {
  const textNodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    const parent = current.parentElement;
    if (!parent || !parent.closest(".var-note")) {
      textNodes.push(current as Text);
    }
    current = walker.nextNode();
  }

  for (const textNode of textNodes) {
    const text = textNode.nodeValue;
    if (!text) continue;
    PALI_WORD_RE.lastIndex = 0;
    if (!PALI_WORD_RE.test(text)) continue;

    PALI_WORD_RE.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    while ((match = PALI_WORD_RE.exec(text)) !== null) {
      if (match.index > lastIdx) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
      }
      const word = match[0];
      const span = document.createElement("span");
      span.className = "pali-word";
      span.dataset.word = word;
      span.textContent = word;
      frag.appendChild(span);
      lastIdx = match.index + word.length;
    }
    if (lastIdx < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
    textNode.parentNode?.replaceChild(frag, textNode);
  }
}

export function renderSegments(segments: Segment[], container: HTMLElement, options: RenderSegmentsOptions = {}): void {
  const { onNoteHover, onBookmarkToggle, isBookmarked, isCommentary } = options;
  container.innerHTML = "";
  const lang = options.effectiveLang ?? settings.translationLang;
  const showPali = options.showPaliOverride ?? settings.showPali;
  const showTransl = options.showTranslationOverride ?? settings.showTranslation;

  for (const seg of segments) {
    const div = document.createElement("div");
    div.className = "seg";
    div.dataset.rend = seg.rend;
    div.dataset.segId = String(seg.id);
    div.dataset.pali = seg.pali || "";
    if (isCommentary) div.dataset.commentary = "true";
    if (!showTransl || (isCommentary && lang === "en" && showPali)) div.classList.add("no-translation");
    if (!showPali) div.classList.add("no-pali");

    const paliLine = document.createElement("div");
    paliLine.className = "pali-line";
    if (seg.paranum) {
      const badge = document.createElement("span");
      badge.className = "paranum-badge";
      badge.textContent = seg.paranum;
      paliLine.appendChild(badge);
    }
    const paliText = document.createElement("span");
    paliText.innerHTML = seg.pali || "";
    if (!isCommentary) wrapPaliWords(paliText);
    paliLine.appendChild(paliText);

    const bookmarkBtn = document.createElement("button");
    bookmarkBtn.className = "bookmark-toggle";
    bookmarkBtn.type = "button";
    bookmarkBtn.title = t("bookmarkParagraph", settings.uiLang);
    bookmarkBtn.setAttribute("aria-label", bookmarkBtn.title);
    bookmarkBtn.style.cssText =
      "border:none;background:none;cursor:pointer;color:var(--text-muted);float:right;font-size:.85em;min-width:28px;min-height:24px;";
    const showBookmarked = (active: boolean): void => {
      bookmarkBtn.textContent = active ? "★" : "☆";
      bookmarkBtn.setAttribute("aria-pressed", String(active));
    };
    showBookmarked(isBookmarked?.(seg.id) ?? false);
    bookmarkBtn.addEventListener("click", () => {
      if (!onBookmarkToggle) return;
      showBookmarked(onBookmarkToggle(seg));
    });
    if (showPali) paliLine.appendChild(bookmarkBtn);

    div.appendChild(paliLine);

    const translationLine = document.createElement("div");
    translationLine.className = "translation-line";
    let translText = "";
    if (isCommentary) {
      if (lang === "en") {
        translText = !showPali && showTransl ? (seg.en || seg.pali || "") : "";
      } else if (lang === "es") {
        translText = seg.es || seg.pt || "";
      } else {
        translText = seg.pt || "";
      }
    } else {
      translText = (seg as unknown as Record<string, string>)[lang] || "";
    }
    translationLine.innerHTML = translText;
    if (!showPali) translationLine.appendChild(bookmarkBtn);
    div.appendChild(translationLine);

    // When Pāli is hidden the bookmark button lives in this line, so keep it visible even without a translation.
    if (!translText && showPali) translationLine.style.display = "none";

    container.appendChild(div);

    div.querySelectorAll<HTMLElement>(".var-note").forEach((sup) => {
      sup.addEventListener("mouseenter", (evt) => {
        const idx = Number(sup.dataset.note);
        const own = lang === "es" ? seg.notes_es : lang === "en" ? seg.notes_en : undefined;
        const notes = own ?? seg.notes ?? [];
        const noteText = notes[idx];
        if (noteText) onNoteHover?.(evt as MouseEvent, noteText);
      });
      sup.addEventListener("mouseleave", () => onNoteHover?.(null));
    });
  }
}
