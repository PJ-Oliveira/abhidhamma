/** The support card: it can be closed, and the choice is remembered when the browser allows storage. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initDonateCard } from "../../src/donate-card.js";

const PAGE = '<div id="content"></div><aside id="donate-card"><button class="donate-close">✕</button></aside>';
const card = () => document.getElementById("donate-card")!;
const close = () => card().querySelector<HTMLButtonElement>("button")!.click();

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = PAGE;
});

describe("support card", () => {
  it("closes, moves the focus to the text and stays closed on the next visit", () => {
    initDonateCard();
    expect(card().hidden).toBe(false);
    close();
    expect(card().hidden).toBe(true);
    expect(document.activeElement!.id).toBe("content");

    document.body.innerHTML = PAGE;
    initDonateCard();
    expect(card().hidden).toBe(true);
  });

  it("still closes when the browser refuses storage", () => {
    const refuse = () => {
      throw new Error("denied");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
    initDonateCard();
    expect(card().hidden).toBe(false);
    close();
    expect(card().hidden).toBe(true);
  });

  it("closes on a page without a text area, and does nothing without a card", () => {
    document.getElementById("content")!.remove();
    initDonateCard();
    close();
    expect(card().hidden).toBe(true);
    document.body.innerHTML = '<aside id="donate-card"></aside>';
    expect(() => initDonateCard()).not.toThrow();
    document.body.innerHTML = "";
    expect(() => initDonateCard()).not.toThrow();
  });
});
