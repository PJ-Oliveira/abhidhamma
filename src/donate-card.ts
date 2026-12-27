/** The support card can be closed; this browser then keeps it closed. */
const DISMISSED_KEY = "donateDismissed";

export function initDonateCard(): void {
  const card = document.getElementById("donate-card");
  const close = card?.querySelector<HTMLButtonElement>(".donate-close");
  if (!card || !close) return;
  try {
    card.hidden = localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    // The browser refuses storage: the card is shown.
  }
  close.addEventListener("click", () => {
    card.hidden = true;
    // The focused button is gone: continue from the text.
    const text = document.getElementById("content");
    text?.setAttribute("tabindex", "-1");
    text?.focus({ preventScroll: true });
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Storage refused or full: the card stays closed until the page is closed.
    }
  });
}
