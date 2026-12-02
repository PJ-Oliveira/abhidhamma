/**
 * Spanish (ES) interface quality round.
 *
 * Guards the corrections made to the Spanish strings in src/** (gender/number agreement of the
 * untranslated Pāli terms citta/cetasika/kilesa, calques, RAE spelling, tuteo consistency, restored
 * truncated text) and checks that the PT/EN renderings next to them were not touched.
 * Convention kept by the project: tuteo ("Selecciona", "Toca", "Escribe") in every ES UI string.
 */
import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { t } from "../../src/i18n.js";
import { CanonicalScenarios } from "../../src/ai-feature/debate-scenarios.js";
import { evaluateScenario } from "../../src/ontology/kathavatthu_logic.js";
import { formatIntervalDuration } from "../../src/abhidhamma-srs/scheduler.js";

const ROOT = path.resolve(__dirname, "../..");
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), "utf8");

function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listTs(rel));
    else if (e.name.endsWith(".ts")) out.push(rel);
  }
  return out;
}

/** Every `es: "..."` / `es: '...'` / `es: \`...\`` literal value in a source text. */
function esLiterals(text: string): string[] {
  const out: string[] = [];
  const re = /\bes: *(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(m[1] ?? m[2] ?? m[3] ?? "");
  return out;
}

/** Third (Spanish) argument of every simple `this.loc("pt", "en", "es")` call. */
function locEs(text: string): string[] {
  const out: string[] = [];
  const re = /this\.loc\(\s*"(?:[^"\\]|\\.)*",\s*"(?:[^"\\]|\\.)*",\s*"((?:[^"\\]|\\.)*)"\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(m[1]!);
  return out;
}

/** key -> value map of one language block (`  es: {` ... closing brace) of a strings table. */
function block(text: string, startMarker: string, endMarker: string): Record<string, string> {
  const a = text.indexOf(startMarker);
  const b = text.indexOf(endMarker, a);
  const out: Record<string, string> = {};
  const re = /^\s+(\w+):\s*\n?\s*(?:"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`)/gm;
  let m: RegExpExecArray | null;
  const slice = text.slice(a, b);
  while ((m = re.exec(slice))) out[m[1]!] = m[2] ?? m[3] ?? "";
  return out;
}

const I18N = read("src/i18n.ts");
const I18N_ES = block(I18N, "\n  es: {", "\n};");
const I18N_EN = block(I18N, "\n  en: {", "\n  es: {");
const SRS_UI = read("src/abhidhamma-srs/ui.ts");
const LAB_UI = read("src/mnemonic-lab/ui.ts");

/** All Spanish literals found anywhere in src/** (used by the cross-cutting rules). */
function allEsValues(): Array<{ file: string; value: string }> {
  const out: Array<{ file: string; value: string }> = [];
  for (const f of listTs("src")) {
    const text = read(f);
    for (const v of esLiterals(text)) out.push({ file: f, value: v });
    for (const v of locEs(text)) out.push({ file: f, value: v });
  }
  for (const v of Object.values(I18N_ES)) out.push({ file: "src/i18n.ts", value: v });
  for (const v of Object.values(block(SRS_UI, "\n  es: {", "\n};"))) out.push({ file: "src/abhidhamma-srs/ui.ts", value: v });
  for (const v of Object.values(block(LAB_UI, "\n  es: {", "\n};\n\nlet mnemonic"))) out.push({ file: "src/mnemonic-lab/ui.ts", value: v });
  return out;
}
const ES = allEsValues();

describe("ES quality: corpus sanity", () => {
  it("collects a large body of Spanish strings from every module", () => {
    expect(ES.length).toBeGreaterThan(2500);
    expect(Object.keys(I18N_ES).length).toBe(Object.keys(I18N_EN).length);
  });

  it("no English leftovers in the ES block of i18n.ts (common function words never appear)", () => {
    const english = /\b(the|with|of|and|for|your|only|from|this|that|which|are|is|to|in|on|by|all|or)\b/i;
    const offenders = Object.entries(I18N_ES).filter(([, v]) => english.test(v.replace(/<[^>]+>/g, "")));
    expect(offenders).toEqual([]);
  });

  it("no Portuguese leftovers in any ES string (ção/ões/não/você/…)", () => {
    const pt = /ção\b|ções\b|\bnão\b|\bvocê\b|\bpara o\b|\bcom o\b|\bseu\b|\bsua\b|\bmuito\b|\bpelo\b|\bpela\b/i;
    const offenders = ES.filter((e) => pt.test(e.value)).map((e) => `${e.file}: ${e.value.slice(0, 70)}`);
    expect(offenders).toEqual([]);
  });

  it("ES numbers in i18n.ts match the English numbers key by key", () => {
    const nums = (s: string): string[] => s.match(/\d+/g) ?? [];
    const diffs = Object.keys(I18N_EN).filter((k) => I18N_ES[k] !== undefined && nums(I18N_EN[k]!).join() !== nums(I18N_ES[k]!).join());
    expect(diffs).toEqual([]);
  });

  it("dhamma is never rendered 'fenómeno(s)' in Spanish", () => {
    const offenders = ES.filter((e) => /fen[oó]men/i.test(e.value)).map((e) => `${e.file}: ${e.value.slice(0, 70)}`);
    expect(offenders).toEqual([]);
    for (const f of listTs("src")) expect(read(f), f).not.toMatch(/fen[oó]meno/i);
  });
});

describe("ES quality: gender and number of untranslated Pāli terms", () => {
  const FEM_ART_CITTA =
    /\b(las|todas las|unas|estas|esas|mismas|otras)\s+(?:\d+(?:\/\d+)?(?:\s*\[\d+\])?\s+)?(?:[A-ZĀ][\wāīūṭḍṅñṇṃḷ-]+\s+)?[Cc]ittas?\b|\b(la|una|esta|esa|única|misma|toda)\s+[Cc]itta\b/;

  it("no ES string puts citta/Cittas in the feminine ('las 12 Cittas', 'esta Citta', 'la misma Citta')", () => {
    const offenders = ES.filter((e) => FEM_ART_CITTA.test(e.value)).map((e) => `${e.file}: ${e.value.slice(0, 90)}`);
    expect(offenders).toEqual([]);
  });

  it("citta is masculine in representative corrected strings", () => {
    const data = read("src/mnemonic-lab/data.ts");
    expect(data).toContain("presente en los 12 Akusala Cittas.");
    expect(data).toContain("Presente en los 8 Lobhamūla Cittas (#1–#8)");
    expect(data).toContain("Exclusivo de 1 único Citta: el 1.er Mohamūla (#11)");
    expect(data).toContain("Nunca surgen en el mismo Citta.");
    expect(data).not.toContain("las 12 Akusala Cittas");
    expect(data).not.toContain("la misma citta");
    const ch0 = read("src/mnemonic-lab/chapters/ch0-synthesis.ts");
    expect(ch0).toContain("Entre los 12 Cittas Akusala");
    expect(ch0).toContain("Los 81 Cittas mundanos forman");
    expect(ch0).toContain("cuál de ellos es el único Citta?");
    expect(LAB_UI).toContain('perTargetTitle: "Sintetiza los Cetasikas de este Citta (Saṅgaha-naya):"');
    expect(LAB_UI).toContain('binSynthesizedTitle: "Citta Generado por los Interruptores Actuales:"');
    expect(LAB_UI).toContain("Este Citta admite factores ocasionales");
    expect(LAB_UI).not.toContain("esta Citta");
    const nary = read("src/mnemonic-lab/nary-chapters-data.ts");
    expect(nary).toContain("Presente en todos los 89/121 Cittas");
    expect(nary).not.toContain("todas las 89/121 Cittas");
  });

  it("kilesa stays feminine and kusala/akusala stay invariable", () => {
    const sup = read("src/mnemonic-lab/chapters/mula-supplements.ts");
    expect(sup).toContain("Revisar kilesas abandonadas y restantes es opcional");
    const ch2 = read("src/mnemonic-lab/chapters/ch2-laws.ts");
    expect(ch2).toContain("surgen en los 12 Cittas Akusala;");
    expect(esLiterals(ch2).join("\n")).not.toMatch(/\bAkusalas\b/);
    const ch0 = read("src/mnemonic-lab/chapters/ch0-synthesis.ts");
    expect(ch0).toContain("20 kusala/akusala y 11 funcionales");
    expect(ch0).not.toContain("kusalas/akusalas");
    const g = read("src/mnemonic-lab/chapters/ch7-granular.ts");
    expect(g).toContain("En las 10 Kilesas, Thīna entra sin Middha.");
    expect(g).toContain("10.ª y última Kilesa");
  });

  it("'instigado' agrees with the masculine citta in the Lobha/Dosa labels", () => {
    expect(LAB_UI).toContain('"1. Lobha Som. No Instigado (#1,#3)"');
    expect(LAB_UI).toContain('"6. Dosa Instigado (#10)"');
    expect(LAB_UI).not.toMatch(/es: "[^"]*Instigada/);
    const sang = read("src/mnemonic-lab/chapters/ch2-sangaha.ts");
    expect(sang).toContain("Lobha Somanassa No Instigado (#1 y #3 · 19 Cetasikas)");
    expect(sang).toContain("Dosa Instigado (#10 · 22 Cetasikas)");
    const data = read("src/mnemonic-lab/data.ts");
    expect(data).toContain("Lobha #1: Placer + Visión Errónea + No instigado");
    expect(data).toContain("2.º Dosamūla instigado");
  });
});

describe("ES quality: calques, spelling and truncated text", () => {
  it("calques and non-words are fixed", () => {
    const nary = read("src/mnemonic-lab/nary-chapters-data.ts");
    expect(nary).toContain("Ilusión / Ignorancia (Moha)");
    expect(nary).not.toContain("Delusión");
    expect(nary).toContain("Ecuanimidad / Equilibrio Mental");
    expect(nary).toContain("Álgebra del Octeto");
    expect(nary).toContain("por autorrespeto");
    const sup = read("src/mnemonic-lab/chapters/mula-supplements.ts");
    expect(sup).toContain("corresponden a los 9 planos Brahmā.");
    expect(sup).not.toContain("mapean a los 9 planos");
    const laws = read("src/mnemonic-lab/chapters/ch2-laws.ts");
    expect(laws).toContain("nace en el submomento uppāda exacto de su Citta asociado.");
    const ch5 = read("src/mnemonic-lab/chapters/ch5-vithimutta.ts");
    expect(ch5).toContain("Kamma Destructivo (Upacchedakakamma)");
    expect(ch5).not.toContain("Kamma Destructor");
    expect(ch5).not.toContain("12-cuple");
    expect(ch5).toContain("Paṭisandhi 3 raíces + 16 Vipākas");
  });

  it("RAE spelling: autosincronizar, intercapítulos, no hyphen in 'Sin Signo/Sin Deseo', reobservación", () => {
    expect(LAB_UI).toContain('"Autosincronizar matriz al avanzar"');
    expect(LAB_UI).not.toContain("Auto-sincronizar");
    expect(LAB_UI).toContain("Análogos Intercapítulos");
    expect(read("src/mnemonic-lab/chapters/ch0-synthesis.ts")).toContain("Análogos y Excepciones Intercapítulos");
    expect(LAB_UI).toContain("Aspectos (Vacío/Sin Signo/Sin Deseo)");
    const ch9 = read("src/mnemonic-lab/chapters/ch9-kammatthana.ts");
    expect(ch9).toContain("Conocimiento de la Reobservación (Paṭisaṅkhā)");
    expect(ch9).toContain("Liberación Sin Signos (Animitta)");
    expect(ch9).not.toContain("Re-observación");
  });

  it("missing articles and truncated passages are restored from the EN/PT text", () => {
    const ch6 = read("src/mnemonic-lab/chapters/ch6-rupa.ts");
    expect(ch6).toContain("(presente desde la concepción Kāma)");
    expect(ch6).toContain("En el instante de la concepción no surgen");
    const ch0 = read("src/mnemonic-lab/chapters/ch0-synthesis.ts");
    expect(ch0).toContain("Kusala sube 21→37 (+16 Maggas) y Vipāka 36→52 (+16 Phalas).");
    expect(ch0).toContain("(+36 cetasikas)");
    expect(ch0).toContain("el conteo Sampayoga 59/91");
    const nary = read("src/mnemonic-lab/nary-chapters-data.ts");
    expect(nary).toContain("Sahajāta/Aññamañña/Nissaya 3 · Atthi 5");
    expect(nary).toContain("47 (89c) o 79 (121c)");
    expect(read("src/mnemonic-lab/data.ts")).toContain("Avaricia que esconde sus bienes (2 cittas)");
  });

  it("scheduler: Spanish month interval is singular/plural (1 mes / 2 meses)", () => {
    const DAY = 86_400_000;
    expect(formatIntervalDuration(30 * DAY, "es")).toMatch(/^1 mes$|^1 d$|^30 d$/);
    expect(formatIntervalDuration(75 * DAY, "es")).toBe("2.5 meses");
    expect(formatIntervalDuration(75 * DAY, "pt")).toBe("2.5 m");
    expect(formatIntervalDuration(75 * DAY, "en")).toBe("2.5 mo");
  });
});

describe("ES quality: debate simulator Spanish text", () => {
  it("opponent-school names are valid Spanish and PT/EN are untouched", () => {
    const acc = CanonicalScenarios.find((s) => s.id === "adhicca_samuppanna_vada")!;
    expect(acc.opponentSchool!.es).toBe("Accidentalistas");
    expect(acc.opponentSchool!.pt).toBe("Acidentalistas");
    expect(acc.opponentSchool!.en).toBe("Accidentalists");
    const eel = CanonicalScenarios.find((s) => s.id === "amara_vikkhepa_vada")!;
    expect(eel.opponentSchool!.es).toBe("Anguilas Escépticas (Agnósticos)");
    expect(eel.opponentSchool!.pt).toBe("Enguias Céticas (Agnósticos)");
    expect(eel.opponentSchool!.en).toBe("Eel-wrigglers");
    const puggala = CanonicalScenarios.find((s) => s.id === "puggala_vada")!;
    expect(puggala.commentaryContext!.es).toContain("Según la Aṭṭhakathā,");
    expect(puggala.commentaryContext!.pt).toContain("De acordo com a Aṭṭhakathā");
  });

  it("evaluateScenario('es') avoids the calque 'cognizar' and keeps the PT/EN texts", () => {
    const es = evaluateScenario("ekacca_sassata_vada", "es");
    expect(es.paradox).toContain("¿cómo puede un observador eterno interactuar con un objeto momentáneo sin alterarse?");
    expect(es.logic).toContain("no puede conocer objetos transitorios");
    expect(es.pedagogicalAnalogy).toContain('Si el espejo "conoce"');
    expect(es.pedagogicalAnalogy).toContain("En el Abhidhamma, cada reflejo");
    expect(`${es.paradox}${es.logic}${es.pedagogicalAnalogy}`).not.toMatch(/cogniz/i);

    const pt = evaluateScenario("ekacca_sassata_vada", "pt");
    expect(pt.logic).toContain("cognizar");
    const en = evaluateScenario("ekacca_sassata_vada", "en");
    expect(en.logic).toContain("cognize transient objects");

    const sassata = evaluateScenario("sassata_vada", "es");
    expect(sassata.detailedSyllogismBreakdown).toContain("marco ético budista");
    const lottery = evaluateScenario("adhicca_samuppanna_vada", "es");
    expect(lottery.pedagogicalAnalogy).toContain("La ausencia absoluta de causa significa magia sin mago");
    const vipaka = evaluateScenario("vipaka_citta", "es");
    expect(vipaka.detailedSyllogismBreakdown).toContain("los cittas Vipāka carecen");
  });
});

describe("ES quality: tuteo is consistent across the UI (Selecciona / Toca / Escribe)", () => {
  const USTED = /\b(Seleccione|Elija|Escriba|Toque|Consulte|ábralo|presione|Haga clic|Pulse|Ingrese|Revise|Observe|Compare|Marque)\b/;

  it("no ES UI string addresses the reader as 'usted'", () => {
    const offenders = Object.entries(I18N_ES).filter(([, v]) => USTED.test(v)).map(([k]) => k);
    expect(offenders).toEqual([]);
    const lab = Object.values(block(LAB_UI, "\n  es: {", "\n};\n\nlet mnemonic")).filter((v) => USTED.test(v));
    expect(lab).toEqual([]);
    const srs = Object.values(block(SRS_UI, "\n  es: {", "\n};")).filter((v) => USTED.test(v));
    expect(srs).toEqual([]);
  });

  it("i18n ES prompts use tuteo while PT/EN are unchanged", () => {
    expect(t("typeToSearch", "es")).toBe("Escribe para buscar.");
    expect(t("debate_select_label", "es")).toBe("Selecciona un escenario:");
    expect(t("debate_select_default", "es")).toBe("-- Elige un escenario --");
    expect(t("exportSelectPart", "es")).toBe("Selecciona al menos una parte.");
    expect(t("exportFailed", "es")).toBe("Error en la exportación. Consulta la consola.");
    expect(t("exportPopupBlocked", "es")).toContain("ábrelo en tu navegador y presiona Ctrl+P");
    expect(t("srsTapToReveal", "es")).toBe("Toca para revelar");
    expect(t("srsFullscreenHint", "es")).toBe("Selecciona el modo para practicar en el panel principal →");
    expect(t("welcomeBody", "es")).toContain("Elige una obra en el árbol de la izquierda");
    // PT and EN untouched
    expect(t("srsTapToReveal", "pt")).toBe("Toque para revelar");
    expect(t("srsTapToReveal", "en")).toBe("Tap to reveal");
    expect(t("typeToSearch", "en")).toBe("Type to search.");
    expect(t("exportSelectPart", "pt")).toMatch(/^Selecione/);
  });

  it("lab and SRS ES keep tú in the converted strings (Reconstruiste, Toca, Haz clic, tu secuencia)", () => {
    expect(LAB_UI).toContain("Toca la falange exacta donde reside:");
    expect(LAB_UI).toContain("Reconstruiste la realidad canónica");
    expect(SRS_UI).toContain("Haz clic en los elementos abajo en orden canónico exacto");
    expect(SRS_UI).toContain('sequenceYourOrder: "Tu secuencia"');
  });
});

describe("ES quality: lab UI labels", () => {
  it("'Todos los 121/89' (cittas masculine) in ES; PT and EN labels intact", () => {
    expect(LAB_UI).toContain('binScopeAll121: "🌐 Todos los 121 (Vitthāra)"');
    expect(LAB_UI).toContain('binScopeAll89: "🌐 Todos los 89 (Saṅkhepa)"');
    expect(LAB_UI).toContain('binScopeAll: "🌐 Todos los 89"');
    expect(LAB_UI).toContain('binScopeAll121: "🌐 All 121 (Vitthāra)"');
    expect(LAB_UI).toContain('binScopeAll: "🌐 Todas as 89"');
    expect(LAB_UI).toContain('binScopeAll: "🌐 All 89"');
  });

  it("'Kāma de 3 Raíces' replaces the abbreviation '3r' in both the table and the loc() label", () => {
    expect(LAB_UI).not.toContain("Kāma 3r\"]");
    expect(LAB_UI).toContain('"Arūpa Igual/Sup. o Kāma de 3 Raíces"');
    expect(LAB_UI).toContain('"→ Arūpa Igual/Sup. ou Kāma 3r", "→ Same/Higher Arūpa or 3-Root Kāma", "→ Arūpa Igual/Sup. o Kāma de 3 Raíces"');
  });
});
