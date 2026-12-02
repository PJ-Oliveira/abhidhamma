import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { mountLab, qa, chapter, settle } from "./cov-mnui-helpers.js";

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  await settle();
});

type Sw = Record<string, string | number>;
type Layout = Record<string, string[]>;

function layoutFor(ch: number, sw: Sw): Layout {
  const { host, ui } = mountLab("pt", 1);
  chapter(host, ch);
  (ui as any).narySwitches = sw;
  (ui as any).render();
  const out: Layout = {};
  for (const b of qa<HTMLButtonElement>(host, "[data-nary-key]")) {
    (out[b.dataset.naryKey!] ??= []).push(b.dataset.naryVal!);
  }
  return out;
}

const slots = (l: Layout) => (l.slot ?? []).length;

// [name, chapter, incomplete state (missing key), explicit default state, keys that must be rendered]
const missingKey: Array<[string, number, Sw, Sw, string[]]> = [
  ["ch2 lens missing -> sampayoga rows", 2, {}, { lens: "sampayoga", group: "aññasamana", sub: "sabbacitta" }, ["lens", "group", "sub", "slot", "yogita", "sampayoga"]],
  ["ch2 laws lawGroup missing", 2, { lens: "laws" }, { lens: "laws", lawGroup: "sampayoga_marks4" }, ["lens", "lawGroup", "slot", "metric"]],
  ["ch2 sangaha sphere missing", 2, { lens: "sangaha" }, { lens: "sangaha", sphere: "lokuttara" }, ["lens", "sphere", "slot", "cetasikas"]],
  ["ch2 sampayoga sub missing (akusala -> first sub 'moha')", 2, { lens: "sampayoga", group: "akusala" }, { lens: "sampayoga", group: "akusala", sub: "moha" }, ["sub", "slot"]],
  ["ch3 category missing -> vedana", 3, {}, { category: "vedana" }, ["category", "item", "count"]],
  ["ch4 door missing -> pancadvara", 4, {}, { door: "pancadvara" }, ["door", "vara", "vithicittas"]],
  ["ch5 tetrad missing -> bhumi_31", 5, {}, { tetrad: "bhumi_31" }, ["tetrad", "planeGroup", "slot", "lifespan"]],
  ["ch5 planeGroup missing -> apaya", 5, { tetrad: "bhumi_31" }, { tetrad: "bhumi_31", planeGroup: "apaya" }, ["planeGroup", "slot"]],
  ["ch5 kammaGroup missing -> kicca", 5, { tetrad: "kamma_16" }, { tetrad: "kamma_16", kammaGroup: "kicca" }, ["kammaGroup", "subtype", "count"]],
  ["ch5 kpathGroup missing -> akusala_kaya", 5, { tetrad: "kammapatha_20" }, { tetrad: "kammapatha_20", kpathGroup: "akusala_kaya" }, ["kpathGroup", "slot", "root"]],
  ["ch5 mGroup missing -> marana_4", 5, { tetrad: "marana_cuti" }, { tetrad: "marana_cuti", mGroup: "marana_4" }, ["mGroup", "subtype", "rule"]],
  ["ch6 section missing -> rupa_28", 6, {}, { section: "rupa_28" }, ["section", "heading", "slot", "samutthana"]],
  ["ch6 heading missing -> mahabhuta", 6, { section: "rupa_28" }, { section: "rupa_28", heading: "mahabhuta" }, ["heading", "slot"]],
  ["ch6 origin missing -> kamma", 6, { section: "kalapa_21" }, { section: "kalapa_21", origin: "kamma" }, ["origin", "slot", "size"]],
  ["ch7 compendium missing -> akusala_9", 7, {}, { compendium: "akusala_9" }, ["compendium", "group", "vatthuto"]],
  ["ch7 akSet missing", 7, { compendium: "akusala_members" }, { compendium: "akusala_members", akSet: "asava_ogha_yoga" }, ["akSet", "slot", "realDhamma"]],
  ["ch7 miSet missing", 7, { compendium: "missaka_members" }, { compendium: "missaka_members", miSet: "indriya22" }, ["miSet", "slot", "realClass"]],
  ["ch7 bGroup missing", 7, { compendium: "bodhi_37" }, { compendium: "bodhi_37", bGroup: "satipatthana" }, ["bGroup", "slot", "sabhava"]],
  ["ch7 sbSet missing", 7, { compendium: "sabba_members" }, { compendium: "sabba_members", sbSet: "khandha5" }, ["sbSet", "slot", "paramatthaMap"]],
  ["ch7 bodhiMode missing", 7, { compendium: "bodhipakkhiya_21" }, { compendium: "bodhipakkhiya_21", bodhiMode: "groups" }, ["bodhiMode", "item", "count"]],
  ["ch8 method missing -> paticcasamuppada", 8, {}, { method: "paticcasamuppada" }, ["method", "psMode"]],
  ["ch8 subGroup missing", 8, { method: "patthana_submodes" }, { method: "patthana_submodes", subGroup: "paccaya_modes" }, ["subGroup", "topic", "modes"]],
  ["ch8 psMode missing -> links12", 8, { method: "paticcasamuppada" }, { method: "paticcasamuppada", psMode: "links12" }, ["psMode", "slot", "addha", "vatta"]],
  ["ch8 direction missing -> nama_nama", 8, { method: "patthana_24" }, { method: "patthana_24", direction: "nama_nama" }, ["direction", "index"]],
  ["ch9 wing missing -> samatha_40", 9, {}, { wing: "samatha_40" }, ["wing", "group", "slot", "reach", "nimitta"]],
  ["ch9 detGroup missing", 9, { wing: "kammatthana_details" }, { wing: "kammatthana_details", detGroup: "bhavana_3" }, ["detGroup", "slot", "role"]],
  ["ch9 group missing -> kasina", 9, { wing: "samatha_40" }, { wing: "samatha_40", group: "kasina" }, ["group", "slot"]],
  ["ch9 topicGroup missing -> carita_6", 9, { wing: "samatha_carita_abhinna" }, { wing: "samatha_carita_abhinna", topicGroup: "carita_6" }, ["topicGroup", "slot", "prop"]],
  ["ch9 vipGroup missing -> visuddhi_7", 9, { wing: "vipassana_visuddhi_nana" }, { wing: "vipassana_visuddhi_nana", vipGroup: "visuddhi_7" }, ["vipGroup", "slot"]],
  ["ch9 ariyaGroup missing -> puggala_4", 9, { wing: "ariya_samapatti" }, { wing: "ariya_samapatti", ariyaGroup: "puggala_4" }, ["ariyaGroup", "slot", "prop"]],
];

describe("Mnemonic Lab UI - N-ary switch panel falls back to the canonical default when a key is missing", () => {
  it.each(missingKey)("%s", (_n, ch, partial, full, keys) => {
    const a = layoutFor(ch, partial);
    const b = layoutFor(ch, full);
    expect(a).toEqual(b);
    for (const k of keys) expect(Object.keys(a), `row ${k}`).toContain(k);
  });
});

// [name, chapter, state with an unknown group value, expected slot-button count (fallback), reference state with the same fallback]
const bogusKey: Array<[string, number, Sw, number | null, Sw | null, string | null]> = [
  ["ch2 unknown sub keeps 7 slots", 2, { lens: "sampayoga", group: "aññasamana", sub: "bogus" }, 7, null, null],
  ["ch6 unknown heading -> 1 slot", 6, { section: "rupa_28", heading: "bogus" }, 1, null, null],
  ["ch7 unknown akSet -> 4 slots", 7, { compendium: "akusala_members", akSet: "bogus" }, 4, null, null],
  ["ch7 unknown miSet -> 4 slots and indriya22 class list", 7, { compendium: "missaka_members", miSet: "bogus" }, 4, { compendium: "missaka_members", miSet: "indriya22" }, "realClass"],
  ["ch7 unknown bGroup -> 4 slots", 7, { compendium: "bodhi_37", bGroup: "bogus" }, 4, null, null],
  ["ch7 unknown sbSet -> 5 slots and khandha5 map", 7, { compendium: "sabba_members", sbSet: "bogus" }, 5, { compendium: "sabba_members", sbSet: "khandha5" }, "paramatthaMap"],
  ["ch8 unknown direction -> nama_nama condition list", 8, { method: "patthana_24", direction: "bogus" }, null, { method: "patthana_24", direction: "nama_nama" }, "index"],
  ["ch9 unknown detGroup -> 3 slots and bhavana_3 roles", 9, { wing: "kammatthana_details", detGroup: "bogus" }, 3, { wing: "kammatthana_details", detGroup: "bhavana_3" }, "role"],
  ["ch9 unknown group -> kasina slot names", 9, { wing: "samatha_40", group: "bogus" }, null, { wing: "samatha_40", group: "kasina" }, "slot"],
  ["ch9 unknown topicGroup -> carita_6 slots", 9, { wing: "samatha_carita_abhinna", topicGroup: "bogus" }, null, { wing: "samatha_carita_abhinna", topicGroup: "carita_6" }, "slot"],
  ["ch9 unknown vipGroup -> visuddhi_7 slots", 9, { wing: "vipassana_visuddhi_nana", vipGroup: "bogus" }, null, { wing: "vipassana_visuddhi_nana", vipGroup: "visuddhi_7" }, "slot"],
];

describe("Mnemonic Lab UI - N-ary switch panel with unknown group values uses documented fallbacks", () => {
  it.each(bogusKey)("%s", (_n, ch, sw, nSlots, ref, refKey) => {
    const l = layoutFor(ch, sw);
    if (nSlots !== null) expect(slots(l)).toBe(nSlots);
    if (ref && refKey) expect(l[refKey]).toEqual(layoutFor(ch, ref)[refKey]);
  });
});
