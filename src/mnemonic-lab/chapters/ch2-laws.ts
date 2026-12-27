// ============================================================================
// CHAPTER 2 (SUPPLEMENT) — LAWS OF THE CETASIKAPARICCHEDA (AS II.1, 19, 33–34, 42, 52)
// ============================================================================
// Covers the 4 marks of Sampayoga, the 11 Aniyata vs. 41 Niyata, the exclusion
// counts (89-mode) of the 6 Pakiṇṇakas, the 14 Sabbākusalayogino, and differential laws.
// Total: 12 supplementary items 100% faithful to the mūla.
// ============================================================================

import type { NaryChallengeItem } from "../nary-chapters-data.js";

export const CHAPTER_2_LAWS_ITEMS: readonly NaryChallengeItem[] = [
  // ── 4 MARKS OF SAMPAYOGA (AS II.1) ────────────────────────────────────────
  {
    id: "cet:law:1",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.1",
    code: "Cet-L01",
    pali: "Ekuppāda (Sampayogalakkhaṇa #1)",
    name: {
      pt: "Marca 1 · Surgimento Simultâneo (Ekuppāda)",
      en: "Mark 1 · Simultaneous Arising (Ekuppāda)",
      es: "Marca 1 · Surgimiento Simultáneo (Ekuppāda)",
    },
    formulaNote: {
      pt: "AS II.1 (Ekuppādanirodhā ca): Todo Cetasika nasce no exato submomento uppāda da Citta a que está associado.",
      en: "AS II.1 (Ekuppādanirodhā ca): Every Cetasika arises at the exact uppāda sub-moment of its associated Citta.",
      es: "AS II.1 (Ekuppādanirodhā ca): Todo Cetasika nace en el submomento uppāda exacto de su Citta asociado.",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "sampayoga_marks4",
    switches: { lens: "laws", lawGroup: "sampayoga_marks4", slot: 1, metric: 4 },
  },
  {
    id: "cet:law:2",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.1",
    code: "Cet-L02",
    pali: "Ekanirodha (Sampayogalakkhaṇa #2)",
    name: {
      pt: "Marca 2 · Cessação Simultânea (Ekanirodha)",
      en: "Mark 2 · Simultaneous Cessation (Ekanirodha)",
      es: "Marca 2 · Cesación Simultánea (Ekanirodha)",
    },
    formulaNote: {
      pt: "AS II.1: Todo Cetasika cessa no exato submomento bhaṅga junto com seu Citta (nenhum cetasika sobrevive após o citta).",
      en: "AS II.1: Every Cetasika ceases at the exact bhaṅga sub-moment together with its Citta.",
      es: "AS II.1: Todo Cetasika cesa en el submomento bhaṅga exacto junto con su Citta (ningún cetasika sobrevive al citta).",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "sampayoga_marks4",
    switches: { lens: "laws", lawGroup: "sampayoga_marks4", slot: 2, metric: 4 },
  },
  {
    id: "cet:law:3",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.1",
    code: "Cet-L03",
    pali: "Ekālambaṇa (Sampayogalakkhaṇa #3)",
    name: {
      pt: "Marca 3 · Mesmo Objeto (Ekālambaṇa)",
      en: "Mark 3 · Same Object (Ekālambaṇa)",
      es: "Marca 3 · Mismo Objeto (Ekālambaṇa)",
    },
    formulaNote: {
      pt: "AS II.1 (Ekālambaṇavatthukā): Citta e todos os seus Cetasikas apreendem rigorosamente o mesmo objeto (Ārammaṇa).",
      en: "AS II.1 (Ekālambaṇavatthukā): Citta and all its Cetasikas apprehend the exact same object (Ārammaṇa).",
      es: "AS II.1 (Ekālambaṇavatthukā): Citta y todos sus Cetasikas aprehenden exactamente el mismo objeto.",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "sampayoga_marks4",
    switches: { lens: "laws", lawGroup: "sampayoga_marks4", slot: 3, metric: 4 },
  },
  {
    id: "cet:law:4",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.1",
    code: "Cet-L04",
    pali: "Ekavatthuka (Sampayogalakkhaṇa #4)",
    name: {
      pt: "Marca 4 · Mesma Base Física (Ekavatthuka)",
      en: "Mark 4 · Same Physical Base (Ekavatthuka)",
      es: "Marca 4 · Misma Base Física (Ekavatthuka)",
    },
    formulaNote: {
      pt: "AS II.1: Quando há base física (Pañcavokāra), Citta e seus Cetasikas apoiam-se na mesma base (Vatthu).",
      en: "AS II.1: Whenever a physical base is present (Pañcavokāra), Citta and its Cetasikas depend on the same base (Vatthu).",
      es: "AS II.1: Cuando existe base física (Pañcavokāra), Citta y sus Cetasikas dependen de la misma base (Vatthu).",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "sampayoga_marks4",
    switches: { lens: "laws", lawGroup: "sampayoga_marks4", slot: 4, metric: 4 },
  },

  // ── 6 EXCLUSION LAWS OF THE PAKIṆṆAKAS (AS II.19 · 121 & 89 MODES) ────────
  {
    id: "cet:law:5",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.13, 19",
    code: "Cet-L05",
    pali: "Vitakka-vajjita (66 Vajjita · 55 Sahita)",
    name: {
      pt: "Exclusão 1 · Vitakka (Exclui 66 → 55 Cittas)",
      en: "Exclusion 1 · Vitakka (Excludes 66 → 55 Cittas)",
      es: "Exclusión 1 · Vitakka (Excluye 66 → 55 Cittas)",
    },
    formulaNote: {
      pt: "AS II.19 (Chasaṭṭhi): 121 − 66 (10 sentidos + 56 Jhānas 2.º–5.º) = 55 Cittas (44 Kāma + 11 do 1.º Jhāna).",
      en: "AS II.19 (Chasaṭṭhi): 121 − 66 (10 sense-cittas + 56 2nd–5th Jhānas) = 55 Cittas (44 Kāma + 11 1st-Jhāna).",
      es: "AS II.19 (Chasaṭṭhi): 121 − 66 (10 sentidos + 56 Jhānas 2.º–5.º) = 55 Cittas (44 Kāma + 11 del 1.er Jhāna).",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "pakinnaka_excl6",
    switches: { lens: "laws", lawGroup: "pakinnaka_excl6", slot: 1, metric: 66 },
  },
  {
    id: "cet:law:6",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.14, 19",
    code: "Cet-L06",
    pali: "Vicāra-vajjita (55 Vajjita · 66 [58] Sahita)",
    name: {
      pt: "Exclusão 2 · Vicāra (Exclui 55 → 66 [58] Cittas)",
      en: "Exclusion 2 · Vicāra (Excludes 55 → 66 [58] Cittas)",
      es: "Exclusión 2 · Vicāra (Excluye 55 → 66 [58] Cittas)",
    },
    formulaNote: {
      pt: "AS II.19 (Pañcapaññāsa): 121 − 55 (10 sentidos + 45 Jhānas 3.º–5.º) = 66 Cittas [58 no modo 89].",
      en: "AS II.19 (Pañcapaññāsa): 121 − 55 (10 sense-cittas + 45 3rd–5th Jhānas) = 66 Cittas [58 in 89-mode].",
      es: "AS II.19 (Pañcapaññāsa): 121 − 55 (10 sentidos + 45 Jhānas 3.º–5.º) = 66 Cittas [58 en 89].",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "pakinnaka_excl6",
    switches: { lens: "laws", lawGroup: "pakinnaka_excl6", slot: 2, metric: 55 },
  },
  {
    id: "cet:law:7",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.15, 19",
    code: "Cet-L07",
    pali: "Adhimokkha-vajjita (11 Vajjita · 110 [78] Sahita)",
    name: {
      pt: "Exclusão 3 · Adhimokkha (Exclui 11 → 110 [78] Cittas)",
      en: "Exclusion 3 · Adhimokkha (Excludes 11 → 110 [78] Cittas)",
      es: "Exclusión 3 · Adhimokkha (Excluye 11 → 110 [78] Cittas)",
    },
    formulaNote: {
      pt: "AS II.19 (Ekādasa): Exclui apenas 11 (10 sentidos + #11 Vicikicchā) → 110 em 121 [78 em 89]!",
      en: "AS II.19 (Ekādasa): Excludes only 11 (10 sense-cittas + #11 Doubt) → 110 of 121 [78 of 89]!",
      es: "AS II.19 (Ekādasa): Excluye solo 11 (10 sentidos + #11 Vicikicchā) → 110 de 121 [78 de 89].",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "pakinnaka_excl6",
    switches: { lens: "laws", lawGroup: "pakinnaka_excl6", slot: 3, metric: 11 },
  },
  {
    id: "cet:law:8",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.16, 19",
    code: "Cet-L08",
    pali: "Vīriya-vajjita (16 Vajjita · 105 [73] Sahita)",
    name: {
      pt: "Exclusão 4 · Vīriya (Exclui 16 → 105 [73] Cittas)",
      en: "Exclusion 4 · Vīriya (Excludes 16 → 105 [73] Cittas)",
      es: "Exclusión 4 · Vīriya (Excluye 16 → 105 [73] Cittas)",
    },
    formulaNote: {
      pt: "AS II.19 (Soḷasa): Exclui 16 Avīriya (15 Ahetuka-vipāka + Pañcadvārāvajjana #28) → 105 em 121 [73 em 89].",
      en: "AS II.19 (Soḷasa): Excludes 16 energy-free (15 Ahetuka-vipāka + 5-door adverting #28) → 105 of 121 [73 of 89].",
      es: "AS II.19 (Soḷasa): Excluye 16 Avīriya (15 Ahetuka-vipāka + Pañcadvārāvajjana #28) → 105 de 121 [73 de 89].",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "pakinnaka_excl6",
    switches: { lens: "laws", lawGroup: "pakinnaka_excl6", slot: 4, metric: 16 },
  },
  {
    id: "cet:law:9",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.17, 19",
    code: "Cet-L09",
    pali: "Pīti-vajjita (70 Vajjita · 51 [35] Sahita)",
    name: {
      pt: "Exclusão 5 · Pīti (Exclui 70 → 51 [35] Cittas)",
      en: "Exclusion 5 · Pīti (Excludes 70 → 51 [35] Cittas)",
      es: "Exclusión 5 · Pīti (Excluye 70 → 51 [35] Cittas)",
    },
    formulaNote: {
      pt: "AS II.19 (Sattati): 121 − 70 (Domanassa + Upekkhā + Kāyaviññāṇa + 11 do 4.º Jhāna) = 51 [35 em 89].",
      en: "AS II.19 (Sattati): 121 − 70 (Domanassa + Upekkhā + Body-cittas + 11 4th-Jhāna) = 51 [35 of 89].",
      es: "AS II.19 (Sattati): 121 − 70 (Domanassa + Upekkhā + Kāyaviññāṇa + 11 del 4.º Jhāna) = 51 [35 de 89].",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "pakinnaka_excl6",
    switches: { lens: "laws", lawGroup: "pakinnaka_excl6", slot: 5, metric: 70 },
  },
  {
    id: "cet:law:10",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.18–19",
    code: "Cet-L10",
    pali: "Chanda-vajjita (20 Vajjita · 101 [69] Sahita)",
    name: {
      pt: "Exclusão 6 · Chanda (Exclui 20 → 101 [69] Cittas)",
      en: "Exclusion 6 · Chanda (Excludes 20 → 101 [69] Cittas)",
      es: "Exclusión 6 · Chanda (Excluye 20 → 101 [69] Cittas)",
    },
    formulaNote: {
      pt: "AS II.19 (Vīsati): Exclui 20 (18 Ahetuka + 2 Mohamūla) → 101 em 121 [69 em 89].",
      en: "AS II.19 (Vīsati): Excludes 20 (18 Ahetuka + 2 Mohamūla) → 101 of 121 [69 of 89].",
      es: "AS II.19 (Vīsati): Excluye 20 (18 Ahetuka + 2 Mohamūla) → 101 de 121 [69 de 89].",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "pakinnaka_excl6",
    switches: { lens: "laws", lawGroup: "pakinnaka_excl6", slot: 6, metric: 20 },
  },

  // ── GLOBAL LAWS: ANIYATA (11) vs. NIYATA (41) & 14 SABBĀKUSALAYOGINO ──────
  {
    id: "cet:law:11",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.33–34",
    code: "Cet-L11",
    pali: "Aniyatayogino (11 = 9 Nānā + 2 Saha) vs. Niyatayogino (41)",
    name: {
      pt: "Lei da Regularidade · 11 Aniyata vs. 41 Niyata",
      en: "Regularity Law · 11 Occasional (Aniyata) vs. 41 Fixed (Niyata)",
      es: "Ley de Regularidad · 11 Aniyata vs. 41 Niyata",
    },
    formulaNote: {
      pt: "AS II.33–34: 9 ocasionais separados (Issā, Macchariya, Kukkucca, 3 Viratis, 2 Appamaññās, Māna) + 2 juntos (Thīna-Middha) = 11; 41 fixos.",
      en: "AS II.33–34: 9 separate occasionals (Envy, Stinginess, Remorse, 3 Viratis, 2 Appamaññās, Conceit) + 2 together (Sloth-Torpor) = 11; 41 fixed.",
      es: "AS II.33–34: 9 ocasionales separados (Issā, Macchariya, Kukkucca, 3 Viratis, 2 Appamaññās, Māna) + 2 juntos (Thīna-Middha) = 11 Aniyata; 41 Niyata fijos.",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "regularity_laws",
    switches: { lens: "laws", lawGroup: "regularity_laws", slot: 1, metric: 11 },
  },
  {
    id: "cet:law:12",
    chapter: 2,
    submatrix: "cetasika_laws",
    asRef: "AS II.42, 52",
    code: "Cet-L12",
    pali: "Sabbākusalayogino (14) & Saṅgaha-bheda (AS II.42, 52)",
    name: {
      pt: "Lei dos 14 Cetasikas Akusala & Fatores Diferenciais",
      en: "14 All-Unwholesome Associates & Differential Factors Law",
      es: "14 Cetasikas Akusala Universales y Ley Diferencial",
    },
    formulaNote: {
      pt: "AS II.52: Em todas as 12 Akusalas surgem 14 comuns (10 Aññasamānā excl. Pīti/Chanda/Adhimokkha-em-#11 + 4 Mohacatukka; em #11+#12 = 15).",
      en: "AS II.52: 14 common factors span all 12 Akusalas (10 Aññasamānā + 4 Mohacatukka); AS II.42 defines Virati/Appamaññā/Paññā/Pīti as Kāma differentiators.",
      es: "AS II.52: En los 12 Akusala surgen 14 comunes (10 Aññasamānā sin Pīti/Chanda/Adhimokkha-en-#11 + 4 Mohacatukka; en #11+#12 = 15).",
    },
    primaryGroup: "cetasika_laws",
    secondaryGroup: "regularity_laws",
    switches: { lens: "laws", lawGroup: "regularity_laws", slot: 2, metric: 14 },
  },
];
