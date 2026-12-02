/**
 * Makes a non-interactive element (e.g. a <div> with a click listener) operable by keyboard and
 * announced as a button by assistive technology: focusable, role="button", Enter/Space activate it.
 * Existing click behaviour is untouched — activation simply dispatches the element's own click().
 */
export function makeActivatable(el: HTMLElement): void {
  if (!el.hasAttribute("tabindex")) el.tabIndex = 0;
  if (!el.hasAttribute("role")) el.setAttribute("role", "button");
  el.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.target !== el) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      el.click();
    }
  });
}
