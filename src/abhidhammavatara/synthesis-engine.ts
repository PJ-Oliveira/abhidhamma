import { CITTA_TILES_89, L, PARAMATTHA_TILE_MAP } from "./synthesis-catalog.js";
import type {
  ActiveEdgeBond,
  AvataraSynthesisProgress,
  CompatibilityRuleCode,
  DiscoveryMilestoneId,
  EdgeCompatibilityVerdict,
  ParamatthaTileSpec,
  PlacedCanvasTile,
  TileEdgeSide,
} from "./synthesis-types.js";

export const TILE_WIDTH = 220;
export const TILE_HEIGHT = 160;
export const SNAP_THRESHOLD_PX = 34;
export const BOARD_WIDTH = 2400;
export const BOARD_HEIGHT = 1800;
export const SPAWN_GAP_PX = 48;

/** Keeps a block fully inside the board so it can never be lost off-canvas. */
export function clampToBoard(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(Math.max(Math.round(x), 0), BOARD_WIDTH - TILE_WIDTH),
    y: Math.min(Math.max(Math.round(y), 0), BOARD_HEIGHT - TILE_HEIGHT),
  };
}

function rectsIntersect(ax: number, ay: number, b: PlacedCanvasTile): boolean {
  return ax < b.x + TILE_WIDTH && ax + TILE_WIDTH > b.x && ay < b.y + TILE_HEIGHT && ay + TILE_HEIGHT > b.y;
}

/**
 * First free grid slot (3 columns) starting at the visible origin of the board.
 * Never overlaps an existing block and never lands in a snap radius of one.
 */
export function findFreeSpawnSlot(
  placed: readonly PlacedCanvasTile[],
  originX: number,
  originY: number,
  columns: number = 3
): { x: number; y: number } {
  const guard = SNAP_THRESHOLD_PX + 1;
  for (let i = 0; i < 200; i++) {
    const cand = clampToBoard(
      originX + (i % columns) * (TILE_WIDTH + SPAWN_GAP_PX),
      originY + Math.floor(i / columns) * (TILE_HEIGHT + SPAWN_GAP_PX)
    );
    const blocked = placed.some((t) => rectsIntersect(cand.x - guard, cand.y - guard, t) || rectsIntersect(cand.x + guard, cand.y + guard, t));
    if (!blocked) return cand;
  }
  return clampToBoard(originX, originY);
}

const OPPOSITE_SIDE: Readonly<Record<TileEdgeSide, TileEdgeSide>> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

export function oppositeEdge(side: TileEdgeSide): TileEdgeSide {
  return OPPOSITE_SIDE[side];
}

export function createEmptySynthesisProgress(): AvataraSynthesisProgress {
  return {
    placedTiles: [],
    discoveredRuleCodes: [],
    discoveredMilestones: [],
    validBondsFormed: 0,
    invalidAttempts: 0,
  };
}

// ── Magnetic Snapping Geometry ──────────────────────────────────────────────

export interface MagneticSnapCandidate {
  readonly x: number;
  readonly y: number;
  readonly movingSide: TileEdgeSide;
  readonly anchorInstanceId: string;
  readonly anchorSide: TileEdgeSide;
  readonly distance: number;
}

function overlapsExisting(
  x: number,
  y: number,
  others: readonly PlacedCanvasTile[]
): boolean {
  for (const t of others) {
    if (Math.abs(t.x - x) < TILE_WIDTH * 0.65 && Math.abs(t.y - y) < TILE_HEIGHT * 0.65) {
      return true;
    }
  }
  return false;
}

export function findMagneticSnapCandidate(
  rawX: number,
  rawY: number,
  movingInstanceId: string,
  placedTiles: readonly PlacedCanvasTile[],
  threshold: number = SNAP_THRESHOLD_PX
): MagneticSnapCandidate | null {
  const others = placedTiles.filter((t) => t.instanceId !== movingInstanceId);
  let best: MagneticSnapCandidate | null = null;

  for (const anchor of others) {
    const targets: readonly {
      x: number;
      y: number;
      movingSide: TileEdgeSide;
      anchorSide: TileEdgeSide;
    }[] = [
      { x: anchor.x + TILE_WIDTH, y: anchor.y, movingSide: "left", anchorSide: "right" },
      { x: anchor.x - TILE_WIDTH, y: anchor.y, movingSide: "right", anchorSide: "left" },
      { x: anchor.x, y: anchor.y + TILE_HEIGHT, movingSide: "top", anchorSide: "bottom" },
      { x: anchor.x, y: anchor.y - TILE_HEIGHT, movingSide: "bottom", anchorSide: "top" },
    ];

    for (const cand of targets) {
      const dist = Math.hypot(rawX - cand.x, rawY - cand.y);
      if (dist <= threshold && !overlapsExisting(cand.x, cand.y, others)) {
        if (!best || dist < best.distance) {
          best = {
            x: cand.x,
            y: cand.y,
            movingSide: cand.movingSide,
            anchorInstanceId: anchor.instanceId,
            anchorSide: cand.anchorSide,
            distance: dist,
          };
        }
      }
    }
  }

  return best;
}

// ── Doctrinal Edge & Cluster Combinatorics Engine ───────────────────────────

function existsAnyHostCittaForCetasikas(cetasikaIds: readonly string[]): boolean {
  const viratisInSet = cetasikaIds.filter(
    (id) => id === "ct_47" || id === "ct_48" || id === "ct_49"
  );
  return CITTA_TILES_89.some((cittaTile) => {
    /* v8 ignore next -- type-narrowing guard: CITTA_TILES_89 holds only citta profiles */
    if (cittaTile.profile.kind !== "citta") return false;
    const allowed = new Set(cittaTile.profile.allowedCetasikaIds);
    for (const cid of cetasikaIds) {
      if (!allowed.has(cid)) return false;
    }
    // In mundane sense-sphere mahākusala, multiple viratis do not arise in one single moment
    if (viratisInSet.length > 1 && cittaTile.profile.bhumi !== "lokuttara") {
      return false;
    }
    return true;
  });
}

/**
 * Evaluates whether `movingTile` (`movingSide`) can ontologically bond with
 * `anchorTile` (`anchorSide`), considering both touching edge semantics and
 * the combined cluster of already-bonded realities on the canvas.
 */
export function evaluateEdgeCompatibility(
  movingTile: ParamatthaTileSpec,
  movingSide: TileEdgeSide,
  anchorTile: ParamatthaTileSpec,
  anchorSide: TileEdgeSide,
  clusterTiles: readonly ParamatthaTileSpec[] = []
): EdgeCompatibilityVerdict {
  if (oppositeEdge(movingSide) !== anchorSide) {
    return {
      compatible: false,
      ruleCode: "invalid_edge_direction",
      title: L("Bordas Não-Opostas", "Non-Opposite Borders", "Bordes No Opuestos"),
      explanation: L(
        "Apenas bordas geometricamente opostas (topo ↔ base ou esquerda ↔ direita) podem estabelecer contato.",
        "Only geometrically opposite borders (top ↔ bottom or left ↔ right) can form contact.",
        "Solo bordes geométricamente opuestos (arriba ↔ abajo o izquierda ↔ derecha) pueden acoplarse."
      ),
    };
  }

  // 1. Law of the Unconditioned (Asaṅkhata-niyama, Ch. 11)
  if (movingTile.profile.kind === "nibbana" || anchorTile.profile.kind === "nibbana") {
    return {
      compatible: false,
      ruleCode: "invalid_nibbana_unconditioned",
      title: L(
        "Impossibilidade Estrutural — Nibbāna é Asaṅkhata",
        "Structural Impossibility — Nibbāna Is Unconditioned",
        "Imposibilidad Estructural — Nibbāna es Incondicionado"
      ),
      explanation: L(
        "Segundo o Cap. 11 (Nibbānaniddeso), Nibbāna possui apadaṭṭhāna (sem causa próxima produtora) e santi-lakkhaṇa: é ontologicamente discreto e jamais ingressa em concomitância (sampayoga) nem em feixe material (kalāpa).",
        "Per Ch. 11 (Nibbānaniddeso), Nibbāna has apadaṭṭhāna (no producing proximate cause) and santi-lakkhaṇa: it is ontologically discrete and never enters conditioned concomitance (sampayoga) or material clusters (kalāpa).",
        "Según el Cap. 11 (Nibbānaniddeso), Nibbāna carece de causa próxima productora (apadaṭṭhāna): es ontológicamente discreto y jamás entra en concomitancia ni en kalāpa."
      ),
    };
  }

  // 2. Law of Nāma–Rūpa Demarcation (Asaṃsaṭṭha-bheda, Ch. 1, 10, 18)
  const isMovingNama = movingTile.profile.kind === "citta" || movingTile.profile.kind === "cetasika";
  const isAnchorNama = anchorTile.profile.kind === "citta" || anchorTile.profile.kind === "cetasika";
  if (isMovingNama !== isAnchorNama) {
    return {
      compatible: false,
      ruleCode: "invalid_nama_rupa_mixing",
      title: L(
        "Demarcação Ontológica Nāma–Rūpa",
        "Ontological Nāma–Rūpa Demarcation",
        "Demarcación Ontológica Nāma–Rūpa"
      ),
      explanation: L(
        "Realidades mentais (nāma, que se inclinam cognitivamente ao objeto) e realidades materiais (rūpa, destituídas de cognição) não formam concomitância (sampayoga) nem grupamento material (kalāpa) homogêneo.",
        "Mental realities (nāma, cognizing an object) and material realities (rūpa, non-cognizing) belong to distinct ontological orders and cannot fuse in sampayoga or a single kalāpa.",
        "Las realidades mentales (nāma) y las materiales (rūpa) pertenecen a órdenes ontológicos distintos y no se fusionan en sampayoga ni en kalāpa."
      ),
    };
  }

  // Build deduplicated prospective cluster of reality specs
  const allInCluster = [movingTile, anchorTile, ...clusterTiles];

  // 3. No duplicate instance of the exact same dhamma within one single moment/cluster
  const seenIds = new Set<string>();
  if (movingTile.id === anchorTile.id || clusterTiles.some((t) => t.id === movingTile.id)) {
    return {
      compatible: false,
      ruleCode: "invalid_duplicate_dhamma",
      title: L(
        "Não-Duplicação da Mesma Natureza Própria",
        "Non-Duplication of Intrinsic Nature",
        "No Duplicación de la Misma Naturaleza Propia"
      ),
      explanation: L(
        `A realidade última ${movingTile.paliName} já integra este agrupamento; duas instâncias idênticas não co-emergem num mesmo instante cognitivo ou kalāpa.`,
        `The ultimate reality ${movingTile.paliName} is already present in this synthesis; duplicate instances do not co-arise in one single moment or kalāpa.`,
        `La realidad última ${movingTile.paliName} ya integra esta síntesis; dos instancias idénticas no co-emergen en un mismo instante o kalāpa.`
      ),
    };
  }
  for (const item of allInCluster) seenIds.add(item.id);

  // ── NĀMA DOMAIN (Citta & Cetasika) ─────────────────────────────────────────
  if (isMovingNama && isAnchorNama) {
    const cittasInCluster = allInCluster.filter((t) => t.profile.kind === "citta");

    // 4. Law of Single Consciousness (Ekacitta-niyama)
    if (cittasInCluster.length > 1) {
      return {
        compatible: false,
        ruleCode: "invalid_dual_citta",
        title: L(
          "Unicidade da Consciência (Ekacitta-niyama)",
          "Unicity of Consciousness (Ekacitta-niyama)",
          "Unicidad de la Conciencia (Ekacitta-niyama)"
        ),
        explanation: L(
          "Dois cittas jamais surgem simultaneamente no mesmo instante cognitivo; apenas um citta preside os cetasikas concomitantes.",
          "Two consciousnesses (cittas) never co-arise in the same cognitive moment; solely one citta presides over concomitant mental factors.",
          "Dos conciencias (cittas) jamás co-emergen en el mismo instante cognitivo; solo un citta preside los factores concomitantes."
        ),
      };
    }

    // 5. Edge Directionality for Citta <-> Cetasika & Cetasika <-> Cetasika
    const pairHasCitta = movingTile.profile.kind === "citta" || anchorTile.profile.kind === "citta";
    if (pairHasCitta) {
      const cittaSide = movingTile.profile.kind === "citta" ? movingSide : anchorSide;
      // Citta must lead via its Right edge (Rasa = pubbaṅgama) -> Cetasika Left (Padaṭṭhāna),
      // OR preside from above via its Bottom edge (Paccupaṭṭhāna) -> Cetasika Top (Lakkhaṇa).
      if (cittaSide !== "right" && cittaSide !== "bottom") {
        return {
          compatible: false,
          ruleCode: "invalid_edge_direction",
          title: L(
            "Assimetria Direcional das Bordas (Citta Precursor)",
            "Directional Border Asymmetry (Forerunner Citta)",
            "Asimetría Direccional de Bordes (Citta Precursor)"
          ),
          explanation: L(
            "A consciência é precursora soberana: encaixe a borda direita (rasa) ou inferior (paccupaṭṭhāna) do Citta na borda esquerda (padaṭṭhāna) ou superior (lakkhaṇa) do Cetasika.",
            "Consciousness is the sovereign forerunner: connect Citta's right (rasa) or bottom (paccupaṭṭhāna) border to the Cetasika's left (padaṭṭhāna) or top (lakkhaṇa) border.",
            "La conciencia es precursora soberana: acopla el borde derecho (rasa) o inferior (paccupaṭṭhāna) del Citta al borde izquierdo (padaṭṭhāna) o superior (lakkhaṇa) del Cetasika."
          ),
        };
      }
    } else {
      // Cetasika <-> Cetasika: co-arising peers align vertically (top <-> bottom),
      // OR horizontally when Phassa (ct_01, right) feeds Vedanā (ct_02, left: Phassa-padaṭṭhānā)!
      const isHorizontal = movingSide === "left" || movingSide === "right";
      const rightTile = movingSide === "right" ? movingTile : anchorTile;
      const leftTile = movingSide === "left" ? movingTile : anchorTile;
      const isPhassaToVedana = rightTile.id === "ct_01" && leftTile.id === "ct_02";
      if (isHorizontal && !isPhassaToVedana) {
        return {
          compatible: false,
          ruleCode: "invalid_edge_direction",
          title: L(
            "Eixo de Co-Emergência entre Cetasikas",
            "Co-Arising Axis Between Cetasikas",
            "Eje de Co-Emergencia entre Cetasikas"
          ),
          explanation: L(
            "Os cetasikas concomitantes encadeiam-se no eixo vertical (borda inferior paccupaṭṭhāna ↔ borda superior lakkhaṇa), reservando o eixo horizontal à liderança do Citta (ou Phassa → Vedanā).",
            "Concomitant mental factors chain along the vertical axis (bottom paccupaṭṭhāna ↔ top lakkhaṇa), reserving the horizontal axis for Citta leadership (or Phassa → Vedanā).",
            "Los cetasikas concomitantes se encadenan verticalmente (borde inferior paccupaṭṭhāna ↔ borde superior lakkhaṇa), reservando el eje horizontal al Citta (o Phassa → Vedanā)."
          ),
        };
      }
    }

    // 6. Pairwise Cetasika Mutual Exclusions (Caps. 2 & 3)
    const cetasikasInCluster = allInCluster.filter((t) => t.profile.kind === "cetasika");
    for (let i = 0; i < cetasikasInCluster.length; i++) {
      const a = cetasikasInCluster[i]!;
      /* v8 ignore next -- type-narrowing guard: list pre-filtered to cetasikas */
      if (a.profile.kind !== "cetasika") continue;
      const exclA = new Set(a.profile.mutuallyExclusiveIds);
      for (let j = i + 1; j < cetasikasInCluster.length; j++) {
        const b = cetasikasInCluster[j]!;
        /* v8 ignore next -- type-narrowing guard */
        if (b.profile.kind !== "cetasika") continue;
        const exclB = new Set(b.profile.mutuallyExclusiveIds);
        if (exclA.has(b.id) || exclB.has(a.id)) {
          return {
            compatible: false,
            ruleCode: "invalid_cetasika_exclusion",
            title: L(
              `Exclusão Mútua (${a.paliName} × ${b.paliName})`,
              `Mutual Exclusion (${a.paliName} × ${b.paliName})`,
              `Exclusión Mutua (${a.paliName} × ${b.paliName})`
            ),
            explanation: L(
              `Segundo os Caps. 2–3 do Abhidhammāvatāra, ${a.paliName} e ${b.paliName} possuem naturezas ou objetos mutuamente excludentes e jamais co-emergem no mesmo instante mental.`,
              `Per Abhidhammāvatāra Ch. 2–3, ${a.paliName} and ${b.paliName} have mutually incompatible natures or objects and never co-arise in a single mind-moment.`,
              `Según los Caps. 2–3 del Abhidhammāvatāra, ${a.paliName} y ${b.paliName} son mutuamente excluyentes y nunca co-emergen en un mismo instante mental.`
            ),
          };
        }
      }
    }

    // 7. Exact Sampayoga Validation against Host Citta (or existence of a valid Host Citta)
    const hostCitta = cittasInCluster[0];
    const cetIds = cetasikasInCluster.map((c) => c.id);
    if (hostCitta && hostCitta.profile.kind === "citta") {
      const allowedSet = new Set(hostCitta.profile.allowedCetasikaIds);
      const offending = cetasikasInCluster.find((c) => !allowedSet.has(c.id));
      if (offending) {
        return {
          compatible: false,
          ruleCode: "invalid_citta_cetasika_mismatch",
          title: L(
            `Incompatibilidade de Sampayoga (${offending.paliName})`,
            `Sampayoga Incompatibility (${offending.paliName})`,
            `Incompatibilidad de Sampayoga (${offending.paliName})`
          ),
          explanation: L(
            `O fator ${offending.paliName} não se associa à consciência ${hostCitta.code} (${hostCitta.gloss.pt}) segundo a regra de distribuição do Cap. 3.`,
            `The factor ${offending.paliName} cannot associate with consciousness ${hostCitta.code} (${hostCitta.gloss.en}) under Ch. 3's distribution laws.`,
            `El factor ${offending.paliName} no se asocia con la conciencia ${hostCitta.code} (${hostCitta.gloss.es}) según las leyes del Cap. 3.`
          ),
        };
      }
      const viratiCount = cetIds.filter((id) => id === "ct_47" || id === "ct_48" || id === "ct_49").length;
      if (viratiCount > 1 && hostCitta.profile.bhumi !== "lokuttara") {
        return {
          compatible: false,
          ruleCode: "invalid_cetasika_exclusion",
          title: L(
            "Abstinências Mundanas Operam Separadamente",
            "Mundane Abstinences Arise Separately",
            "Las Abstinencias Mundanas Operan por Separado"
          ),
          explanation: L(
            "Em consciências mundanas (Mahākusala), Sammāvācā, Sammākammanta e Sammā-ājīva surgem uma por vez conforme a ocasião; somente nas consciências Lokuttara as três co-emergem unidas.",
            "In mundane Mahākusala cittas, the three abstinences arise one at a time by occasion; only in Supramundane (Lokuttara) cittas do all three co-arise simultaneously.",
            "En Mahākusala mundanas las tres abstinencias surgen por separado; solo en conciencias Lokuttara co-emergen las tres juntas."
          ),
        };
      }
    } else if (!existsAnyHostCittaForCetasikas(cetIds)) {
      return {
        compatible: false,
        ruleCode: "invalid_cetasika_exclusion",
        title: L(
          "Constelação Sem Consciência Hospedeira Possível",
          "Constellation Lacks Any Valid Host Citta",
          "Constelación Sin Conciencia Anfitriona Posible"
        ),
        explanation: L(
          "Nenhum dos 89 cittas sistematizados no Abhidhammāvatāra admite simultaneamente todos esses cetasikas no mesmo instante.",
          "None of the 89 consciousnesses in the Abhidhammāvatāra admits this combined set of mental factors in one single mind-moment.",
          "Ninguno de los 89 cittas del Abhidhammāvatāra admite simultáneamente este conjunto de cetasikas."
        ),
      };
    }

    if (pairHasCitta) {
      return {
        compatible: true,
        ruleCode: "valid_citta_cetasika_sampayoga",
        title: L(
          `Concomitância Válida (Sampayoga · ${movingTile.code} ↔ ${anchorTile.code})`,
          `Valid Concomitance (Sampayoga · ${movingTile.code} ↔ ${anchorTile.code})`,
          `Concomitancia Válida (Sampayoga · ${movingTile.code} ↔ ${anchorTile.code})`
        ),
        explanation: L(
          "Vínculo canônico estabelecido: consciência e fator mental compartilham surgimento, cessação, objeto e base idênticos (ekuppāda, ekanirodha, ekālambana, ekavatthuka).",
          "Canonical bond formed: consciousness and mental factor share identical arising, cessation, object, and base (ekuppāda, ekanirodha, ekālambana, ekavatthuka).",
          "Vínculo canónico establecido: conciencia y factor mental comparten surgimiento, cesación, objeto y base."
        ),
      };
    }

    return {
      compatible: true,
      ruleCode: "valid_cetasika_coarising",
      title: L(
        `Co-Emergência Harmônica (${movingTile.paliName} + ${anchorTile.paliName})`,
        `Harmonious Co-Arising (${movingTile.paliName} + ${anchorTile.paliName})`,
        `Co-Emergencia Armónica (${movingTile.paliName} + ${anchorTile.paliName})`
      ),
      explanation: L(
        "Estes cetasikas harmonizam suas características e manifestações, podendo co-emergir em uma mesma unidade cognitiva.",
        "These mental factors harmonize their characteristics and manifestations, capable of co-arising within the same cognitive unit.",
        "Estos cetasikas armonizan sus características y manifestaciones en co-emergencia."
      ),
    };
  }

  // ── RŪPA DOMAIN (Mahābhūta & Upādā Rūpa, Ch. 10) ──────────────────────────
  const mProf = movingTile.profile;
  const aProf = anchorTile.profile;
  if (mProf.kind === "rupa" && aProf.kind === "rupa") {
    const bothMahabhuta = mProf.dependency === "mahabhuta" && aProf.dependency === "mahabhuta";
    const bothUpada = mProf.dependency === "upada" && aProf.dependency === "upada";

    // Edge directionality in Rūpa
    if (!bothMahabhuta && !bothUpada) {
      const bhutaSide = mProf.dependency === "mahabhuta" ? movingSide : anchorSide;
      if (bhutaSide !== "right" && bhutaSide !== "bottom") {
        return {
          compatible: false,
          ruleCode: "invalid_edge_direction",
          title: L(
            "Dependência Material Invertida (Mahābhūta → Upādā)",
            "Inverted Material Dependency (Mahābhūta → Upādā)",
            "Dependencia Material Invertida (Mahābhūta → Upādā)"
          ),
          explanation: L(
            "Os 4 grandes elementos são o suporte primário: encaixe a borda direita ou inferior do Mahābhūta na borda esquerda (padaṭṭhāna) ou superior da realidade material derivada (upādā-rūpa).",
            "The 4 great elements are primary supports: attach the Mahābhūta's right or bottom border to the derived rūpa's left (padaṭṭhāna) or top border.",
            "Los 4 grandes elementos son soporte primario: acopla el borde derecho o inferior del Mahābhūta al borde izquierdo o superior del upādā-rūpa."
          ),
        };
      }
    } else if (bothUpada && (movingSide === "left" || movingSide === "right")) {
      return {
        compatible: false,
        ruleCode: "invalid_edge_direction",
        title: L(
          "Matérias Derivadas Alinham-se em Co-Residência Vertical",
          "Derived Rūpas Align Vertically in Co-Residence",
          "Las Realidades Derivadas se Alinean Verticalmente"
        ),
        explanation: L(
          "Constituintes derivados (upādā-rūpas) não servem de mahābhūta uns aos outros no eixo horizontal: empilhe-os verticalmente (base ↔ topo) ou conecte sua borda esquerda a um Mahābhūta.",
          "Derived constituents (upādā-rūpas) do not act as great elements for one another horizontally: stack them vertically (bottom ↔ top) or bind their left border to a Mahābhūta.",
          "Los upādā-rūpas no actúan como grandes elementos entre sí horizontalmente: apílalos verticalmente o une su borde izquierdo a un Mahābhūta."
        ),
      };
    }

    // Kalāpa compatibility across all Rūpas in cluster
    const rupasInCluster = allInCluster.filter((t) => t.profile.kind === "rupa");
    for (let i = 0; i < rupasInCluster.length; i++) {
      const ra = rupasInCluster[i]!;
      /* v8 ignore next -- type-narrowing guard: list pre-filtered to rūpas */
      if (ra.profile.kind !== "rupa") continue;
      const incA = new Set(ra.profile.incompatibleRupaIds);
      for (let j = i + 1; j < rupasInCluster.length; j++) {
        const rb = rupasInCluster[j]!;
        /* v8 ignore next -- type-narrowing guard */
        if (rb.profile.kind !== "rupa") continue;
        const incB = new Set(rb.profile.incompatibleRupaIds);
        if (incA.has(rb.id) || incB.has(ra.id)) {
          return {
            compatible: false,
            ruleCode: "invalid_rupa_kalapa_conflict",
            title: L(
              `Conflito de Kalāpa (${ra.paliName} × ${rb.paliName})`,
              `Kalāpa Conflict (${ra.paliName} × ${rb.paliName})`,
              `Conflicto de Kalāpa (${ra.paliName} × ${rb.paliName})`
            ),
            explanation: L(
              `Segundo o Cap. 10 (Rūpavibhāganiddeso), ${ra.paliName} e ${rb.paliName} pertencem a décadas materiais ou sub-fases temporais distintas e nunca co-residem no mesmo kalāpa.`,
              `Per Ch. 10 (Rūpavibhāganiddeso), ${ra.paliName} and ${rb.paliName} belong to distinct material decades or temporal phases and never co-reside in one kalāpa.`,
              `Según el Cap. 10, ${ra.paliName} y ${rb.paliName} pertenecen a décadas materiales o fases distintas y nunca co-residen en un mismo kalāpa.`
            ),
          };
        }
      }
    }

    if (bothMahabhuta) {
      return {
        compatible: true,
        ruleCode: "valid_mahabhuta_mutual",
        title: L(
          `Reciprocidade Elemental (${movingTile.paliName} ↔ ${anchorTile.paliName})`,
          `Elemental Reciprocity (${movingTile.paliName} ↔ ${anchorTile.paliName})`,
          `Reciprocidad Elemental (${movingTile.paliName} ↔ ${anchorTile.paliName})`
        ),
        explanation: L(
          "Os quatro grandes elementos sustentam-se mutuamente (aññamañña-paccaya) como base inseparável de todo grupamento material.",
          "The four great elements mutually support one another (aññamañña-paccaya) as the inseparable foundation of every material cluster.",
          "Los cuatro grandes elementos se sostienen mutuamente (aññamañña-paccaya) en todo kalāpa."
        ),
      };
    }

    if (!bothUpada) {
      return {
        compatible: true,
        ruleCode: "valid_mahabhuta_supports_upada",
        title: L(
          `Sustentação Elemental (Mahābhūta → Upādā Rūpa)`,
          `Elemental Support (Mahābhūta → Upādā Rūpa)`,
          `Sostén Elemental (Mahābhūta → Upādā Rūpa)`
        ),
        explanation: L(
          "Vínculo material válido: o grande elemento provê suporte fundacional (nissaya/sahajāta) à realidade material derivada no mesmo kalāpa.",
          "Valid material bond: the great element furnishes foundational support (nissaya/sahajāta) to the derived reality within the kalāpa.",
          "Vínculo material válido: el gran elemento provee soporte fundacional a la realidad derivada en el kalāpa."
        ),
      };
    }

    return {
      compatible: true,
      ruleCode: "valid_rupa_ekakalapa",
      title: L(
        `Co-Residência em Kalāpa (${movingTile.paliName} + ${anchorTile.paliName})`,
        `Kalāpa Co-Residence (${movingTile.paliName} + ${anchorTile.paliName})`,
        `Co-Residencia en Kalāpa (${movingTile.paliName} + ${anchorTile.paliName})`
      ),
      explanation: L(
        "Constituintes derivados compatíveis que co-emergem e cessam juntos (ekuppāda-ekanirodha) sob o suporte dos quatro grandes elementos.",
        "Compatible derived constituents co-arising and ceasing together (ekuppāda-ekanirodha) upon the four great elements.",
        "Constituyentes derivados compatibles que co-emergen y cesan juntos sobre los cuatro grandes elementos."
      ),
    };
  }

  return {
    compatible: false,
    ruleCode: "invalid_edge_direction",
    title: L("Incompatibilidade Estrutural", "Structural Incompatibility", "Incompatibilidad Estructural"),
    explanation: L("Combinação não admitida pelas leis ontológicas.", "Combination not permitted by ontological laws.", "Combinación no admitida."),
  };
}

// ── Graph Re-evaluation of Active Canvas Bonds & Discovery Milestones ───────

function areEdgesTouching(
  a: PlacedCanvasTile,
  b: PlacedCanvasTile,
  epsilon: number = 3
): { fromSide: TileEdgeSide; toSide: TileEdgeSide } | null {
  if (Math.abs(a.y - b.y) <= epsilon) {
    if (Math.abs(a.x + TILE_WIDTH - b.x) <= epsilon) return { fromSide: "right", toSide: "left" };
    if (Math.abs(b.x + TILE_WIDTH - a.x) <= epsilon) return { fromSide: "left", toSide: "right" };
  }
  if (Math.abs(a.x - b.x) <= epsilon) {
    if (Math.abs(a.y + TILE_HEIGHT - b.y) <= epsilon) return { fromSide: "bottom", toSide: "top" };
    if (Math.abs(b.y + TILE_HEIGHT - a.y) <= epsilon) return { fromSide: "top", toSide: "bottom" };
  }
  return null;
}

export function computeActiveBonds(placedTiles: readonly PlacedCanvasTile[]): ActiveEdgeBond[] {
  const bonds: ActiveEdgeBond[] = [];
  const parent = new Map<string, string>();
  const clusterSpecs = new Map<string, ParamatthaTileSpec[]>();

  for (const pt of placedTiles) {
    parent.set(pt.instanceId, pt.instanceId);
    const spec = PARAMATTHA_TILE_MAP.get(pt.tileId);
    clusterSpecs.set(pt.instanceId, spec ? [spec] : []);
  }

  const findRoot = (id: string): string => {
    let cur = id;
    while (parent.get(cur) !== cur) {
      cur = parent.get(cur)!;
    }
    return cur;
  };

  for (let i = 0; i < placedTiles.length; i++) {
    const a = placedTiles[i]!;
    const specA = PARAMATTHA_TILE_MAP.get(a.tileId);
    if (!specA) continue;
    for (let j = i + 1; j < placedTiles.length; j++) {
      const b = placedTiles[j]!;
      const specB = PARAMATTHA_TILE_MAP.get(b.tileId);
      if (!specB) continue;

      const touch = areEdgesTouching(a, b);
      if (!touch) continue;

      const rootA = findRoot(a.instanceId);
      const rootB = findRoot(b.instanceId);
      const existingSpecs =
        rootA === rootB
          ? clusterSpecs.get(rootA)!.filter((s) => s.id !== specA.id && s.id !== specB.id)
          : [
              ...clusterSpecs.get(rootA)!.filter((s) => s.id !== specA.id),
              ...clusterSpecs.get(rootB)!.filter((s) => s.id !== specB.id),
            ];

      const verdict = evaluateEdgeCompatibility(
        specA,
        touch.fromSide,
        specB,
        touch.toSide,
        existingSpecs
      );

      if (verdict.compatible) {
        bonds.push({
          id: `${a.instanceId}:${touch.fromSide}->${b.instanceId}:${touch.toSide}`,
          fromInstanceId: a.instanceId,
          fromSide: touch.fromSide,
          toInstanceId: b.instanceId,
          toSide: touch.toSide,
          ruleCode: verdict.ruleCode,
        });
        if (rootA !== rootB) {
          parent.set(rootB, rootA);
          const merged = [...clusterSpecs.get(rootA)!, ...clusterSpecs.get(rootB)!];
          clusterSpecs.set(rootA, merged);
        }
      }
    }
  }

  return bonds;
}

export function getClusterSpecsForInstance(
  instanceId: string,
  placedTiles: readonly PlacedCanvasTile[],
  bonds: readonly ActiveEdgeBond[]
): ParamatthaTileSpec[] {
  const adj = new Map<string, Set<string>>();
  for (const b of bonds) {
    if (!adj.has(b.fromInstanceId)) adj.set(b.fromInstanceId, new Set());
    if (!adj.has(b.toInstanceId)) adj.set(b.toInstanceId, new Set());
    adj.get(b.fromInstanceId)!.add(b.toInstanceId);
    adj.get(b.toInstanceId)!.add(b.fromInstanceId);
  }

  const visited = new Set<string>([instanceId]);
  const queue = [instanceId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nxt of adj.get(cur) ?? []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }

  const byInstance = new Map(placedTiles.map((p) => [p.instanceId, p]));
  const out: ParamatthaTileSpec[] = [];
  for (const id of visited) {
    const p = byInstance.get(id);
    const spec = p ? PARAMATTHA_TILE_MAP.get(p.tileId) : undefined;
    if (spec) out.push(spec);
  }
  return out;
}

export function detectSynthesisMilestones(
  placedTiles: readonly PlacedCanvasTile[],
  bonds: readonly ActiveEdgeBond[],
  discoveredRuleCodes: readonly CompatibilityRuleCode[]
): DiscoveryMilestoneId[] {
  const found = new Set<DiscoveryMilestoneId>();

  if (discoveredRuleCodes.includes("invalid_nibbana_unconditioned")) {
    found.add("milestone_asankhata_boundary");
  }
  if (discoveredRuleCodes.includes("invalid_nama_rupa_mixing")) {
    found.add("milestone_nama_rupa_demarcation");
  }

  const universal7 = ["ct_01", "ct_02", "ct_03", "ct_04", "ct_05", "ct_06", "ct_07"];
  const avinibbhoga8 = ["rp_01", "rp_02", "rp_03", "rp_04", "rp_10", "rp_12", "rp_13", "rp_18"];
  const decadeHeads = ["rp_05", "rp_06", "rp_07", "rp_08", "rp_09", "rp_14", "rp_15", "rp_16"];

  for (const p of placedTiles) {
    const cluster = getClusterSpecsForInstance(p.instanceId, placedTiles, bonds);
    if (cluster.length <= 1) continue;
    const ids = new Set(cluster.map((c) => c.id));

    if (universal7.every((u) => ids.has(u))) {
      found.add("milestone_sabbacitta_heptad");
      if (cluster.some((c) => c.profile.kind === "citta")) {
        found.add("milestone_complete_cittuppada");
      }
    }
    if (avinibbhoga8.every((r) => ids.has(r))) {
      found.add("milestone_avinibbhoga_octad");
      if (ids.has("rp_17") && decadeHeads.some((h) => ids.has(h))) {
        found.add("milestone_dasaka_kalapa");
      }
    }
  }

  return [...found];
}
