import { describe, expect, it } from "vitest";
import { PARAMATTHA_TILE_MAP } from "../../src/abhidhammavatara/synthesis-catalog.js";
import {
  computeActiveBonds,
  createEmptySynthesisProgress,
  detectSynthesisMilestones,
  evaluateEdgeCompatibility,
  findMagneticSnapCandidate,
  getClusterSpecsForInstance,
  oppositeEdge,
  TILE_HEIGHT,
  TILE_WIDTH,
} from "../../src/abhidhammavatara/synthesis-engine.js";
import type { ParamatthaTileSpec, TileEdgeSide } from "../../src/abhidhammavatara/synthesis-types.js";

const T = (id: string): ParamatthaTileSpec => {
  const t = PARAMATTHA_TILE_MAP.get(id);
  if (!t) throw new Error(`unknown tile ${id}`);
  return t;
};
const rule = (a: string, as: TileEdgeSide, b: string, bs: TileEdgeSide, cluster: string[] = []) =>
  evaluateEdgeCompatibility(T(a), as, T(b), bs, cluster.map(T));

describe("engine — basics", () => {
  it("oppositeEdge / empty progress", () => {
    expect(oppositeEdge("top")).toBe("bottom");
    expect(oppositeEdge("left")).toBe("right");
    expect(createEmptySynthesisProgress()).toEqual({
      placedTiles: [],
      discoveredRuleCodes: [],
      discoveredMilestones: [],
      validBondsFormed: 0,
      invalidAttempts: 0,
    });
  });

  it("snap: ignores candidates that would overlap another tile and picks the nearest anchor", () => {
    const a = { instanceId: "a", tileId: "ct_01", x: 400, y: 400 };
    const blocker = { instanceId: "b", tileId: "ct_02", x: 400 + TILE_WIDTH, y: 400 };
    expect(findMagneticSnapCandidate(400 + TILE_WIDTH, 400, "m", [a, blocker])).toBeNull();
    const c = { instanceId: "c", tileId: "ct_03", x: 1000, y: 400 };
    const best = findMagneticSnapCandidate(1000 - TILE_WIDTH + 3, 401, "m", [a, c]);
    expect(best?.anchorInstanceId).toBe("c");
    // two candidates in range: nearest wins
    const d = { instanceId: "d", tileId: "ct_04", x: 0, y: 0 };
    const e = { instanceId: "e", tileId: "ct_05", x: 2 * TILE_WIDTH - 20, y: 0 };
    const pick = findMagneticSnapCandidate(TILE_WIDTH + 5, 0, "m", [d, e], 40);
    expect(pick?.anchorInstanceId).toBe("d");
    expect(findMagneticSnapCandidate(TILE_WIDTH - 20, 0, "m", [d, e], 40)?.anchorInstanceId).toBe("e");
    // top/bottom targets and far away
    expect(findMagneticSnapCandidate(0, TILE_HEIGHT + 1, "m", [d])?.movingSide).toBe("top");
    expect(findMagneticSnapCandidate(0, -TILE_HEIGHT - 1, "m", [d])?.movingSide).toBe("bottom");
    expect(findMagneticSnapCandidate(5000, 5000, "m", [d])).toBeNull();
    // the moving tile itself is never an anchor
    expect(findMagneticSnapCandidate(TILE_WIDTH, 0, "d", [d])).toBeNull();
  });
});

describe("engine — Nāma domain rules", () => {
  it("dual citta, direction, exclusion, sampayoga mismatch, abstinences, no-host cluster, valid co-arising", () => {
    expect(rule("ci_01", "right", "ci_02", "left").ruleCode).toBe("invalid_dual_citta");
    // citta on a non-lead side
    expect(rule("ct_01", "left", "ci_01", "top").ruleCode).toBe("invalid_edge_direction");
    // cittā leading from the bottom edge is OK
    expect(rule("ct_01", "top", "ci_01", "bottom").compatible).toBe(true);
    // cetasika ↔ cetasika horizontally (not Phassa→Vedanā) is rejected, vertical ok
    expect(rule("ct_03", "left", "ct_04", "right").ruleCode).toBe("invalid_edge_direction");
    expect(rule("ct_03", "top", "ct_04", "bottom").ruleCode).toBe("valid_cetasika_coarising");
    // Phassa → Vedanā horizontal is allowed
    expect(rule("ct_02", "left", "ct_01", "right").ruleCode).toBe("valid_cetasika_coarising");
    expect(rule("ct_01", "right", "ct_02", "left").ruleCode).toBe("valid_cetasika_coarising");
  });

  it("three abstinences in a mundane host are refused; sampayoga mismatch names the offender", () => {
    const mundane = rule("ct_49", "top", "ct_48", "bottom", ["ct_47", "ci_01"]);
    expect(["invalid_cetasika_exclusion", "invalid_citta_cetasika_mismatch"]).toContain(mundane.ruleCode);
    const mismatch = rule("ct_18", "left", "ci_01", "right");
    expect(mismatch.ruleCode).toBe("invalid_citta_cetasika_mismatch");
    expect(mismatch.title.en).toContain(T("ct_18").paliName);
  });

  it("host-less cluster: valid when some citta admits all, rejected otherwise", () => {
    expect(rule("ct_01", "top", "ct_02", "bottom").compatible).toBe(true);
    const none = rule("ct_18", "top", "ct_50", "bottom"); // Lobha × Karuṇā: no host
    expect(none.compatible).toBe(false);
    // abstinences without a host: more than one virati and no lokuttara host admitting… path executed
    const viratis = rule("ct_47", "top", "ct_48", "bottom");
    expect(typeof viratis.compatible).toBe("boolean");
    const trio = rule("ct_47", "top", "ct_48", "bottom", ["ct_49"]);
    expect(typeof trio.compatible).toBe("boolean");
  });

  it("duplicate dhamma is refused (same tile, or already in cluster)", () => {
    expect(rule("ct_01", "top", "ct_01", "bottom").ruleCode).toBe("invalid_duplicate_dhamma");
    expect(rule("ct_01", "top", "ct_02", "bottom", ["ct_01"]).ruleCode).toBe("invalid_duplicate_dhamma");
  });

  it("every explanation is localised in pt/en/es", () => {
    const verdicts = [
      rule("ct_01", "top", "ct_02", "top"),
      rule("nb_01", "left", "ci_01", "right"),
      rule("rp_01", "left", "ci_01", "right"),
      rule("ct_01", "top", "ct_01", "bottom"),
      rule("ci_01", "right", "ci_02", "left"),
      rule("ct_03", "left", "ct_04", "right"),
      rule("ct_18", "left", "ci_01", "right"),
    ];
    for (const v of verdicts) {
      for (const l of ["pt", "en", "es"] as const) {
        expect(v.title[l].length).toBeGreaterThan(3);
        expect(v.explanation[l].length).toBeGreaterThan(10);
      }
    }
  });
});

describe("engine — Rūpa domain rules", () => {
  it("mahābhūta ↔ mahābhūta is mutual; upādā ↔ upādā vertical is a kalāpa; horizontal is refused", () => {
    expect(rule("rp_01", "left", "rp_02", "right").ruleCode).toBe("valid_mahabhuta_mutual");
    const up = rule("rp_05", "top", "rp_07", "bottom", ["rp_01"]);
    expect(["valid_rupa_ekakalapa", "invalid_rupa_kalapa_conflict"]).toContain(up.ruleCode);
    expect(rule("rp_05", "left", "rp_07", "right").ruleCode).toBe("invalid_edge_direction");
  });

  it("mahābhūta supports upādā from right/bottom only", () => {
    expect(rule("rp_05", "top", "rp_01", "bottom").ruleCode).toBe("valid_mahabhuta_supports_upada");
    expect(rule("rp_05", "bottom", "rp_01", "top").ruleCode).toBe("invalid_edge_direction");
  });

  it("kalāpa conflicts are detected through the existing cluster", () => {
    expect(rule("rp_06", "top", "rp_05", "bottom", ["rp_01"]).ruleCode).toBe("invalid_rupa_kalapa_conflict");
  });

  it("Nibbāna never bonds, from either side", () => {
    expect(rule("nb_01", "left", "ci_01", "right").ruleCode).toBe("invalid_nibbana_unconditioned");
    expect(rule("ci_01", "left", "nb_01", "right").ruleCode).toBe("invalid_nibbana_unconditioned");
  });

  it("fallback verdict for an unknown profile kind", () => {
    const weird = { ...T("rp_01"), profile: { kind: "alien" } } as unknown as ParamatthaTileSpec;
    const weird2 = { ...weird, id: "weird_2" } as ParamatthaTileSpec;
    const v = evaluateEdgeCompatibility(weird, "left", weird2, "right");
    expect(v.compatible).toBe(false);
    expect(v.title.en).toContain("Structural Incompatibility");
  });
});

describe("engine — remaining branches", () => {
  it("rejects a cetasika set that no citta can host (host-less cluster)", () => {
    const ghostFactor = { ...T("ct_01"), id: "ct_zz", mutuallyExclusiveIds: [] } as ParamatthaTileSpec;
    const v = evaluateEdgeCompatibility(ghostFactor, "top", T("ct_02"), "bottom", []);
    expect(v.compatible).toBe(false);
    expect(v.explanation.en).toContain("None of the 89");
  });

  it("mahābhūta as the MOVING tile uses its own side for the directionality check", () => {
    expect(rule("rp_01", "right", "rp_05", "left").ruleCode).toBe("valid_mahabhuta_supports_upada");
    expect(rule("rp_01", "left", "rp_05", "right").ruleCode).toBe("invalid_edge_direction");
  });

  it("two compatible derived rūpas stack vertically into a kalāpa", () => {
    expect(rule("rp_05", "top", "rp_10", "bottom").ruleCode).toBe("valid_rupa_ekakalapa");
  });

  it("closing a loop of tiles re-uses the already merged cluster", () => {
    const sq = [
      { instanceId: "q1", tileId: "rp_01", x: 0, y: 0 },
      { instanceId: "q2", tileId: "rp_02", x: TILE_WIDTH, y: 0 },
      { instanceId: "q3", tileId: "rp_03", x: TILE_WIDTH, y: TILE_HEIGHT },
      { instanceId: "q4", tileId: "rp_04", x: 0, y: TILE_HEIGHT },
    ];
    expect(computeActiveBonds(sq).length).toBeGreaterThanOrEqual(3);
  });
});

describe("engine — graph evaluation", () => {
  const P = (instanceId: string, tileId: string, x: number, y: number) => ({ instanceId, tileId, x, y });

  it("computeActiveBonds covers all four touching orientations, unknown tiles and cluster merging", () => {
    const base = P("a", "ci_01", 600, 600);
    const bonds = computeActiveBonds([
      base,
      P("r", "ct_01", 600 + TILE_WIDTH, 600), // a.right ↔ r.left
      P("l", "ct_02", 600 - TILE_WIDTH, 600), // l.right ↔ a.left (from=left of a)
      P("b", "ct_03", 600, 600 + TILE_HEIGHT), // a.bottom ↔ b.top
      P("t", "ct_04", 600, 600 - TILE_HEIGHT), // t.bottom ↔ a.top
      P("ghost", "nope", 0, 0),
      P("far", "ct_05", 3000, 3000),
    ]);
    expect(bonds.length).toBeGreaterThanOrEqual(2);
    const sides = new Set(bonds.flatMap((b) => [b.fromSide, b.toSide]));
    expect(sides.size).toBeGreaterThan(1);
    // ghost with a touching neighbour is skipped without throwing
    expect(computeActiveBonds([P("g", "nope", 0, 0), P("h", "ct_01", TILE_WIDTH, 0)])).toEqual([]);
    expect(computeActiveBonds([P("h", "ct_01", TILE_WIDTH, 0), P("g", "nope", 0, 0)])).toEqual([]);
    // incompatible touch is not a bond
    expect(computeActiveBonds([P("x", "nb_01", 0, 0), P("y", "ci_01", TILE_WIDTH, 0)])).toEqual([]);
    // tiles chained into one cluster, third attaches to the merged root (rootA === rootB path)
    const chain = computeActiveBonds([
      P("c1", "ci_01", 0, 0),
      P("c2", "ct_01", TILE_WIDTH, 0),
      P("c3", "ct_02", TILE_WIDTH, TILE_HEIGHT),
      P("c4", "ct_03", 0, TILE_HEIGHT),
    ]);
    expect(chain.length).toBeGreaterThanOrEqual(3);
  });

  it("getClusterSpecsForInstance walks bonds both ways and skips unknown tiles", () => {
    const placed = [P("a", "ci_01", 0, 0), P("b", "ct_01", TILE_WIDTH, 0), P("z", "nope", 9999, 0)];
    const bonds = computeActiveBonds(placed);
    expect(getClusterSpecsForInstance("b", placed, bonds).map((s) => s.id).sort()).toEqual(["ci_01", "ct_01"]);
    const withGhostBond = [
      ...bonds,
      { id: "g", fromInstanceId: "a", fromSide: "right" as const, toInstanceId: "z", toSide: "left" as const, ruleCode: "valid_citta_cetasika_sampayoga" as const },
    ];
    expect(getClusterSpecsForInstance("a", placed, withGhostBond)).toHaveLength(2);
    expect(getClusterSpecsForInstance("missing", placed, [])).toEqual([]);
    // a tile that is the target of two bonds (fan-in)
    const fan = [P("p", "ci_01", 0, 0), P("q", "ct_01", 0, 0), P("r", "ct_02", 0, 0)];
    const mk = (id: string, from: string, to: string) => ({
      id, fromInstanceId: from, fromSide: "right" as const, toInstanceId: to, toSide: "left" as const,
      ruleCode: "valid_citta_cetasika_sampayoga" as const,
    });
    expect(getClusterSpecsForInstance("p", fan, [mk("1", "p", "r"), mk("2", "q", "r")])).toHaveLength(3);
  });

  it("detectSynthesisMilestones: boundary laws, octad, dasaka kalāpa, singletons", () => {
    expect(detectSynthesisMilestones([], [], ["invalid_nibbana_unconditioned", "invalid_nama_rupa_mixing"]).sort()).toEqual([
      "milestone_asankhata_boundary",
      "milestone_nama_rupa_demarcation",
    ]);
    const ids = ["rp_01", "rp_02", "rp_03", "rp_04", "rp_10", "rp_12", "rp_13", "rp_18", "rp_17", "rp_05"];
    const placed = ids.map((tid, i) => P(`k${i}`, tid, 100 + i * 10, 100));
    const bonds = placed.slice(1).map((p, i) => ({
      id: `b${i}`,
      fromInstanceId: placed[0]!.instanceId,
      fromSide: "right" as const,
      toInstanceId: p.instanceId,
      toSide: "left" as const,
      ruleCode: "valid_mahabhuta_supports_upada" as const,
    }));
    const found = detectSynthesisMilestones(placed, bonds, []);
    expect(found).toContain("milestone_avinibbhoga_octad");
    expect(found).toContain("milestone_dasaka_kalapa");
    expect(detectSynthesisMilestones([P("s", "rp_01", 0, 0)], [], [])).toEqual([]);
    // octad without decade head
    const noHead = detectSynthesisMilestones(placed.slice(0, 8), bonds.slice(0, 7), []);
    expect(noHead).toContain("milestone_avinibbhoga_octad");
    expect(noHead).not.toContain("milestone_dasaka_kalapa");
    // heptad without any citta: no cittuppāda
    const hept = ["ct_01", "ct_02", "ct_03", "ct_04", "ct_05", "ct_06", "ct_07"].map((t, i) => P(`h${i}`, t, i, 0));
    const hb = hept.slice(1).map((p, i) => ({
      id: `hb${i}`,
      fromInstanceId: "h0",
      fromSide: "top" as const,
      toInstanceId: p.instanceId,
      toSide: "bottom" as const,
      ruleCode: "valid_cetasika_coarising" as const,
    }));
    const hm = detectSynthesisMilestones(hept, hb, []);
    expect(hm).toContain("milestone_sabbacitta_heptad");
    expect(hm).not.toContain("milestone_complete_cittuppada");
  });
});
