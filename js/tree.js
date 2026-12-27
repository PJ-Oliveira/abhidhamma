import { t } from "./i18n.js?v=f22494e1";
import { settings } from "./state.js?v=f22494e1";
import { DOSSIERS } from "./dossier.js?v=f22494e1";
import { makeActivatable } from "./a11y.js?v=f22494e1";
const GROUP_ORDER = ["abhidhamma", "outros", "visuddhimagga", "comentarios"];
export function renderTree(manifest, container, onSelect, onSelectDossier) {
    container.innerHTML = "";
    const root = document.createElement("ul");
    for (const group of GROUP_ORDER) {
        const works = manifest.groups[group];
        if (!works || !works.length)
            continue;
        const groupLi = document.createElement("li");
        const groupTitle = document.createElement("div");
        groupTitle.className = "group-title";
        groupTitle.textContent = t(`groupTitle_${group}`, settings.uiLang);
        groupLi.appendChild(groupTitle);
        const workUl = document.createElement("ul");
        if (group === "comentarios") {
            for (const li of buildCommentaryNodes(works, onSelect))
                workUl.appendChild(li);
        }
        else {
            for (const work of works) {
                workUl.appendChild(buildWorkNode(work, onSelect));
            }
        }
        groupLi.appendChild(workUl);
        root.appendChild(groupLi);
    }
    if (onSelectDossier && DOSSIERS.length > 0) {
        const dossierGroupLi = document.createElement("li");
        const dossierGroupTitle = document.createElement("div");
        dossierGroupTitle.className = "group-title";
        dossierGroupTitle.textContent = t("groupTitle_dossiers", settings.uiLang);
        dossierGroupLi.appendChild(dossierGroupTitle);
        const dossierUl = document.createElement("ul");
        for (const dossier of DOSSIERS) {
            const li = document.createElement("li");
            const leaf = document.createElement("div");
            leaf.className = "node-label leaf dossier-leaf";
            makeActivatable(leaf);
            leaf.dataset.dossierId = dossier.id;
            leaf.textContent = dossier.title;
            leaf.addEventListener("click", () => onSelectDossier(dossier.id));
            li.appendChild(leaf);
            dossierUl.appendChild(li);
        }
        dossierGroupLi.appendChild(dossierUl);
        root.appendChild(dossierGroupLi);
    }
    container.appendChild(root);
}
const EMPHASIS_ORDER = ["vipassana", "abhidhamma"];
function buildCommentaryNodes(works, onSelect) {
    const authors = [];
    for (const w of works) {
        if (w.author && !authors.includes(w.author))
            authors.push(w.author);
    }
    const nodes = [];
    for (const author of authors) {
        const authorWorks = works.filter((w) => w.author === author);
        const children = [];
        for (const emphasis of EMPHASIS_ORDER) {
            const subset = authorWorks.filter((w) => w.emphasis === emphasis);
            if (!subset.length)
                continue;
            children.push(buildCollapsibleNode(t(`emphasis_${emphasis}`, settings.uiLang), subset.map((w) => buildWorkNode(w, onSelect))));
        }
        for (const w of authorWorks) {
            if (!w.emphasis)
                children.push(buildWorkNode(w, onSelect));
        }
        nodes.push(buildCollapsibleNode(author, children));
    }
    for (const w of works) {
        if (!w.author)
            nodes.push(buildWorkNode(w, onSelect));
    }
    return nodes;
}
function setOpen(label, list, open) {
    list.style.display = open ? "block" : "none";
    label.setAttribute("aria-expanded", String(open));
    label.querySelector(".caret").classList.toggle("open", open);
}
function buildCollapsibleNode(title, children) {
    const li = document.createElement("li");
    const label = document.createElement("div");
    label.className = "node-label";
    makeActivatable(label);
    const caret = document.createElement("span");
    caret.className = "caret";
    caret.textContent = "▸";
    label.appendChild(caret);
    const text = document.createElement("span");
    text.textContent = title;
    label.appendChild(text);
    const childUl = document.createElement("ul");
    setOpen(label, childUl, false);
    for (const child of children)
        childUl.appendChild(child);
    label.addEventListener("click", () => {
        setOpen(label, childUl, childUl.style.display === "none");
    });
    li.appendChild(label);
    li.appendChild(childUl);
    return li;
}
function buildWorkNode(work, onSelect) {
    const li = document.createElement("li");
    const label = document.createElement("div");
    label.className = "node-label";
    makeActivatable(label);
    const caret = document.createElement("span");
    caret.className = "caret";
    caret.textContent = "▸";
    label.appendChild(caret);
    const text = document.createElement("span");
    text.textContent = work.title;
    label.appendChild(text);
    const partsUl = document.createElement("ul");
    setOpen(label, partsUl, false);
    const partKeys = Object.keys(work.parts);
    for (const partKey of partKeys) {
        const part = work.parts[partKey];
        if (!part)
            continue;
        const partLi = document.createElement("li");
        const partLabel = document.createElement("div");
        partLabel.className = "node-label leaf";
        makeActivatable(partLabel);
        partLabel.dataset.workId = work.id;
        partLabel.dataset.partKey = partKey;
        partLabel.textContent = t(`part_${partKey}`, settings.uiLang) || part.label;
        partLabel.addEventListener("click", () => onSelect(work.id, partKey, 0, null));
        partLi.appendChild(partLabel);
        partsUl.appendChild(partLi);
    }
    label.addEventListener("click", () => {
        const opening = partsUl.style.display === "none";
        setOpen(label, partsUl, opening);
        if (opening && partKeys.length === 1 && partKeys[0]) {
            onSelect(work.id, partKeys[0], 0, null);
        }
    });
    li.appendChild(label);
    li.appendChild(partsUl);
    return li;
}
export function markActiveLeaf(container, workId, partKey) {
    container.querySelectorAll(".node-label.leaf-active").forEach((el) => {
        el.classList.remove("leaf-active");
    });
    const el = container.querySelector(`.node-label.leaf[data-work-id="${workId}"][data-part-key="${partKey}"]`);
    if (!el)
        return;
    el.classList.add("leaf-active");
    let parent = el.closest("ul");
    while (parent && parent !== container) {
        const parentLi = parent.closest("li");
        const label = parentLi?.querySelector(":scope > .node-label");
        if (label?.querySelector(".caret"))
            setOpen(label, parent, true);
        parent = parentLi?.parentElement?.closest("ul") ?? null;
    }
}
export function markActiveDossierLeaf(container, dossierId) {
    container.querySelectorAll(".node-label.leaf-active").forEach((el) => {
        el.classList.remove("leaf-active");
    });
    const el = container.querySelector(`.node-label.leaf[data-dossier-id="${dossierId}"]`);
    if (el) {
        el.classList.add("leaf-active");
    }
}
//# sourceMappingURL=tree.js.map