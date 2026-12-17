import { describe, it, expect, vi, afterEach } from "vitest";
import { renderSegments } from "../../src/reader.js";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("reader: variant notes in Spanish", () => {
  const seg = (extra: Record<string, unknown>) =>
    ({
      id: 1,
      rend: "bodytext",
      paranum: "1",
      pali: 'Dhamma <sup class="var-note" data-note="0">1</sup>',
      en: "Dhamma",
      pt: "Dhamma",
      es: "Dhamma",
      ...extra,
    }) as any;

  it("shows the Spanish note when it exists, the note of the segment otherwise", () => {
    const hover = vi.fn();
    const container = document.createElement("div");
    renderSegments([seg({ notes: ["Nota en inglés"], notes_es: ["Nota en español"] })], container, {
      effectiveLang: "es",
      onNoteHover: hover,
    });
    container.querySelector<HTMLElement>(".var-note")!.dispatchEvent(new MouseEvent("mouseenter"));
    expect(hover).toHaveBeenLastCalledWith(expect.any(MouseEvent), "Nota en español");

    const container2 = document.createElement("div");
    renderSegments([seg({ notes: ["Solo nota"] })], container2, { effectiveLang: "es", onNoteHover: hover });
    container2.querySelector<HTMLElement>(".var-note")!.dispatchEvent(new MouseEvent("mouseenter"));
    expect(hover).toHaveBeenLastCalledWith(expect.any(MouseEvent), "Solo nota");
  });

  it("uses the Spanish note alone when the segment has no other notes", () => {
    const hover = vi.fn();
    const container = document.createElement("div");
    renderSegments([seg({ notes_es: ["Nota en español"] })], container, { effectiveLang: "es", onNoteHover: hover });
    container.querySelector<HTMLElement>(".var-note")!.dispatchEvent(new MouseEvent("mouseenter"));
    expect(hover).toHaveBeenLastCalledWith(expect.any(MouseEvent), "Nota en español");
  });
});
