import { describe, expect, it } from "vitest";
import { AvataraDatasetLoader } from "../../src/abhidhammavatara/loader.js";
import { AvataraProgressStore } from "../../src/abhidhammavatara/storage.js";
import { AbhidhammavataraUI } from "../../src/abhidhammavatara/ui.js";
import type { AvataraDataset } from "../../src/abhidhammavatara/types.js";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(k: string) {
      return data.get(k) ?? null;
    },
    key(i: number) {
      return [...data.keys()][i] ?? null;
    },
    removeItem(k: string) {
      data.delete(k);
    },
    setItem(k: string, v: string) {
      data.set(k, String(v));
    },
  };
}

const LOC = (s: string) => ({ pt: s, en: s, es: s });

function makeIntegrationDataset(): AvataraDataset {
  return {
    schemaVersion: 1,
    generatedAt: "2026-12-13T00:00:00Z",
    acts: [
      {
        id: "act1_citta_matrix",
        order: 1,
        chapterStart: 1,
        chapterEnd: 9,
        paliTitle: "Paṭhamo bhāgo",
        title: LOC("Act I"),
        description: LOC("Citta and Cetasika"),
      },
    ],
    chapters: [
      {
        chapter: 1,
        act: "act1_citta_matrix",
        paliTitle: "1. Paṭhamo paricchedo",
        paliSubhead: "Cittaniddeso",
        title: LOC("Exposition of Consciousness"),
        focus: LOC("89 cittas across kusala, akusala, vipāka, kiriya"),
        verseRange: "vv. 8–66",
        mulaSegStart: 18,
        mulaSegEnd: 184,
        puranaSegStart: 3,
        puranaSegEnd: 81,
        abhinavaSegStart: 834,
        abhinavaSegEnd: 1130,
        keyFeatures: [LOC("Fourfold Paramattha")],
      },
    ],
    units: [
      {
        id: "u_ch01_1",
        chapter: 1,
        order: 1,
        title: LOC("Ch. 1.1 — Anchor Stanza"),
        paliHeading: "Cittaniddeso · §21",
        summary: LOC("Four ultimate realities"),
        mulaExcerpt: {
          segId: 21,
          layer: "mula",
          rend: "gatha",
          pali: "Cittaṃ cetasikaṃ rūpaṃ nibbānanti",
          text: LOC("Mind, mental factors, matter, Nibbāna."),
        },
        puranaExcerpt: {
          segId: 4,
          layer: "purana_tika",
          rend: "bodytext",
          pali: "Cittanti visayavijānanaṃ",
          text: LOC("Purāṇa gloss on consciousness."),
        },
        abhinavaExcerpt: {
          segId: 836,
          layer: "abhinava_tika",
          rend: "bodytext",
          pali: "Vicittakaraṇā cittaṃ",
          text: LOC("Vikāsinī expansion on variegated mind."),
        },
        exegeticalBridge: LOC("Links Mūla stanza to both commentaries."),
      },
    ],
    cards: [
      {
        id: "srs_ch01_mula",
        chapter: 1,
        unitId: "u_ch01_1",
        dimension: "mula_gatha",
        paliTerm: "Cittaniddeso",
        prompt: LOC("What four realities open Chapter 1?"),
        answer: LOC("Citta, cetasika, rūpa, nibbāna."),
        mulaAnchor: "Cittaṃ cetasikaṃ rūpaṃ",
        puranaGloss: LOC("Purāṇa gloss"),
        abhinavaNote: LOC("Vikāsinī note"),
        sourceSegIds: { mula: 21, purana: 4, abhinava: 836 },
      },
    ],
    games: {
      gathaForge: [
        {
          id: "gf_ch01_1",
          chapter: 1,
          paliGatha: "Cittaṃ cetasikaṃ rūpaṃ nibbānanti",
          maskedGatha: "___[1]___ ___[2]___ rūpaṃ nibbānanti",
          missingTokens: ["Cittaṃ", "cetasikaṃ"],
          tokenOptions: ["Cittaṃ", "cetasikaṃ", "vipāko"],
          translation: LOC("Mind, mental factors, matter, Nibbāna"),
          tikaPrompt: LOC("Select the matching Ṭīkā gloss"),
          tikaOptions: [LOC("Wrong"), LOC("Correct Vikāsinī gloss")],
          correctTikaIndex: 1,
          explanation: LOC("Matches v. 8"),
          mulaSegId: 21,
          tikaSegId: 836,
        },
      ],
      ekavidhadiMatrix: [
        {
          id: "mx_ch01_1",
          chapter: 1,
          foldLabel: LOC("89 Cittas"),
          prompt: LOC("Total cittas by jāti?"),
          paliContext: "Ekūnanavuti cittāni",
          options: [LOC("21+12+36+20 = 89"), LOC("10+10+10+10 = 40")],
          correctIndex: 0,
          explanation: LOC("Four jātis"),
          numericalFormula: "21 + 12 + 36 + 20 = 89",
          mulaSegId: 25,
        },
      ],
      codanaArena: [
        {
          id: "cd_ch01_1",
          chapter: 1,
          debateTitle: LOC("Unity vs Multiplicity"),
          opponentThesis: LOC("89 cittas contradicts 1 characteristic"),
          paliObjection: "Kathaṃ ekūnanavutividhaṃ?",
          fallacyDiagnosisOptions: [LOC("Confuses generic unity with differentiation"), LOC("Other")],
          correctFallacyIndex: 0,
          refutationOptions: [LOC("Wrong"), LOC("Variegated by jāti, bhūmi, and cetasikas")],
          correctRefutationIndex: 1,
          tikaAuthority: LOC("Vikāsinī Ch. 1"),
          mulaSegId: 24,
          tikaSegId: 836,
        },
      ],
      lakkhanaUpama: [
        {
          id: "lu_ch01_1",
          chapter: 1,
          variant: "simile",
          clueLabel: LOC("Simile"),
          clueText: LOC("Spider on web"),
          paliClue: "Makkaṭako",
          options: [LOC("Five-door vīthi"), LOC("Rūpa")],
          correctIndex: 0,
          explanation: LOC("Spider simile"),
          mulaSegId: 21,
        },
      ],
    },
  };
}

describe("Study Abhidhammāvatāra — Open Access End-to-End Flow", () => {
  it("loads openly without auth gate, localizes EN/PT, runs Study + Game, and supports JSON export/import", async () => {
    const dataset = makeIntegrationDataset();
    const loader = new AvataraDatasetLoader(async () => ({ ok: true, dataset }));
    const storage = createMemoryStorage();
    const store = new AvataraProgressStore(storage);
    const mount = document.createElement("div");
    document.body.appendChild(mount);

    const ui = new AbhidhammavataraUI(mount, "en", { loader, store });
    await ui.loadAll();

    // 1. Opens directly without any login gate
    expect(mount.querySelector("[data-av-gate-form]")).toBeNull();
    expect(mount.textContent).toContain("Cittaniddeso");

    // 2. Study 3-layer chapter flow: open Ch. 1, verify Mūla + Purāṇa + Vikāsinī, mark read & save note
    mount.querySelector<HTMLButtonElement>('[data-action="open-chapter"]')!.click();
    expect(mount.textContent).toContain("Purāṇa gloss on consciousness.");
    expect(mount.textContent).toContain("Vikāsinī expansion on variegated mind.");

    mount.querySelector<HTMLButtonElement>('[data-action="toggle-read"]')!.click();
    const noteBox = mount.querySelector<HTMLTextAreaElement>('textarea[data-note-input="u_ch01_1"]')!;
    noteBox.value = "Key link between Mūla §21 and Vikāsinī §836";
    mount.querySelector<HTMLButtonElement>('[data-action="save-note"]')!.click();

    // SRS review
    mount.querySelector<HTMLButtonElement>('[data-action="start-chapter-srs"]')!.click();
    mount.querySelector<HTMLButtonElement>('[data-action="reveal-card"]')!.click();
    mount.querySelector<HTMLButtonElement>('[data-rate="3"]')!.click();

    // 3. Switch to Game tab: check localized English challenge counter (not Portuguese "desafios")
    mount.querySelector<HTMLButtonElement>('[data-av-tab="game"]')!.click();
    expect(mount.textContent).toContain("1 challenge");
    expect(mount.textContent).not.toContain("desafio");

    // Play Gāthā Forge
    mount.querySelector<HTMLButtonElement>('[data-play-mode="gatha_forge"]')!.click();
    mount.querySelector<HTMLButtonElement>('[data-gatha-token="Cittaṃ"]')!.click();
    mount.querySelector<HTMLButtonElement>('[data-gatha-token="cetasikaṃ"]')!.click();
    mount.querySelector<HTMLButtonElement>('[data-gatha-tika="1"]')!.click();
    mount.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    expect(mount.querySelector(".av-feedback-box.is-correct")).not.toBeNull();

    // 4. Switch to Combinatória (Abhidhammic Synthesis) tab, filter catalog, and place tiles
    mount.querySelector<HTMLButtonElement>('[data-av-tab="synthesis"]')!.click();
    expect(mount.querySelector("[data-synth-viewport]")).not.toBeNull();
    expect(mount.querySelectorAll("[data-inv-tile-id]").length).toBe(170);

    const catSelect = mount.querySelector<HTMLSelectElement>("[data-synth-cat]")!;
    catSelect.value = "nibbana";
    catSelect.dispatchEvent(new Event("change"));
    expect(mount.querySelectorAll("[data-inv-tile-id]").length).toBe(1);

    mount.querySelector<HTMLButtonElement>('[data-add-tile="nb_01"]')!.click();
    expect(mount.querySelectorAll(".av-tile").length).toBe(1);

    // 5. Export JSON backup -> wipe -> re-import -> confirm Study, Game & Synthesis persistence
    const exportedJson = ui.exportBackupString();
    expect(exportedJson).toContain("Key link between Mūla §21 and Vikāsinī §836");
    expect(exportedJson).toContain("gf_ch01_1");
    expect(exportedJson).toContain("nb_01");

    await store.clear();
    const importedOk = await ui.handleImportJsonText(exportedJson);
    expect(importedOk).toBe(true);
    const reloaded = await store.load();
    expect(reloaded.readUnitIds).toContain("u_ch01_1");
    expect(reloaded.notes["u_ch01_1"]?.text).toContain("Vikāsinī §836");
    expect(reloaded.game.modeStats.gatha_forge.totalScore).toBeGreaterThan(0);
    expect(reloaded.synthesis?.placedTiles[0]?.tileId).toBe("nb_01");

    ui.destroy();
    mount.remove();
  });
});
