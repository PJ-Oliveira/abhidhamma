export const PANEL_MIN_W = 120;
export function storedPanelWidth() {
    let stored = null;
    try {
        stored = localStorage.getItem("panelW");
    }
    catch {
    }
    const width = parseInt(stored ?? "", 10);
    return Number.isFinite(width) ? Math.max(PANEL_MIN_W, width) : null;
}
export function storePanelWidth(width) {
    try {
        localStorage.setItem("panelW", String(Math.round(width)));
    }
    catch {
    }
}
export function expandSidePanel() {
    const width = storedPanelWidth();
    const root = document.documentElement.style;
    if (width === null)
        root.removeProperty("--panel-w");
    else
        root.setProperty("--panel-w", `${width}px`);
    document.getElementById("side-panel")?.classList.remove("collapsed");
    const collapseBtn = document.getElementById("panel-collapse");
    if (collapseBtn)
        collapseBtn.textContent = "‹";
}
//# sourceMappingURL=side-panel.js.map