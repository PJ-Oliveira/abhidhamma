export function makeActivatable(el) {
    if (!el.hasAttribute("tabindex"))
        el.tabIndex = 0;
    if (!el.hasAttribute("role"))
        el.setAttribute("role", "button");
    el.addEventListener("keydown", (e) => {
        if (e.target !== el)
            return;
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            el.click();
        }
    });
}
//# sourceMappingURL=a11y.js.map