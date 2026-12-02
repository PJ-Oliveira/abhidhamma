/**
 * Pāli-terminology policy (Portuguese + Spanish text).
 *
 * Earlier rounds: kusala, akusala, kilesa, citta, manas (mano) and cetasika are written in Pāli in PT
 * ("salubre/insalubre", "impurezas", "fatores mentais", "consciência" are not used for them) and, from
 * the tier-1 round on, in ES too ("saludable/inhábil", "impurezas", "factores mentales", "conciencia").
 *
 * Tier 1: vedanā, saññā, sati, paññā, dukkha, taṇhā, upādāna, samādhi, jhāna, hiri, ottappa are never
 * translated in PT/ES text; the Pāli word is written instead (plurals with -s). Only PT and ES values
 * change: the EN renderings, Pāli fields, ids and keys stay as they were.
 * Genders: feminine — vedanā, saññā, sati, paññā, taṇhā, hiri, kilesa; masculine — dukkha, upādāna,
 * samādhi, jhāna, ottappa, citta, cetasika, manas.
 */
import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), "utf8");
/** First match of `re` in `text` with a little context (keeps failure output short), or undefined. */
const firstMatch = (text: string, re: RegExp): string | undefined => {
  const m = re.exec(text);
  return m ? text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40) : undefined;
};

function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listTs(rel));
    else if (e.name.endsWith(".ts")) out.push(rel);
  }
  return out;
}

describe("Pāli terms policy (PT keeps kusala/akusala/kilesa/citta/cetasika)", () => {
  it("no source file uses the retired renderings 'salubre' / 'insalubre'", () => {
    const offenders = listTs("src").filter((f) => /\b(in)?salubres?\b/i.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("five representative PT strings hold the new wording", () => {
    const ui = read("src/mnemonic-lab/ui.ts");
    expect(ui).toContain('perFilterAkusala: "14 Cetasikas Akusala (4+3+4+2+1)"'); // was Insalubres
    expect(ui).toContain('jatiKusala: "1 · Kusala"'); // was "1 · Kusala (Salubre)"

    const ch5 = read("src/mnemonic-lab/chapters/ch5-vithimutta.ts");
    expect(ch5).toContain('pt: "Plano 1 · Kamma Akusala (12 Cittas)"');

    const ch3 = read("src/mnemonic-lab/chapters/ch3-pakinnaka.ts");
    expect(ch3).toContain('pt: "Cittas Sem Raiz (Ahetuka · 18)"'); // was "Consciências Sem Raiz"

    const ch7 = read("src/mnemonic-lab/chapters/ch7-samuccaya.ts");
    expect(ch7).toContain('pt: "9. Os 10 Kilesas (10 → 10 reais)"'); // was "As 10 Impurezas / Contaminações"

    const data = read("src/mnemonic-lab/data.ts");
    expect(data).toContain('pt: "Citta de recepção resultante akusala (#18) — equanimidade"');
    expect(data).toContain("Mahā-kusala (da esfera sensorial)");

    const nary = read("src/mnemonic-lab/nary-chapters-data.ts");
    expect(nary).toContain("(acalmar as inquietações dos cetasikas)");
  });

  it("EN renderings stay; ES now carries the six earlier terms in Pāli too", () => {
    const data = read("src/mnemonic-lab/data.ts");
    expect(data).toContain('code: "Ar-Kus", base: 69, pt: "Kusala", en: "Wholesome", es: "Kusala"'); // ES was "Saludable"

    const ui = read("src/mnemonic-lab/ui.ts");
    expect(ui).toContain('perFilterAkusala: "14 Unwholesome Cetasikas (4+3+4+2+1)"');
    expect(ui).toContain('perFilterAkusala: "14 Cetasikas Akusala (4+3+4+2+1)"'); // ES was "Cetasikas Insaludables"

    const ch5 = read("src/mnemonic-lab/chapters/ch5-vithimutta.ts");
    expect(ch5).toContain('en: "Place 1 · Unwholesome Kamma (12 Akusala Cittas)"');
    expect(ch5).toContain('es: "Lugar 1 · Kamma Akusala (12 Cittas Akusala)"'); // was "Kamma Inhábil"

    const ch3 = read("src/mnemonic-lab/chapters/ch3-pakinnaka.ts");
    expect(ch3).toContain('en: "Rootless Consciousnesses (Ahetuka · 18)"');
    expect(ch3).toContain('es: "Cittas Sin Raíz (Ahetuka · 18)"'); // was "Conciencias Sin Raíz"

    const ch7 = read("src/mnemonic-lab/chapters/ch7-samuccaya.ts");
    expect(ch7).toContain('en: "9. The 10 Defilements (Kilesa: 10 → 10 real)"');
    expect(ch7).toContain('es: "9. Las 10 Kilesas (10 → 10 reales)"'); // was "Las 10 Impurezas" (kilesa is feminine)

    const log = read("src/ontology/kathavatthu_logic.ts");
    expect(log).toContain("If Citta (Mind) is eternal");
    expect(log).toContain("Si el Citta es eterno"); // was "Si el Citta (Mente) es eterno"
  });

  it("SRS cards: PT and ES fields use the Pāli terms; EN and structure are unchanged", () => {
    const cards = JSON.parse(read("data/srs/abhidhamma_cards.json")) as {
      cards: Array<{ id: string; mode?: string; categoryLabel: Record<string, string>; answer: Record<string, string>; prompt: Record<string, string> }>;
    };
    expect(cards.cards.length).toBe(362);
    const byId = new Map(cards.cards.map((c) => [c.id, c]));
    expect(byId.get("c1.citta_31")!.answer.pt).toMatch(/^Citta Kusala da Esfera Sensorial #1:/);
    expect(byId.get("c1.citta_31")!.answer.en).toMatch(/^Sense-Sphere Wholesome Consciousness #1:/);
    expect(byId.get("c1.citta_31")!.answer.es).toMatch(/^Citta Kusala de la Esfera Sensorial #1:/); // was "Conciencia Saludable …"
    expect(byId.get("c1.citta_19")!.answer.pt).toContain("resultante akusala");

    // "Checksum" leaked into PT labels/prompts; the card mode identifier and EN/ES wording stay.
    const chk = cards.cards.filter((c) => c.mode === "checksum");
    expect(chk.length).toBe(20);
    for (const c of chk) {
      expect(c.categoryLabel.pt).toBe("Esqueleto Numérico · Verificação");
      expect(c.categoryLabel.en).toContain("Checksum");
      expect(c.categoryLabel.es).toContain("Checksum");
    }
    expect(byId.get("c1.chk_89_planes")!.prompt.pt).toMatch(/^Verificação dos 89 Cittas/);

    const ptAll = JSON.stringify(cards.cards.map((c) => [c.categoryLabel.pt, c.answer.pt, c.prompt.pt]));
    expect(ptAll).not.toMatch(/\b(in)?salubres?\b|Checksum|\binábe?is?\b|\binábil\b/i);
  });
});

describe("Pāli terms policy, tier 1 (vedanā, saññā, sati, paññā, dukkha, taṇhā, upādāna, samādhi, jhāna, hiri, ottappa)", () => {
  const allSrc = (): string => listTs("src").map(read).join("\n");

  it("the translated renderings are gone next to the Pāli term (collapsed duplicates)", () => {
    const retired: RegExp[] = [
      /Sensa(ção|ción) \(Vedanā/,
      /Percep(ção|ción) \(Saññā/,
      /Aten(ção|ción) Plena( \/ [A-Za-zçãéí ]+)? \(Sati/,
      /Sabe(doria|duría) \(Paññā/,
      /Sabiduría \(Paññā/,
      /Sofrimento \(Dukkha/,
      /Sufrimiento \(Dukkha/,
      /Concentra(ção|ción) \(Samādhi/,
      /Vergonha Moral \(Hiri/,
      /Vergüenza Moral \(Hiri/,
      /Temor Moral \(Ottappa/,
      /Desejo \/ Sede \(Taṇhā/,
      /Deseo \/ Sed \(Taṇhā/,
      /Apego \/ Aferramento \(Upādāna/,
      /Aferramiento \(Upādāna/,
    ];
    const src = allSrc();
    for (const re of retired) expect(firstMatch(src, re), String(re)).toBeUndefined();
  });

  it("PT and ES strings use the Pāli term; the EN rendering next to them is unchanged", () => {
    const granular = read("src/mnemonic-lab/chapters/ch7-granular.ts");
    expect(granular).toContain('"Faculdade 17 · Sati", "Faculty 17 · Mindfulness (Sati)", "Facultad 17 · Sati"');
    expect(granular).toContain('"Faculdade 19 · Paññā", "Faculty 19 · Wisdom (Paññā)", "Facultad 19 · Paññā"');
    expect(granular).toContain('"Nobre Verdade 1 · Dukkha", "Noble Truth 1 · Suffering (Dukkha)", "Noble Verdad 1 · Dukkha"');
    expect(granular).toContain('"Poder 6 · Hiri", "Power 6 · Moral Shame (Hiri)", "Poder 6 · Hiri"');
    expect(granular).toContain('"Poder 7 · Ottappa", "Power 7 · Moral Dread (Ottappa)", "Poder 7 · Ottappa"');
    expect(granular).toContain('"Agregado 2 · Vedanā (1 Cetasika)", "Aggregate 2 · Feeling (1 Cetasika)", "Agregado 2 · Vedanā (1 Cetasika)"');
    expect(granular).toContain('"Agregado 3 · Saññā (1 Cetasika)", "Aggregate 3 · Perception (1 Cetasika)", "Agregado 3 · Saññā (1 Cetasika)"');
    expect(granular).toContain('"Upādāna 1 · Upādāna aos Prazeres Sensuais", "Clinging 1 · Clinging to Sense-Pleasures", "Upādāna 1 · Upādāna Sensual"');
    expect(granular).toContain("das 5 faculdades de vedanā");
    expect(granular).toContain("de 5 vedanās");

    const paccaya = read("src/mnemonic-lab/chapters/ch8-paccaya.ts");
    expect(paccaya).toContain('pt: "Elo 7 · Vedanā (Presente · Roda de Vipāka)"');
    expect(paccaya).toContain('es: "Eslabón 8 · Taṇhā (Presente · Rueda de Kilesas)"');
    expect(paccaya).toContain('pt: "Elo 9 · Upādāna (Presente · Kilesas)"');
    expect(paccaya).toContain('en: "Link 8 · Craving (Taṇhā — Present · Round of Defilements)"');

    const data = read("src/mnemonic-lab/data.ts");
    expect(data).toContain('pali: "Hiri", pt: "Hiri", en: "Moral Shame", es: "Hiri"');
    expect(data).toContain('pali: "Ottappa", pt: "Ottappa", en: "Moral Dread", es: "Ottappa"');
    expect(data).toContain('pt: "Sati", en: "Mindfulness", es: "Sati"');
    expect(data).toContain('name: { pt: "Vedanā", en: "Feeling", es: "Vedanā" }');
    expect(data).toContain('name: { pt: "Saññā", en: "Perception", es: "Saññā" }');
    expect(data).toContain("7. Vedanā (Fim do Resultado Presente)");
    expect(data).toContain('en: "8. Taṇhā (Craving — Present Cause)"');
    expect(data).toContain("8. Taṇhā (Causa Presente)");

    const graph = read("src/graph.ts");
    expect(graph).toContain('vedana: { en: "Feeling", pt: "Vedanā", es: "Vedanā" }');
    expect(graph).toContain('sanna: { en: "Perception", pt: "Saññā", es: "Saññā" }');
    expect(graph).toContain('vinnana: { en: "Consciousness", pt: "Consciência", es: "Conciencia" }'); // viññāṇa is a later round

    const ui = read("src/mnemonic-lab/ui.ts");
    expect(ui).toContain('binBit1Label: "Bit 1 — Vedanā:"');
    expect(ui).toContain('binBit1Label: "Bit 1 — Feeling (Vedanā):"');
    expect(ui).toContain('"1. Vedanā (5 Vedanās + Tríade)", "1. Vedanā (5 Feelings + Triad)", "1. Vedanā (5 Vedanās + Tríada)"');

    const i18n = read("src/i18n.ts");
    expect(i18n).toContain("Samādhi de Acesso, Purificação da Mente e Samādhi Correto");
    expect(i18n).toContain("Samādhi de Acceso, Purificación de la Mente y Samādhi Correcto");

    const sangaha = read("src/mnemonic-lab/chapters/ch2-sangaha.ts");
    expect(sangaha).toContain("c/ Paññā");
    expect(sangaha).toContain("con Paññā");
    expect(sangaha).toContain("sin Paññā");
  });

  it("gender agreement of the words next to the Pāli terms", () => {
    const granular = read("src/mnemonic-lab/chapters/ch7-granular.ts");
    // feminine: sati, paññā (articles "da"/"la", adjectives "Correta"/"Recta")
    expect(granular).toContain('"Caminho 7 · Sati Correta (→ Sati)"');
    expect(granular).toContain('"Sendero 7 · Sati Recta (→ Sati)"');
    expect(granular).toContain('"Indriya 3 · Faculdade da Sati"');
    expect(granular).toContain('"Bala 5 · Poder da Paññā"');
    expect(granular).toContain('"Indriya 5 · Faculdade da Paññā"');
    // masculine: samādhi, dukkha, upādāna (articles "do"/"del", adjectives "Correto"/"Recto"/"Errôneo")
    expect(granular).toContain('"Caminho 8 · Samādhi Correto (→ Ekaggatā)"');
    expect(granular).toContain('"Sendero 8 · Samādhi Recto (→ Ekaggatā)"');
    expect(granular).toContain('"Caminho Errado 4 · Samādhi Errôneo (→ Ekaggatā)"');
    expect(granular).toContain('"Sendero Erróneo 4 · Samādhi Erróneo (→ Ekaggatā)"');
    expect(granular).toContain('"Indriya 4 · Faculdade do Samādhi"');
    expect(granular).toContain('"Bala 4 · Poder do Samādhi"');
    expect(granular).toContain("Origem do Dukkha (Taṇhā)");
    expect(granular).toContain("Origen del Dukkha (Taṇhā)");
    expect(granular).toContain("2.º Upādāna:");
    expect(granular).toContain("3.er Upādāna:");
    // no feminine article/adjective was left in front of a masculine term, nor the reverse
    const src = allSrc();
    expect(firstMatch(src, /\b(da|la|uma|una|Correta|Recta) (Samādhi|Dukkha|Upādāna|Ottappa|Jhāna)\b/)).toBeUndefined();
    expect(firstMatch(src, /\b(do|el|del|um|un|Correto|Recto) (Sati|Paññā|Taṇhā|Vedanā|Saññā|Hiri)\b/)).toBeUndefined();
    // the Pāli plural takes -s
    expect(src).toMatch(/\bVedanās\b/);
    expect(src).toMatch(/\bUpādānas\b/);
  });

  it("generic prose is left alone (only the technical term is replaced)", () => {
    const data = read("src/mnemonic-lab/data.ts");
    expect(data).toContain("Desejo de remover o sofrimento dos seres"); // karuṇā lakkhaṇa: ordinary 'suffering'
    expect(data).toContain("Ressentimento pelo sucesso ou qualidades alheias");
    const ch9 = read("src/mnemonic-lab/chapters/ch9-kammatthana.ts");
    expect(ch9).toContain("Sem-Desejo (Appaṇihita)"); // appaṇihita is not taṇhā
    expect(ch9).toContain("Atenção às 32 Partes do Corpo (Kāyagatāsati)"); // 'atenção' alone is not 'atenção plena'
  });

  it("ES carries kusala/akusala/kilesa/citta/cetasika in Pāli too (feminine kilesa, masculine citta)", () => {
    const data = read("src/mnemonic-lab/data.ts");
    expect(data).toContain('es: "Citta de recepción resultante akusala (#18) — ecuanimidad"');
    expect(data).toContain('es: "Citta de recepción resultante kusala (#25) — ecuanimidad"');
    expect(data).toContain('labelEs: "Mahā-kusala (de la esfera sensorial)"');
    expect(data).toContain("`Citta enraizado en avidez");
    expect(data).toContain('"no instigado" : "instigado"');
    expect(data).toContain('es: "Rūpāvacara Kusala"');
    expect(data).toContain('es: "Tranquilidad del Citta"');
    expect(data).toContain("5 cittas akusala instigados");
    expect(data).toContain("1 clan exacto de cetasikas akusala");

    const nary = read("src/mnemonic-lab/nary-chapters-data.ts");
    expect(nary).toContain('es: "Tranquilidad del Citta (Cittapassaddhi)"');
    expect(nary).toContain("Cap. 1 · Cittasaṅgaha (Los 121 / 89 Cittas)");
    expect(nary).toContain("de los cetasikas.");

    const granular = read("src/mnemonic-lab/chapters/ch7-granular.ts");
    expect(granular).toContain('"Kilesa 9 · Desvergüenza Moral (Ahirika)"');
    expect(granular).toContain("par kusala con Ottappa");
    expect(granular).toContain("par akusala con Anottappa");
    expect(granular).toContain('"Satipaṭṭhāna 3 · Contemplación del Citta"');

    const ui = read("src/mnemonic-lab/ui.ts");
    expect(ui).toContain('binRelSangaha: "Cetasikas (Saṅgaha)"');
    expect(ui).toContain('"Corta Todas las Kilesas"');

    // ES strings no longer use the old renderings for these six terms
    const src = allSrc();
    expect(firstMatch(src, /\b(in)?saludables?\b|\binhábil(es)?\b|Factores Mentales|factores mentales|Conciencia Saludable|Impurezas\)/)).toBeUndefined();
    // viññāṇa keeps its own rendering (later round)
    expect(src).toContain("Dhātu 1 · Conciencia Ocular");
  });

  it("SRS cards: tier-1 terms are Pāli in PT and ES, EN is untouched", () => {
    const cards = JSON.parse(read("data/srs/abhidhamma_cards.json")) as {
      chapters: Array<{ chapter: number; subtitle: Record<string, string> }>;
      cards: Array<{ id: string; paliTerm: Record<string, string>; prompt: Record<string, string>; answer: Record<string, string> }>;
    };
    const byId = new Map(cards.cards.map((c) => [c.id, c]));
    const get = (id: string) => byId.get(id)!;

    // vedanā
    expect(get("c8.ps_07").paliTerm.pt).toBe("Nidāna 7/12: Vedanā");
    expect(get("c8.ps_07").paliTerm.es).toBe("Nidāna 7/12: Vedanā");
    expect(get("c8.ps_07").paliTerm.en).toBe("Nidāna 7/12: Vedanā (Feeling)");
    expect(get("c3.vedana_01").prompt.pt).toMatch(/^Defina a vedanā Sukha/);
    expect(get("c3.vedana_01").prompt.es).toMatch(/^Defina la vedanā Sukha/);
    expect(get("c3.vedana_01").answer.pt).toMatch(/^Vedanā agradável física/);
    expect(get("c3.vedana_01").answer.es).toMatch(/^Vedanā agradable física/);
    expect(get("c3.vedana_01").answer.en).toMatch(/^Bodily pleasant feeling/);
    expect(cards.chapters.find((c) => c.chapter === 3)!.subtitle.pt).toContain("5 vedanās");
    expect(cards.chapters.find((c) => c.chapter === 3)!.subtitle.en).toContain("5 feelings");
    // saññā, sati, hiri, ottappa, paññā (dictionary-style cards keep a short gloss)
    expect(get("c2.cet_03").answer.pt).toMatch(/^Saññā \(percepção\):/);
    expect(get("c2.cet_03").answer.es).toMatch(/^Saññā \(percepción\):/);
    expect(get("c2.cet_03").answer.en).toMatch(/^Perception:/);
    expect(get("c2.cet_29").answer.pt).toMatch(/^Sati \(atenção plena\):/);
    expect(get("c2.cet_29").answer.es).toMatch(/^Sati \(atención plena\):/);
    expect(get("c2.cet_30").answer.pt).toMatch(/^Hiri \/ Auto-respeito:/);
    expect(get("c2.cet_31").answer.es).toMatch(/^Ottappa \(temor moral del error\):/);
    expect(get("c2.cet_52").answer.pt).toMatch(/^Faculdade da Paññā/);
    expect(get("c2.cet_52").answer.es).toMatch(/^Facultad de la Paññā/);
    expect(get("c2.conf_hiri_ottappa").prompt.pt).toContain("entre Hiri e Ottappa?");
    expect(get("c2.conf_hiri_ottappa").prompt.es).toContain("entre Hiri y Ottappa?");
    // taṇhā, upādāna
    expect(get("c8.ps_08").paliTerm.pt).toBe("Nidāna 8/12: Taṇhā");
    expect(get("c8.ps_08").paliTerm.es).toBe("Nidāna 8/12: Taṇhā");
    expect(get("c8.ps_09").paliTerm.pt).toBe("Nidāna 9/12: Upādāna");
    expect(get("c8.ps_09").answer.es).toMatch(/^Upādāna intensificado:/);
    expect(get("c7.upadana_4").paliTerm.pt).toBe("4 Upādāna".concat("s"));
    expect(get("c7.upadana_4").answer.pt).toContain("Kāmupādāna (upādāna ao prazer sensual = lobha)");
    expect(get("c7.upadana_4").answer.en).toContain("sensual clinging = lobha");
    // samādhi / jhāna
    expect(get("c9.nimitta_bhavana_3").answer.pt).toContain("(samādhi de acesso)");
    expect(get("c9.nimitta_bhavana_3").answer.pt).toContain("(jhāna)");
    expect(get("c7.nivarana_6").prompt.pt).toContain("obstáculos ao jhāna e à visão penetrante");

    // the retired renderings are not left in front of the Pāli term, in either language
    const flat = JSON.stringify(cards.cards.map((c) => [c.paliTerm, c.prompt, c.answer].map((o) => [o.pt, o.es])));
    expect(flat).not.toMatch(/Sensa(ção|ción) \(Vedanā|Vedanā — Sensa|Percep(ção|ción) \(Saññā|Taṇhā — Desejo|Taṇhā — Deseo|Upādāna — Apego|Upādāna — Aferramiento|vergonha moral\) e Ottappa|vergüenza moral\) y Ottappa/);
  });

  it("SRS cards: ES uses Pāli for kusala, akusala, kilesa, citta and cetasika; PT/EN untouched", () => {
    const cards = JSON.parse(read("data/srs/abhidhamma_cards.json")) as {
      cards: Array<{ id: string; categoryLabel: Record<string, string>; prompt: Record<string, string>; answer: Record<string, string> }>;
    };
    const byId = new Map(cards.cards.map((c) => [c.id, c]));
    expect(byId.get("c1.citta_01")!.answer.es).toMatch(/^Citta enraizado en avidez \(lobha \+ moha\), acompañado de alegría/);
    expect(byId.get("c1.citta_01")!.answer.en).toMatch(/^Consciousness rooted in greed/);
    expect(byId.get("c1.citta_18")!.answer.es).toMatch(/^Citta receptor resultante akusala: acompañado de ecuanimidad/);
    expect(byId.get("c1.citta_31")!.answer.es).toContain("acompañado de vedanā alegre, asociado al conocimiento");
    expect(byId.get("c1.citta_31")!.answer.es).toContain("kámicamente kusala (javana)");
    expect(byId.get("c1.citta_85")!.answer.es).toMatch(/^Citta del Camino de Estado de Arahat/);
    expect(byId.get("c1.citta_85")!.answer.es).toContain("todas las kilesas restantes");
    expect(byId.get("c7.kilesa_10")!.categoryLabel.es).toBe("Akusala-saṅgaha · Kilesas");
    expect(byId.get("c7.kilesa_10")!.prompt.es).toMatch(/^Enumere las 10 Kilesas/);
    // viññāṇa-type "conciencia" stays (later round)
    expect(byId.get("c1.citta_13")!.answer.es).toMatch(/^Conciencia visual resultante akusala/);

    // "saludable" used for plain physical/mental health (kammaññatā/pāguññatā cards) is not the term kusala and stays.
    const generic = new Set(["c2.cet_41", "c2.cet_43", "c2.cet_44"]);
    const es = JSON.stringify(cards.cards.filter((c) => !generic.has(c.id)).map((c) => [c.categoryLabel.es, c.prompt.es, c.answer.es]));
    expect(firstMatch(es, /\b(in)?salubres?\b|\b(in)?saludables?\b|\binhábil(es)?\b|\bhábil(es)?\b|Factores Insalubres|Conciencia Saludable|Conciencia enraizada|Conciencia del Camino|Conciencia del Fruto/)).toBeUndefined();
  });

  it("vocabulary: compounds and prose use the Pāli term, headword glosses keep the translation", () => {
    const vocab = JSON.parse(read("data/srs/vocabulary.json")) as { cards: Array<{ h: string; en: string; pt: string; es: string; usage: string }> };
    const by = new Map(vocab.cards.map((c) => [c.h, c]));
    expect(by.get("vedanākkhandha")!.pt).toBe("o agregado da vedanā — o segundo dos cinco agregados");
    expect(by.get("vedanākkhandha")!.es).toBe("el agregado de la vedanā — el segundo de los cinco agregados");
    expect(by.get("vedanākkhandha")!.en).toBe("the aggregate of feeling — the second of the five aggregates");
    expect(by.get("saññākkhandha")!.pt).toContain("agregado da saññā");
    expect(by.get("paññindriya")!.pt).toBe("faculdade da paññā; poder de compreensão");
    expect(by.get("dukkhasacca")!.pt).toBe("verdade do dukkha");
    expect(by.get("dukkhasacca")!.es).toBe("verdad del dukkha");
    expect(by.get("satipaṭṭhāna")!.pt).toContain("base da sati; fundamento da sati");
    expect(by.get("satipaṭṭhāna")!.pt).toContain("das vedanās (vedanānupassanā)");
    expect(by.get("ahirika")!.pt).toContain("ausência de hiri");
    expect(by.get("anottappa")!.es).toContain("presente en todo citta akusala");
    expect(by.get("hirī")!.es).toContain("siempre presente en el citta kusala");
    // headword glosses keep the explanatory translation
    expect(by.get("vedanā")!.pt.startsWith("sensação; tonalidade afetiva")).toBe(true);
    expect(by.get("sati")!.pt.startsWith("atenção plena;")).toBe(true);
    expect(by.get("hirī")!.pt.startsWith("vergonha moral;")).toBe(true);
    expect(by.get("sammāsati")!.pt).toContain("as quatro bases da sati (satipaṭṭhāna)");
  });
});
