import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { mountLab, setLevel, settle } from "./cov-mnui-helpers.js";

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  await settle();
});

type Sw = Record<string, string | number>;

describe("Mnemonic Lab UI - Pāli label formatters", () => {
  it("formatHetuPali / formatParamatthaPali / formatBhumiPali / formatJatiPali map each enum to its exact Pāli label", () => {
    const ui = mountLab("pt").ui as any;
    expect(ui.formatHetuPali("ahetuka")).toBe("Ahetuka");
    expect(ui.formatHetuPali("ekahetuka")).toBe("Ekahetuka");
    expect(ui.formatHetuPali("dvihetuka")).toBe("Dvihetuka");
    expect(ui.formatHetuPali("tihetuka")).toBe("Tihetuka");
    expect(ui.formatHetuPali(undefined)).toBe("—");
    expect(ui.formatParamatthaPali("citta")).toBe("CITTA");
    expect(ui.formatParamatthaPali("cetasika")).toBe("CETASIKA");
    expect(ui.formatParamatthaPali("rupa")).toBe("RŪPA");
    expect(ui.formatParamatthaPali("nibbana")).toBe("NIBBĀNA");
    expect(ui.formatBhumiPali("kama")).toBe("Kāmāvacara");
    expect(ui.formatBhumiPali("rupa")).toBe("Rūpāvacara");
    expect(ui.formatBhumiPali("arupa")).toBe("Arūpāvacara");
    expect(ui.formatBhumiPali("lokuttara")).toBe("Lokuttara");
    expect(ui.formatJatiPali("akusala")).toBe("Akusala");
    expect(ui.formatJatiPali("kusala")).toBe("Kusala");
    expect(ui.formatJatiPali("vipaka")).toBe("Vipāka");
    expect(ui.formatJatiPali("kiriya")).toBe("Kiriya");
  });

  it("formatCanonicalGroupName handles empty, mapped and unmapped names", () => {
    const ui = mountLab("pt").ui as any;
    expect(ui.formatCanonicalGroupName(undefined)).toBe("—");
    expect(ui.formatCanonicalGroupName("")).toBe("—");
    expect(ui.formatCanonicalGroupName("lobha")).toBe("Lobha-tika");
    expect(ui.formatCanonicalGroupName("zz_yy_xx")).toBe("Zz yy xx");
  });

  it("stripPromptSpoilers removes numeric parentheticals but keeps the text when stripping would leave <3 chars", () => {
    const ui = mountLab("pt").ui as any;
    expect(ui.stripPromptSpoilers("Sampayoga (52 Cetasikas)")).toBe("Sampayoga");
    expect(ui.stripPromptSpoilers("Título [12] longo")).toBe("Título longo");
    expect(ui.stripPromptSpoilers("(12)")).toBe("(12)");
    expect(ui.stripPromptSpoilers("Hetu — 6 Raízes")).toBe("Hetu");
  });

  it("formatNaryParamKey translates known keys per language and echoes unknown keys", () => {
    const pt = mountLab("pt").ui as any;
    const en = mountLab("en").ui as any;
    const es = mountLab("es").ui as any;
    expect(pt.formatNaryParamKey("lens")).toBe("Método (Naya)");
    expect(en.formatNaryParamKey("lens")).toBe("Method (Naya)");
    expect(es.formatNaryParamKey("sphere")).toBe("Esfera / Clase");
    expect(pt.formatNaryParamKey("bogusKey")).toBe("bogusKey");
  });

  it("formatNaryParamVal covers special-cased keys, array/loc maps, fallbacks and undefined", () => {
    const pt = mountLab("pt").ui as any;
    const en = mountLab("en").ui as any;
    expect(pt.formatNaryParamVal("x", undefined)).toBe("—");
    expect(pt.formatNaryParamVal("x", null)).toBe("—");
    expect(pt.formatNaryParamVal("maxJhana", 0)).toBe("Upacāra-samādhi");
    expect(pt.formatNaryParamVal("sphere", "mahaggata")).toBe("Mahaggata");
    expect(pt.formatNaryParamVal("sub", "dosa")).toBe("Dosa-catukka");
    expect(pt.formatNaryParamVal("root", "dosa")).toBe("Dosa-mūla");
    expect(pt.formatNaryParamVal("root", "lobha")).toBe("Lobha-mūla");
    for (const k of ["realDhamma", "realClass", "sabhava"]) {
      expect(pt.formatNaryParamVal(k, "dosa")).toBe("Dosa");
      expect(pt.formatNaryParamVal(k, "lobha")).toBe("Lobha");
      expect(pt.formatNaryParamVal(k, "moha")).toBe("Moha");
      expect(pt.formatNaryParamVal(k, "thina")).toBe("Thīna");
      expect(pt.formatNaryParamVal(k, "panna")).toBe("Paññā");
    }
    expect(pt.formatNaryParamVal("sabhava", "saddha")).toBe("Saddhā");
    expect(pt.formatNaryParamVal("carita", "saddha")).toBe("Saddhācarita");
    expect(pt.formatNaryParamVal("kammaGroup", "kicca")).toBe("Kicca-catukka");
    expect(pt.formatNaryParamVal("origin", "ahara")).toBe("Āhāra");
    expect(pt.formatNaryParamVal("direction", "nama_rupa")).toBe("Nāma → Rūpa (1)");
    expect(pt.formatNaryParamVal("k", "upekkha")).toBe("Upekkhā");
    expect(pt.formatNaryParamVal("k", "sappaya_8")).toBe("8 (4 Brahmavihāra + 4 Cor)");
    expect(en.formatNaryParamVal("k", "sappaya_8")).toBe("8 (4 Brahmavihāra + 4 Color)");
    expect(pt.formatNaryParamVal("k", "v5_maggamagga")).toBe("Visuddhi #5 (Maggāmagga)");
    expect(pt.formatNaryParamVal("k", "unknown_value_x")).toBe("Unknown value x");
    expect(pt.formatNaryParamVal("k", 12)).toBe("12");
  });
});

describe("Mnemonic Lab UI - normalizeNarySwitches (exact next-state tables, derived from the canonical defaults)", () => {
  const cases: Array<[string, number, Sw, string, string | number, Sw]> = [
    // Chapter 2
    ["ch2 lens->sangaha", 2, {}, "lens", "sangaha", { lens: "sangaha", sphere: "lokuttara", slot: 1, cetasikas: 36 }],
    ["ch2 lens->laws", 2, {}, "lens", "laws", { lens: "laws", lawGroup: "sampayoga_marks4", slot: 1, metric: 4 }],
    ["ch2 lens->sampayoga", 2, {}, "lens", "sampayoga", { lens: "sampayoga", group: "aññasamana", sub: "sabbacitta", slot: 1, yogita: "niyata", sampayoga: 121 }],
    ["ch2 laws marks4", 2, { lens: "laws" }, "lawGroup", "sampayoga_marks4", { lens: "laws", lawGroup: "sampayoga_marks4", slot: 1, metric: 4 }],
    ["ch2 laws excl6", 2, { lens: "laws" }, "lawGroup", "pakinnaka_excl6", { lens: "laws", lawGroup: "pakinnaka_excl6", slot: 1, metric: 66 }],
    ["ch2 laws regularity", 2, { lens: "laws" }, "lawGroup", "regularity_laws", { lens: "laws", lawGroup: "regularity_laws", slot: 1, metric: 11 }],
    ["ch2 laws other key keeps state", 2, { lens: "laws", slot: 3 }, "metric", 7, { lens: "laws", slot: 3, metric: 7 }],
    ["ch2 sangaha sphere akusala", 2, { lens: "sangaha" }, "sphere", "akusala", { lens: "sangaha", sphere: "akusala", slot: 1, cetasikas: 19 }],
    ["ch2 sangaha sphere kusala", 2, { lens: "sangaha" }, "sphere", "kamasobhana_kusala", { lens: "sangaha", sphere: "kamasobhana_kusala", slot: 1, cetasikas: 38 }],
    ["ch2 sangaha sphere bogus fallback", 2, { lens: "sangaha" }, "sphere", "bogus", { lens: "sangaha", sphere: "bogus", slot: 1, cetasikas: 36 }],
    ["ch2 sangaha other key", 2, { lens: "sangaha", slot: 2 }, "slot", 5, { lens: "sangaha", slot: 5 }],
    ["ch2 sampayoga group->aññasamana", 2, { lens: "sampayoga" }, "group", "aññasamana", { lens: "sampayoga", group: "aññasamana", sub: "sabbacitta", slot: 1, yogita: "niyata", sampayoga: 121 }],
    ["ch2 sampayoga group->akusala", 2, { lens: "sampayoga" }, "group", "akusala", { lens: "sampayoga", group: "akusala", sub: "moha", slot: 1, yogita: "niyata", sampayoga: 12 }],
    ["ch2 default lens when missing, group->sobhana", 2, {}, "group", "sobhana", { group: "sobhana", sub: "sadharana", slot: 1, yogita: "niyata", sampayoga: 91 }],
    ["ch2 sampayoga sub resets slot", 2, { lens: "sampayoga", slot: 4 }, "sub", "pakinnaka", { lens: "sampayoga", slot: 1, sub: "pakinnaka" }],
    ["ch2 sampayoga other key", 2, { lens: "sampayoga", slot: 4 }, "yogita", "aniyata", { lens: "sampayoga", slot: 4, yogita: "aniyata" }],
    // Chapter 3
    ["ch3 vedana", 3, {}, "category", "vedana", { category: "vedana", item: "somanassa", count: 62 }],
    ["ch3 hetu", 3, {}, "category", "hetu", { category: "hetu", item: "ahetuka", count: 18 }],
    ["ch3 kicca", 3, {}, "category", "kicca", { category: "kicca", item: "patisandhi", count: 19 }],
    ["ch3 dvara", 3, {}, "category", "dvara", { category: "dvara", item: "pancadvara", count: 54 }],
    ["ch3 arammana", 3, {}, "category", "arammana", { category: "arammana", item: "paritta", count: 25 }],
    ["ch3 vatthu", 3, {}, "category", "vatthu", { category: "vatthu", item: "nissaya", count: 43 }],
    ["ch3 bogus category keeps item", 3, { item: "x", count: 1 }, "category", "bogus", { item: "x", count: 1, category: "bogus" }],
    ["ch3 other key", 3, { category: "hetu" }, "item", "z", { category: "hetu", item: "z" }],
    // Chapter 4
    ["ch4 chakka", 4, {}, "door", "chakka_6", { door: "chakka_6", vara: "ch_vatthu", vithicittas: 6 }],
    ["ch4 pancadvara", 4, {}, "door", "pancadvara", { door: "pancadvara", vara: "tadarammana", vithicittas: 14 }],
    ["ch4 manodvara", 4, {}, "door", "manodvara", { door: "manodvara", vara: "tadarammana", vithicittas: 10 }],
    ["ch4 niyama", 4, {}, "door", "niyama", { door: "niyama", vara: "jav_normal", vithicittas: 7 }],
    ["ch4 else", 4, {}, "door", "appana", { door: "appana", vara: "bhu_kama", vithicittas: 80 }],
    // Chapter 5
    ["ch5 tetrad bhumi", 5, {}, "tetrad", "bhumi_31", { tetrad: "bhumi_31", planeGroup: "apaya", slot: 1, lifespan: "unfixed" }],
    ["ch5 tetrad patisandhi", 5, {}, "tetrad", "patisandhi", { tetrad: "patisandhi", subtype: "apaya_patisandhi", count: 1 }],
    ["ch5 tetrad kamma", 5, {}, "tetrad", "kamma_16", { tetrad: "kamma_16", kammaGroup: "kicca", subtype: "janaka", count: 1 }],
    ["ch5 tetrad kammapatha", 5, {}, "tetrad", "kammapatha_20", { tetrad: "kammapatha_20", kpathGroup: "akusala_kaya", slot: 1, root: "dosa" }],
    ["ch5 tetrad marana", 5, {}, "tetrad", "marana_cuti", { tetrad: "marana_cuti", mGroup: "marana_4", subtype: "ayukkhaya", rule: "wick_ends" }],
    ["ch5 plane apaya", 5, {}, "planeGroup", "apaya", { planeGroup: "apaya", slot: 1, lifespan: "unfixed" }],
    ["ch5 plane kamasugati", 5, {}, "planeGroup", "kamasugati", { planeGroup: "kamasugati", slot: 1, lifespan: "unfixed" }],
    ["ch5 plane rupa j1-3", 5, {}, "planeGroup", "rupa_j1_3", { planeGroup: "rupa_j1_3", slot: 1, lifespan: "k_1_3" }],
    ["ch5 plane rupa j4", 5, {}, "planeGroup", "rupa_j4", { planeGroup: "rupa_j4", slot: 1, lifespan: "k_500" }],
    ["ch5 plane arupa", 5, {}, "planeGroup", "arupa", { planeGroup: "arupa", slot: 1, lifespan: "k_20000" }],
    ["ch5 kamma kicca", 5, {}, "kammaGroup", "kicca", { kammaGroup: "kicca", subtype: "janaka", count: 1 }],
    ["ch5 kamma pakadana", 5, {}, "kammaGroup", "pakadana", { kammaGroup: "pakadana", subtype: "garuka", count: 1 }],
    ["ch5 kamma pakakala", 5, {}, "kammaGroup", "pakakala", { kammaGroup: "pakakala", subtype: "ditthadhamma", count: 1 }],
    ["ch5 kamma pakathana", 5, {}, "kammaGroup", "pakathana", { kammaGroup: "pakathana", subtype: "place_akusala", count: 12 }],
    ["ch5 kamma ripening", 5, {}, "kammaGroup", "ripening", { kammaGroup: "ripening", subtype: "rip_akusala", count: 7 }],
    ["ch5 kamma bogus", 5, { subtype: "s", count: 2 }, "kammaGroup", "bogus", { subtype: "s", count: 2, kammaGroup: "bogus" }],
    ["ch5 kpath punna", 5, {}, "kpathGroup", "punna_10", { kpathGroup: "punna_10", slot: 1, root: "dana" }],
    ["ch5 kpath kaya", 5, {}, "kpathGroup", "akusala_kaya", { kpathGroup: "akusala_kaya", slot: 1, root: "dosa" }],
    ["ch5 kpath vaci", 5, {}, "kpathGroup", "akusala_vaci", { kpathGroup: "akusala_vaci", slot: 1, root: "two_roots" }],
    ["ch5 kpath mano", 5, {}, "kpathGroup", "akusala_mano", { kpathGroup: "akusala_mano", slot: 1, root: "lobha" }],
    ["ch5 mGroup marana", 5, {}, "mGroup", "marana_4", { mGroup: "marana_4", subtype: "ayukkhaya", rule: "wick_ends" }],
    ["ch5 mGroup nimitta", 5, {}, "mGroup", "nimitta_3", { mGroup: "nimitta_3", subtype: "sign_kamma", rule: "past_mind_only" }],
    ["ch5 mGroup else", 5, {}, "mGroup", "cuti_x", { mGroup: "cuti_x", subtype: "cuti_arupa", rule: "dest_arupa_kama3" }],
    ["ch5 other key", 5, { slot: 2 }, "slot", 3, { slot: 3 }],
    // Chapter 6
    ["ch6 section rupa_28", 6, {}, "section", "rupa_28", { section: "rupa_28", heading: "mahabhuta", slot: 1, samutthana: "catusamutthana" }],
    ["ch6 section vibhaga", 6, {}, "section", "vibhaga_10", { section: "vibhaga_10", dyad: "ajjhattika", count: 5 }],
    ["ch6 section kalapa", 6, {}, "section", "kalapa_21", { section: "kalapa_21", origin: "kamma", slot: 1, size: 10 }],
    ["ch6 section laws", 6, {}, "section", "rupa_laws", { section: "rupa_laws", law: "univ_8", value: 8 }],
    ["ch6 section else", 6, {}, "section", "pavatti_nibbana", { section: "pavatti_nibbana", topic: "pav_kama", value: 28 }],
    ["ch6 heading pasada", 6, {}, "heading", "pasada", { heading: "pasada", slot: 1, samutthana: "kammaja" }],
    ["ch6 heading vinnatti", 6, {}, "heading", "vinnatti", { heading: "vinnatti", slot: 1, samutthana: "cittaja" }],
    ["ch6 heading vikara", 6, {}, "heading", "vikara", { heading: "vikara", slot: 1, samutthana: "utucittahara" }],
    ["ch6 heading lakkhana", 6, {}, "heading", "lakkhana", { heading: "lakkhana", slot: 1, samutthana: "none_lakkhana" }],
    ["ch6 heading bogus", 6, {}, "heading", "bogus", { heading: "bogus", slot: 1, samutthana: "catusamutthana" }],
    ["ch6 origin kamma", 6, {}, "origin", "kamma", { origin: "kamma", slot: 1, size: 10 }],
    ["ch6 origin utu", 6, {}, "origin", "utu", { origin: "utu", slot: 1, size: 8 }],
    ["ch6 other key", 6, { slot: 1 }, "samutthana", "x", { slot: 1, samutthana: "x" }],
    // Chapter 7
    ["ch7 akusala_9", 7, {}, "compendium", "akusala_9", { compendium: "akusala_9", group: "asava", vatthuto: 3 }],
    ["ch7 akusala_members", 7, {}, "compendium", "akusala_members", { compendium: "akusala_members", akSet: "asava_ogha_yoga", slot: 1, realDhamma: "lobha" }],
    ["ch7 missaka_7", 7, {}, "compendium", "missaka_7", { compendium: "missaka_7", group: "hetu6", vatthuto: 6 }],
    ["ch7 missaka_members", 7, {}, "compendium", "missaka_members", { compendium: "missaka_members", miSet: "indriya22", slot: 1, realClass: "pasada_5" }],
    ["ch7 bodhipakkhiya_21", 7, {}, "compendium", "bodhipakkhiya_21", { compendium: "bodhipakkhiya_21", bodhiMode: "groups", item: "satipatthana", count: 4 }],
    ["ch7 bodhi_37", 7, {}, "compendium", "bodhi_37", { compendium: "bodhi_37", bGroup: "satipatthana", slot: 1, sabhava: "sati" }],
    ["ch7 sabba_members", 7, {}, "compendium", "sabba_members", { compendium: "sabba_members", sbSet: "khandha5", slot: 1, paramatthaMap: "rupa_28" }],
    ["ch7 sabba_7", 7, {}, "compendium", "sabba_7", { compendium: "sabba_7", group: "khandha", count: 5 }],
    ["ch7 bodhiMode sabhava14", 7, {}, "bodhiMode", "sabhava14", { bodhiMode: "sabhava14", item: "sb_viriya", count: 9 }],
    ["ch7 bodhiMode groups", 7, {}, "bodhiMode", "groups", { bodhiMode: "groups", item: "satipatthana", count: 4 }],
    ["ch7 akSet kilesa_extra", 7, {}, "akSet", "kilesa_extra", { akSet: "kilesa_extra", slot: 1, realDhamma: "thina" }],
    ["ch7 akSet other", 7, {}, "akSet", "asava_ogha_yoga", { akSet: "asava_ogha_yoga", slot: 1, realDhamma: "lobha" }],
    ["ch7 miSet magganga", 7, {}, "miSet", "magganga12", { miSet: "magganga12", slot: 1, realClass: "panna" }],
    ["ch7 miSet bala_extra", 7, {}, "miSet", "bala_extra", { miSet: "bala_extra", slot: 1, realClass: "hiri_ottappa" }],
    ["ch7 miSet adhipati", 7, {}, "miSet", "adhipati4", { miSet: "adhipati4", slot: 1, realClass: "chanda" }],
    ["ch7 miSet ahara", 7, {}, "miSet", "ahara4", { miSet: "ahara4", slot: 1, realClass: "oja_rupa" }],
    ["ch7 miSet excl", 7, {}, "miSet", "excl_laws5", { miSet: "excl_laws5", slot: 1, realClass: "no_jhananga_10" }],
    ["ch7 miSet bogus", 7, {}, "miSet", "bogus", { miSet: "bogus", slot: 1, realClass: "pasada_5" }],
    ["ch7 bGroup viriya", 7, {}, "bGroup", "sammappadhana", { bGroup: "sammappadhana", slot: 1, sabhava: "viriya" }],
    ["ch7 bGroup indriya5", 7, {}, "bGroup", "indriya5", { bGroup: "indriya5", slot: 1, sabhava: "saddha" }],
    ["ch7 bGroup magganga", 7, {}, "bGroup", "magganga", { bGroup: "magganga", slot: 1, sabhava: "panna" }],
    ["ch7 bGroup bogus", 7, {}, "bGroup", "bogus", { bGroup: "bogus", slot: 1, sabhava: "sati" }],
    ["ch7 sbSet ayatana", 7, {}, "sbSet", "ayatana12", { sbSet: "ayatana12", slot: 1, paramatthaMap: "pasada_1" }],
    ["ch7 sbSet vinnana", 7, {}, "sbSet", "vinnana_dhatu7", { sbSet: "vinnana_dhatu7", slot: 1, paramatthaMap: "sense_pair_2" }],
    ["ch7 sbSet ariyasacca", 7, {}, "sbSet", "ariyasacca4", { sbSet: "ariyasacca4", slot: 1, paramatthaMap: "tebhumaka_excl_lobha" }],
    ["ch7 sbSet bogus", 7, {}, "sbSet", "bogus", { sbSet: "bogus", slot: 1, paramatthaMap: "rupa_28" }],
    // Chapter 8
    ["ch8 method pm", 8, {}, "method", "paticcasamuppada", { method: "paticcasamuppada", psMode: "links12", slot: 1, addha: "atita", vatta: "kilesavatta" }],
    ["ch8 method patthana", 8, {}, "method", "patthana_24", { method: "patthana_24", direction: "nama_nama", index: 4 }],
    ["ch8 method submodes", 8, {}, "method", "patthana_submodes", { method: "patthana_submodes", subGroup: "paccaya_modes", topic: "sub_upanissaya", modes: 3 }],
    ["ch8 method pannatti", 8, {}, "method", "pannatti_8", { method: "pannatti_8", panType: "atthapannatti", arity: 6 }],
    ["ch8 psMode analysis", 8, {}, "psMode", "analysis6", { method: "paticcasamuppada", psMode: "analysis6", topic: "addha_3", count: 3 }],
    ["ch8 psMode links", 8, {}, "psMode", "links12", { method: "paticcasamuppada", psMode: "links12", slot: 1, addha: "atita", vatta: "kilesavatta" }],
    ["ch8 subGroup attha", 8, {}, "subGroup", "atthapannatti_6", { subGroup: "atthapannatti_6", topic: "att_bhumi", modes: 1 }],
    ["ch8 subGroup other", 8, {}, "subGroup", "paccaya_modes", { subGroup: "paccaya_modes", topic: "sub_upanissaya", modes: 3 }],
    // Chapter 9
    ["ch9 wing samatha_40", 9, {}, "wing", "samatha_40", { wing: "samatha_40", group: "kasina", slot: 1, reach: "jhana_5", nimitta: 3 }],
    ["ch9 wing carita", 9, {}, "wing", "samatha_carita_abhinna", { wing: "samatha_carita_abhinna", topicGroup: "carita_6", slot: 1, prop: "sappaya_11" }],
    ["ch9 wing vipassana", 9, {}, "wing", "vipassana_visuddhi_nana", { wing: "vipassana_visuddhi_nana", vipGroup: "visuddhi_7", slot: 1 }],
    ["ch9 wing details", 9, {}, "wing", "kammatthana_details", { wing: "kammatthana_details", detGroup: "bhavana_3", slot: 1, role: "all_40" }],
    ["ch9 wing ariya", 9, {}, "wing", "ariya_samapatti", { wing: "ariya_samapatti", ariyaGroup: "puggala_4", slot: 1, prop: "cut_ditthi_vicikiccha" }],
    ["ch9 group asubha", 9, {}, "group", "asubha", { group: "asubha", slot: 1, reach: "jhana_1", nimitta: 3 }],
    ["ch9 group anussati", 9, {}, "group", "anussati", { group: "anussati", slot: 1, reach: "upacara", nimitta: 2 }],
    ["ch9 group brahma", 9, {}, "group", "brahmavihara", { group: "brahmavihara", slot: 1, reach: "jhana_4", nimitta: 2 }],
    ["ch9 group aruppa", 9, {}, "group", "aruppa", { group: "aruppa", slot: 1, reach: "aruppa_4", nimitta: 2 }],
    ["ch9 group bogus keeps reach", 9, { reach: "r", nimitta: 9 }, "group", "bogus", { reach: "r", nimitta: 9, group: "bogus", slot: 1 }],
    ["ch9 topicGroup carita", 9, {}, "topicGroup", "carita_6", { topicGroup: "carita_6", slot: 1, prop: "sappaya_11" }],
    ["ch9 topicGroup other deletes prop", 9, { prop: "p" }, "topicGroup", "abhinna_x", { topicGroup: "abhinna_x", slot: 1 }],
    ["ch9 vipGroup nana", 9, {}, "vipGroup", "nana_10", { vipGroup: "nana_10", slot: 1, stage: "v5_maggamagga" }],
    ["ch9 vipGroup other deletes stage", 9, { stage: "s" }, "vipGroup", "visuddhi_7", { vipGroup: "visuddhi_7", slot: 1 }],
    ["ch9 ariyaGroup puggala", 9, {}, "ariyaGroup", "puggala_4", { ariyaGroup: "puggala_4", slot: 1, prop: "cut_ditthi_vicikiccha" }],
    ["ch9 ariyaGroup other", 9, {}, "ariyaGroup", "samapatti_x", { ariyaGroup: "samapatti_x", slot: 1, prop: "access_4_ariyas" }],
    ["ch9 detGroup nimitta", 9, {}, "detGroup", "nimitta_3", { detGroup: "nimitta_3", slot: 1, role: "all_40" }],
    ["ch9 detGroup parisuddhi", 9, {}, "detGroup", "parisuddhisila_4", { detGroup: "parisuddhisila_4", slot: 1, role: "sila_visuddhi" }],
    ["ch9 detGroup upakkilesa", 9, {}, "detGroup", "upakkilesa_10", { detGroup: "upakkilesa_10", slot: 1, role: "upakkilesa_v5" }],
    ["ch9 detGroup paccavekkhana", 9, {}, "detGroup", "paccavekkhana_aruppa", { detGroup: "paccavekkhana_aruppa", slot: 1, role: "review_mandatory" }],
    ["ch9 detGroup bogus", 9, {}, "detGroup", "bogus", { detGroup: "bogus", slot: 1, role: "all_40" }],
    ["ch9 other key", 9, { slot: 1 }, "slot", 2, { slot: 2 }],
    // Chapter without normalization rules
    ["ch1 passthrough", 1, { a: 1 }, "b", 2, { a: 1, b: 2 }],
  ];

  it.each(cases)("%s", (_name, ch, prev, key, val, expected) => {
    const ui = mountLab("pt").ui as any;
    expect(ui.normalizeNarySwitches(ch, prev, key, val)).toEqual(expected);
  });

  it("does not mutate the previous state object", () => {
    const ui = mountLab("pt").ui as any;
    const prev: Sw = { topicGroup: "carita_6", prop: "sappaya_11", slot: 3 };
    ui.normalizeNarySwitches(9, prev, "topicGroup", "other");
    expect(prev).toEqual({ topicGroup: "carita_6", prop: "sappaya_11", slot: 3 });
  });

  const dirCases: Array<[string, 1 | 2 | 3, string, number | undefined]> = [
    ["nama_nama", 1, "nama_nama", 4],
    ["nama_namarupa", 2, "nama_namarupa", 1],
    ["nama_rupa", 1, "nama_rupa", 11],
    ["rupa_nama", 1, "rupa_nama", 10],
    ["pannatti_nama", 2, "pannatti_nama", 2],
    ["namarupa_namarupa", 1, "namarupa_namarupa", 3],
    ["samodhana_4 on L3 auto-solves", 3, "samodhana_4", 2],
    ["bogus fallback on L1", 1, "bogus_dir", 4],
    ["L3 does NOT auto-solve index (key absent)", 3, "nama_rupa", undefined],
  ];
  it.each(dirCases)("ch8 direction %s (level %i)", (_n, level, val, idx) => {
    const { host, ui } = mountLab("pt");
    setLevel(host, level);
    const out = (ui as any).normalizeNarySwitches(8, { method: "patthana_24", index: 99 }, "direction", val);
    expect(out.direction).toBe(val);
    expect(out.index).toBe(idx === undefined ? 99 : idx);
  });
});
