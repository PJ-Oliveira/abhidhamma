export const PANEL_MIN_W = 120;

/** Width the reader chose for the side panel, or null to use the stylesheet's default. */
export function storedPanelWidth(): number | null {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem("panelW");
  } catch {
    // The browser refuses storage: use the default width.
  }
  const width = parseInt(stored ?? "", 10);
  return Number.isFinite(width) ? Math.max(PANEL_MIN_W, width) : null;
}

export function storePanelWidth(width: number): void {
  try {
    localStorage.setItem("panelW", String(Math.round(width)));
  } catch {
    // Storage refused or full: the width lasts until the page is closed.
  }
}

/** Opens the side panel at the stored width, or at the stylesheet's default when none is stored. */
export function expandSidePanel(): void {
  const width = storedPanelWidth();
  const root = document.documentElement.style;
  if (width === null) root.removeProperty("--panel-w");
  else root.setProperty("--panel-w", `${width}px`);
  document.getElementById("side-panel")?.classList.remove("collapsed");
  const collapseBtn = document.getElementById("panel-collapse");
  if (collapseBtn) collapseBtn.textContent = "‹";
}
