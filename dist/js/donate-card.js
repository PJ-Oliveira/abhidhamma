const DISMISSED_KEY = "donateDismissed";
export function initDonateCard() {
    const card = document.getElementById("donate-card");
    const close = card?.querySelector(".donate-close");
    if (!card || !close)
        return;
    try {
        card.hidden = localStorage.getItem(DISMISSED_KEY) === "1";
    }
    catch {
    }
    close.addEventListener("click", () => {
        card.hidden = true;
        const text = document.getElementById("content");
        text?.setAttribute("tabindex", "-1");
        text?.focus({ preventScroll: true });
        try {
            localStorage.setItem(DISMISSED_KEY, "1");
        }
        catch {
        }
    });
}
//# sourceMappingURL=donate-card.js.map