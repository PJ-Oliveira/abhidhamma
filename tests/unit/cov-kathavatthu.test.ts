/**
 * Rigorous unit coverage for src/ontology/kathavatthu_logic.ts.
 * The heuristic matcher (evaluateCustomClaim) is exercised keyword by keyword and by precedence;
 * evaluateScenario is verified per scenario and per language against the dossier data
 * (src/ai-feature/debate-scenarios.ts, src/ontology/commentary.ts).
 */
import { describe, it, expect, afterEach } from "vitest";
import {
  evaluateCustomClaim,
  evaluateScenario,
  KathavatthuRule,
  LogicalConnective,
} from "../../src/ontology/kathavatthu_logic";
import { CanonicalScenarios, type DebateScenario } from "../../src/ai-feature/debate-scenarios";
import { AtthakathaOntology } from "../../src/ontology/commentary";

const SELF_VERDICT = "Paṭiññāvirodho (Contradicting the Proposition)";
const CITTA_VERDICT = "Apasiddhantaraṃ (Deviation from Doctrine)";
const SABHAVA_VERDICT = "Paṭiññāntaraṃ (Shifting the Proposition) / Hetvābhāsa (Fallacious Reason)";
const CAUSE_VERDICT = "Asambandhatthaṃ (The Incoherent) / Hetvābhāsa (Fallacious Reason)";
const DEFAULT_VERDICT = "Aviññātatthaṃ (The Unintelligible)";

const lines = (s: string) =>
  s
    .trim()
    .split("\n")
    .map((l) => l.trim());

describe("kathavatthu enums", () => {
  it("LogicalConnective values are the Pāli connectives", () => {
    expect(LogicalConnective.IF).toBe("Sace");
    expect(LogicalConnective.THEN).toBe("Tena vata re vattabbe");
    expect(LogicalConnective.AND).toBe("Ca");
    expect(LogicalConnective.NOT).toBe("Na");
    expect(LogicalConnective.IS_EQUAL).toBe("Tatheva");
    expect(LogicalConnective.IS_NOT_EQUAL).toBe("Añño");
  });
  it("KathavatthuRule values are the five-step refutation names plus Paccanīka", () => {
    expect(KathavatthuRule.ANULOMA).toBe("Anuloma (Forward progression)");
    expect(KathavatthuRule.PATIKAMMA).toBe("Paṭikamma (Counter-argument)");
    expect(KathavatthuRule.NIGGAHA).toBe("Niggaha (Refutation)");
    expect(KathavatthuRule.UPANAYANA).toBe("Upanayana (Application)");
    expect(KathavatthuRule.NITTHANA).toBe("Niṭṭhāna (Conclusion)");
    expect(KathavatthuRule.PACCANIKA).toBe("Paccanīka (Contrary / Inverse)");
  });
});

describe("evaluateCustomClaim: Self / Person branch", () => {
  it.each(["self", "person", "soul", "atman", "jiva"])("keyword '%s' triggers the Self refutation", (kw) => {
    const r = evaluateCustomClaim(`The ${kw} is real`);
    expect(r.verdict).toBe(SELF_VERDICT);
  });

  it("is case-insensitive and substring based", () => {
    expect(evaluateCustomClaim("THE SOUL").verdict).toBe(SELF_VERDICT);
    expect(evaluateCustomClaim("a personality").verdict).toBe(SELF_VERDICT); // contains 'person'
  });

  it("returns the full structured refutation", () => {
    const r = evaluateCustomClaim("does the self exist?");
    expect(Object.keys(r).sort()).toEqual(
      ["detailedSyllogismBreakdown", "history", "logic", "metaLogic", "paradox", "pedagogicalAnalogy", "verdict"]
    );
    expect(r.history).toBe(
      "The opponent claims a conventional truth (Sammuti-sacca) exists in an ultimate sense (Paramattha-sacca)."
    );
    expect(r.metaLogic).toBe(
      "Applying Anuloma (Forward progression) and Paṭikamma (Counter-argument). Evaluating using Law of Excluded Middle."
    );
    expect(r.paradox).toBe(
      `<em>"If the Self is identical to the aggregates, it is impermanent. If distinct, it must be apprehendable independently. Neither is true."</em>`
    );
    expect(lines(r.logic)).toEqual([
      "1. <strong>Anuloma (Forward progression):</strong> Sace the Self exists in an ultimate sense, Tena vata re vattabbe it must be found as a distinct Paramattha Dhamma.",
      "2. <strong>Paṭikamma (Counter-argument):</strong> Na found as Rūpa, Vedanā, Saññā, Saṅkhārā, or Viññāṇa.",
      "3. <strong>Niggaha (Refutation):</strong> Therefore, the Self is Na an ultimate reality.",
      "4. <strong>Upanayana (Application):</strong> You cannot assert the Self exists ultimately Ca admit it is not found in the Aggregates.",
      "5. <strong>Niṭṭhāna (Conclusion):</strong> The proposition is false.",
    ]);
    expect(r.pedagogicalAnalogy).toBe(
      'Chariot Analogy (Vajirā Sutta, SN 5.10 / Milindapañha): Just as "chariot" is a concept applied when parts are assembled, "Self" is a label for the 5 Aggregates.'
    );
    expect(r.detailedSyllogismBreakdown).toBe(
      "By applying strict boolean logic, if A (Self) exists, it must map to an element in set B (Aggregates). A ∉ B, therefore A = ∅ (null) in ultimate reality."
    );
  });

  it("wins over every later branch (self + time + cause + arise)", () => {
    expect(evaluateCustomClaim("the self arises with time because of cause").verdict).toBe(SELF_VERDICT);
  });
});

describe("evaluateCustomClaim: Time branch", () => {
  it.each(["time", "past", "future", "kala"])("keyword '%s' triggers the Time refutation", (kw) => {
    const r = evaluateCustomClaim(`the ${kw} exists`);
    expect(r.verdict).toBe(SELF_VERDICT);
    expect(r.history).toBe("The opponent reifies Time as an absolute entity.");
  });

  it("returns the full structured refutation", () => {
    const r = evaluateCustomClaim("does the past exist?");
    expect(r.metaLogic).toBe("Applying Paccanīka (Contrary / Inverse). Evaluating Law of Non-Contradiction.");
    expect(r.paradox).toBe(`<em>"If the past exists, it has not ceased. But 'past' means that which has ceased."</em>`);
    expect(lines(r.logic)).toEqual([
      "1. <strong>Anuloma (Forward progression):</strong> Sace the Past exists, Tena vata re vattabbe it must retain its intrinsic nature (Sabhāva).",
      "2. <strong>Paṭikamma (Counter-argument):</strong> But the intrinsic nature of the past is that it has ceased.",
      "3. <strong>Niggaha (Refutation):</strong> It is Na possible for something to exist Ca have ceased.",
      "4. <strong>Upanayana (Application):</strong> You contradict yourself.",
      "5. <strong>Niṭṭhāna (Conclusion):</strong> The proposition is false.",
    ]);
    expect(r.pedagogicalAnalogy).toBe(
      "Shadow Analogy: Time only exists conceptually because of real phenomena arising and passing away."
    );
    expect(r.detailedSyllogismBreakdown).toBe(
      "Time is a paññatti (concept). Reifying it leads to a logical contradiction (A = ¬A)."
    );
  });

  it("takes precedence over the citta, sabhava and cause branches", () => {
    expect(evaluateCustomClaim("the mind is the same in the past").history).toBe(
      "The opponent reifies Time as an absolute entity."
    );
    expect(evaluateCustomClaim("the nature of time is general").history).toBe(
      "The opponent reifies Time as an absolute entity."
    );
    expect(evaluateCustomClaim("the cause happens in the future").history).toBe(
      "The opponent reifies Time as an absolute entity."
    );
  });
});

describe("evaluateCustomClaim: Citta / transmigration branch", () => {
  const lefts = ["citta", "consciousness", "mind", "vinnana"];
  const rights = ["transmigrate", "endure", "permanent", "same", "momentary", "momentaneo", "series"];

  it.each(lefts)("subject keyword '%s' + 'transmigrate' triggers the Citta refutation", (l) => {
    expect(evaluateCustomClaim(`${l} will transmigrate`).verdict).toBe(CITTA_VERDICT);
  });

  it.each(rights)("predicate keyword '%s' + 'citta' triggers the Citta refutation", (r) => {
    expect(evaluateCustomClaim(`citta is ${r}`).verdict).toBe(CITTA_VERDICT);
  });

  it("requires BOTH a subject and a predicate keyword", () => {
    expect(evaluateCustomClaim("the mind alone").verdict).toBe(DEFAULT_VERDICT);
    expect(evaluateCustomClaim("something permanent").verdict).toBe(DEFAULT_VERDICT);
  });

  it("returns the full structured refutation", () => {
    const r = evaluateCustomClaim("The citta is momentary and endures");
    expect(r.history).toBe(
      "The opponent (similar to Sāti the fisherman in the Mahātaṇhāsaṅkhaya Sutta) claims that the exact same consciousness transmigrates, denying dependent origination and the momentariness (Khaṇikavāda) of Citta."
    );
    expect(r.metaLogic).toBe(
      "Applying Paccanīka (Contrary / Inverse). Evaluating Law of Dependent Origination (Paṭiccasamuppāda)."
    );
    expect(r.paradox).toBe(
      `<em>"If consciousness is the same entity traversing lives, it must be independent of conditions. If it depends on conditions, it cannot be the same entity."</em>`
    );
    expect(lines(r.logic)).toEqual([
      "1. <strong>Anuloma (Forward progression):</strong> Sace this exact same Citta endures and transmigrates, Tena vata re vattabbe it must arise without causes and conditions.",
      "2. <strong>Paṭikamma (Counter-argument):</strong> But the Buddha taught that Citta arises strictly dependent on conditions (e.g., Eye + Form = Eye-Consciousness).",
      "3. <strong>Niggaha (Refutation):</strong> Therefore, it is Na the same Citta enduring.",
      "4. <strong>Upanayana (Application):</strong> You cannot assert Citta is a transmigrating entity Ca simultaneously accept Paṭiccasamuppāda.",
      "5. <strong>Niṭṭhāna (Conclusion):</strong> The proposition is false. Citta is a rapid succession of momentary (khaṇika) events.",
    ]);
    expect(r.pedagogicalAnalogy.startsWith("River Analogy (Nadi-sota):")).toBe(true);
    expect(r.detailedSyllogismBreakdown.startsWith("Consciousness (Citta) is a process (vīthi)")).toBe(true);
  });

  it("takes precedence over the sabhava branch (citta + same + nature)", () => {
    expect(evaluateCustomClaim("citta has the same nature").verdict).toBe(CITTA_VERDICT);
  });
});

describe("evaluateCustomClaim: Sabhāva / characteristics branch", () => {
  const lefts = ["sabhava", "nature", "characteristic", "lakkhana", "own-nature"];
  const rights = ["specific", "general", "form", "different", "same"];

  it.each(lefts)("subject keyword '%s' + 'specific' triggers the Sabhāva refutation", (l) => {
    expect(evaluateCustomClaim(`${l} is specific`).verdict).toBe(SABHAVA_VERDICT);
  });

  it.each(rights)("predicate keyword '%s' + 'sabhava' triggers the Sabhāva refutation", (r) => {
    expect(evaluateCustomClaim(`sabhava is ${r}`).verdict).toBe(SABHAVA_VERDICT);
  });

  it("requires BOTH a subject and a predicate keyword", () => {
    expect(evaluateCustomClaim("nature alone").verdict).toBe(DEFAULT_VERDICT);
    expect(evaluateCustomClaim("something different").verdict).toBe(DEFAULT_VERDICT);
  });

  it("returns the full structured refutation", () => {
    const r = evaluateCustomClaim("Sabhava and general characteristics are different");
    expect(r.history).toBe(
      "The opponent conflates General Characteristics (Sāmañña-lakkhaṇa: anicca, dukkha, anatta) with Specific Characteristics (Sabhāva-lakkhaṇa / Visesa-lakkhaṇa). This argument is a hallmark of Abhidhammika sub-commentarial (Anuṭīkā) dialectics."
    );
    expect(r.metaLogic).toBe(
      "Applying Niggaha (Refutation) via Dhammaniyāma (Ontological Law of Specificity)."
    );
    expect(r.paradox).toBe(
      `<em>"If two phenomena share a general characteristic, are they the same entity? If yes, then Earth is Water because both are impermanent. If no, then why conflate them?"</em>`
    );
    expect(lines(r.logic)).toEqual([
      "1. <strong>Anuloma (Forward progression):</strong> Sace two Dhammas share the general characteristic of impermanence, Tena vata re vattabbe they are equivalent in that respect (sāmañña).",
      "2. <strong>Paṭikamma (Counter-argument):</strong> But the opponent conflates this general equivalence with ontological identity, ignoring that Earth (Pathavī) has the specific characteristic of hardness, while Water (Āpo) has cohesion.",
      "3. <strong>Niggaha (Refutation):</strong> Therefore, they are Añño as entities. One thing is never found with the form (sabhāva) of another.",
      "4. <strong>Upanayana (Application):</strong> You cannot assert identity based on general characteristics Ca ignore specific characteristics.",
      "5. <strong>Niṭṭhāna (Conclusion):</strong> The proposition is logically flawed.",
    ]);
    expect(r.pedagogicalAnalogy.startsWith("Salt and Sugar Analogy:")).toBe(true);
    expect(r.detailedSyllogismBreakdown.startsWith("In set theory, two elements a and b")).toBe(true);
  });
});

describe("evaluateCustomClaim: permanent-cause branch", () => {
  const lefts = ["cause", "basis"];
  const rights = ["simultaneous", "arise", "happiness", "independent", "origination"];

  it.each(lefts)("subject keyword '%s' + 'arise' triggers the cause refutation", (l) => {
    expect(evaluateCustomClaim(`a ${l} will arise`).verdict).toBe(CAUSE_VERDICT);
  });

  it.each(rights)("predicate keyword '%s' + 'cause' triggers the cause refutation", (r) => {
    expect(evaluateCustomClaim(`a cause is ${r}`).verdict).toBe(CAUSE_VERDICT);
  });

  it("requires BOTH a subject and a predicate keyword", () => {
    expect(evaluateCustomClaim("a cause alone").verdict).toBe(DEFAULT_VERDICT);
    expect(evaluateCustomClaim("there is happiness").verdict).toBe(DEFAULT_VERDICT);
  });

  it("returns the full structured refutation", () => {
    const r = evaluateCustomClaim("A permanent cause of happiness");
    expect(r.history).toBe(
      "The opponent posits a permanent entity (Self, Īśvara, Creator) as the basis or cause for temporary experiences (like happiness). This classic refutation appears in Theravāda and Buddhist Pramāṇa (epistemology) texts."
    );
    expect(r.metaLogic).toBe(
      "Applying Upanayana (Application). Refuting Asaṅkhata-Kāraṇa-Vāda (Unconditioned Cause Theory) via Kāraṇaniyāma."
    );
    expect(r.paradox).toBe(
      `<em>"If a cause is permanent and independent, it never changes. If it never changes, its effect must be produced continuously and simultaneously. But we observe sequential, temporary effects."</em>`
    );
    expect(lines(r.logic)).toEqual([
      "1. <strong>Anuloma (Forward progression):</strong> Sace a permanent, independent Self is the cause of happiness, Tena vata re vattabbe the cause is always present in its entirety.",
      "2. <strong>Paṭikamma (Counter-argument):</strong> If the cause is fully present and requires no other conditions, the effect must arise completely and simultaneously at all times.",
      "3. <strong>Niggaha (Refutation):</strong> But happiness arises and ceases sequentially, depending on contact (phassa).",
      "4. <strong>Upanayana (Application):</strong> You cannot assert a permanent independent cause Ca account for sequential, temporary effects.",
      "5. <strong>Niṭṭhāna (Conclusion):</strong> The proposition collapses. The cause must be as momentary and conditioned as the effect.",
    ]);
    expect(r.pedagogicalAnalogy.startsWith("The Seed and the Sprout:")).toBe(true);
    expect(r.detailedSyllogismBreakdown.startsWith("If Cause C is a constant (C = 1) and independent")).toBe(true);
  });

  it("'self'/'atman' inside this branch can never win: the Self branch always answers first", () => {
    expect(evaluateCustomClaim("atman arises").verdict).toBe(SELF_VERDICT);
    expect(evaluateCustomClaim("self is happiness").verdict).toBe(SELF_VERDICT);
  });
});

describe("evaluateCustomClaim: fallback", () => {
  it("no keyword -> unintelligible", () => {
    const r = evaluateCustomClaim("something completely random");
    expect(r).toEqual({
      verdict: DEFAULT_VERDICT,
      history: "Custom arguments are evaluated dynamically using Kathāvatthu principles.",
      metaLogic: "Evaluating Hetvābhāsa (Fallacious Reason) and Double Negation parameters...",
      paradox: "<em>Pending heuristic mapping to specific Abhidhamma categories...</em>",
      logic:
        'Insufficient ontological keywords to construct formal syllogism (Anuloma/Paṭikamma). Try mentioning "self", "soul", or "time".',
      pedagogicalAnalogy: "Waiting for more specific ontological assertions to compare against the Abhidhamma matrices.",
      detailedSyllogismBreakdown: 'Please provide a clearer proposition (e.g., "The soul transmigrates" or "Time is absolute").',
    });
  });
  it("empty string -> unintelligible", () => {
    expect(evaluateCustomClaim("").verdict).toBe(DEFAULT_VERDICT);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("evaluateScenario: canonical scenarios", () => {
  const OPP: Record<string, string> = { en: "Opponent School", pt: "Escola Oponente", es: "Escuela Oponente" };
  const scenario = (id: string) => CanonicalScenarios.find((s) => s.id === id)!;
  const V = {
    pat: {
      en: "Paṭiññāvirodho (Contradicting the Proposition)",
      pt: "Paṭiññāvirodho (Contradição à Proposição)",
      es: "Paṭiññāvirodho (Contradicción de la Proposición)",
    },
    apa: {
      en: "Apasiddhantaraṃ (Deviation from Doctrine)",
      pt: "Apasiddhantaraṃ (Desvio da Doutrina)",
      es: "Apasiddhantaraṃ (Desviación de la Doctrina)",
    },
    vik: {
      en: "Vikkhepo (Evasion) / Appaṭibhā (Inability to reply)",
      pt: "Vikkhepo (Evasão) / Appaṭibhā (Incapacidade de responder)",
      es: "Vikkhepo (Evasión) / Appaṭibhā (Incapacidad de responder)",
    },
    asa: {
      en: "Asambandhatthaṃ (The Incoherent)",
      pt: "Asambandhatthaṃ (O Incoerente)",
      es: "Asambandhatthaṃ (Lo Incoherente)",
    },
  } as const;

  type Row = {
    id: string;
    verdict: Record<"en" | "pt" | "es", string>;
    paradox: Record<"en" | "pt" | "es", string>;
    numbered: number; // number of numbered syllogism lines
    firstLogic: Record<"en" | "pt" | "es", string>;
    analogy: Record<"en" | "pt" | "es", string>;
    breakdown: Record<"en" | "pt" | "es", string>;
  };

  const rows: Row[] = [
    {
      id: "puggala_vada",
      verdict: V.pat,
      paradox: {
        en: `<em>"If the entity is identical to the aggregates, it is impermanent. If distinct, it must be apprehendable independently. Neither is true."</em>`,
        pt: `<em>"Se a entidade for idêntica aos agregados, é impermanente. Se for distinta, deve ser apreensível de forma independente. Nenhuma das duas opções é verdadeira."</em>`,
        es: `<em>"Si la entidad es idéntica a los agregados, es impermanente. Si es distinta, debe ser aprehensible de forma independiente. Ninguna de las dos es cierta."</em>`,
      },
      numbered: 5,
      firstLogic: {
        en: "1. <strong>Paṭiññā (Proposition):</strong> The Person (Puggala) is known in an ultimate sense.",
        pt: "1. <strong>Paṭiññā (Proposição):</strong> A Pessoa (Puggala) é conhecida num sentido último.",
        es: "1. <strong>Paṭiññā (Proposición):</strong> La Persona (Puggala) se conoce en un sentido último.",
      },
      analogy: {
        en: AtthakathaOntology["puggala"]!.pedagogicalAnalogy!,
        pt: "Analogia da Carruagem (Vajirā Sutta, SN 5.10 / Milindapañha):",
        es: "Analogía del Carro (Vajirā Sutta, SN 5.10 / Milindapañha):",
      },
      breakdown: {
        en: AtthakathaOntology["puggala"]!.detailedSyllogismBreakdown!,
        pt: "No passo 4 (Upanaya):",
        es: "En el paso 4 (Upanaya):",
      },
    },
    {
      id: "kāla_vada",
      verdict: V.pat,
      paradox: {
        en: `<em>"If the past exists, it has not ceased. But 'past' means that which has ceased."</em>`,
        pt: `<em>"Se o passado existe, ele não cessou. Mas 'passado' significa aquilo que cessou."</em>`,
        es: `<em>"Si el pasado existe, no ha cesado. Pero 'pasado' significa aquello que ha cesado."</em>`,
      },
      numbered: 4,
      firstLogic: {
        en: "1. <strong>Paṭiññā (Proposition):</strong> Time exists in an ultimate sense.",
        pt: "1. <strong>Paṭiññā (Proposição):</strong> O tempo existe num sentido último.",
        es: "1. <strong>Paṭiññā (Proposición):</strong> El tiempo existe en un sentido último.",
      },
      analogy: {
        en: AtthakathaOntology["kāla"]!.pedagogicalAnalogy!,
        pt: "Analogia da Sombra:",
        es: "Analogía de la Sombra:",
      },
      breakdown: {
        en: AtthakathaOntology["kāla"]!.detailedSyllogismBreakdown!,
        pt: "O silogismo prova que",
        es: "El silogismo demuestra que",
      },
    },
    {
      id: "sassata_vada",
      verdict: V.apa,
      paradox: {
        en: `<em>"If the soul is eternal and separate, the body's actions cannot affect it, making kamma null."</em>`,
        pt: `<em>"Se a alma é eterna e separada, as ações do corpo não a afetam, anulando o kamma."</em>`,
        es: `<em>"Si el alma es eterna y separada, las acciones del cuerpo no pueden afectarla, anulando el kamma."</em>`,
      },
      numbered: 3,
      firstLogic: {
        en: "1. <strong>Anuloma:</strong> If the soul is eternal, it does not change.",
        pt: "1. <strong>Anuloma:</strong> Se a alma é eterna, ela não muda.",
        es: "1. <strong>Anuloma:</strong> Si el alma es eterna, no cambia.",
      },
      analogy: {
        en: 'Fire Analogy: A fire depends on fuel. Without fuel, it does not go "somewhere eternal", it ceases. Likewise, consciousness depends on conditions.',
        pt: "Analogia do Fogo:",
        es: "Analogía del Fuego:",
      },
      breakdown: {
        en: "If Soul = Eternal, then ∆Soul = 0. But Kamma requires ∆. Thus, Kamma = 0. This destroys the Buddhist ethical framework.",
        pt: "Se a Alma = Eterna, então ∆Alma = 0.",
        es: "Si Alma = Eterna, entonces ∆Alma = 0.",
      },
    },
    {
      id: "ekacca_sassata_vada",
      verdict: V.apa,
      paradox: {
        en: '<em>"If the Mind is eternal but the Body is impermanent, how can an eternal observer interact with a momentary object without itself changing?"</em>',
        pt: '<em>"Se o Citta é eterno mas o Corpo impermanente, como um observador eterno interage com um objeto momentâneo sem se alterar?"</em>',
        es: '<em>"Si el Citta es eterno pero el Cuerpo impermanente, ¿cómo puede un observador eterno interactuar con un objeto momentáneo sin alterarse?"</em>',
      },
      numbered: 3,
      firstLogic: {
        en: "1. <strong>Anuloma:</strong> If Citta (Mind) is eternal, it does not arise or cease.",
        pt: "1. <strong>Anuloma:</strong> Se o Citta é eterno, não surge nem cessa.",
        es: "1. <strong>Anuloma:</strong> Si el Citta es eterno, no surge ni cesa.",
      },
      analogy: {
        en: "The Mirror Analogy:",
        pt: "O Espelho:",
        es: "El Espejo:",
      },
      breakdown: {
        en: "If X is unconditioned (Asaṅkhata) and eternal",
        pt: "Se X é incondicionado (Asaṅkhata) e eterno",
        es: "Si X es incondicionado (Asaṅkhata) y eterno",
      },
    },
    {
      id: "amara_vikkhepa_vada",
      verdict: V.vik,
      paradox: {
        en: '<em>"By refusing to take any position, the Eel-wriggler attempts to escape truth, but in a finite universe, refusing (A) and refusing (¬A) violates the Law of Excluded Middle."</em>',
        pt: '<em>"Ao recusar tomar posição, ele tenta escapar da verdade, mas num universo finito, recusar (A) e recusar (¬A) viola a Lei do Terceiro Excluído."</em>',
        es: '<em>"Al negarse a tomar posición, intenta escapar de la verdad, pero en un universo finito, rechazar (A) y rechazar (¬A) viola la Ley del Tercero Excluido."</em>',
      },
      numbered: 4,
      firstLogic: {
        en: "1. <strong>Anuloma:</strong> Is the proposition P true? (I don't say it is thus).",
        pt: "1. <strong>Anuloma:</strong> A proposição P é verdadeira? (Não digo que seja assim).",
        es: "1. <strong>Anuloma:</strong> ¿Es la proposición P verdadera? (No digo que sea así).",
      },
      analogy: {
        en: "The Courtroom:",
        pt: "O Tribunal:",
        es: "El Tribunal:",
      },
      breakdown: {
        en: "Formal Logic: P ∨ ¬P must be True",
        pt: "Lógica Formal: P ∨ ¬P deve ser Verdadeiro",
        es: "Lógica Formal: P ∨ ¬P debe ser Verdadero",
      },
    },
    {
      id: "adhicca_samuppanna_vada",
      verdict: V.pat,
      paradox: {
        en: '<em>"If things arise without a cause, then anything could arise anywhere at any time. The order of the universe is destroyed."</em>',
        pt: '<em>"Se as coisas surgem sem causa, qualquer coisa poderia surgir em qualquer lugar. A ordem do universo é destruída."</em>',
        es: '<em>"Si las cosas surgen sin causa, cualquier cosa podría surgir en cualquier lugar. El orden del universo se destruye."</em>',
      },
      numbered: 4,
      firstLogic: {
        en: "1. <strong>Anuloma:</strong> If the world arises by chance, there are no conditions (paccaya) for its arising.",
        pt: "1. <strong>Anuloma:</strong> Se o mundo surge por acaso, não há condições (paccaya) para ele.",
        es: "1. <strong>Anuloma:</strong> Si el mundo surge por azar, no hay condiciones (paccaya).",
      },
      analogy: {
        en: "The Lottery:",
        pt: "A Loteria:",
        es: "La Lotería:",
      },
      breakdown: {
        en: "If Effect E occurs without Cause C",
        pt: "Se o Efeito E ocorre sem Causa C",
        es: "Si el Efecto E ocurre sin Causa C",
      },
    },
    {
      id: "vipaka_citta",
      verdict: V.asa,
      paradox: {
        en: '<em>"If a result (vipāka) produces a result, then one action causes infinite eternal results."</em>',
        pt: '<em>"Se um resultado (vipāka) produz um resultado, então uma ação causa infinitos resultados eternos."</em>',
        es: '<em>"Si un resultado (vipāka) produce un resultado, entonces una acción causa infinitos resultados eternos."</em>',
      },
      numbered: 3,
      firstLogic: {
        en: "1. <strong>Anuloma:</strong> If Vipāka produces Vipāka, the cycle never ends naturally.",
        pt: "1. <strong>Anuloma:</strong> Se Vipāka produz Vipāka, o ciclo nunca termina naturalmente.",
        es: "1. <strong>Anuloma:</strong> Si Vipāka produce Vipāka, el ciclo nunca termina naturalmente.",
      },
      analogy: {
        en: "Echo Analogy:",
        pt: "Analogia do Eco:",
        es: "Analogía del Eco:",
      },
      breakdown: {
        en: "In Abhidhamma, Vipāka cittas lack the active kammic roots",
        pt: "No Abhidhamma, as cittas Vipāka não possuem",
        es: "En el Abhidhamma, los cittas Vipāka carecen",
      },
    },
  ];

  it("the dossier has exactly the 7 scenarios covered here", () => {
    expect(CanonicalScenarios.map((s) => s.id)).toEqual(rows.map((r) => r.id));
  });

  for (const row of rows) {
    for (const lang of ["en", "pt", "es"] as const) {
      it(`${row.id} [${lang}] returns verdict, history, meta-logic, paradox, syllogism, analogy and breakdown`, () => {
        const s = scenario(row.id);
        const r = evaluateScenario(row.id, lang);
        expect(r.verdict).toBe(row.verdict[lang]);
        expect(r.history).toBe(
          `<strong>${OPP[lang]}:</strong> ${s.opponentSchool![lang]}<br><br>${s.commentaryContext![lang]}`
        );
        expect(r.metaLogic).toBe(s.metaLogic![lang]);
        expect(r.paradox).toBe(row.paradox[lang]);
        const ls = lines(r.logic);
        expect(ls).toHaveLength(row.numbered);
        expect(ls[0]).toBe(row.firstLogic[lang]);
        ls.forEach((l, i) => expect(l.startsWith(`${i + 1}. <strong>`)).toBe(true));
        if (lang === "en" && (row.id === "puggala_vada" || row.id === "kāla_vada")) {
          expect(r.pedagogicalAnalogy).toBe(row.analogy.en);
          expect(r.detailedSyllogismBreakdown).toBe(row.breakdown.en);
        } else if (lang === "en") {
          expect(r.pedagogicalAnalogy.startsWith(row.analogy.en)).toBe(true);
          expect(r.detailedSyllogismBreakdown.startsWith(row.breakdown.en)).toBe(true);
        } else {
          expect(r.pedagogicalAnalogy.startsWith(row.analogy[lang])).toBe(true);
          expect(r.detailedSyllogismBreakdown.startsWith(row.breakdown[lang])).toBe(true);
        }
      });
    }
  }

  it("the language defaults to English", () => {
    expect(evaluateScenario("sassata_vada")).toEqual(evaluateScenario("sassata_vada", "en"));
  });

  it("the three languages produce three distinct verdicts for the same scenario", () => {
    const set = new Set((["en", "pt", "es"] as const).map((l) => evaluateScenario("puggala_vada", l).verdict));
    expect(set.size).toBe(3);
  });

  it("an unknown scenario id degrades to the custom-claim fallback (any language)", () => {
    const expected = evaluateCustomClaim("");
    expect(evaluateScenario("does_not_exist")).toEqual(expected);
    expect(evaluateScenario("does_not_exist", "pt")).toEqual(expected);
    expect(expected.verdict).toBe(DEFAULT_VERDICT);
  });
});

describe("evaluateScenario: scenarios outside the hard-coded refutations and incomplete dossier data", () => {
  const added: DebateScenario[] = [];
  const addScenario = (s: DebateScenario) => {
    CanonicalScenarios.push(s);
    added.push(s);
  };
  const savedCtx: Record<string, unknown> = {};

  afterEach(() => {
    for (const s of added.splice(0)) {
      const i = CanonicalScenarios.indexOf(s);
      if (i >= 0) CanonicalScenarios.splice(i, 1);
    }
    for (const k of Object.keys(savedCtx)) {
      (AtthakathaOntology as any)[k] = savedCtx[k];
      delete savedCtx[k];
    }
  });

  const bare = (over: Partial<DebateScenario> = {}): DebateScenario => ({
    id: "custom_unlisted",
    source: "Test 0.0",
    title: { en: "T", pt: "T", es: "T" },
    claimText: { en: "c", pt: "c", es: "c" },
    ...over,
  });

  it("a scenario without a dedicated refutation keeps the placeholders and the 'unintelligible' verdict in each language", () => {
    addScenario(bare());
    const en = evaluateScenario("custom_unlisted", "en");
    expect(en).toEqual({
      verdict: "Aviññātatthaṃ (The Unintelligible)",
      history: "<strong>Opponent School:</strong> Unknown<br><br>Context loaded from Aṭṭhakathā.",
      metaLogic: "Applying standard binary evaluation (Law of Excluded Middle).",
      paradox: "Pending heuristic evaluation...",
      logic: "Pending formal syllogism structure...",
      pedagogicalAnalogy: "N/A",
      detailedSyllogismBreakdown: "N/A",
    });
    expect(evaluateScenario("custom_unlisted", "pt").verdict).toBe("Aviññātatthaṃ (O Ininteligível)");
    expect(evaluateScenario("custom_unlisted", "es").verdict).toBe("Aviññātatthaṃ (Lo Ininteligible)");
    expect(evaluateScenario("custom_unlisted", "pt").history).toBe(
      "<strong>Escola Oponente:</strong> Unknown<br><br>Context loaded from Aṭṭhakathā."
    );
    expect(evaluateScenario("custom_unlisted", "es").history).toBe(
      "<strong>Escuela Oponente:</strong> Unknown<br><br>Context loaded from Aṭṭhakathā."
    );
  });

  it("plain-string fields are used verbatim for opponent school, context and meta-logic", () => {
    addScenario(
      bare({
        opponentSchool: "Plain School" as any,
        commentaryContext: "Plain context" as any,
        metaLogic: "Plain meta" as any,
      })
    );
    const r = evaluateScenario("custom_unlisted", "pt");
    expect(r.history).toBe("<strong>Escola Oponente:</strong> Plain School<br><br>Plain context");
    expect(r.metaLogic).toBe("Plain meta");
  });

  it("localized fields fall back to English when the requested language is missing, then to the default text", () => {
    addScenario(
      bare({
        opponentSchool: { en: "EnSchool" },
        commentaryContext: { en: "EnCtx", pt: "" },
        metaLogic: {},
      })
    );
    const pt = evaluateScenario("custom_unlisted", "pt");
    // pt school missing -> en; pt context empty string -> en; metaLogic has neither -> default text
    expect(pt.history).toBe("<strong>Escola Oponente:</strong> EnSchool<br><br>EnCtx");
    expect(pt.metaLogic).toBe("Applying standard binary evaluation (Law of Excluded Middle).");
    const es = evaluateScenario("custom_unlisted", "es");
    expect(es.history).toBe("<strong>Escuela Oponente:</strong> EnSchool<br><br>EnCtx");
  });

  it("empty localized objects use the default texts", () => {
    addScenario(bare({ opponentSchool: {}, commentaryContext: {} }));
    expect(evaluateScenario("custom_unlisted", "en").history).toBe(
      "<strong>Opponent School:</strong> Unknown<br><br>Context loaded from Aṭṭhakathā."
    );
  });

  it("English puggala/kāla analogy and breakdown come from the Aṭṭhakathā ontology and degrade to 'N/A' when absent", () => {
    // ontology entry removed
    savedCtx["puggala"] = AtthakathaOntology["puggala"];
    savedCtx["kāla"] = AtthakathaOntology["kāla"];
    delete (AtthakathaOntology as any)["puggala"];
    delete (AtthakathaOntology as any)["kāla"];
    for (const id of ["puggala_vada", "kāla_vada"]) {
      const r = evaluateScenario(id, "en");
      expect(r.pedagogicalAnalogy).toBe("N/A");
      expect(r.detailedSyllogismBreakdown).toBe("N/A");
    }
    // entries present but without the optional fields
    (AtthakathaOntology as any)["puggala"] = { ...savedCtx["puggala"] as object, pedagogicalAnalogy: undefined, detailedSyllogismBreakdown: undefined };
    (AtthakathaOntology as any)["kāla"] = { ...savedCtx["kāla"] as object, pedagogicalAnalogy: undefined, detailedSyllogismBreakdown: undefined };
    for (const id of ["puggala_vada", "kāla_vada"]) {
      const r = evaluateScenario(id, "en");
      expect(r.pedagogicalAnalogy).toBe("N/A");
      expect(r.detailedSyllogismBreakdown).toBe("N/A");
    }
    // the localized pt/es texts do not depend on the ontology
    expect(evaluateScenario("puggala_vada", "pt").pedagogicalAnalogy.startsWith("Analogia da Carruagem")).toBe(true);
    expect(evaluateScenario("kāla_vada", "es").pedagogicalAnalogy.startsWith("Analogía de la Sombra")).toBe(true);
  });
});
