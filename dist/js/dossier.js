import { t } from "./i18n.js?v=6429eadb";
export const DOSSIERS = [
    {
        id: "sukkhavipassaka",
        title: "Sukkhavipassaka & Paññāvimutta",
        path: "data/dossiers/sukkhavipassaka.html",
        descKey: "dossierSukkhavipassakaDesc",
    },
];
const htmlCache = new Map();
export function findDossier(id) {
    return DOSSIERS.find((d) => d.id === id) ?? null;
}
export function clearDossierCache() {
    htmlCache.clear();
}
const LANG_BLOCK_FALLBACK = "en";
export function localizeDossierLangBlocks(root, uiLang) {
    const groups = new Map();
    root.querySelectorAll("[data-dossier-lang]").forEach((node) => {
        const parent = node.parentElement ?? root;
        const name = node.dataset.dossierLangGroup ?? "";
        const byName = groups.get(parent) ?? new Map();
        const group = byName.get(name) ?? [];
        group.push(node);
        byName.set(name, group);
        groups.set(parent, byName);
    });
    groups.forEach((byName) => {
        byName.forEach((group) => {
            const match = group.find((node) => node.dataset.dossierLang === uiLang) ??
                group.find((node) => node.dataset.dossierLang === LANG_BLOCK_FALLBACK);
            group.forEach((node) => {
                node.hidden = node !== match;
            });
        });
    });
}
export function localizeDossierChrome(root, uiLang) {
    localizeDossierLangBlocks(root, uiLang);
    root.querySelectorAll("[data-dossier-i18n]").forEach((node) => {
        const key = node.dataset.dossierI18n;
        if (key)
            node.textContent = t(key, uiLang);
    });
    root.querySelectorAll("[data-dossier-i18n-html]").forEach((node) => {
        const key = node.dataset.dossierI18nHtml;
        if (key)
            node.innerHTML = t(key, uiLang);
    });
    root.querySelectorAll("[data-dossier-i18n-aria-label]").forEach((node) => {
        const key = node.dataset.dossierI18nAriaLabel;
        if (key)
            node.setAttribute("aria-label", t(key, uiLang));
    });
    root.querySelectorAll("[data-dossier-i18n-title]").forEach((node) => {
        const key = node.dataset.dossierI18nTitle;
        if (key)
            node.title = t(key, uiLang);
    });
    const table = root.querySelector(".dossier-table");
    if (table) {
        table.style.setProperty("--label-pali", JSON.stringify(t("dossierTablePali", uiLang)));
        table.style.setProperty("--label-eng", JSON.stringify(t("dossierTableEnglish", uiLang)));
    }
}
function wireToolbarRovingTabindex(toolbar) {
    if ("focusGroup" in HTMLElement.prototype)
        return;
    const items = Array.from(toolbar.querySelectorAll("button"));
    if (items.length === 0)
        return;
    items.forEach((btn, idx) => {
        btn.tabIndex = idx === 0 ? 0 : -1;
    });
    toolbar.addEventListener("focusin", (ev) => {
        const target = ev.target;
        if (!target || !items.includes(target))
            return;
        items.forEach((btn) => {
            btn.tabIndex = btn === target ? 0 : -1;
        });
    });
    toolbar.addEventListener("keydown", (ev) => {
        const current = document.activeElement;
        const idx = current ? items.indexOf(current) : -1;
        if (idx < 0)
            return;
        const vertical = toolbar.getAttribute("aria-orientation") === "vertical";
        const rtl = getComputedStyle(toolbar).direction === "rtl";
        let nextIdx = null;
        if (ev.key === "Home") {
            nextIdx = 0;
        }
        else if (ev.key === "End") {
            nextIdx = items.length - 1;
        }
        else if (!vertical && ev.key === "ArrowRight") {
            nextIdx = (idx + (rtl ? -1 : 1) + items.length) % items.length;
        }
        else if (!vertical && ev.key === "ArrowLeft") {
            nextIdx = (idx + (rtl ? 1 : -1) + items.length) % items.length;
        }
        else if (vertical && ev.key === "ArrowDown") {
            nextIdx = (idx + 1) % items.length;
        }
        else if (vertical && ev.key === "ArrowUp") {
            nextIdx = (idx - 1 + items.length) % items.length;
        }
        if (nextIdx !== null) {
            ev.preventDefault();
            items[nextIdx].focus();
        }
    });
}
export async function loadAndRenderDossier(dossierId, container, uiLang, initialPassageNum, isStale) {
    const entry = findDossier(dossierId);
    if (!entry)
        return null;
    let html = htmlCache.get(entry.id);
    if (!html) {
        const res = await fetch(entry.path);
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} loading dossier ${entry.id}`);
        }
        html = await res.text();
        htmlCache.set(entry.id, html);
    }
    if (isStale?.())
        return null;
    container.innerHTML = html;
    const root = container.querySelector(".dossier-root") ?? container;
    let currentLang = uiLang;
    localizeDossierChrome(root, currentLang);
    const statusEl = root.querySelector("#dossier-status");
    const filterButtons = Array.from(root.querySelectorAll(".dossier-filter-btn"));
    const sections = Array.from(root.querySelectorAll(".dossier-stratum-section[data-stratum]"));
    const toolbar = root.querySelector(".dossier-toolbar");
    const announce = (msg) => {
        if (statusEl) {
            statusEl.textContent = msg;
        }
    };
    const applyFilter = (target, shouldAnnounce = true) => {
        let activeLabel = "";
        filterButtons.forEach((btn) => {
            const isMatch = btn.dataset.filter === target;
            btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
            if (isMatch)
                activeLabel = (btn.textContent || "").trim();
        });
        sections.forEach((sec) => {
            const visible = target === "all" || sec.dataset.stratum === target;
            sec.hidden = !visible;
        });
        if (shouldAnnounce && activeLabel) {
            announce(activeLabel);
        }
    };
    filterButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            applyFilter(btn.dataset.filter || "all", true);
        });
    });
    const DEFAULT_SIZE = 18;
    const MIN_SIZE = 15;
    const MAX_SIZE = 24;
    let currentSize = DEFAULT_SIZE;
    const setDossierFontSize = (size) => {
        currentSize = Math.max(MIN_SIZE, Math.min(MAX_SIZE, size));
        root.style.setProperty("--dossier-font-size", `${currentSize}px`);
        announce(`${t("dossierTextSizeLabel", currentLang)} ${currentSize}px`);
    };
    root.querySelector("#dossier-font-dec")?.addEventListener("click", () => {
        if (currentSize > MIN_SIZE)
            setDossierFontSize(currentSize - 1);
    });
    root.querySelector("#dossier-font-reset")?.addEventListener("click", () => {
        setDossierFontSize(DEFAULT_SIZE);
    });
    root.querySelector("#dossier-font-inc")?.addEventListener("click", () => {
        if (currentSize < MAX_SIZE)
            setDossierFontSize(currentSize + 1);
    });
    if (toolbar) {
        wireToolbarRovingTabindex(toolbar);
    }
    const passages = Array.from(root.querySelectorAll(".dossier-passage-card[data-passage-num]")).map((card) => {
        const num = parseInt(card.dataset.passageNum || "0", 10);
        const title = (card.querySelector("h3")?.textContent || "").trim();
        const stratum = card.dataset.category || "sutta";
        const elementId = card.id || `dossier-passage-${num}`;
        return { num, title, stratum, elementId };
    });
    const scrollToPassage = (num) => {
        const card = root.querySelector(`.dossier-passage-card[data-passage-num="${num}"]`);
        if (!card)
            return;
        const parentSection = card.closest(".dossier-stratum-section");
        if (parentSection && parentSection.hidden) {
            applyFilter("all", false);
        }
        card.scrollIntoView?.({ behavior: "smooth", block: "start" });
        card.classList.add("seg-flash");
        setTimeout(() => card.classList.remove("seg-flash"), 1600);
    };
    if (initialPassageNum != null && !Number.isNaN(initialPassageNum)) {
        scrollToPassage(initialPassageNum);
    }
    else {
        container.scrollTop = 0;
    }
    return {
        id: entry.id,
        passages,
        localize: (lang) => {
            currentLang = lang;
            localizeDossierChrome(root, lang);
        },
        scrollToPassage,
    };
}
//# sourceMappingURL=dossier.js.map