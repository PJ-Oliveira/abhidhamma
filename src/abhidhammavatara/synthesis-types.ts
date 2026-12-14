import type { LocalizedText } from "./types.js";

/**
 * The four irreducible ultimate categories (catudhā paramatthā) opened by
 * Ācariya Buddhadatta in Abhidhammāvatāra Ch. 1, v. 8.
 */
export type ParamatthaCategoryId = "citta" | "cetasika" | "rupa" | "nibbana";

/**
 * The four inseparable edges (avinibbhoga) of every reality tile.
 * Opposite touching edges pair deterministically on the synthesis canvas:
 *   - Horizontal axis: `right` (rasa / active association) <-> `left` (padaṭṭhāna / receptive support)
 *   - Vertical axis:   `bottom` (paccupaṭṭhāna / co-arising) <-> `top` (lakkhaṇa / ontological plane)
 */
export type TileEdgeSide = "top" | "right" | "bottom" | "left";

export type AnalyticalCriterion = "lakkhana" | "rasa" | "paccupatthana" | "padatthana";

export type EdgeSemanticRole =
  | "citta_sovereign"
  | "cetasika_universal"
  | "cetasika_occasional"
  | "cetasika_akusala"
  | "cetasika_sobhana"
  | "rupa_mahabhuta"
  | "rupa_upada_nipphanna"
  | "rupa_upada_anipphanna"
  | "nibbana_asankhata";

export interface TileEdgeSpec {
  readonly side: TileEdgeSide;
  readonly criterion: AnalyticalCriterion;
  readonly role: EdgeSemanticRole;
  /** Concise Pāḷi formula displayed directly on the inseparable border band */
  readonly paliLabel: string;
  /** Localized constituent attribute text for inspection */
  readonly attribute: LocalizedText;
}

export type CittaJatiKey = "kusala" | "akusala" | "vipaka" | "kiriya";
export type CittaBhumiKey = "kamavacara" | "rupavacara" | "arupavacara" | "lokuttara";

export interface CittaCombinatorialProfile {
  readonly kind: "citta";
  readonly cittaIndex: number; // 1..89
  readonly jati: CittaJatiKey;
  readonly bhumi: CittaBhumiKey;
  /** Exact canonical set of cetasika IDs capable of sampayoga with this citta */
  readonly allowedCetasikaIds: readonly string[];
}

export interface CetasikaCombinatorialProfile {
  readonly kind: "cetasika";
  readonly subgroup:
    | "sabbacittasadharana"
    | "pakinnaka"
    | "akusala_universal"
    | "lobha_tika"
    | "dosa_catukka"
    | "thina_middha"
    | "vicikiccha"
    | "sobhanasadharana"
    | "virati"
    | "appamanna"
    | "pannindriya";
  /** IDs of cetasikas that can never co-arise in the exact same mind-moment */
  readonly mutuallyExclusiveIds: readonly string[];
}

export interface RupaCombinatorialProfile {
  readonly kind: "rupa";
  readonly dependency: "mahabhuta" | "upada";
  readonly concreteness: "nipphanna" | "anipphanna";
  readonly kalapaRole:
    | "avinibbhoga_core"
    | "pasada"
    | "sadda"
    | "bhava"
    | "hadaya"
    | "jivita"
    | "pariccheda"
    | "vinnatti"
    | "vikara"
    | "lakkhana_birth"
    | "lakkhana_decay";
  /** IDs of rūpa constituents structurally incompatible within a single kalāpa */
  readonly incompatibleRupaIds: readonly string[];
}

export interface NibbanaCombinatorialProfile {
  readonly kind: "nibbana";
}

export type DhammaCombinatorialProfile =
  | CittaCombinatorialProfile
  | CetasikaCombinatorialProfile
  | RupaCombinatorialProfile
  | NibbanaCombinatorialProfile;

export interface HierarchyPath {
  readonly category: ParamatthaCategoryId;
  readonly divisionId: string;
  readonly divisionLabel: LocalizedText;
  readonly subgroupId: string;
  readonly subgroupLabel: LocalizedText;
}

/**
 * Indivisible Ultimate Reality Tile (Paramattha-Dhamma Block).
 * The central core and its four border bands form one ontological unit.
 */
export interface ParamatthaTileSpec {
  readonly id: string;
  readonly code: string;
  readonly chapterRef: number;
  readonly paliName: string;
  readonly gloss: LocalizedText;
  readonly sabhavaLakkhana: LocalizedText;
  readonly hierarchy: HierarchyPath;
  readonly edges: Readonly<Record<TileEdgeSide, TileEdgeSpec>>;
  readonly profile: DhammaCombinatorialProfile;
}

// ── Canvas Placement, Edge Bonds & Validation Feedback ──────────────────────

export interface PlacedCanvasTile {
  readonly instanceId: string;
  readonly tileId: string;
  readonly x: number;
  readonly y: number;
}

export interface ActiveEdgeBond {
  readonly id: string;
  readonly fromInstanceId: string;
  readonly fromSide: TileEdgeSide;
  readonly toInstanceId: string;
  readonly toSide: TileEdgeSide;
  readonly ruleCode: string;
}

export type CompatibilityRuleCode =
  | "valid_citta_cetasika_sampayoga"
  | "valid_cetasika_coarising"
  | "valid_mahabhuta_mutual"
  | "valid_mahabhuta_supports_upada"
  | "valid_rupa_ekakalapa"
  | "invalid_nibbana_unconditioned"
  | "invalid_nama_rupa_mixing"
  | "invalid_dual_citta"
  | "invalid_duplicate_dhamma"
  | "invalid_edge_direction"
  | "invalid_citta_cetasika_mismatch"
  | "invalid_cetasika_exclusion"
  | "invalid_rupa_kalapa_conflict";

export interface EdgeCompatibilityVerdict {
  readonly compatible: boolean;
  readonly ruleCode: CompatibilityRuleCode;
  readonly title: LocalizedText;
  readonly explanation: LocalizedText;
}

export type DiscoveryMilestoneId =
  | "milestone_asankhata_boundary"
  | "milestone_nama_rupa_demarcation"
  | "milestone_sabbacitta_heptad"
  | "milestone_avinibbhoga_octad"
  | "milestone_dasaka_kalapa"
  | "milestone_complete_cittuppada";

export type ChallengeKindId = "concomitance" | "pair" | "classify";
export const CHALLENGE_KINDS: readonly ChallengeKindId[] = ["concomitance", "pair", "classify"];

export interface ChallengeKindStats {
  readonly answered: number;
  readonly correct: number;
  readonly score: number;
}

/** Persisted scoreboard of the Challenge mode (survives reloads, backups and merges). */
export interface ChallengeStats {
  readonly streak: number;
  readonly bestStreak: number;
  readonly kinds: Readonly<Record<ChallengeKindId, ChallengeKindStats>>;
}

export interface AvataraSynthesisProgress {
  readonly placedTiles: readonly PlacedCanvasTile[];
  readonly discoveredRuleCodes: readonly CompatibilityRuleCode[];
  readonly discoveredMilestones: readonly DiscoveryMilestoneId[];
  readonly validBondsFormed: number;
  readonly invalidAttempts: number;
  readonly challenge?: ChallengeStats;
}
