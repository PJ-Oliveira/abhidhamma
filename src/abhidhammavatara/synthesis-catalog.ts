import {
  CETASIKA_TILES_52,
  L,
  makeEdges,
  NIBBANA_TILE_1,
  RUPA_TILES_28,
} from "./synthesis-catalog-dhammas.js";
import type {
  CittaBhumiKey,
  CittaJatiKey,
  ParamatthaCategoryId,
  ParamatthaTileSpec,
} from "./synthesis-types.js";
import type { AvataraLang, LocalizedText } from "./types.js";

// ── Exact Sampayoga Helper Sets (Abhidhammāvatāra Ch. 1 & Ch. 3) ────────────

const UNIV_7 = ["ct_01", "ct_02", "ct_03", "ct_04", "ct_05", "ct_06", "ct_07"];
const OCC_ALL_6 = ["ct_08", "ct_09", "ct_10", "ct_11", "ct_12", "ct_13"];
const OCC_NO_PITI_5 = ["ct_08", "ct_09", "ct_10", "ct_11", "ct_13"];
const AKU_UNIV_4 = ["ct_14", "ct_15", "ct_16", "ct_17"];
const SOBHANA_UNIV_19 = [
  "ct_28", "ct_29", "ct_30", "ct_31", "ct_32", "ct_33", "ct_34",
  "ct_35", "ct_36", "ct_37", "ct_38", "ct_39", "ct_40", "ct_41",
  "ct_42", "ct_43", "ct_44", "ct_45", "ct_46",
];
const VIRATI_3 = ["ct_47", "ct_48", "ct_49"];
const APPAMANNA_2 = ["ct_50", "ct_51"];
const PANNA_1 = ["ct_52"];

function jhanaOccasionals(jhanaStage: 1 | 2 | 3 | 4 | 5): string[] {
  switch (jhanaStage) {
    case 1:
      return OCC_ALL_6; // vitakka, vicāra, adhimokkha, vīriya, pīti, chanda
    case 2:
      return ["ct_09", "ct_10", "ct_11", "ct_12", "ct_13"]; // -vitakka
    case 3:
      return ["ct_10", "ct_11", "ct_12", "ct_13"]; // -vitakka, -vicāra
    case 4:
    case 5:
      return ["ct_10", "ct_11", "ct_13"]; // adhimokkha, vīriya, chanda
  }
}

const DIV_CITTA_KUSALA = L("Kusala Citta (21 Cittas Kusala)", "Kusala Citta (21 Wholesome Consciousnesses)", "Kusala Citta (21 Cittas Kusala)");
const DIV_CITTA_AKUSALA = L("Akusala Citta (12 Cittas Akusala)", "Akusala Citta (12 Unwholesome Consciousnesses)", "Akusala Citta (12 Cittas Akusala)");
const DIV_CITTA_VIPAKA = L("Vipāka Citta (36 Consciências Resultantes)", "Vipāka Citta (36 Resultant Consciousnesses)", "Vipāka Citta (36 Conciencias Resultantes)");
const DIV_CITTA_KIRIYA = L("Kiriya Citta (20 Consciências Funcionais)", "Kiriya Citta (20 Functional Consciousnesses)", "Kiriya Citta (20 Conciencias Funcionales)");

interface CittaSpecInput {
  readonly num: number;
  readonly code: string;
  readonly jati: CittaJatiKey;
  readonly bhumi: CittaBhumiKey;
  readonly subId: string;
  readonly subLabel: LocalizedText;
  readonly paliName: string;
  readonly gloss: LocalizedText;
  readonly allowedCetasikas: readonly string[];
  readonly rasaNote: string;
  readonly padNote: LocalizedText;
}

function build89CittaTiles(): ParamatthaTileSpec[] {
  const specs: CittaSpecInput[] = [];
  let idx = 0;

  // Helper for the 8-fold Kāmāvacara Sahetuka pattern (Mahākusala / Mahāvipāka / Mahākiriya)
  const k8Configs = [
    { somanassa: true, nana: true, sasankharika: false, p: "Somanassasahagataṃ ñāṇasampayuttaṃ asaṅkhārikaṃ", pt: "com alegria, associada à sabedoria, espontânea", en: "with joy, associated with wisdom, unprompted", es: "con alegría, asociada a sabiduría, espontánea" },
    { somanassa: true, nana: true, sasankharika: true, p: "Somanassasahagataṃ ñāṇasampayuttaṃ sasaṅkhārikaṃ", pt: "com alegria, associada à sabedoria, instigada", en: "with joy, associated with wisdom, prompted", es: "con alegría, asociada a sabiduría, instigada" },
    { somanassa: true, nana: false, sasankharika: false, p: "Somanassasahagataṃ ñāṇavippayuttaṃ asaṅkhārikaṃ", pt: "com alegria, dissociada de sabedoria, espontânea", en: "with joy, dissociated from wisdom, unprompted", es: "con alegría, disociada de sabiduría, espontánea" },
    { somanassa: true, nana: false, sasankharika: true, p: "Somanassasahagataṃ ñāṇavippayuttaṃ sasaṅkhārikaṃ", pt: "com alegria, dissociada de sabedoria, instigada", en: "with joy, dissociated from wisdom, prompted", es: "con alegría, disociada de sabiduría, instigada" },
    { somanassa: false, nana: true, sasankharika: false, p: "Upekkhāsahagataṃ ñāṇasampayuttaṃ asaṅkhārikaṃ", pt: "com equanimidade, associada à sabedoria, espontânea", en: "with equanimity, associated with wisdom, unprompted", es: "con ecuanimidad, asociada a sabiduría, espontánea" },
    { somanassa: false, nana: true, sasankharika: true, p: "Upekkhāsahagataṃ ñāṇasampayuttaṃ sasaṅkhārikaṃ", pt: "com equanimidade, associada à sabedoria, instigada", en: "with equanimity, associated with wisdom, prompted", es: "con ecuanimidad, asociada a sabiduría, instigada" },
    { somanassa: false, nana: false, sasankharika: false, p: "Upekkhāsahagataṃ ñāṇavippayuttaṃ asaṅkhārikaṃ", pt: "com equanimidade, dissociada de sabedoria, espontânea", en: "with equanimity, dissociated from wisdom, unprompted", es: "con ecuanimidad, disociada de sabiduría, espontánea" },
    { somanassa: false, nana: false, sasankharika: true, p: "Upekkhāsahagataṃ ñāṇavippayuttaṃ sasaṅkhārikaṃ", pt: "com equanimidade, dissociada de sabedoria, instigada", en: "with equanimity, dissociated from wisdom, prompted", es: "con ecuanimidad, disociada de sabiduría, instigada" },
  ] as const;

  const jhana5Configs = [
    { st: 1 as const, p: "Vitakka-vicāra-pīti-sukha-ekaggatāsahitaṃ paṭhamajjhānaṃ", pt: "1º Jhāna (vitakka, vicāra, pīti, sukha, ekaggatā)", en: "1st Jhāna (vitakka, vicāra, pīti, sukha, ekaggatā)", es: "1º Jhāna (vitakka, vicāra, pīti, sukha, ekaggatā)" },
    { st: 2 as const, p: "Vicāra-pīti-sukha-ekaggatāsahitaṃ dutiyajjhānaṃ", pt: "2º Jhāna (vicāra, pīti, sukha, ekaggatā)", en: "2nd Jhāna (vicāra, pīti, sukha, ekaggatā)", es: "2º Jhāna (vicāra, pīti, sukha, ekaggatā)" },
    { st: 3 as const, p: "Pīti-sukha-ekaggatāsahitaṃ tatiyajjhānaṃ", pt: "3º Jhāna (pīti, sukha, ekaggatā)", en: "3rd Jhāna (pīti, sukha, ekaggatā)", es: "3º Jhāna (pīti, sukha, ekaggatā)" },
    { st: 4 as const, p: "Sukha-ekaggatāsahitaṃ catutthajjhānaṃ", pt: "4º Jhāna (sukha, ekaggatā)", en: "4th Jhāna (sukha, ekaggatā)", es: "4th Jhāna (sukha, ekaggatā)" },
    { st: 5 as const, p: "Upekkhā-ekaggatāsahitaṃ pañcamajjhānaṃ", pt: "5º Jhāna (upekkhā, ekaggatā)", en: "5th Jhāna (upekkhā, ekaggatā)", es: "5º Jhāna (upekkhā, ekaggatā)" },
  ] as const;

  const arupa4Configs = [
    { n: 1, p: "Ākāsānañcāyatana", pt: "Esfera do Espaço Infinito", en: "Base of Boundless Space", es: "Esfera del Espacio Infinito" },
    { n: 2, p: "Viññāṇañcāyatana", pt: "Esfera da Consciência Infinita", en: "Base of Boundless Consciousness", es: "Esfera de la Conciencia Infinita" },
    { n: 3, p: "Ākiñcaññāyatana", pt: "Esfera do Nada", en: "Base of Nothingness", es: "Esfera de la Nada" },
    { n: 4, p: "Nevasaññānāsaññāyatana", pt: "Esfera da Nem-Percepção-Nem-Não-Percepção", en: "Base of Neither-Perception-Nor-Non-Perception", es: "Esfera de Ni-Percepción-Ni-No-Percepción" },
  ] as const;

  const lokuttaraStages = [
    { n: 1, p: "Sotāpatti", pt: "Entrada na Correnteza", en: "Stream-Entry", es: "Entrada en la Corriente" },
    { n: 2, p: "Sakadāgāmi", pt: "Retorno Único", en: "Once-Returning", es: "Retorno Único" },
    { n: 3, p: "Anāgāmi", pt: "Não-Retorno", en: "Non-Returning", es: "No-Retorno" },
    { n: 4, p: "Arahatta", pt: "Arahatta (Consumação)", en: "Arahantship", es: "Arahatta" },
  ] as const;

  // ── I. 21 KUSALA CITTAS (Abhidhammāvatāra Ch. 1 opening order) ────────────
  const subKamKus = L("Kāmāvacara Kusala (8 Mahākusala)", "Kāmāvacara Kusala (8 Great Wholesome)", "Kāmāvacara Kusala (8 Mahākusala)");
  k8Configs.forEach((cfg, i) => {
    idx += 1;
    const occ = cfg.somanassa ? OCC_ALL_6 : OCC_NO_PITI_5;
    const allowed = [...UNIV_7, ...occ, ...SOBHANA_UNIV_19, ...VIRATI_3, ...APPAMANNA_2, ...(cfg.nana ? PANNA_1 : [])];
    specs.push({
      num: idx, code: `CK-MK${i + 1}`, jati: "kusala", bhumi: "kamavacara", subId: "kamavacara_kusala", subLabel: subKamKus,
      paliName: `${cfg.p} kāmāvacarakusalacittaṃ`,
      gloss: L(`Mahākusala ${i + 1}: ${cfg.pt}`, `Mahākusala ${i + 1}: ${cfg.en}`, `Mahākusala ${i + 1}: ${cfg.es}`),
      allowedCetasikas: allowed, rasaNote: `Pubbaṅgama · Javana (${allowed.length} cetasikas máx.)`,
      padNote: L("Atenção sábia e base cardíaca/mental", "Wise attention & mental/heart support", "Atención sabia y base mental"),
    });
  });

  const subRupKus = L("Rūpāvacara Kusala (5 Jhānas Kusala)", "Rūpāvacara Kusala (5 Wholesome Jhānas)", "Rūpāvacara Kusala (5 Jhānas Kusala)");
  jhana5Configs.forEach((jh) => {
    idx += 1;
    const occ = jhanaOccasionals(jh.st);
    const appa = jh.st <= 4 ? APPAMANNA_2 : [];
    const allowed = [...UNIV_7, ...occ, ...SOBHANA_UNIV_19, ...appa, ...PANNA_1];
    specs.push({
      num: idx, code: `CK-RK${jh.st}`, jati: "kusala", bhumi: "rupavacara", subId: "rupavacara_kusala", subLabel: subRupKus,
      paliName: `${jh.p} rūpāvacarakusalacittaṃ`,
      gloss: L(`Rūpāvacara Kusala — ${jh.pt}`, `Rūpāvacara Kusala — ${jh.en}`, `Rūpāvacara Kusala — ${jh.es}`),
      allowedCetasikas: allowed, rasaNote: `Appanā-javana · Jhāna ${jh.st}`,
      padNote: L("Sinal de contrapartida (paṭibhāga-nimitta)", "Counterpart sign (paṭibhāga-nimitta)", "Signo de contrapartida"),
    });
  });

  const subAruKus = L("Arūpāvacara Kusala (4 Imateriais Kusala)", "Arūpāvacara Kusala (4 Immaterial Wholesome)", "Arūpāvacara Kusala (4 Inmateriales Kusala)");
  arupa4Configs.forEach((ar) => {
    idx += 1;
    const allowed = [...UNIV_7, ...jhanaOccasionals(5), ...SOBHANA_UNIV_19, ...PANNA_1];
    specs.push({
      num: idx, code: `CK-AK${ar.n}`, jati: "kusala", bhumi: "arupavacara", subId: "arupavacara_kusala", subLabel: subAruKus,
      paliName: `${ar.p}-kusalacittaṃ`,
      gloss: L(`Arūpāvacara Kusala ${ar.n} — ${ar.pt}`, `Arūpāvacara Kusala ${ar.n} — ${ar.en}`, `Arūpāvacara Kusala ${ar.n} — ${ar.es}`),
      allowedCetasikas: allowed, rasaNote: "Arūpa-appanā (30 cetasikas)",
      padNote: L("Transcendência da forma e 5º jhāna", "Transcendence of matter & 5th jhāna", "Trascendencia de la forma"),
    });
  });

  const subLokKus = L("Lokuttara Kusala (4 Caminhos Supramundanos)", "Lokuttara Kusala (4 Supramundane Paths)", "Lokuttara Kusala (4 Senderos Supramundanos)");
  lokuttaraStages.forEach((lk) => {
    idx += 1;
    const allowed = [...UNIV_7, ...OCC_ALL_6, ...SOBHANA_UNIV_19, ...VIRATI_3, ...PANNA_1];
    specs.push({
      num: idx, code: `CK-MG${lk.n}`, jati: "kusala", bhumi: "lokuttara", subId: "lokuttara_magga", subLabel: subLokKus,
      paliName: `${lk.p}-maggacittaṃ`,
      gloss: L(`Caminho Supramundano ${lk.n}: ${lk.pt}`, `Supramundane Path ${lk.n}: ${lk.en}`, `Sendero Supramundano ${lk.n}: ${lk.es}`),
      allowedCetasikas: allowed, rasaNote: "Kilesa-samuccheda · Magga (36 cetasikas)",
      padNote: L("Gotrabhū/Vodāna tendo Nibbāna por objeto", "Change-of-lineage taking Nibbāna as object", "Gotrabhū tomando Nibbāna por objeto"),
    });
  });

  // ── II. 12 AKUSALA CITTAS ─────────────────────────────────────────────────
  const subLobha = L("Lobhamūla (8 Enraizadas na Avidez)", "Lobhamūla (8 Greed-Rooted)", "Lobhamūla (8 Enraizadas en Avidez)");
  const lobhaConfigs = [
    { som: true, ditthi: true, sas: false, p: "Somanassasahagataṃ diṭṭhigatasampayuttaṃ asaṅkhārikaṃ", pt: "com alegria, associada a visão incorreta, espontânea", en: "with joy, associated with wrong view, unprompted", es: "con alegría, con visión incorrecta, espontánea" },
    { som: true, ditthi: true, sas: true, p: "Somanassasahagataṃ diṭṭhigatasampayuttaṃ sasaṅkhārikaṃ", pt: "com alegria, associada a visão incorreta, instigada", en: "with joy, associated with wrong view, prompted", es: "con alegría, con visión incorrecta, instigada" },
    { som: true, ditthi: false, sas: false, p: "Somanassasahagataṃ diṭṭhigatavippayuttaṃ asaṅkhārikaṃ", pt: "com alegria, dissociada de visão, espontânea", en: "with joy, dissociated from view, unprompted", es: "con alegría, sin visión incorrecta, espontánea" },
    { som: true, ditthi: false, sas: true, p: "Somanassasahagataṃ diṭṭhigatavippayuttaṃ sasaṅkhārikaṃ", pt: "com alegria, dissociada de visão, instigada", en: "with joy, dissociated from view, prompted", es: "con alegría, sin visión incorrecta, instigada" },
    { som: false, ditthi: true, sas: false, p: "Upekkhāsahagataṃ diṭṭhigatasampayuttaṃ asaṅkhārikaṃ", pt: "com equanimidade, associada a visão incorreta, espontânea", en: "with equanimity, associated with wrong view, unprompted", es: "con ecuanimidad, con visión incorrecta, espontánea" },
    { som: false, ditthi: true, sas: true, p: "Upekkhāsahagataṃ diṭṭhigatasampayuttaṃ sasaṅkhārikaṃ", pt: "com equanimidade, associada a visão incorreta, instigada", en: "with equanimity, associated with wrong view, prompted", es: "con ecuanimidad, con visión incorrecta, instigada" },
    { som: false, ditthi: false, sas: false, p: "Upekkhāsahagataṃ diṭṭhigatavippayuttaṃ asaṅkhārikaṃ", pt: "com equanimidade, dissociada de visão, espontânea", en: "with equanimity, dissociated from view, unprompted", es: "con ecuanimidad, sin visión incorrecta, espontánea" },
    { som: false, ditthi: false, sas: true, p: "Upekkhāsahagataṃ diṭṭhigatavippayuttaṃ sasaṅkhārikaṃ", pt: "com equanimidade, dissociada de visão, instigada", en: "with equanimity, dissociated from view, prompted", es: "con ecuanimidad, sin visión incorrecta, instigada" },
  ] as const;

  lobhaConfigs.forEach((lc, i) => {
    idx += 1;
    const occ = lc.som ? OCC_ALL_6 : OCC_NO_PITI_5;
    const allowed = [
      ...UNIV_7, ...occ, ...AKU_UNIV_4, "ct_18",
      lc.ditthi ? "ct_19" : "ct_20",
      ...(lc.sas ? ["ct_25", "ct_26"] : []),
    ];
    specs.push({
      num: idx, code: `CA-LB${i + 1}`, jati: "akusala", bhumi: "kamavacara", subId: "lobhamula", subLabel: subLobha,
      paliName: `${lc.p} lobhamūlacittaṃ`,
      gloss: L(`Lobhamūla ${i + 1}: ${lc.pt}`, `Lobhamūla ${i + 1}: ${lc.en}`, `Lobhamūla ${i + 1}: ${lc.es}`),
      allowedCetasikas: allowed, rasaNote: "Akusala-javana · Lobha-hetu",
      padNote: L("Atenção imprópria a objeto aprazível", "Unwise attention to enticing object", "Atención impropia a objeto placentero"),
    });
  });

  const subDosa = L("Dosamūla (2 Enraizadas na Aversão)", "Dosamūla (2 Aversion-Rooted)", "Dosamūla (2 Enraizadas en Aversión)");
  [false, true].forEach((sas, i) => {
    idx += 1;
    const allowed = [
      ...UNIV_7, ...OCC_NO_PITI_5, ...AKU_UNIV_4,
      "ct_21", "ct_22", "ct_23", "ct_24",
      ...(sas ? ["ct_25", "ct_26"] : []),
    ];
    specs.push({
      num: idx, code: `CA-DS${i + 1}`, jati: "akusala", bhumi: "kamavacara", subId: "dosamula", subLabel: subDosa,
      paliName: `Domanassasahagataṃ paṭighasampayuttaṃ ${sas ? "sasaṅkhārikaṃ" : "asaṅkhārikaṃ"} dosamūlacittaṃ`,
      gloss: L(
        `Dosamūla ${i + 1}: com desprazer e aversão, ${sas ? "instigada" : "espontânea"}`,
        `Dosamūla ${i + 1}: with displeasure & aversion, ${sas ? "prompted" : "unprompted"}`,
        `Dosamūla ${i + 1}: con desagrado y aversión, ${sas ? "instigada" : "espontánea"}`
      ),
      allowedCetasikas: allowed, rasaNote: "Akusala-javana · Dosa-hetu",
      padNote: L("Motivo de irritação (āghātavatthu)", "Ground for annoyance (āghātavatthu)", "Motivo de irritación"),
    });
  });

  const subMoha = L("Mohamūla (2 Enraizadas na Delusão Pura)", "Mohamūla (2 Pure Delusion-Rooted)", "Mohamūla (2 Enraizadas en Ilusión)");
  idx += 1;
  specs.push({
    num: idx, code: "CA-MH1", jati: "akusala", bhumi: "kamavacara", subId: "mohamula", subLabel: subMoha,
    paliName: "Upekkhāsahagataṃ vicikicchāsampayuttaṃ mohamūlacittaṃ",
    gloss: L("Mohamūla 1: com equanimidade, associada à dúvida perplexa", "Mohamūla 1: with equanimity, associated with skeptical doubt", "Mohamūla 1: con ecuanimidad, asociada a duda"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_11", ...AKU_UNIV_4, "ct_27"],
    rasaNote: "Akusala-javana · 15 cetasikas (sem adhimokkha)",
    padNote: L("Atenção imprópria geradora de perplexidade", "Unwise attention breeding perplexity", "Atención impropia que genera duda"),
  });
  idx += 1;
  specs.push({
    num: idx, code: "CA-MH2", jati: "akusala", bhumi: "kamavacara", subId: "mohamula", subLabel: subMoha,
    paliName: "Upekkhāsahagataṃ uddhaccasampayuttaṃ mohamūlacittaṃ",
    gloss: L("Mohamūla 2: com equanimidade, associada à agitação", "Mohamūla 2: with equanimity, associated with restlessness", "Mohamūla 2: con ecuanimidad, asociada a agitación"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_10", "ct_11", ...AKU_UNIV_4],
    rasaNote: "Akusala-javana · 15 cetasikas (com adhimokkha)",
    padNote: L("Atenção imprópria à dispersão mental", "Unwise attention to distraction", "Atención impropia a la dispersión"),
  });

  // ── III. 36 VIPĀKA CITTAS ─────────────────────────────────────────────────
  const subAkuVip = L("Akusalavipāka Ahetuka (7 Sem Raiz Akusala)", "Akusalavipāka Ahetuka (7 Unwholesome-Resultant)", "Akusalavipāka Ahetuka (7 Resultantes Akusala)");
  const fiveSensesAku = [
    { c: "CV-AV1", p: "Upekkhāsahagataṃ cakkhuviññāṇaṃ (akusalavipāka)", pt: "Viññāṇa visual resultante akusala (upekkhā)", en: "Unwholesome-resultant eye-consciousness (upekkhā)", es: "Conciencia visual resultante akusala" },
    { c: "CV-AV2", p: "Upekkhāsahagataṃ sotaviññāṇaṃ (akusalavipāka)", pt: "Viññāṇa auditiva resultante akusala (upekkhā)", en: "Unwholesome-resultant ear-consciousness (upekkhā)", es: "Conciencia auditiva resultante akusala" },
    { c: "CV-AV3", p: "Upekkhāsahagataṃ ghānaviññāṇaṃ (akusalavipāka)", pt: "Viññāṇa olfativa resultante akusala (upekkhā)", en: "Unwholesome-resultant nose-consciousness (upekkhā)", es: "Conciencia olfativa resultante akusala" },
    { c: "CV-AV4", p: "Upekkhāsahagataṃ jivhāviññāṇaṃ (akusalavipāka)", pt: "Viññāṇa gustativa resultante akusala (upekkhā)", en: "Unwholesome-resultant tongue-consciousness (upekkhā)", es: "Conciencia gustativa resultante akusala" },
    { c: "CV-AV5", p: "Dukkhasahagataṃ kāyaviññāṇaṃ (akusalavipāka)", pt: "Viññāṇa tátil resultante akusala (dukkha)", en: "Unwholesome-resultant body-consciousness (painful)", es: "Conciencia táctil resultante akusala (dukkha)" },
  ] as const;
  fiveSensesAku.forEach((s) => {
    idx += 1;
    specs.push({
      num: idx, code: s.c, jati: "vipaka", bhumi: "kamavacara", subId: "akusalavipaka_ahetuka", subLabel: subAkuVip,
      paliName: s.p, gloss: L(s.pt, s.en, s.es), allowedCetasikas: UNIV_7,
      rasaNote: "Dassana/Savana/Phusana (7 universais apenas)",
      padNote: L("Claridade sensorial respectiva e objeto indesejável", "Respective sensitivity & undesirable object", "Sensibilidad respectiva y objeto indeseable"),
    });
  });
  idx += 1;
  specs.push({
    num: idx, code: "CV-AV6", jati: "vipaka", bhumi: "kamavacara", subId: "akusalavipaka_ahetuka", subLabel: subAkuVip,
    paliName: "Upekkhāsahagataṃ sampaṭicchanacittaṃ (akusalavipāka)",
    gloss: L("Citta receptor resultante akusala (sampaṭicchana)", "Unwholesome-resultant receiving consciousness", "Citta receptor resultante akusala"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_10"], rasaNote: "Sampaṭicchana-kicca (10 cetasikas)",
    padNote: L("Cessação imediata do viññāṇa sensorial akusala", "Immediate cessation of unwholesome sense-citta", "Cesación de la conciencia sensorial"),
  });
  idx += 1;
  specs.push({
    num: idx, code: "CV-AV7", jati: "vipaka", bhumi: "kamavacara", subId: "akusalavipaka_ahetuka", subLabel: subAkuVip,
    paliName: "Upekkhāsahagataṃ santīraṇacittaṃ (akusalavipāka)",
    gloss: L("Citta investigador resultante akusala (santīraṇa / paṭisandhi apāya)", "Unwholesome-resultant investigating consciousness", "Citta investigador resultante akusala"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_10"], rasaNote: "Santīraṇa / Apāya-paṭisandhi (10 cetasikas)",
    padNote: L("Base cardíaca e resultado de kamma akusala", "Heart-base & unwholesome kamma result", "Base cardíaca y resultado akusala"),
  });

  const subKusVipAh = L("Kusalavipāka Ahetuka (8 Sem Raiz Kusala)", "Kusalavipāka Ahetuka (8 Wholesome-Resultant Rootless)", "Kusalavipāka Ahetuka (8 Resultantes Kusala Sin Raíz)");
  const fiveSensesKus = [
    { c: "CV-KV1", p: "Upekkhāsahagataṃ cakkhuviññāṇaṃ (kusalavipāka)", pt: "Viññāṇa visual resultante kusala (upekkhā)", en: "Wholesome-resultant eye-consciousness (upekkhā)", es: "Conciencia visual resultante kusala" },
    { c: "CV-KV2", p: "Upekkhāsahagataṃ sotaviññāṇaṃ (kusalavipāka)", pt: "Viññāṇa auditiva resultante kusala (upekkhā)", en: "Wholesome-resultant ear-consciousness (upekkhā)", es: "Conciencia auditiva resultante kusala" },
    { c: "CV-KV3", p: "Upekkhāsahagataṃ ghānaviññāṇaṃ (kusalavipāka)", pt: "Viññāṇa olfativa resultante kusala (upekkhā)", en: "Wholesome-resultant nose-consciousness (upekkhā)", es: "Conciencia olfativa resultante kusala" },
    { c: "CV-KV4", p: "Upekkhāsahagataṃ jivhāviññāṇaṃ (kusalavipāka)", pt: "Viññāṇa gustativa resultante kusala (upekkhā)", en: "Wholesome-resultant tongue-consciousness (upekkhā)", es: "Conciencia gustativa resultante kusala" },
    { c: "CV-KV5", p: "Sukhasahagataṃ kāyaviññāṇaṃ (kusalavipāka)", pt: "Viññāṇa tátil resultante kusala (sukha)", en: "Wholesome-resultant body-consciousness (pleasant)", es: "Conciencia táctil resultante kusala (sukha)" },
  ] as const;
  fiveSensesKus.forEach((s) => {
    idx += 1;
    specs.push({
      num: idx, code: s.c, jati: "vipaka", bhumi: "kamavacara", subId: "kusalavipaka_ahetuka", subLabel: subKusVipAh,
      paliName: s.p, gloss: L(s.pt, s.en, s.es), allowedCetasikas: UNIV_7,
      rasaNote: "Dassana/Savana/Phusana (7 universais apenas)",
      padNote: L("Claridade sensorial respectiva e objeto desejável", "Respective sensitivity & desirable object", "Sensibilidad respectiva y objeto deseable"),
    });
  });
  idx += 1;
  specs.push({
    num: idx, code: "CV-KV6", jati: "vipaka", bhumi: "kamavacara", subId: "kusalavipaka_ahetuka", subLabel: subKusVipAh,
    paliName: "Upekkhāsahagataṃ sampaṭicchanacittaṃ (kusalavipāka)",
    gloss: L("Citta receptor resultante kusala (sampaṭicchana)", "Wholesome-resultant receiving consciousness", "Citta receptor resultante kusala"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_10"], rasaNote: "Sampaṭicchana-kicca (10 cetasikas)",
    padNote: L("Cessação imediata do viññāṇa sensorial kusala", "Immediate cessation of wholesome sense-citta", "Cesación de la conciencia sensorial"),
  });
  idx += 1;
  specs.push({
    num: idx, code: "CV-KV7", jati: "vipaka", bhumi: "kamavacara", subId: "kusalavipaka_ahetuka", subLabel: subKusVipAh,
    paliName: "Somanassasahagataṃ santīraṇacittaṃ (kusalavipāka)",
    gloss: L("Citta investigador resultante kusala com somanassa (santīraṇa)", "Joyful wholesome-resultant investigating consciousness", "Investigación resultante kusala con somanassa"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_10", "ct_12"], rasaNote: "Santīraṇa / Tadārammaṇa (11 cetasikas)",
    padNote: L("Objeto intensamente desejável na esfera sensual", "Exceptionally desirable sense-sphere object", "Objeto sumamente deseable"),
  });
  idx += 1;
  specs.push({
    num: idx, code: "CV-KV8", jati: "vipaka", bhumi: "kamavacara", subId: "kusalavipaka_ahetuka", subLabel: subKusVipAh,
    paliName: "Upekkhāsahagataṃ santīraṇacittaṃ (kusalavipāka)",
    gloss: L("Citta investigador resultante kusala equânime (upekkhā-santīraṇa)", "Equanimous wholesome-resultant investigating consciousness", "Investigación resultante kusala ecuánime"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_10"], rasaNote: "Santīraṇa / Sugati-ahetuka-paṭisandhi (10 cetasikas)",
    padNote: L("Objeto moderadamente desejável ou kamma kusala fraco", "Moderately desirable object or weak wholesome kamma", "Objeto deseable moderado"),
  });

  const subMahaVip = L("Mahāvipāka (8 Resultantes Sensuais com Raiz)", "Mahāvipāka (8 Great Sense-Sphere Resultants)", "Mahāvipāka (8 Resultantes Sensuales con Raíz)");
  k8Configs.forEach((cfg, i) => {
    idx += 1;
    const occ = cfg.somanassa ? OCC_ALL_6 : OCC_NO_PITI_5;
    // Note: Mahāvipāka never takes Virati or Appamaññā! Max 33 cetasikas.
    const allowed = [...UNIV_7, ...occ, ...SOBHANA_UNIV_19, ...(cfg.nana ? PANNA_1 : [])];
    specs.push({
      num: idx, code: `CV-MV${i + 1}`, jati: "vipaka", bhumi: "kamavacara", subId: "mahavipaka", subLabel: subMahaVip,
      paliName: `${cfg.p} mahāvipākacittaṃ`,
      gloss: L(`Mahāvipāka ${i + 1}: ${cfg.pt}`, `Mahāvipāka ${i + 1}: ${cfg.en}`, `Mahāvipāka ${i + 1}: ${cfg.es}`),
      allowedCetasikas: allowed, rasaNote: `Paṭisandhi/Bhavaṅga/Tadārammaṇa/Cuti (${allowed.length} cetasikas)`,
      padNote: L("Kamma kusala passado da esfera sensual", "Past sense-sphere wholesome kamma", "Kamma kusala pasado"),
    });
  });

  const subRupVip = L("Rūpāvacara Vipāka (5 Jhānas Resultantes)", "Rūpāvacara Vipāka (5 Fine-Material Resultants)", "Rūpāvacara Vipāka (5 Jhānas Resultantes)");
  jhana5Configs.forEach((jh) => {
    idx += 1;
    const occ = jhanaOccasionals(jh.st);
    const appa = jh.st <= 4 ? APPAMANNA_2 : [];
    const allowed = [...UNIV_7, ...occ, ...SOBHANA_UNIV_19, ...appa, ...PANNA_1];
    specs.push({
      num: idx, code: `CV-RV${jh.st}`, jati: "vipaka", bhumi: "rupavacara", subId: "rupavacara_vipaka", subLabel: subRupVip,
      paliName: `${jh.p} rūpāvacaravipākacittaṃ`,
      gloss: L(`Rūpāvacara Vipāka — ${jh.pt}`, `Rūpāvacara Vipāka — ${jh.en}`, `Rūpāvacara Vipāka — ${jh.es}`),
      allowedCetasikas: allowed, rasaNote: `Brahma-paṭisandhi/bhavaṅga/cuti · Jhāna ${jh.st}`,
      padNote: L("Jhāna kusala correspondente cultivado anteriormente", "Corresponding prior rūpāvacara kusala jhāna", "Jhāna kusala correspondiente"),
    });
  });

  const subAruVip = L("Arūpāvacara Vipāka (4 Imateriais Resultantes)", "Arūpāvacara Vipāka (4 Immaterial Resultants)", "Arūpāvacara Vipāka (4 Inmateriales Resultantes)");
  arupa4Configs.forEach((ar) => {
    idx += 1;
    const allowed = [...UNIV_7, ...jhanaOccasionals(5), ...SOBHANA_UNIV_19, ...PANNA_1];
    specs.push({
      num: idx, code: `CV-AR${ar.n}`, jati: "vipaka", bhumi: "arupavacara", subId: "arupavacara_vipaka", subLabel: subAruVip,
      paliName: `${ar.p}-vipākacittaṃ`,
      gloss: L(`Arūpāvacara Vipāka ${ar.n} — ${ar.pt}`, `Arūpāvacara Vipāka ${ar.n} — ${ar.en}`, `Arūpāvacara Vipāka ${ar.n} — ${ar.es}`),
      allowedCetasikas: allowed, rasaNote: "Arūpa-paṭisandhi/bhavaṅga/cuti (30 cetasikas)",
      padNote: L("Jhāna imaterial kusala correspondente", "Corresponding immaterial wholesome jhāna", "Jhāna inmaterial kusala correspondiente"),
    });
  });

  const subLokVip = L("Lokuttara Vipāka (4 Frutos Supramundanos)", "Lokuttara Vipāka (4 Supramundane Fruits)", "Lokuttara Vipāka (4 Frutos Supramundanos)");
  lokuttaraStages.forEach((lk) => {
    idx += 1;
    const allowed = [...UNIV_7, ...OCC_ALL_6, ...SOBHANA_UNIV_19, ...VIRATI_3, ...PANNA_1];
    specs.push({
      num: idx, code: `CV-PH${lk.n}`, jati: "vipaka", bhumi: "lokuttara", subId: "lokuttara_phala", subLabel: subLokVip,
      paliName: `${lk.p}-phalacittaṃ`,
      gloss: L(`Fruto Supramundano ${lk.n}: ${lk.pt}`, `Supramundane Fruit ${lk.n}: ${lk.en}`, `Fruto Supramundano ${lk.n}: ${lk.es}`),
      allowedCetasikas: allowed, rasaNote: "Paṭippassaddhi-phala · Nibbānārammaṇa (36 cetasikas)",
      padNote: L("Caminho supramundano imediatamente precedente (akālika)", "Immediately preceding Supramundane Path (timeless result)", "Sendero supramundano inmediatamente anterior"),
    });
  });

  // ── IV. 20 KIRIYA CITTAS ──────────────────────────────────────────────────
  const subAhKir = L("Ahetuka Kiriya (3 Funcionais Sem Raiz)", "Ahetuka Kiriya (3 Rootless Functional)", "Ahetuka Kiriya (3 Funcionales Sin Raíz)");
  idx += 1;
  specs.push({
    num: idx, code: "CR-AK1", jati: "kiriya", bhumi: "kamavacara", subId: "ahetuka_kiriya", subLabel: subAhKir,
    paliName: "Upekkhāsahagataṃ pañcadvārāvajjanacittaṃ",
    gloss: L("Advertência às Cinco Portas (pañcadvārāvajjana)", "Five-Door Adverting Consciousness", "Advertencia a las Cinco Puertas"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_10"], rasaNote: "Āvajjana-kicca · 5 portas (10 cetasikas)",
    padNote: L("Interrupção do bhavaṅga por impacto sensorial", "Arrest of bhavaṅga by sensory impingement", "Interrupción del bhavaṅga por impacto sensorial"),
  });
  idx += 1;
  specs.push({
    num: idx, code: "CR-AK2", jati: "kiriya", bhumi: "kamavacara", subId: "ahetuka_kiriya", subLabel: subAhKir,
    paliName: "Upekkhāsahagataṃ manodvārāvajjanacittaṃ",
    gloss: L("Advertência à Porta da Mente / Determinação (manodvārāvajjana)", "Mind-Door Adverting / Determining Consciousness", "Advertencia a la Puerta Mental"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_10", "ct_11"], rasaNote: "Āvajjana / Votthapana (11 cetasikas)",
    padNote: L("Interrupção do bhavaṅga ou investigação sensorial", "Arrest of bhavaṅga or sensory investigation", "Interrupción del bhavaṅga o investigación"),
  });
  idx += 1;
  specs.push({
    num: idx, code: "CR-AK3", jati: "kiriya", bhumi: "kamavacara", subId: "ahetuka_kiriya", subLabel: subAhKir,
    paliName: "Somanassasahagataṃ hasituppādacittaṃ",
    gloss: L("Produtora do Sorriso do Arahant (hasituppāda)", "Smile-Producing Consciousness of Arahants", "Productora de la Sonrisa del Arahant"),
    allowedCetasikas: [...UNIV_7, "ct_08", "ct_09", "ct_10", "ct_11", "ct_12"], rasaNote: "Arahanta-sitakiriya (12 cetasikas; sem chanda)",
    padNote: L("Base cardíaca do Arahant diante de objeto sutil na esfera sensual", "Heart-base of an Arahant viewing a sense-sphere motif", "Base cardíaca del Arahant"),
  });

  const subMahaKir = L("Mahākiriya (8 Funcionais Sensuais do Arahant)", "Mahākiriya (8 Great Sense-Sphere Functional)", "Mahākiriya (8 Funcionales Sensuales del Arahant)");
  k8Configs.forEach((cfg, i) => {
    idx += 1;
    const occ = cfg.somanassa ? OCC_ALL_6 : OCC_NO_PITI_5;
    // Mahākiriya takes Appamaññā, but not Virati (Arahants have already cut off all misconduct by Path!)
    const allowed = [...UNIV_7, ...occ, ...SOBHANA_UNIV_19, ...APPAMANNA_2, ...(cfg.nana ? PANNA_1 : [])];
    specs.push({
      num: idx, code: `CR-MK${i + 1}`, jati: "kiriya", bhumi: "kamavacara", subId: "mahakiriya", subLabel: subMahaKir,
      paliName: `${cfg.p} mahākiriyacittaṃ`,
      gloss: L(`Mahākiriya ${i + 1}: ${cfg.pt}`, `Mahākiriya ${i + 1}: ${cfg.en}`, `Mahākiriya ${i + 1}: ${cfg.es}`),
      allowedCetasikas: allowed, rasaNote: `Arahanta-javana (${allowed.length} cetasikas máx.)`,
      padNote: L("Fluxo purificado do Arahant sem geração de novo vipāka", "Purified continuum of an Arahant yielding no future vipāka", "Continuo purificado del Arahant"),
    });
  });

  const subRupKir = L("Rūpāvacara Kiriya (5 Jhānas Funcionais)", "Rūpāvacara Kiriya (5 Fine-Material Functional)", "Rūpāvacara Kiriya (5 Jhānas Funcionales)");
  jhana5Configs.forEach((jh) => {
    idx += 1;
    const occ = jhanaOccasionals(jh.st);
    const appa = jh.st <= 4 ? APPAMANNA_2 : [];
    const allowed = [...UNIV_7, ...occ, ...SOBHANA_UNIV_19, ...appa, ...PANNA_1];
    specs.push({
      num: idx, code: `CR-RK${jh.st}`, jati: "kiriya", bhumi: "rupavacara", subId: "rupavacara_kiriya", subLabel: subRupKir,
      paliName: `${jh.p} rūpāvacarakiriyacittaṃ`,
      gloss: L(`Rūpāvacara Kiriya — ${jh.pt}`, `Rūpāvacara Kiriya — ${jh.en}`, `Rūpāvacara Kiriya — ${jh.es}`),
      allowedCetasikas: allowed, rasaNote: `Arahanta-appanā · Jhāna ${jh.st}`,
      padNote: L("Domínio meditativo do Arahant na esfera da forma", "Meditative mastery of an Arahant in fine-material jhāna", "Maestría meditativa del Arahant"),
    });
  });

  const subAruKir = L("Arūpāvacara Kiriya (4 Imateriais Funcionais)", "Arūpāvacara Kiriya (4 Immaterial Functional)", "Arūpāvacara Kiriya (4 Inmateriales Funcionales)");
  arupa4Configs.forEach((ar) => {
    idx += 1;
    const allowed = [...UNIV_7, ...jhanaOccasionals(5), ...SOBHANA_UNIV_19, ...PANNA_1];
    specs.push({
      num: idx, code: `CR-AR${ar.n}`, jati: "kiriya", bhumi: "arupavacara", subId: "arupavacara_kiriya", subLabel: subAruKir,
      paliName: `${ar.p}-kiriyacittaṃ`,
      gloss: L(`Arūpāvacara Kiriya ${ar.n} — ${ar.pt}`, `Arūpāvacara Kiriya ${ar.n} — ${ar.en}`, `Arūpāvacara Kiriya ${ar.n} — ${ar.es}`),
      allowedCetasikas: allowed, rasaNote: "Arahanta-arūpa-appanā (30 cetasikas)",
      padNote: L("Absorção imaterial funcional do Arahant", "Functional immaterial absorption of an Arahant", "Absorción inmaterial funcional del Arahant"),
    });
  });

  return specs.map((sp) => {
    const divId = `citta_${sp.jati}`;
    const divLabel =
      sp.jati === "kusala"
        ? DIV_CITTA_KUSALA
        : sp.jati === "akusala"
          ? DIV_CITTA_AKUSALA
          : sp.jati === "vipaka"
            ? DIV_CITTA_VIPAKA
            : DIV_CITTA_KIRIYA;

    const lakText = L(
      `Conhecer distintivamente o objeto (visayavijānana · ${sp.jati.toUpperCase()} · ${sp.bhumi})`,
      `Cognizing the object distinctly (visayavijānana · ${sp.jati.toUpperCase()} · ${sp.bhumi})`,
      `Conocer distintivamente el objeto (visayavijānana · ${sp.jati.toUpperCase()} · ${sp.bhumi})`
    );
    const rasaText = L(
      `Precursora e soberana dos fatores concomitantes (${sp.rasaNote})`,
      `Forerunner and sovereign of concomitant factors (${sp.rasaNote})`,
      `Precursora y soberana de los factores concomitantes (${sp.rasaNote})`
    );
    const paccText = L(
      "Continuidade ininterrupta do fluxo cognitivo (sandahana) em co-emergência com cetasikas",
      "Uninterrupted cognitive continuity (sandahana) co-arising with cetasikas",
      "Continuidad cognitiva ininterrumpida (sandahana) con cetasikas"
    );

    return {
      id: `ci_${String(sp.num).padStart(2, "0")}`,
      code: sp.code,
      chapterRef: 1,
      paliName: sp.paliName,
      gloss: sp.gloss,
      sabhavaLakkhana: lakText,
      hierarchy: {
        category: "citta",
        divisionId: divId,
        divisionLabel: divLabel,
        subgroupId: sp.subId,
        subgroupLabel: sp.subLabel,
      },
      edges: makeEdges(
        "citta_sovereign",
        `Visayavijānana · ${sp.bhumi}`,
        lakText,
        sp.rasaNote,
        rasaText,
        `Sandahana · ${sp.allowedCetasikas.length} Cetasikā`,
        paccText,
        `Nāmarūpa / ${sp.jati}`,
        sp.padNote
      ),
      profile: {
        kind: "citta",
        cittaIndex: sp.num,
        jati: sp.jati,
        bhumi: sp.bhumi,
        allowedCetasikaIds: sp.allowedCetasikas,
      },
    };
  });
}

export { L };

export const CITTA_TILES_89: readonly ParamatthaTileSpec[] = build89CittaTiles();

export const PARAMATTHA_TILES_170: readonly ParamatthaTileSpec[] = [
  ...CITTA_TILES_89,
  ...CETASIKA_TILES_52,
  ...RUPA_TILES_28,
  NIBBANA_TILE_1,
];

export const PARAMATTHA_TILE_MAP: ReadonlyMap<string, ParamatthaTileSpec> = new Map(
  PARAMATTHA_TILES_170.map((tile) => [tile.id, tile])
);

export const CATEGORY_LABELS: Readonly<Record<ParamatthaCategoryId, LocalizedText>> = {
  citta: L("Citta (89)", "Citta — Consciousnesses (89)", "Citta (89)"),
  cetasika: L("Cetasika (52)", "Cetasika — Mental Factors (52)", "Cetasika (52)"),
  rupa: L("Rūpa — Realidades Materiais (28)", "Rūpa — Material Realities (28)", "Rūpa — Realidades Materiales (28)"),
  nibbana: L("Nibbāna — Realidade Incondicionada (1)", "Nibbāna — Unconditioned Reality (1)", "Nibbāna — Realidad Incondicionada (1)"),
};

// ── Cascading Hierarchical Filter & Diacritic-Insensitive Quick Search ──────

export interface CascadeFilterState {
  readonly category: ParamatthaCategoryId | "all";
  readonly divisionId: string | "all";
  readonly subgroupId: string | "all";
  readonly query: string;
}

export interface FilterOptionItem {
  readonly id: string;
  readonly label: string;
  readonly count: number;
}

export function foldPaliSearch(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function getCascadeFilterOptions(
  filter: CascadeFilterState,
  lang: AvataraLang
): {
  readonly divisions: readonly FilterOptionItem[];
  readonly subgroups: readonly FilterOptionItem[];
} {
  const afterCat =
    filter.category === "all"
      ? PARAMATTHA_TILES_170
      : PARAMATTHA_TILES_170.filter((t) => t.hierarchy.category === filter.category);

  const divMap = new Map<string, { label: string; count: number }>();
  for (const t of afterCat) {
    const prev = divMap.get(t.hierarchy.divisionId);
    if (prev) {
      prev.count += 1;
    } else {
      divMap.set(t.hierarchy.divisionId, {
        label: t.hierarchy.divisionLabel[lang],
        count: 1,
      });
    }
  }

  const afterDiv =
    filter.divisionId === "all"
      ? afterCat
      : afterCat.filter((t) => t.hierarchy.divisionId === filter.divisionId);

  const subMap = new Map<string, { label: string; count: number }>();
  for (const t of afterDiv) {
    const prev = subMap.get(t.hierarchy.subgroupId);
    if (prev) {
      prev.count += 1;
    } else {
      subMap.set(t.hierarchy.subgroupId, {
        label: t.hierarchy.subgroupLabel[lang],
        count: 1,
      });
    }
  }

  return {
    divisions: [...divMap.entries()].map(([id, v]) => ({ id, label: v.label, count: v.count })),
    subgroups: [...subMap.entries()].map(([id, v]) => ({ id, label: v.label, count: v.count })),
  };
}

export function filterCatalogTiles(
  filter: CascadeFilterState,
  lang: AvataraLang
): ParamatthaTileSpec[] {
  const q = foldPaliSearch(filter.query);

  return PARAMATTHA_TILES_170.filter((tile) => {
    if (filter.category !== "all" && tile.hierarchy.category !== filter.category) {
      return false;
    }
    if (filter.divisionId !== "all" && tile.hierarchy.divisionId !== filter.divisionId) {
      return false;
    }
    if (filter.subgroupId !== "all" && tile.hierarchy.subgroupId !== filter.subgroupId) {
      return false;
    }
    if (!q) return true;

    const haystack = foldPaliSearch(
      [
        tile.code,
        tile.paliName,
        tile.gloss[lang],
        tile.sabhavaLakkhana[lang],
        tile.edges.top.paliLabel,
        tile.edges.right.paliLabel,
        tile.edges.bottom.paliLabel,
        tile.edges.left.paliLabel,
      ].join(" ")
    );
    return haystack.includes(q);
  });
}
