import { PARAMATTHA_TILE_MAP } from "./synthesis-catalog.js?v=4d1af7c1";
import { glossOf, groupNodeOf, nodePath, tokenizeLine, } from "./skeleton-engine.js?v=4d1af7c1";
const COPY = {
    pt: {
        read: "Ler e entender",
        readTitle: (c) => `Ler e entender · ${c}`,
        readHelp: "Leia cada verso com calma. Toque numa palavra para ver o significado e veja onde o verso se encaixa no esqueleto do capítulo.",
        back: "Voltar ao mapa",
        interlinear: "Significado palavra a palavra",
        translations: "Mostrar todas as traduções",
        showTr: "Mostrar tradução",
        tree: "Esqueleto do capítulo",
        treeHelp: "Cada verso está pendurado no seu galho. Verde = já passou no exercício 1 (Compreender). Toque num número para ir ao verso.",
        noTree: "O esqueleto deste capítulo ainda não foi montado. As palavras já têm significado.",
        where: "Onde fica",
        cue: "Pista de estrutura",
        named: "nomeados neste verso",
        sameBranch: "No mesmo galho",
        verse: "Verso",
        term: "termo mantido em Pāli",
        noGloss: "sem significado aqui: veja no dicionário",
        understood: "compreendido",
        afterTitle: "Estrutura e palavra a palavra",
        loadingAids: "Carregando significados e esqueleto…",
    },
    en: {
        read: "Read & understand",
        readTitle: (c) => `Read & understand · ${c}`,
        readHelp: "Read each verse slowly. Tap a word for its meaning, and see where the verse fits in the chapter's skeleton.",
        back: "Back to the map",
        interlinear: "Word-by-word meaning",
        translations: "Show all translations",
        showTr: "Show translation",
        tree: "Chapter skeleton",
        treeHelp: "Each verse hangs on its branch. Green = passed exercise 1 (Understand). Tap a number to go to the verse.",
        noTree: "This chapter's skeleton is not built yet. The words already have meanings.",
        where: "Where it sits",
        cue: "Structure cue",
        named: "named in this verse",
        sameBranch: "On the same branch",
        verse: "Verse",
        term: "term kept in Pāli",
        noGloss: "no meaning here: look it up in the dictionary",
        understood: "understood",
        afterTitle: "Structure and word by word",
        loadingAids: "Loading meanings and skeleton…",
    },
    es: {
        read: "Leer y entender",
        readTitle: (c) => `Leer y entender · ${c}`,
        readHelp: "Lee cada verso con calma. Toca una palabra para ver su significado y mira dónde encaja el verso en el esqueleto del capítulo.",
        back: "Volver al mapa",
        interlinear: "Significado palabra por palabra",
        translations: "Mostrar todas las traducciones",
        showTr: "Mostrar traducción",
        tree: "Esqueleto del capítulo",
        treeHelp: "Cada verso cuelga de su rama. Verde = ya pasó el ejercicio 1 (Comprender). Toca un número para ir al verso.",
        noTree: "El esqueleto de este capítulo aún no está montado. Las palabras ya tienen significado.",
        where: "Dónde está",
        cue: "Pista de estructura",
        named: "nombrados en este verso",
        sameBranch: "En la misma rama",
        verse: "Verso",
        term: "término mantenido en Pāli",
        noGloss: "sin significado aquí: búscalo en el diccionario",
        understood: "comprendido",
        afterTitle: "Estructura y palabra por palabra",
        loadingAids: "Cargando significados y esqueleto…",
    },
};
export function readingCopy(lang) {
    return COPY[lang];
}
function esc(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
export function interlinearHtml(verse, words, lang) {
    const c = COPY[lang];
    return verse.lines
        .map((line) => {
        const items = [];
        let lead = "";
        for (const tok of tokenizeLine(line)) {
            if (tok.word) {
                items.push({ word: tok.text, before: lead, after: "" });
                lead = "";
                continue;
            }
            const mark = tok.text.replace(/\s+/g, "");
            if (!mark)
                continue;
            const last = items[items.length - 1];
            if (last && !/^\s/.test(tok.text))
                last.after += mark;
            else
                lead += mark;
        }
        if (lead && items.length > 0)
            items[items.length - 1].after += lead;
        const parts = items
            .map(({ word, before, after }) => {
            const g = words ? glossOf(words, word) : null;
            const cls = g ? (g.flag === "t" ? " is-term" : "") : " is-none";
            const title = g ? (g.flag === "t" ? c.term : "") : c.noGloss;
            const gloss = g ? esc(g.text[lang]) : "·";
            return `<button type="button" class="av-rd-w${cls}" data-rd-word="${esc(word)}"${title ? ` title="${esc(title)}"` : ""}><span class="av-rd-pali" lang="pi">${esc(before)}${esc(word)}<span class="av-rd-punct">${esc(after)}</span></span><small class="av-rd-gloss">${gloss}</small></button>`;
        })
            .join("");
        return `<span class="av-rd-line">${parts}</span>`;
    })
        .join("");
}
export function structureHtml(verse, sk, lang, linkSiblings) {
    const c = COPY[lang];
    const sv = sk?.verses.get(verse.n);
    if (!sk || !sv)
        return "";
    const path = nodePath(sk, sv.node)
        .map((n, i, all) => (i === all.length - 1 ? `<strong>${esc(n.pali)}</strong>` : esc(n.pali)))
        .join(" › ");
    const node = sk.nodes.get(sv.node);
    const group = groupNodeOf(sk, sv.node);
    const named = new Set(sv.tiles);
    const tiles = group
        ? group.tiles
            .map((id) => {
            const t = PARAMATTHA_TILE_MAP.get(id);
            if (!t)
                return "";
            return `<li class="av-rd-tile${named.has(id) ? " is-named" : ""}"><span lang="pi">${esc(t.paliName)}</span><small>${esc(t.gloss[lang])}</small></li>`;
        })
            .join("")
        : "";
    const siblings = (sk.versesByNode.get(sv.node) ?? []).filter((n) => n !== verse.n);
    const sibHtml = siblings.length
        ? `<p class="av-rd-siblings">${esc(c.sameBranch)}: ${siblings
            .map((n) => (linkSiblings ? `<button type="button" class="av-rd-chip" data-rd-goto="${n}">${n}</button>` : `<span class="av-rd-chip">${n}</span>`))
            .join(" ")}</p>`
        : "";
    return `
    <div class="av-rd-structure" data-rd-structure="${verse.n}">
      <p class="av-rd-path"><span>${esc(c.where)}:</span> ${path} <em>— ${esc(node.label[lang])}</em></p>
      ${sv.cue ? `<p class="av-rd-cue"><span>${esc(c.cue)}:</span> <strong lang="pi">${esc(sv.cue)}</strong></p>` : ""}
      ${tiles ? `<div class="av-rd-group"><p>${esc(group.pali)}${named.size ? ` · <span class="av-rd-named-key">${esc(c.named)}: ${named.size}</span>` : ""}</p><ul class="av-rd-tiles">${tiles}</ul></div>` : ""}
      ${sibHtml}
    </div>`;
}
export function verseCardHtml(verse, aids, lang, understood, showTr) {
    const c = COPY[lang];
    return `
    <article class="av-rd-card${understood ? " is-understood" : ""}" data-rd-verse="${verse.n}" id="av-rd-v${verse.n}" tabindex="-1">
      <header class="av-rd-card-head"><span class="av-badge">${esc(c.verse)} ${verse.n}</span>${understood ? `<span class="av-rd-ok">✓ ${esc(c.understood)}</span>` : ""}</header>
      <div class="av-rd-verse">${interlinearHtml(verse, aids.words, lang)}</div>
      <button type="button" class="av-btn av-btn-ghost av-rd-trbtn" data-rd-tr="${verse.n}" aria-expanded="${showTr}">${esc(c.showTr)}</button>
      <p class="av-rd-tr" data-rd-trtext="${verse.n}"${showTr ? "" : " hidden"}>${esc(verse.tr[lang])}</p>
      ${structureHtml(verse, aids.skeleton, lang, true)}
    </article>`;
}
export function chapterTreeHtml(sk, chapter, lang, isUnderstood) {
    const c = COPY[lang];
    const root = sk?.roots.get(chapter);
    if (!sk || !root)
        return `<p class="av-vq-msg">${esc(c.noTree)}</p>`;
    const branch = (id) => {
        const node = sk.nodes.get(id);
        const verses = (sk.versesByNode.get(id) ?? [])
            .map((n) => `<button type="button" class="av-rd-chip${isUnderstood(n) ? " is-ok" : ""}" data-rd-goto="${n}">${n}</button>`)
            .join("");
        const kids = (sk.children.get(id) ?? []).map(branch).join("");
        return `<li><span class="av-rd-node"><strong lang="pi">${esc(node.pali)}</strong> <em>${esc(node.label[lang])}</em></span>${verses ? `<span class="av-rd-chips">${verses}</span>` : ""}${kids ? `<ul>${kids}</ul>` : ""}</li>`;
    };
    return `<section class="av-rd-treebox"><h3>${esc(c.tree)}</h3><p class="av-vq-help">${esc(c.treeHelp)}</p><ul class="av-rd-tree">${branch(root)}</ul></section>`;
}
const INTERLINEAR_KEY = "av.read.interlinear";
export function loadInterlinearPref() {
    try {
        return localStorage.getItem(INTERLINEAR_KEY) !== "0";
    }
    catch {
        return true;
    }
}
function saveInterlinearPref(on) {
    try {
        localStorage.setItem(INTERLINEAR_KEY, on ? "1" : "0");
    }
    catch {
    }
}
export function wireReading(root) {
    root.querySelectorAll("[data-rd-word]").forEach((btn) => {
        btn.addEventListener("click", () => btn.classList.toggle("is-open"));
    });
    root.querySelectorAll("[data-rd-interlinear]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const on = btn.getAttribute("aria-pressed") !== "true";
            btn.setAttribute("aria-pressed", String(on));
            root.classList.toggle("is-interlinear", on);
            saveInterlinearPref(on);
        });
    });
    root.querySelectorAll("[data-rd-tr]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const text = root.querySelector(`[data-rd-trtext="${btn.dataset.rdTr}"]`);
            if (!text)
                return;
            text.hidden = !text.hidden;
            btn.setAttribute("aria-expanded", String(!text.hidden));
        });
    });
    root.querySelectorAll("[data-rd-alltr]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const on = btn.getAttribute("aria-pressed") !== "true";
            btn.setAttribute("aria-pressed", String(on));
            root.querySelectorAll("[data-rd-trtext]").forEach((p) => (p.hidden = !on));
            root.querySelectorAll("[data-rd-tr]").forEach((b) => b.setAttribute("aria-expanded", String(on)));
        });
    });
    root.querySelectorAll("[data-rd-goto]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const card = root.querySelector(`[data-rd-verse="${btn.dataset.rdGoto}"]`);
            if (!card)
                return;
            card.scrollIntoView?.({ behavior: "smooth", block: "start" });
            card.focus({ preventScroll: true });
            card.classList.add("is-flash");
            setTimeout(() => card.classList.remove("is-flash"), 1400);
        });
    });
}
//# sourceMappingURL=reading-view.js.map