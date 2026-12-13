import { describe, expect, it } from "vitest";
import {
  CITTA_TILES_89,
  filterCatalogTiles,
  getCascadeFilterOptions,
  PARAMATTHA_TILE_MAP,
  PARAMATTHA_TILES_170,
} from "../../src/abhidhammavatara/synthesis-catalog.js";
import {
  CETASIKA_TILES_52,
  NIBBANA_TILE_1,
  RUPA_TILES_28,
} from "../../src/abhidhammavatara/synthesis-catalog-dhammas.js";
import {
  computeActiveBonds,
  detectSynthesisMilestones,
  evaluateEdgeCompatibility,
  findMagneticSnapCandidate,
  TILE_HEIGHT,
  TILE_WIDTH,
} from "../../src/abhidhammavatara/synthesis-engine.js";

describe("Combinatória — Exhaustive 170-Dhamma Catalog & Terminology Hygiene", () => {
  it("models all 89 Cittas, 52 Cetasikas, 28 Rūpas, and 1 Nibbāna with 4 inseparable edges each", () => {
    expect(CITTA_TILES_89).toHaveLength(89);
    expect(CETASIKA_TILES_52).toHaveLength(52);
    expect(RUPA_TILES_28).toHaveLength(28);
    expect(NIBBANA_TILE_1.id).toBe("nb_01");
    expect(PARAMATTHA_TILES_170).toHaveLength(170);
    expect(PARAMATTHA_TILE_MAP.size).toBe(170);

    const codes = new Set<string>();
    for (const tile of PARAMATTHA_TILES_170) {
      expect(codes.has(tile.code)).toBe(false);
      codes.add(tile.code);
      expect(tile.edges.top.criterion).toBe("lakkhana");
      expect(tile.edges.right.criterion).toBe("rasa");
      expect(tile.edges.bottom.criterion).toBe("paccupatthana");
      expect(tile.edges.left.criterion).toBe("padatthana");
    }
  });

  it("contains zero forbidden mistranslations ('fenômeno'/'phenomenon') or computational metaphors", () => {
    const serialized = JSON.stringify(PARAMATTHA_TILES_170);
    expect(serialized).not.toMatch(/fen[oô]meno/i);
    expect(serialized).not.toMatch(/phenomen/i);
    expect(serialized).not.toMatch(/\b(hardware|software|cpu|ram|bit|boolean|payload)\b/i);
  });

  it("filters hierarchically in 3 cascading levels and searches diacritic-insensitively", () => {
    const cetOpts = getCascadeFilterOptions(
      { category: "cetasika", divisionId: "sobhana_cet", subgroupId: "all", query: "" },
      "pt"
    );
    expect(cetOpts.divisions).toHaveLength(3);
    expect(cetOpts.subgroups.map((s) => s.id)).toEqual([
      "sobhanasadharana",
      "virati",
      "appamanna",
      "pannindriya",
    ]);

    const appamannas = filterCatalogTiles(
      { category: "cetasika", divisionId: "sobhana_cet", subgroupId: "appamanna", query: "" },
      "pt"
    );
    expect(appamannas.map((t) => t.paliName)).toEqual(["Karuṇā", "Muditā"]);

    const pasadas = filterCatalogTiles(
      { category: "rupa", divisionId: "upada_nipphanna", subgroupId: "pasada", query: "" },
      "pt"
    );
    expect(pasadas).toHaveLength(5);

    const searchWithoutDiacritics = filterCatalogTiles(
      { category: "all", divisionId: "all", subgroupId: "all", query: "akasanancayatana" },
      "pt"
    );
    expect(searchWithoutDiacritics).toHaveLength(3); // Kusala, Vipāka, Kiriya 1st Arūpa
  });
});

describe("Combinatória — Edge-Compatibility & Ontological Laws Engine", () => {
  it("enforces unconditioned discreteness of Nibbāna (Asaṅkhata-niyama)", () => {
    const nibbana = PARAMATTHA_TILE_MAP.get("nb_01")!;
    const magga1 = PARAMATTHA_TILE_MAP.get("ci_18")!; // Sotāpatti-magga
    const phassa = PARAMATTHA_TILE_MAP.get("ct_01")!;

    const v1 = evaluateEdgeCompatibility(nibbana, "left", magga1, "right");
    expect(v1.compatible).toBe(false);
    expect(v1.ruleCode).toBe("invalid_nibbana_unconditioned");

    const v2 = evaluateEdgeCompatibility(nibbana, "top", phassa, "bottom");
    expect(v2.compatible).toBe(false);
    expect(v2.ruleCode).toBe("invalid_nibbana_unconditioned");
  });

  it("enforces Nāma–Rūpa demarcation and Ekacitta-niyama (no dual citta)", () => {
    const citta1 = PARAMATTHA_TILE_MAP.get("ci_01")!;
    const citta2 = PARAMATTHA_TILE_MAP.get("ci_02")!;
    const pathavi = PARAMATTHA_TILE_MAP.get("rp_01")!;

    expect(evaluateEdgeCompatibility(pathavi, "left", citta1, "right").ruleCode).toBe(
      "invalid_nama_rupa_mixing"
    );
    expect(evaluateEdgeCompatibility(citta2, "left", citta1, "right").ruleCode).toBe(
      "invalid_dual_citta"
    );
  });

  it("validates exact Citta <-> Cetasika edge directionality, sampayoga, and mutual exclusions", () => {
    const mahaKusala1 = PARAMATTHA_TILE_MAP.get("ci_01")!;
    const eyeVipaka = PARAMATTHA_TILE_MAP.get("ci_34")!; // Cakkhuviññāṇa: only 7 universals!
    const phassa = PARAMATTHA_TILE_MAP.get("ct_01")!;
    const vitakka = PARAMATTHA_TILE_MAP.get("ct_08")!;
    const lobha = PARAMATTHA_TILE_MAP.get("ct_18")!;
    const ditthi = PARAMATTHA_TILE_MAP.get("ct_19")!;
    const mana = PARAMATTHA_TILE_MAP.get("ct_20")!;
    const karuna = PARAMATTHA_TILE_MAP.get("ct_50")!;
    const mudita = PARAMATTHA_TILE_MAP.get("ct_51")!;

    // Correct edge: Citta.right -> Cetasika.left
    expect(evaluateEdgeCompatibility(phassa, "left", mahaKusala1, "right").compatible).toBe(true);
    // Inverted edge: Cetasika.right -> Citta.left is rejected
    expect(evaluateEdgeCompatibility(phassa, "right", mahaKusala1, "left").ruleCode).toBe(
      "invalid_edge_direction"
    );

    // Eye-consciousness admits Phassa, rejects Vitakka
    expect(evaluateEdgeCompatibility(phassa, "left", eyeVipaka, "right").compatible).toBe(true);
    expect(evaluateEdgeCompatibility(vitakka, "left", eyeVipaka, "right").ruleCode).toBe(
      "invalid_citta_cetasika_mismatch"
    );

    // Wholesome citta rejects Akusala cetasika Lobha
    expect(evaluateEdgeCompatibility(lobha, "left", mahaKusala1, "right").ruleCode).toBe(
      "invalid_citta_cetasika_mismatch"
    );

    // Diṭṭhi and Māna never co-arise; Karuṇā and Muditā never co-arise
    expect(evaluateEdgeCompatibility(mana, "top", ditthi, "bottom").ruleCode).toBe(
      "invalid_cetasika_exclusion"
    );
    expect(evaluateEdgeCompatibility(mudita, "top", karuna, "bottom").ruleCode).toBe(
      "invalid_cetasika_exclusion"
    );
  });

  it("validates Rūpa Mahābhūta support, Upādā directionality,Kalāpa conflicts, magnetic snapping, and milestones", () => {
    const pathavi = PARAMATTHA_TILE_MAP.get("rp_01")!;
    const apo = PARAMATTHA_TILE_MAP.get("rp_02")!;
    const cakkhu = PARAMATTHA_TILE_MAP.get("rp_05")!;
    const sota = PARAMATTHA_TILE_MAP.get("rp_06")!;

    // Mahābhūta <-> Mahābhūta mutual support
    expect(evaluateEdgeCompatibility(apo, "left", pathavi, "right").compatible).toBe(true);
    // Mahābhūta.right -> Upādā.left valid; inverted rejected
    expect(evaluateEdgeCompatibility(cakkhu, "left", pathavi, "right").compatible).toBe(true);
    expect(evaluateEdgeCompatibility(cakkhu, "right", pathavi, "left").ruleCode).toBe(
      "invalid_edge_direction"
    );
    // Eye-sensitivity and Ear-sensitivity cannot share the same kalāpa
    expect(evaluateEdgeCompatibility(sota, "top", cakkhu, "bottom", [pathavi]).ruleCode).toBe(
      "invalid_rupa_kalapa_conflict"
    );

    // Magnetic snapping + Sabbacittasādhāraṇa heptad milestone
    const anchor = { instanceId: "i1", tileId: "ci_34", x: 100, y: 100 };
    const snap = findMagneticSnapCandidate(100 + TILE_WIDTH + 12, 108, "i2", [anchor]);
    expect(snap).not.toBeNull();
    expect(snap?.x).toBe(100 + TILE_WIDTH);
    expect(snap?.movingSide).toBe("left");
    expect(snap?.anchorSide).toBe("right");

    const placed = [
      anchor,
      ...["ct_01", "ct_02", "ct_03", "ct_04", "ct_05", "ct_06", "ct_07"].map((tid, idx) => ({
        instanceId: `u_${idx}`,
        tileId: tid,
        x: 100 + TILE_WIDTH,
        y: 100 + idx * TILE_HEIGHT,
      })),
    ];
    const bonds = computeActiveBonds(placed);
    expect(bonds.length).toBe(7);
    const milestones = detectSynthesisMilestones(placed, bonds, []);
    expect(milestones).toContain("milestone_sabbacitta_heptad");
    expect(milestones).toContain("milestone_complete_cittuppada");
  });
});
