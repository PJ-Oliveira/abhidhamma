/**
 * Rigorous unit coverage for src/ai-feature/ui.ts (the "Debate" / Abhidhammika Interlocutor panel).
 * All interaction goes through real DOM events (change, click); timers are controlled with fake timers.
 *
 * Genuinely unreachable branch (documented, not forced): ui.ts line 206,
 * `if (activeContainer)` inside the languageChanged listener. The listener is registered at the end of
 * initInterlocutorPanel, after `activeContainer = container` has already run, and nothing ever resets it
 * to null, so the false arm can never execute.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { initInterlocutorPanel } from "../../src/ai-feature/ui";
import { settings } from "../../src/state";
import { CanonicalScenarios, type DebateScenario } from "../../src/ai-feature/debate-scenarios";
import { AtthakathaOntology } from "../../src/ontology/commentary";

type Lang = "en" | "pt" | "es";

const SUBMIT = { en: "Submit Argument", pt: "Enviar Argumento", es: "Enviar Argumento" } as const;
const ANALYZING = { en: "Analyzing Logic…", pt: "Analisando lógica…", es: "Analizando lógica…" } as const;

let originalLang: Lang;
let host: HTMLElement;

function mount(lang: Lang = "en"): HTMLElement {
  settings.uiLang = lang;
  // NOTE: containers are deliberately kept detached. jsdom's selector engine resolves "#id" lookups through the
  // document's id map, so two attached panels (duplicate ids) would make wrapper.querySelector return null.
  const c = document.createElement("div");
  initInterlocutorPanel(c);
  return c;
}

const q = <T extends HTMLElement>(root: ParentNode, sel: string) => root.querySelector(sel) as T;
const selectEl = (c: HTMLElement) => q<HTMLSelectElement>(c, "#scenario-select");
const submitEl = (c: HTMLElement) => q<HTMLButtonElement>(c, "#interlocutor-submit");

function choose(c: HTMLElement, value: string) {
  const sel = selectEl(c);
  sel.value = value;
  sel.dispatchEvent(new Event("change", { bubbles: true }));
}

function captureSubmits(c: HTMLElement): CustomEvent[] {
  const seen: CustomEvent[] = [];
  c.addEventListener("interlocutor-submit", (e) => seen.push(e as CustomEvent));
  return seen;
}

beforeEach(() => {
  originalLang = settings.uiLang as Lang;
  vi.useFakeTimers();
  host = document.createElement("div");
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  settings.uiLang = originalLang;
});

describe("Debate panel: rendering", () => {
  it("renders exactly one .interlocutor-panel and wipes any previous content of the container", () => {
    const c = document.createElement("div");
    c.innerHTML = '<p id="stale">old</p>';
    initInterlocutorPanel(c);
    expect(c.querySelector("#stale")).toBeNull();
    expect(c.children).toHaveLength(1);
    expect(c.firstElementChild!.className).toBe("interlocutor-panel");
    // re-init does not stack panels
    initInterlocutorPanel(c);
    initInterlocutorPanel(c);
    expect(c.querySelectorAll(".interlocutor-panel")).toHaveLength(1);
  });

  it("English texts: title, subtitle, label, placeholder option, disabled submit, hidden result areas", () => {
    const c = mount("en");
    expect(q(c, "h2").textContent).toBe("Abhidhammika Interlocutor");
    expect(c.querySelector("p")!.textContent!.trim()).toBe("Select a scenario from the Canonical Debate Simulator.");
    const label = q<HTMLLabelElement>(c, 'label[for="scenario-select"]');
    expect(label.textContent).toBe("Select a scenario:");
    const options = Array.from(selectEl(c).options);
    expect(options[0]!.value).toBe("");
    expect(options[0]!.disabled).toBe(true);
    expect(options[0]!.selected).toBe(true);
    expect(options[0]!.textContent).toBe("-- Choose a scenario --");
    expect(selectEl(c).value).toBe("");
    expect(submitEl(c).disabled).toBe(true);
    expect(submitEl(c).textContent!.trim()).toBe(SUBMIT.en);
    expect(q(c, "#claim-display").style.display).toBe("none");
    expect(q(c, "#refutation-display").style.display).toBe("none");
    expect(q(c, "#pedagogical-display").style.display).toBe("none");
    expect(q(c, "#btn-elaborate").textContent!.trim()).toBe("🤔 I didn't understand. Elaborate the logic.");
    expect(q(c, "#refutation-verdict").textContent).toBe("");
  });

  it("lists every canonical scenario as 'source: title' in the active language", () => {
    for (const lang of ["en", "pt", "es"] as const) {
      const c = mount(lang);
      const options = Array.from(selectEl(c).options).slice(1);
      expect(options.map((o) => o.value)).toEqual(CanonicalScenarios.map((s) => s.id));
      expect(options.map((o) => o.textContent)).toEqual(CanonicalScenarios.map((s) => `${s.source}: ${s.title[lang]}`));
    }
    const pt = mount("pt");
    expect(selectEl(pt).options[1]!.textContent).toBe("Kathāvatthu 1.1: A Existência da Pessoa");
  });

  it("localizes the static labels in PT and ES", () => {
    const pt = mount("pt");
    expect(q(pt, "h2").textContent).toBe("Simulador de Debate Abhidhamma");
    expect(submitEl(pt).textContent!.trim()).toBe("Enviar Argumento");
    expect(pt.innerHTML).toContain("Exegese Abhidhammika");
    expect(q(pt, "#btn-elaborate").textContent!.trim()).toBe("🤔 Não entendi. Aprofundar a lógica.");
    const es = mount("es");
    expect(es.innerHTML).toContain("Exégesis Abhidhammika");
    expect(submitEl(es).textContent!.trim()).toBe("Enviar Argumento");
  });
});

describe("Debate panel: scenario selection (change event)", () => {
  it("choosing a scenario shows the quoted claim, shows the box and enables submit", () => {
    const c = mount("en");
    choose(c, "puggala_vada");
    expect(q(c, "#claim-text").textContent).toBe('"The person (puggala) is known in a real and ultimate sense."');
    expect(q(c, "#claim-display").style.display).toBe("block");
    expect(submitEl(c).disabled).toBe(false);
    expect(q(c, "#refutation-display").style.display).toBe("none");
  });

  it("the claim follows the UI language and the scenario chosen", () => {
    const pt = mount("pt");
    choose(pt, "kāla_vada");
    expect(q(pt, "#claim-text").textContent).toBe('"O tempo existe como realidade última, acomodando passado, presente e futuro."');
    const es = mount("es");
    choose(es, "vipaka_citta");
    expect(q(es, "#claim-text").textContent).toBe('"Un vipāka produce por sí mismo otro vipāka."');
    choose(es, "sassata_vada");
    expect(q(es, "#claim-text").textContent).toBe(
      '"El yo y el mundo son eternos, inmutables, como la cima de una montaña, firmes como un pilar."'
    );
  });

  it("going back to the placeholder hides the claim and disables submit again", () => {
    const c = mount("en");
    choose(c, "puggala_vada");
    expect(submitEl(c).disabled).toBe(false);
    choose(c, "");
    expect(q(c, "#claim-display").style.display).toBe("none");
    expect(submitEl(c).disabled).toBe(true);
  });

  it("an option whose id matches no scenario changes nothing (claim stays hidden, submit stays disabled)", () => {
    const c = mount("en");
    const ghost = document.createElement("option");
    ghost.value = "ghost_scenario";
    ghost.textContent = "ghost";
    selectEl(c).appendChild(ghost);
    choose(c, "ghost_scenario");
    expect(q(c, "#claim-display").style.display).toBe("none");
    expect(q(c, "#claim-text").textContent).toBe("");
    expect(submitEl(c).disabled).toBe(true);
  });

  it("changing the selection resets a displayed refutation, the pedagogical box and the elaborate button", () => {
    const c = mount("en");
    choose(c, "puggala_vada");
    submitEl(c).click();
    vi.advanceTimersByTime(1000);
    expect(q(c, "#refutation-display").style.display).toBe("block");
    q(c, "#btn-elaborate").click();
    expect(q(c, "#pedagogical-display").style.display).toBe("block");
    expect(q(c, "#btn-elaborate").style.display).toBe("none");

    choose(c, "kāla_vada");
    expect(q(c, "#refutation-display").style.display).toBe("none");
    expect(q(c, "#pedagogical-display").style.display).toBe("none");
    expect(q(c, "#btn-elaborate").style.display).toBe("inline-block");
    expect(submitEl(c).textContent).toBe(SUBMIT.en);
  });

  it("changing the selection while analysing cancels the pending result and restores the button", () => {
    const c = mount("en");
    choose(c, "puggala_vada");
    submitEl(c).click();
    expect(submitEl(c).textContent).toBe(ANALYZING.en);
    expect(vi.getTimerCount()).toBe(1);
    choose(c, "sassata_vada");
    expect(vi.getTimerCount()).toBe(0);
    expect(submitEl(c).textContent).toBe(SUBMIT.en);
    expect(submitEl(c).disabled).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(q(c, "#refutation-display").style.display).toBe("none");
    expect(q(c, "#refutation-verdict").textContent).toBe("");
  });
});

describe("Debate panel: submitting an argument", () => {
  it("dispatches a bubbling 'interlocutor-submit' event with the exact claim and scenario id", () => {
    const c = mount("en");
    const seen = captureSubmits(c);
    choose(c, "puggala_vada");
    submitEl(c).click();
    expect(seen).toHaveLength(1);
    expect(seen[0]!.type).toBe("interlocutor-submit");
    expect(seen[0]!.bubbles).toBe(true);
    expect(seen[0]!.detail).toEqual({
      claim: "The person (puggala) is known in a real and ultimate sense.",
      scenarioId: "puggala_vada",
    });
    expect((seen[0]!.target as HTMLElement).className).toBe("interlocutor-panel");
  });

  it("the claim in the event is localized", () => {
    const c = mount("pt");
    const seen = captureSubmits(c);
    choose(c, "adhicca_samuppanna_vada");
    submitEl(c).click();
    expect(seen[0]!.detail).toEqual({
      claim: "O eu e o mundo surgem por acaso, sem qualquer causa ou condição prévia.",
      scenarioId: "adhicca_samuppanna_vada",
    });
  });

  it("shows 'analysing' feedback immediately and the full refutation exactly after 1000 ms", () => {
    const c = mount("en");
    choose(c, "puggala_vada");
    submitEl(c).click();
    expect(submitEl(c).textContent).toBe(ANALYZING.en);
    expect(submitEl(c).disabled).toBe(true);
    expect(q(c, "#refutation-display").style.display).toBe("none");

    vi.advanceTimersByTime(999);
    expect(submitEl(c).textContent).toBe(ANALYZING.en);
    expect(q(c, "#refutation-display").style.display).toBe("none");

    vi.advanceTimersByTime(1);
    expect(submitEl(c).textContent).toBe(SUBMIT.en);
    expect(submitEl(c).disabled).toBe(false);
    expect(q(c, "#refutation-display").style.display).toBe("block");
    expect(q(c, "#refutation-verdict").textContent).toBe("Paṭiññāvirodho (Contradicting the Proposition)");
    expect(q(c, "#refutation-history").innerHTML).toBe(
      "<strong>Opponent School:</strong> Puggalavādins<br><br>" +
        'According to the Aṭṭhakathā, they confused the Buddha\'s conventional usage of the word "person" with the existence of a real ontological entity that transmigrates.'
    );
    expect(q(c, "#refutation-metalogic").textContent!.startsWith("Law of Excluded Middle (A or ¬A): The Theravādin demands strict binary logic.")).toBe(true);
    expect(q(c, "#refutation-paradox").querySelector("em")!.textContent).toBe(
      '"If the entity is identical to the aggregates, it is impermanent. If distinct, it must be apprehendable independently. Neither is true."'
    );
    const logicText = q(c, "#refutation-logic").textContent!;
    expect(logicText).toContain("1. Paṭiññā (Proposition): The Person (Puggala) is known in an ultimate sense.");
    expect(logicText).toContain("5. Niggamana (Conclusion): Therefore, the Proposition is false.");
    expect(q(c, "#pedagogical-analogy").textContent).toBe(AtthakathaOntology["puggala"]!.pedagogicalAnalogy);
    expect(q(c, "#pedagogical-breakdown").textContent).toBe(AtthakathaOntology["puggala"]!.detailedSyllogismBreakdown);
    expect(q(c, "#pedagogical-display").style.display).toBe("none");
    expect(q(c, "#btn-elaborate").style.display).toBe("inline-block");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("different scenarios produce different verdicts (vikkhepo for the eel-wrigglers, asambandha for vipāka)", () => {
    const c = mount("en");
    choose(c, "amara_vikkhepa_vada");
    submitEl(c).click();
    vi.advanceTimersByTime(1000);
    expect(q(c, "#refutation-verdict").textContent).toBe("Vikkhepo (Evasion) / Appaṭibhā (Inability to reply)");
    choose(c, "vipaka_citta");
    submitEl(c).click();
    vi.advanceTimersByTime(1000);
    expect(q(c, "#refutation-verdict").textContent).toBe("Asambandhatthaṃ (The Incoherent)");
  });

  it("results are rendered in the UI language (PT and ES)", () => {
    const pt = mount("pt");
    choose(pt, "puggala_vada");
    submitEl(pt).click();
    expect(submitEl(pt).textContent).toBe(ANALYZING.pt);
    vi.advanceTimersByTime(1000);
    expect(q(pt, "#refutation-verdict").textContent).toBe("Paṭiññāvirodho (Contradição à Proposição)");
    expect(q(pt, "#refutation-history").innerHTML.startsWith("<strong>Escola Oponente:</strong> Puggalavādins")).toBe(true);
    expect(submitEl(pt).textContent).toBe(SUBMIT.pt);

    const es = mount("es");
    choose(es, "kāla_vada");
    submitEl(es).click();
    expect(submitEl(es).textContent).toBe(ANALYZING.es);
    vi.advanceTimersByTime(1000);
    expect(q(es, "#refutation-verdict").textContent).toBe("Paṭiññāvirodho (Contradicción de la Proposición)");
    expect(q(es, "#refutation-paradox").textContent).toBe("\"Si el pasado existe, no ha cesado. Pero 'pasado' significa aquello que ha cesado.\"");
  });

  it("the button is disabled while analysing: a real click is ignored (no second event)", () => {
    const c = mount("en");
    const seen = captureSubmits(c);
    choose(c, "puggala_vada");
    submitEl(c).click();
    submitEl(c).click(); // disabled now
    expect(seen).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("re-submitting while a previous request is pending cancels the old timer (only the latest one fires)", () => {
    const c = mount("en");
    const seen = captureSubmits(c);
    choose(c, "puggala_vada");
    submitEl(c).click();
    vi.advanceTimersByTime(600);
    submitEl(c).disabled = false; // force a second submit while pending
    submitEl(c).click();
    expect(seen).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(600); // t = 1200: the first timer (t = 1000) must have been cancelled
    expect(q(c, "#refutation-display").style.display).toBe("none");
    expect(submitEl(c).textContent).toBe(ANALYZING.en);
    vi.advanceTimersByTime(400); // t = 1600: the second timer
    expect(q(c, "#refutation-display").style.display).toBe("block");
    expect(submitEl(c).textContent).toBe(SUBMIT.en);
  });

  it("a new submission hides a previously opened pedagogical breakdown and shows the elaborate button again", () => {
    const c = mount("en");
    choose(c, "puggala_vada");
    submitEl(c).click();
    vi.advanceTimersByTime(1000);
    q(c, "#btn-elaborate").click();
    expect(q(c, "#pedagogical-display").style.display).toBe("block");
    submitEl(c).click();
    vi.advanceTimersByTime(1000);
    expect(q(c, "#pedagogical-display").style.display).toBe("none");
    expect(q(c, "#btn-elaborate").style.display).toBe("inline-block");
  });

  it("ignores a stale result when the <select> value diverged without a change event", () => {
    const c = mount("en");
    choose(c, "puggala_vada");
    submitEl(c).click();
    selectEl(c).value = "sassata_vada"; // no change event: the pending timer is still armed
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(q(c, "#refutation-display").style.display).toBe("none");
    expect(q(c, "#refutation-verdict").textContent).toBe("");
    // the guard returns before touching the button
    expect(submitEl(c).textContent).toBe(ANALYZING.en);
    expect(submitEl(c).disabled).toBe(true);
  });

  it("a click with nothing selected does nothing (no event, no timer, button untouched)", () => {
    const c = mount("en");
    const seen = captureSubmits(c);
    submitEl(c).disabled = false; // bypass the disabled guard
    submitEl(c).click();
    expect(seen).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(submitEl(c).textContent!.trim()).toBe(SUBMIT.en);
    expect(submitEl(c).disabled).toBe(false);
    expect(q(c, "#refutation-display").style.display).toBe("none");
  });

  it("a click while the select holds an unknown id does nothing", () => {
    const c = mount("en");
    const seen = captureSubmits(c);
    const ghost = document.createElement("option");
    ghost.value = "ghost_scenario";
    selectEl(c).appendChild(ghost);
    selectEl(c).value = "ghost_scenario";
    submitEl(c).disabled = false;
    submitEl(c).click();
    expect(seen).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(submitEl(c).textContent!.trim()).toBe(SUBMIT.en);
  });

  describe("scenario without a claim text in the active language", () => {
    const empty: DebateScenario = {
      id: "empty_claim_scenario",
      source: "Test 0.0",
      title: { en: "Empty", pt: "Vazio", es: "Vacío" },
      claimText: { en: "", pt: "", es: "" },
    };
    beforeEach(() => {
      CanonicalScenarios.push(empty);
    });
    afterEach(() => {
      CanonicalScenarios.splice(CanonicalScenarios.indexOf(empty), 1);
    });

    it("is selectable but cannot be submitted", () => {
      const c = mount("en");
      const seen = captureSubmits(c);
      choose(c, "empty_claim_scenario");
      expect(q(c, "#claim-text").textContent).toBe('""');
      expect(submitEl(c).disabled).toBe(false);
      submitEl(c).click();
      expect(seen).toHaveLength(0);
      expect(vi.getTimerCount()).toBe(0);
      expect(submitEl(c).textContent!.trim()).toBe(SUBMIT.en);
      expect(submitEl(c).disabled).toBe(false);
    });
  });
});

describe("Debate panel: 'elaborate' button", () => {
  it("opens the pedagogical box, hides itself, and shows localized headings", () => {
    const c = mount("en");
    choose(c, "kāla_vada");
    submitEl(c).click();
    vi.advanceTimersByTime(1000);
    expect(q(c, "#pedagogical-display").style.display).toBe("none");
    q(c, "#btn-elaborate").click();
    expect(q(c, "#pedagogical-display").style.display).toBe("block");
    expect(q(c, "#btn-elaborate").style.display).toBe("none");
    expect(q(c, "#pedagogical-display").textContent).toContain("Abhidhammika Exegesis (Pedagogical Breakdown)");
    expect(q(c, "#pedagogical-display").textContent).toContain("Classical Analogy:");
    expect(q(c, "#pedagogical-display").textContent).toContain("Dissecting the Syllogism:");
    expect(q(c, "#pedagogical-analogy").textContent).toBe(AtthakathaOntology["kāla"]!.pedagogicalAnalogy);
  });
});

describe("Debate panel: lifecycle and language changes", () => {
  it("re-initialising the container cancels any pending refutation timer", () => {
    const c = mount("en");
    choose(c, "puggala_vada");
    submitEl(c).click();
    expect(vi.getTimerCount()).toBe(1);
    initInterlocutorPanel(c);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(2000);
    expect(q(c, "#refutation-display").style.display).toBe("none");
    expect(submitEl(c).disabled).toBe(true);
    expect(selectEl(c).value).toBe("");
  });

  it("'languageChanged' re-renders the most recently initialised container in the new language", () => {
    const first = mount("en");
    const second = mount("en");
    choose(second, "puggala_vada");
    const oldWrapper = second.firstElementChild;
    const firstWrapper = first.firstElementChild;
    const appendSpy = vi.spyOn(second, "appendChild");
    const firstAppendSpy = vi.spyOn(first, "appendChild");

    settings.uiLang = "pt";
    window.dispatchEvent(new Event("languageChanged"));

    // exactly one re-render of the active container, even though the panel was initialised twice
    expect(appendSpy).toHaveBeenCalledTimes(1);
    expect(firstAppendSpy).not.toHaveBeenCalled();
    expect(second.firstElementChild).not.toBe(oldWrapper);
    expect(q(second, "h2").textContent).toBe("Simulador de Debate Abhidhamma");
    // selection state is reset by the re-render
    expect(selectEl(second).value).toBe("");
    expect(submitEl(second).disabled).toBe(true);
    // the older container is left alone
    expect(first.firstElementChild).toBe(firstWrapper);
    expect(q(first, "h2").textContent).toBe("Abhidhammika Interlocutor");
  });

  it("after a language change the panel works in the new language", () => {
    const c = mount("en");
    settings.uiLang = "es";
    window.dispatchEvent(new Event("languageChanged"));
    choose(c, "sassata_vada");
    submitEl(c).click();
    expect(submitEl(c).textContent).toBe(ANALYZING.es);
    vi.advanceTimersByTime(1000);
    expect(q(c, "#refutation-verdict").textContent).toBe("Apasiddhantaraṃ (Desviación de la Doctrina)");
  });

  it("a language change cancels a pending result of the previous render", () => {
    const c = mount("en");
    choose(c, "puggala_vada");
    submitEl(c).click();
    expect(vi.getTimerCount()).toBe(1);
    settings.uiLang = "pt";
    window.dispatchEvent(new Event("languageChanged"));
    expect(vi.getTimerCount()).toBe(0);
    expect(q(c, "#refutation-display").style.display).toBe("none");
  });
});
