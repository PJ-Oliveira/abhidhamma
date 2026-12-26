import {
  CATEGORY_LABELS,
  filterCatalogTiles,
  getCascadeFilterOptions,
  L,
  PARAMATTHA_TILE_MAP,
  PARAMATTHA_TILES_170,
  type CascadeFilterState,
} from "./synthesis-catalog.js";
import {
  computeActiveBonds,
  detectSynthesisMilestones,
  evaluateEdgeCompatibility,
  clampToBoard,
  findFreeSpawnSlot,
  findMagneticSnapCandidate,
  getClusterSpecsForInstance,
  TILE_HEIGHT,
  TILE_WIDTH,
} from "./synthesis-engine.js";
import type {
  ActiveEdgeBond,
  AvataraSynthesisProgress,
  CompatibilityRuleCode,
  DiscoveryMilestoneId,
  EdgeCompatibilityVerdict,
  ParamatthaCategoryId,
  ParamatthaTileSpec,
  PlacedCanvasTile,
  TileEdgeSide,
} from "./synthesis-types.js";
import { AvataraSynthesisChallengeView } from "./synthesis-challenge-view.js";
import { createEmptyChallengeStats } from "./synthesis-challenge.js";
import type { AvataraLang, LocalizedText } from "./types.js";

export interface SynthesisViewCallbacks {
  readonly onUpdateSynthesis: (next: AvataraSynthesisProgress) => void;
}

interface SynthesisUiCopy {
  readonly title: string;
  readonly subtitle: string;
  readonly canvasBoardLabel: string;
  readonly zoomOut: string;
  readonly zoomIn: string;
  readonly resetView: string;
  readonly clearBoard: string;
  readonly statPlaced: string;
  readonly statBonds: string;
  readonly statLaws: string;
  readonly statMilestones: string;
  readonly hintEmptyCanvas: string;
  readonly feedbackIdleTitle: string;
  readonly feedbackIdleBody: string;
  readonly inspectorTitle: string;
  readonly edgeTop: string;
  readonly edgeRight: string;
  readonly edgeBottom: string;
  readonly edgeLeft: string;
  readonly invTitle: string;
  readonly invShowing: (shown: number, total: number) => string;
  readonly searchPlaceholder: string;
  readonly level1All: string;
  readonly level2All: string;
  readonly level3All: string;
  readonly level1Label: string;
  readonly level2Label: string;
  readonly level3Label: string;
  readonly addToBoardBtn: string;
  readonly removeTileAria: string;
  readonly milestoneBanner: string;
  readonly edgePanelTitle: string;
  readonly edgePanelHide: string;
  readonly edgePanelShow: string;
  readonly kbdHint: string;
  readonly modeCanvas: string;
  readonly modeChallenge: string;
  readonly modesLabel: string;
  readonly tileAria: (code: string, pali: string, gloss: string) => string;
}

const COPY: Readonly<Record<AvataraLang, SynthesisUiCopy>> = {
  pt: {
    title: "Combinatória — Síntese Abhidhámmica (170 Realidades Últimas)",
    subtitle: "Tabela Periódica exaustiva do Abhidhammāvatāra. Arraste blocos do inventário à direita e aproxime suas quatro bordas inseparáveis (avinibbhoga) para descobrir as leis de concomitância (sampayoga) e agrupamento material (kalāpa).",
    canvasBoardLabel: "Tabuleiro de Síntese",
    zoomOut: "Reduzir zoom",
    zoomIn: "Ampliar zoom",
    resetView: "Centralizar",
    clearBoard: "Limpar Tabuleiro",
    statPlaced: "No tabuleiro",
    statBonds: "Vínculos válidos",
    statLaws: "Leis deduzidas",
    statMilestones: "Sínteses descobertas",
    hintEmptyCanvas: "Arraste realidades últimas da coluna à direita (ou clique em '+ Tabuleiro') e aproxime suas bordas opostas para testar encaixes.",
    feedbackIdleTitle: "Modo de Descoberta Combinatória",
    feedbackIdleBody: "Inspecione os atributos nas 4 bordas de cada bloco (Topo: Lakkhaṇa · Direita: Rasa · Base: Paccupaṭṭhāna · Esquerda: Padaṭṭhāna) e aproxime dois blocos para validar sua compatibilidade.",
    inspectorTitle: "Anatomia Indivisível do Bloco Selecionado (Avinibbhoga)",
    edgeTop: "▲ Borda Superior — Lakkhaṇa (Característica)",
    edgeRight: "▶ Borda Direita — Rasa (Função)",
    edgeBottom: "▼ Borda Inferior — Paccupaṭṭhāna (Manifestação)",
    edgeLeft: "◀ Borda Esquerda — Padaṭṭhāna (Causa Próxima)",
    invTitle: "Tabela Periódica do Abhidhammāvatāra",
    invShowing: (s, t) => `Exibindo ${s} de ${t} realidades últimas`,
    searchPlaceholder: "Buscar por nome Pāli, sigla ou característica…",
    level1All: "Todas as 4 Categorias (170)",
    level2All: "Todas as subdivisões",
    level3All: "Todos os grupos específicos",
    level1Label: "1. Categoria Ontológica",
    level2Label: "2. Classe / Divisão",
    level3Label: "3. Subgrupo Específico",
    addToBoardBtn: "+ Tabuleiro",
    removeTileAria: "Remover bloco do tabuleiro",
    milestoneBanner: "Marcos Doutrinários Descobertos",
    edgePanelTitle: "Quatro bordas do bloco no tabuleiro",
    edgePanelHide: "Ocultar",
    edgePanelShow: "Mostrar quatro bordas",
    modeCanvas: "Tabuleiro livre",
    modeChallenge: "Modo desafio",
    modesLabel: "Modo de estudo",
    kbdHint: "Teclado: Tab seleciona um bloco · setas movem (Shift = um bloco inteiro) · Enter mostra as bordas · Delete remove. Com o tabuleiro focado, as setas deslocam a vista.",
    tileAria: (c, p, g) => `Bloco ${c} ${p} — ${g}`,
  },
  en: {
    title: "Combinatorics — Abhidhammic Synthesis (170 Ultimate Realities)",
    subtitle: "Exhaustive Periodic Table of the Abhidhammāvatāra. Drag blocks from the right inventory and bring their four inseparable borders (avinibbhoga) together to deduce the laws of concomitance (sampayoga) and material clustering (kalāpa).",
    canvasBoardLabel: "Synthesis Canvas",
    zoomOut: "Zoom out",
    zoomIn: "Zoom in",
    resetView: "Center view",
    clearBoard: "Clear Canvas",
    statPlaced: "On canvas",
    statBonds: "Valid bonds",
    statLaws: "Laws deduced",
    statMilestones: "Syntheses discovered",
    hintEmptyCanvas: "Drag ultimate realities from the right inventory (or click '+ Canvas') and bring opposite borders close to test attachments.",
    feedbackIdleTitle: "Combinatorial Discovery Mode",
    feedbackIdleBody: "Inspect the four inseparable border attributes (Top: Lakkhaṇa · Right: Rasa · Bottom: Paccupaṭṭhāna · Left: Padaṭṭhāna) and snap two blocks together to test ontological compatibility.",
    inspectorTitle: "Indivisible Block Anatomy (Avinibbhoga)",
    edgeTop: "▲ Top Border — Lakkhaṇa (Characteristic)",
    edgeRight: "▶ Right Border — Rasa (Function)",
    edgeBottom: "▼ Bottom Border — Paccupaṭṭhāna (Manifestation)",
    edgeLeft: "◀ Left Border — Padaṭṭhāna (Proximate Cause)",
    invTitle: "Periodic Table of the Abhidhammāvatāra",
    invShowing: (s, t) => `Showing ${s} of ${t} ultimate realities`,
    searchPlaceholder: "Search by Pāli name, code, or characteristic…",
    level1All: "All 4 Categories (170)",
    level2All: "All divisions",
    level3All: "All specific subgroups",
    level1Label: "1. Ontological Category",
    level2Label: "2. Division / Class",
    level3Label: "3. Specific Subgroup",
    addToBoardBtn: "+ Canvas",
    removeTileAria: "Remove block from canvas",
    milestoneBanner: "Discovered Doctrinal Milestones",
    edgePanelTitle: "Four borders of the block on the canvas",
    edgePanelHide: "Hide",
    edgePanelShow: "Show four borders",
    modeCanvas: "Free canvas",
    modeChallenge: "Challenge mode",
    modesLabel: "Study mode",
    kbdHint: "Keyboard: Tab to a block · arrows move it (Shift = one full block) · Enter shows its borders · Delete removes it. With the canvas focused, arrows pan the view.",
    tileAria: (c, p, g) => `Block ${c} ${p} — ${g}`,
  },
  es: {
    title: "Combinatoria — Síntesis Abhidhámmica (170 Realidades Últimas)",
    subtitle: "Tabla Periódica exhaustiva del Abhidhammāvatāra. Arrastra bloques desde el inventario derecho y acerca sus cuatro bordes inseparables (avinibbhoga) para deducir las leyes de concomitancia (sampayoga) y agrupamiento material (kalāpa).",
    canvasBoardLabel: "Tablero de Síntesis",
    zoomOut: "Reducir zoom",
    zoomIn: "Ampliar zoom",
    resetView: "Centrar vista",
    clearBoard: "Limpiar Tablero",
    statPlaced: "En tablero",
    statBonds: "Vínculos válidos",
    statLaws: "Leyes deducidas",
    statMilestones: "Síntesis descubiertas",
    hintEmptyCanvas: "Arrastra realidades últimas desde la columna derecha (o pulsa '+ Tablero') y acerca sus bordes opuestos para probar encajes.",
    feedbackIdleTitle: "Modo de Descubrimiento Combinatorio",
    feedbackIdleBody: "Analiza los atributos de los 4 bordes inseparables (Superior: Lakkhaṇa · Derecho: Rasa · Inferior: Paccupaṭṭhāna · Izquierdo: Padaṭṭhāna) y acerca dos bloques para validar su compatibilidad.",
    inspectorTitle: "Anatomía Indivisible del Bloque Seleccionado (Avinibbhoga)",
    edgeTop: "▲ Borde Superior — Lakkhaṇa (Característica)",
    edgeRight: "▶ Borde Derecho — Rasa (Función)",
    edgeBottom: "▼ Borde Inferior — Paccupaṭṭhāna (Manifestación)",
    edgeLeft: "◀ Borde Izquierdo — Padaṭṭhāna (Causa Próxima)",
    invTitle: "Tabla Periódica del Abhidhammāvatāra",
    invShowing: (s, t) => `Mostrando ${s} de ${t} realidades últimas`,
    searchPlaceholder: "Buscar por nombre Pāli, sigla o característica…",
    level1All: "Todas las 4 Categorías (170)",
    level2All: "Todas las divisiones",
    level3All: "Todos los subgrupos",
    level1Label: "1. Categoría Ontológica",
    level2Label: "2. Clase / División",
    level3Label: "3. Subgrupo Específico",
    addToBoardBtn: "+ Tablero",
    removeTileAria: "Quitar bloque del tablero",
    milestoneBanner: "Hitos Doctrinales Descubiertos",
    edgePanelTitle: "Cuatro bordes del bloque en el tablero",
    edgePanelHide: "Ocultar",
    edgePanelShow: "Mostrar cuatro bordes",
    modeCanvas: "Tablero libre",
    modeChallenge: "Modo desafío",
    modesLabel: "Modo de estudio",
    kbdHint: "Teclado: Tab selecciona un bloque · flechas lo mueven (Shift = un bloque entero) · Enter muestra sus bordes · Supr lo elimina. Con el tablero enfocado, las flechas desplazan la vista.",
    tileAria: (c, p, g) => `Bloque ${c} ${p} — ${g}`,
  },
};

const MILESTONE_LABELS: Readonly<Record<DiscoveryMilestoneId, LocalizedText>> = {
  milestone_asankhata_boundary: L("Estatuto Asaṅkhata de Nibbāna", "Unconditioned Status of Nibbāna", "Estatuto Incondicionado de Nibbāna"),
  milestone_nama_rupa_demarcation: L("Fronteira Nāma–Rūpa", "Nāma–Rūpa Demarcation", "Demarcación Nāma–Rūpa"),
  milestone_sabbacitta_heptad: L("Heptade Universal (7 Sabbacitta)", "Universal Heptad (7 Sabbacitta)", "Héptada Universal (7 Sabbacitta)"),
  milestone_avinibbhoga_octad: L("Octeto Inseparável (8 Avinibbhoga-rūpa)", "Inseparable Octad (8 Avinibbhoga-rūpa)", "Octeto Inseparable (8 Avinibbhoga-rūpa)"),
  milestone_dasaka_kalapa: L("Década Completa Nascida de Kamma (Dasaka-kalāpa)", "Complete Kamma-born Decad (Dasaka-kalāpa)", "Década Completa Nacida de Kamma (Dasaka-kalāpa)"),
  milestone_complete_cittuppada: L("Unidade Cognitiva (Cittuppāda)", "Cognitive Unit (Cittuppāda)", "Unidad Cognitiva (Cittuppāda)"),
};

const MIN_ZOOM = 0.65;
const KEYBOARD_STEP_PX = 24;
const KEYBOARD_PAN_PX = 60;
const ARROW_DIRECTIONS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function esc(s: string | undefined | null): string {
  if (!s) return "";
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export class AvataraSynthesisView {
  private filter: CascadeFilterState = {
    category: "all",
    divisionId: "all",
    subgroupId: "all",
    query: "",
  };

  private selectedTileId: string = "ct_01";
  private lastVerdict: EdgeCompatibilityVerdict | null = null;
  private rejectedFlash: { aId: string; aSide: TileEdgeSide; bId: string; bSide: TileEdgeSide } | null = null;
  private edgePanelOpen: boolean = true;
  private pendingFocusInstance: string | null = null;
  private mode: "canvas" | "challenge" = "canvas";
  private readonly challengeView = new AvataraSynthesisChallengeView();
  private zoom: number = 1;
  private panX: number = 24;
  private panY: number = 24;
  private nextInstanceSeq: number = 1;

  public render(
    container: HTMLElement,
    progress: AvataraSynthesisProgress,
    lang: AvataraLang,
    callbacks: SynthesisViewCallbacks
  ): void {
    const c = COPY[lang];
    if (this.mode === "challenge") {
      this.renderChallengeShell(container, progress, lang, callbacks);
      return;
    }
    const activeBonds = computeActiveBonds(progress.placedTiles);
    const filteredCatalog = filterCatalogTiles(this.filter, lang);
    const cascadeOpts = getCascadeFilterOptions(this.filter, lang);
    const inspected = PARAMATTHA_TILE_MAP.get(this.selectedTileId) ?? PARAMATTHA_TILES_170[0]!;

    const catOptions = [
      `<option value="all"${this.filter.category === "all" ? " selected" : ""}>${esc(c.level1All)}</option>`,
      ...(["citta", "cetasika", "rupa", "nibbana"] as readonly ParamatthaCategoryId[]).map(
        (cat) =>
          `<option value="${cat}"${this.filter.category === cat ? " selected" : ""}>${esc(CATEGORY_LABELS[cat][lang])}</option>`
      ),
    ].join("");

    const divOptions = [
      `<option value="all"${this.filter.divisionId === "all" ? " selected" : ""}>${esc(c.level2All)}</option>`,
      ...cascadeOpts.divisions.map(
        (d) =>
          `<option value="${esc(d.id)}"${this.filter.divisionId === d.id ? " selected" : ""}>${esc(d.label)} [${d.count}]</option>`
      ),
    ].join("");

    const subOptions = [
      `<option value="all"${this.filter.subgroupId === "all" ? " selected" : ""}>${esc(c.level3All)}</option>`,
      ...cascadeOpts.subgroups.map(
        (sg) =>
          `<option value="${esc(sg.id)}"${this.filter.subgroupId === sg.id ? " selected" : ""}>${esc(sg.label)} [${sg.count}]</option>`
      ),
    ].join("");

    const feedbackBoxHtml = this.lastVerdict
      ? `
        <div class="av-synth-feedback ${this.lastVerdict.compatible ? "is-valid" : "is-invalid"}" role="status">
          <strong>${this.lastVerdict.compatible ? "✦ " : "✕ "}${esc(this.lastVerdict.title[lang])}</strong>
          <p>${esc(this.lastVerdict.explanation[lang])}</p>
        </div>
      `
      : `
        <div class="av-synth-feedback is-idle">
          <strong>${esc(c.feedbackIdleTitle)}</strong>
          <p>${esc(c.feedbackIdleBody)}</p>
        </div>
      `;

    const milestonesHtml =
      progress.discoveredMilestones.length > 0
        ? `
          <div class="av-synth-milestones">
            <span class="av-synth-ms-title">🏆 ${esc(c.milestoneBanner)}:</span>
            ${progress.discoveredMilestones
              .map((m) => `<span class="av-feature-pill">✦ ${esc(MILESTONE_LABELS[m]?.[lang] ?? m)}</span>`)
              .join("")}
          </div>
        `
        : "";

    const inspectorHtml = `
      <div class="av-synth-inspector" data-cat="${inspected.hierarchy.category}">
        <div class="av-synth-insp-title">${esc(c.inspectorTitle)}</div>
        <div class="av-synth-insp-head">
          <span class="av-tile-code">${esc(inspected.code)}</span>
          <strong>${esc(inspected.paliName)}</strong>
          <span class="av-synth-insp-gloss">— ${esc(inspected.gloss[lang])}</span>
        </div>
        <div class="av-synth-insp-edges">
          <div><span class="av-insp-edge-lbl">${esc(c.edgeTop)}:</span> <em>${esc(inspected.edges.top.paliLabel)}</em> — ${esc(inspected.edges.top.attribute[lang])}</div>
          <div><span class="av-insp-edge-lbl">${esc(c.edgeRight)}:</span> <em>${esc(inspected.edges.right.paliLabel)}</em> — ${esc(inspected.edges.right.attribute[lang])}</div>
          <div><span class="av-insp-edge-lbl">${esc(c.edgeBottom)}:</span> <em>${esc(inspected.edges.bottom.paliLabel)}</em> — ${esc(inspected.edges.bottom.attribute[lang])}</div>
          <div><span class="av-insp-edge-lbl">${esc(c.edgeLeft)}:</span> <em>${esc(inspected.edges.left.paliLabel)}</em> — ${esc(inspected.edges.left.attribute[lang])}</div>
        </div>
      </div>
    `;

    const selectedOnBoard = progress.placedTiles.some((p) => p.tileId === inspected.id);
    const edgePanelHtml = selectedOnBoard ? this.renderEdgePanelHtml(inspected, lang, c) : "";

    const placedHtml = progress.placedTiles
      .map((pt) => this.renderPlacedTileHtml(pt, activeBonds, lang, c.removeTileAria, c.tileAria))
      .join("");

    const inventoryCardsHtml = filteredCatalog
      .map((tile) => this.renderInventoryCardHtml(tile, lang, c.addToBoardBtn))
      .join("");

    container.innerHTML = `
      <div class="av-synth-shell">
        <header class="av-synth-top">
          <div class="av-synth-top-text">
            <h2>${esc(c.title)}</h2>
            <p>${esc(c.subtitle)}</p>
          </div>
          ${this.modeSwitchHtml(c)}
          <div class="av-synth-stats">
            <span class="av-badge">${esc(c.statPlaced)}: <strong>${progress.placedTiles.length}</strong></span>
            <span class="av-badge">${esc(c.statBonds)}: <strong>${activeBonds.length}</strong></span>
            <span class="av-badge">${esc(c.statLaws)}: <strong>${progress.discoveredRuleCodes.length}/13</strong></span>
            <span class="av-badge">${esc(c.statMilestones)}: <strong>${progress.discoveredMilestones.length}/6</strong></span>
          </div>
        </header>

        ${milestonesHtml}

        <div class="av-synth-layout">
          <section class="av-synth-canvas-pane" aria-label="${esc(c.canvasBoardLabel)}">
            <div class="av-synth-canvas-toolbar">
              <div class="av-synth-zoom-group">
                <button type="button" class="av-btn av-btn-ghost" data-synth-action="zoom-out" title="${esc(c.zoomOut)}" aria-label="${esc(c.zoomOut)}">−</button>
                <span class="av-synth-zoom-lbl">${Math.round(this.zoom * 100)}%</span>
                <button type="button" class="av-btn av-btn-ghost" data-synth-action="zoom-in" title="${esc(c.zoomIn)}" aria-label="${esc(c.zoomIn)}">+</button>
                <button type="button" class="av-btn av-btn-ghost" data-synth-action="reset-view">${esc(c.resetView)}</button>
              </div>
              <button type="button" class="av-btn av-btn-ghost" data-synth-action="clear-board"${progress.placedTiles.length === 0 ? " disabled" : ""}>
                ${esc(c.clearBoard)}
              </button>
            </div>

            <p class="av-synth-kbd-hint">${esc(c.kbdHint)}</p>

            ${feedbackBoxHtml}

            <div class="av-synth-viewport" data-synth-viewport tabindex="0" role="region" aria-label="${esc(c.canvasBoardLabel)}">
              ${progress.placedTiles.length === 0 ? `<div class="av-synth-empty-hint">${esc(c.hintEmptyCanvas)}</div>` : ""}
              <div class="av-synth-board" data-synth-board style="transform: translate(${this.panX}px, ${this.panY}px) scale(${this.zoom});">
                ${placedHtml}
              </div>
            </div>

            ${edgePanelHtml}

            ${inspectorHtml}
          </section>

          <aside class="av-synth-inventory-pane" aria-label="${esc(c.invTitle)}">
            <div class="av-synth-inv-header">
              <h3>${esc(c.invTitle)}</h3>
              <span class="av-synth-inv-count">${esc(c.invShowing(filteredCatalog.length, PARAMATTHA_TILES_170.length))}</span>
            </div>

            <div class="av-synth-filters">
              <input
                type="search"
                class="av-synth-search"
                data-synth-search
                value="${esc(this.filter.query)}"
                placeholder="${esc(c.searchPlaceholder)}"
                aria-label="${esc(c.searchPlaceholder)}"
              />
              <label class="av-synth-filter-row">
                <span>${esc(c.level1Label)}</span>
                <select class="av-select" data-synth-cat>${catOptions}</select>
              </label>
              <label class="av-synth-filter-row">
                <span>${esc(c.level2Label)}</span>
                <select class="av-select" data-synth-div>${divOptions}</select>
              </label>
              <label class="av-synth-filter-row">
                <span>${esc(c.level3Label)}</span>
                <select class="av-select" data-synth-sub>${subOptions}</select>
              </label>
            </div>

            <div class="av-synth-catalog-list" data-synth-catalog>
              ${inventoryCardsHtml}
            </div>
          </aside>
        </div>
      </div>
    `;

    this.wireModeSwitch(container, progress, lang, callbacks);
    this.wireControls(container, progress, lang, callbacks, activeBonds);

    if (this.pendingFocusInstance) {
      const wanted = this.pendingFocusInstance;
      [...container.querySelectorAll<HTMLElement>(".av-tile")]
        .find((el) => el.dataset.instanceId === wanted)
        ?.focus();
      this.pendingFocusInstance = null;
    }
  }

  private modeSwitchHtml(c: SynthesisUiCopy): string {
    const btn = (m: "canvas" | "challenge", label: string): string =>
      `<button type="button" class="av-btn av-btn-ghost${this.mode === m ? " is-active" : ""}" data-synth-mode="${m}" aria-pressed="${this.mode === m}">${esc(label)}</button>`;
    return `<div class="av-synth-modes" role="group" aria-label="${esc(c.modesLabel)}">${btn("canvas", c.modeCanvas)}${btn("challenge", c.modeChallenge)}</div>`;
  }

  private wireModeSwitch(
    container: HTMLElement,
    progress: AvataraSynthesisProgress,
    lang: AvataraLang,
    callbacks: SynthesisViewCallbacks
  ): void {
    container.querySelectorAll<HTMLButtonElement>("[data-synth-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.mode = btn.dataset.synthMode === "challenge" ? "challenge" : "canvas";
        this.render(container, progress, lang, callbacks);
      });
    });
  }

  private renderChallengeShell(
    container: HTMLElement,
    progress: AvataraSynthesisProgress,
    lang: AvataraLang,
    callbacks: SynthesisViewCallbacks
  ): void {
    const c = COPY[lang];
    container.innerHTML = `
      <div class="av-synth-shell">
        <header class="av-synth-top">
          <div class="av-synth-top-text">
            <h2>${esc(c.title)}</h2>
          </div>
          ${this.modeSwitchHtml(c)}
        </header>
        <div data-synth-challenge-host></div>
      </div>
    `;
    this.challengeView.mount(
      container.querySelector<HTMLElement>("[data-synth-challenge-host]")!,
      lang,
      progress.challenge ?? createEmptyChallengeStats(),
      (next) => callbacks.onUpdateSynthesis({ ...progress, challenge: next })
    );
    this.wireModeSwitch(container, progress, lang, callbacks);
  }

  private renderEdgePanelHtml(spec: ParamatthaTileSpec, lang: AvataraLang, c: SynthesisUiCopy): string {
    if (!this.edgePanelOpen) {
      return `<button type="button" class="av-synth-edge-panel-toggle is-collapsed" data-synth-action="toggle-edge-panel" aria-expanded="false">${esc(c.edgePanelShow)} · ${esc(spec.code)}</button>`;
    }
    const row = (label: string, side: TileEdgeSide): string => `
        <div class="av-edge-row av-edge-row-${side}" data-edge-row="${side}">
          <dt>${esc(label)}</dt>
          <dd><em>${esc(spec.edges[side].paliLabel)}</em> — ${esc(spec.edges[side].attribute[lang])}</dd>
        </div>`;
    return `
      <aside class="av-synth-edge-panel" data-synth-edge-panel data-cat="${spec.hierarchy.category}" aria-label="${esc(c.edgePanelTitle)}">
        <div class="av-synth-edge-panel-head">
          <span class="av-tile-code">${esc(spec.code)}</span>
          <strong>${esc(spec.paliName)}</strong>
          <button type="button" class="av-synth-edge-panel-toggle" data-synth-action="toggle-edge-panel" aria-expanded="true">${esc(c.edgePanelHide)}</button>
        </div>
        <dl class="av-synth-edge-panel-grid">
          ${row(c.edgeTop, "top")}${row(c.edgeRight, "right")}${row(c.edgeBottom, "bottom")}${row(c.edgeLeft, "left")}
        </dl>
        <p class="av-synth-edge-panel-sabhava">${esc(spec.gloss[lang])} · ${esc(spec.sabhavaLakkhana[lang])}</p>
      </aside>
    `;
  }

  private renderPlacedTileHtml(
    placed: PlacedCanvasTile,
    bonds: readonly ActiveEdgeBond[],
    lang: AvataraLang,
    removeAria: string,
    tileAria: SynthesisUiCopy["tileAria"]
  ): string {
    const spec = PARAMATTHA_TILE_MAP.get(placed.tileId);
    if (!spec) return "";

    const isSideBonded = (side: TileEdgeSide): boolean =>
      bonds.some(
        (b) =>
          (b.fromInstanceId === placed.instanceId && b.fromSide === side) ||
          (b.toInstanceId === placed.instanceId && b.toSide === side)
      );

    const isSideRejected = (side: TileEdgeSide): boolean =>
      Boolean(
        this.rejectedFlash &&
          ((this.rejectedFlash.aId === placed.instanceId && this.rejectedFlash.aSide === side) ||
            (this.rejectedFlash.bId === placed.instanceId && this.rejectedFlash.bSide === side))
      );

    const edgeCls = (side: TileEdgeSide): string =>
      `av-tile-edge av-tile-edge-${side}${isSideBonded(side) ? " is-bonded" : ""}${isSideRejected(side) ? " is-rejected" : ""}`;

    const selectedCls = this.selectedTileId === spec.id ? " is-selected-tile" : "";

    return `
      <div
        class="av-tile${selectedCls}"
        data-cat="${spec.hierarchy.category}"
        data-instance-id="${esc(placed.instanceId)}"
        data-tile-id="${esc(spec.id)}"
        tabindex="0"
        role="group"
        aria-label="${esc(tileAria(spec.code, spec.paliName, spec.gloss[lang]))}"
        style="left:${Math.round(placed.x)}px; top:${Math.round(placed.y)}px; width:${TILE_WIDTH}px; height:${TILE_HEIGHT}px;"
      >
        <div class="${edgeCls("top")}" title="${esc(spec.edges.top.attribute[lang])}">
          <span>▲ ${esc(spec.edges.top.paliLabel)}</span>
        </div>
        <div class="${edgeCls("left")}" title="${esc(spec.edges.left.attribute[lang])}">
          <span>◀ ${esc(spec.edges.left.paliLabel)}</span>
        </div>
        <div class="av-tile-core" title="${esc(spec.sabhavaLakkhana[lang])}">
          <div class="av-tile-core-top">
            <span class="av-tile-code">${esc(spec.code)}</span>
            <button type="button" class="av-tile-remove" data-remove-instance="${esc(placed.instanceId)}" aria-label="${esc(removeAria)}" title="${esc(removeAria)}">×</button>
          </div>
          <div class="av-tile-pali">${esc(spec.paliName)}</div>
          <div class="av-tile-gloss">${esc(spec.gloss[lang])}</div>
        </div>
        <div class="${edgeCls("right")}" title="${esc(spec.edges.right.attribute[lang])}">
          <span>▶ ${esc(spec.edges.right.paliLabel)}</span>
        </div>
        <div class="${edgeCls("bottom")}" title="${esc(spec.edges.bottom.attribute[lang])}">
          <span>▼ ${esc(spec.edges.bottom.paliLabel)}</span>
        </div>
      </div>
    `;
  }

  private renderInventoryCardHtml(
    spec: ParamatthaTileSpec,
    lang: AvataraLang,
    addBtnLabel: string
  ): string {
    const selectedCls = this.selectedTileId === spec.id ? " is-selected" : "";
    return `
      <article
        class="av-inv-tile${selectedCls}"
        data-cat="${spec.hierarchy.category}"
        data-inv-tile-id="${esc(spec.id)}"
        draggable="true"
        tabindex="0"
        aria-label="${esc(spec.code + " " + spec.paliName)}"
      >
        <div class="av-inv-mini-edge av-inv-mini-top">▲ ${esc(spec.edges.top.paliLabel)}</div>
        <div class="av-inv-tile-mid">
          <div class="av-inv-mini-side">◀</div>
          <div class="av-inv-core">
            <div class="av-inv-core-head">
              <span class="av-tile-code">${esc(spec.code)}</span>
              <button type="button" class="av-inv-add-btn" data-add-tile="${esc(spec.id)}">${esc(addBtnLabel)}</button>
            </div>
            <strong class="av-inv-pali">${esc(spec.paliName)}</strong>
            <span class="av-inv-gloss">${esc(spec.gloss[lang])}</span>
            <span class="av-inv-lak">${esc(spec.sabhavaLakkhana[lang])}</span>
          </div>
          <div class="av-inv-mini-side">▶</div>
        </div>
        <div class="av-inv-mini-edge av-inv-mini-bottom">▼ ${esc(spec.edges.bottom.paliLabel)}</div>
      </article>
    `;
  }

  private nextInstanceId(progress: AvataraSynthesisProgress): string {
    while (progress.placedTiles.some((p) => p.instanceId === `inst_${this.nextInstanceSeq}`)) {
      this.nextInstanceSeq += 1;
    }
    const id = `inst_${this.nextInstanceSeq}`;
    this.nextInstanceSeq += 1;
    return id;
  }

  private commitPlacement(
    tileId: string,
    rawX: number,
    rawY: number,
    existingInstanceId: string | null,
    progress: AvataraSynthesisProgress,
    activeBonds: readonly ActiveEdgeBond[],
    callbacks: SynthesisViewCallbacks,
    byKeyboard = false
  ): void {
    const movingSpec = PARAMATTHA_TILE_MAP.get(tileId);
    if (!movingSpec) return;

    const instanceId = existingInstanceId ?? this.nextInstanceId(progress);
    const withoutMoving = progress.placedTiles.filter((t) => t.instanceId !== instanceId);
    let snap = findMagneticSnapCandidate(rawX, rawY, instanceId, withoutMoving);
    if (snap && byKeyboard) {
      // An arrow step is shorter than the pull of the magnet: a block stepping away must not be pulled back.
      const from = progress.placedTiles.find((t) => t.instanceId === instanceId)!;
      if (Math.hypot(from.x - snap.x, from.y - snap.y) <= snap.distance) snap = null;
    }

    const clamped = clampToBoard(rawX, rawY);
    let finalX = clamped.x;
    let finalY = clamped.y;
    let nextRules = [...progress.discoveredRuleCodes];
    let nextValidCount = progress.validBondsFormed;
    let nextInvalidCount = progress.invalidAttempts;

    const recordRule = (code: CompatibilityRuleCode) => {
      if (!nextRules.includes(code)) nextRules = [...nextRules, code];
    };

    if (snap) {
      // A snap candidate always comes from `withoutMoving`, and placed tiles always have a spec.
      const anchorPlaced = withoutMoving.find((p) => p.instanceId === snap.anchorInstanceId)!;
      const anchorSpec = PARAMATTHA_TILE_MAP.get(anchorPlaced.tileId);
      if (anchorSpec) {
        const anchorCluster = getClusterSpecsForInstance(
          anchorPlaced.instanceId,
          withoutMoving,
          activeBonds.filter(
            (b) => b.fromInstanceId !== instanceId && b.toInstanceId !== instanceId
          )
        ).filter((s) => s.id !== anchorSpec.id);

        const verdict = evaluateEdgeCompatibility(
          movingSpec,
          snap.movingSide,
          anchorSpec,
          snap.anchorSide,
          anchorCluster
        );
        this.lastVerdict = verdict;
        recordRule(verdict.ruleCode);

        if (verdict.compatible) {
          finalX = snap.x;
          finalY = snap.y;
          // Dropping a block back on the edge it already holds forms no new bond.
          const { anchorInstanceId, anchorSide, movingSide } = snap;
          const held = activeBonds.some(
            (b) =>
              (b.fromInstanceId === instanceId && b.fromSide === movingSide && b.toInstanceId === anchorInstanceId && b.toSide === anchorSide) ||
              (b.toInstanceId === instanceId && b.toSide === movingSide && b.fromInstanceId === anchorInstanceId && b.fromSide === anchorSide)
          );
          if (!held) nextValidCount += 1;
          this.rejectedFlash = null;
        } else {
          // Ontological repulsion offset: push 24px away along the rejected normal
          const repel = 24;
          finalX =
            snap.movingSide === "left"
              ? snap.x + repel
              : snap.movingSide === "right"
                ? snap.x - repel
                : snap.x;
          finalY =
            snap.movingSide === "top"
              ? snap.y + repel
              : snap.movingSide === "bottom"
                ? snap.y - repel
                : snap.y;
          nextInvalidCount += 1;
          this.rejectedFlash = {
            aId: instanceId,
            aSide: snap.movingSide,
            bId: anchorPlaced.instanceId,
            bSide: snap.anchorSide,
          };
        }
      }
    } else {
      this.rejectedFlash = null;
    }

    const nextPlaced: PlacedCanvasTile[] = [
      ...withoutMoving,
      { instanceId, tileId, ...clampToBoard(finalX, finalY) },
    ];
    const recomputedBonds = computeActiveBonds(nextPlaced);
    const detectedMilestones = detectSynthesisMilestones(nextPlaced, recomputedBonds, nextRules);
    const mergedMilestones = [
      ...new Set([...progress.discoveredMilestones, ...detectedMilestones]),
    ];

    this.selectedTileId = tileId;
    callbacks.onUpdateSynthesis({
      ...progress,
      placedTiles: nextPlaced,
      discoveredRuleCodes: nextRules,
      discoveredMilestones: mergedMilestones,
      validBondsFormed: nextValidCount,
      invalidAttempts: nextInvalidCount,
    });
  }

  private wireControls(
    container: HTMLElement,
    progress: AvataraSynthesisProgress,
    lang: AvataraLang,
    callbacks: SynthesisViewCallbacks,
    activeBonds: readonly ActiveEdgeBond[]
  ): void {
    // Cascading Filters & Quick Search
    const searchInput = container.querySelector<HTMLInputElement>("[data-synth-search]");
    searchInput?.addEventListener("input", () => {
      const caret = searchInput.selectionStart ?? searchInput.value.length;
      this.filter = { ...this.filter, query: searchInput.value };
      this.render(container, progress, lang, callbacks);
      const nextInput = container.querySelector<HTMLInputElement>("[data-synth-search]")!;
      nextInput.focus();
      nextInput.setSelectionRange(caret, caret);
    });

    container.querySelector<HTMLSelectElement>("[data-synth-cat]")?.addEventListener("change", (e) => {
      const val = (e.target as HTMLSelectElement).value as ParamatthaCategoryId | "all";
      this.filter = { ...this.filter, category: val, divisionId: "all", subgroupId: "all" };
      this.render(container, progress, lang, callbacks);
    });

    container.querySelector<HTMLSelectElement>("[data-synth-div]")?.addEventListener("change", (e) => {
      const val = (e.target as HTMLSelectElement).value;
      this.filter = { ...this.filter, divisionId: val, subgroupId: "all" };
      this.render(container, progress, lang, callbacks);
    });

    container.querySelector<HTMLSelectElement>("[data-synth-sub]")?.addEventListener("change", (e) => {
      const val = (e.target as HTMLSelectElement).value;
      this.filter = { ...this.filter, subgroupId: val };
      this.render(container, progress, lang, callbacks);
    });

    // Zoom / Reset / Clear
    container.querySelector('[data-synth-action="zoom-out"]')?.addEventListener("click", () => {
      this.zoom = Math.max(MIN_ZOOM, Number((this.zoom - 0.1).toFixed(2)));
      this.render(container, progress, lang, callbacks);
    });
    container.querySelector('[data-synth-action="zoom-in"]')?.addEventListener("click", () => {
      this.zoom = Math.min(1.25, Number((this.zoom + 0.1).toFixed(2)));
      this.render(container, progress, lang, callbacks);
    });
    container.querySelector('[data-synth-action="reset-view"]')?.addEventListener("click", () => {
      this.zoom = 1;
      this.panX = 24;
      this.panY = 24;
      this.render(container, progress, lang, callbacks);
    });
    container.querySelectorAll('[data-synth-action="toggle-edge-panel"]').forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.edgePanelOpen = !this.edgePanelOpen;
        this.render(container, progress, lang, callbacks);
      });
    });
    container.querySelector('[data-synth-action="clear-board"]')?.addEventListener("click", () => {
      this.lastVerdict = null;
      this.rejectedFlash = null;
      callbacks.onUpdateSynthesis({ ...progress, placedTiles: [] });
    });

    // Inventory click-to-inspect, '+ Tabuleiro' button, and HTML5 DragStart
    container.querySelectorAll<HTMLElement>("[data-inv-tile-id]").forEach((cardEl) => {
      const tid = cardEl.dataset.invTileId!;

      cardEl.addEventListener("click", (ev) => {
        if ((ev.target as HTMLElement).closest("[data-add-tile]")) return;
        this.selectedTileId = tid;
        this.render(container, progress, lang, callbacks);
      });

      cardEl.addEventListener("keydown", (ev) => {
        if (ev.target !== cardEl || (ev.key !== "Enter" && ev.key !== " ")) return;
        ev.preventDefault();
        this.selectedTileId = tid;
        this.render(container, progress, lang, callbacks);
        [...container.querySelectorAll<HTMLElement>("[data-inv-tile-id]")]
          .find((el) => el.dataset.invTileId === tid)
          ?.focus();
      });

      cardEl.addEventListener("dragstart", (ev) => {
        this.selectedTileId = tid;
        ev.dataTransfer?.setData("text/plain", tid);
        if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "copy";
      });
    });

    container.querySelectorAll<HTMLButtonElement>("[data-add-tile]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.dataset.addTile;
        if (!tid) return;
        // Narrow canvases (phones): shrink the view just enough that a whole block fits.
        const canvasW = container.querySelector<HTMLElement>("[data-synth-viewport]")!.clientWidth;
        if (canvasW > 0) {
          const fit = Math.floor(((canvasW - 8) / (TILE_WIDTH + 24)) * 100) / 100;
          if (fit < this.zoom) this.zoom = Math.max(MIN_ZOOM, fit);
        }
        const slot = findFreeSpawnSlot(
          progress.placedTiles,
          -this.panX / this.zoom + 24,
          -this.panY / this.zoom + 24
        );
        this.commitPlacement(tid, slot.x, slot.y, null, progress, activeBonds, callbacks);
      });
    });

    // Remove tile button
    container.querySelectorAll<HTMLButtonElement>("[data-remove-instance]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const instId = btn.dataset.removeInstance;
        if (!instId) return;
        this.rejectedFlash = null;
        callbacks.onUpdateSynthesis({
          ...progress,
          placedTiles: progress.placedTiles.filter((p) => p.instanceId !== instId),
        });
      });
    });

    // Viewport Drop Zone (HTML5 Drag & Drop from right inventory) + Pointer Dragging on Canvas
    const viewport = container.querySelector<HTMLElement>("[data-synth-viewport]")!;
    const board = container.querySelector<HTMLElement>("[data-synth-board]")!;

    viewport.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy";
    });

    viewport.addEventListener("drop", (ev) => {
      ev.preventDefault();
      const tid = ev.dataTransfer?.getData("text/plain");
      if (!tid || !PARAMATTHA_TILE_MAP.has(tid)) return;
      const rect = viewport.getBoundingClientRect();
      const boardX = (ev.clientX - rect.left - this.panX) / this.zoom - TILE_WIDTH / 2;
      const boardY = (ev.clientY - rect.top - this.panY) / this.zoom - TILE_HEIGHT / 2;
      this.commitPlacement(tid, boardX, boardY, null, progress, activeBonds, callbacks);
    });

    // Unified Pointer Drag for Indivisible Tiles on Canvas
    container.querySelectorAll<HTMLElement>(".av-tile").forEach((tileEl) => {
      tileEl.addEventListener("pointerdown", (ev) => {
        if ((ev.target as HTMLElement).closest("[data-remove-instance]")) return;
        const instId = tileEl.dataset.instanceId;
        const tid = tileEl.dataset.tileId;
        const record = progress.placedTiles.find((p) => p.instanceId === instId);
        if (!instId || !tid || !record) return;

        ev.preventDefault();
        ev.stopPropagation();
        this.selectedTileId = tid;

        const startClientX = ev.clientX;
        const startClientY = ev.clientY;
        const origX = record.x;
        const origY = record.y;
        let curX = origX;
        let curY = origY;
        let moved = false;

        tileEl.classList.add("is-dragging");
        try {
          tileEl.setPointerCapture(ev.pointerId);
        } catch {
          // Synthetic events in JSDOM may not register active pointer IDs.
        }

        const others = progress.placedTiles.filter((p) => p.instanceId !== instId);

        const onMove = (mev: PointerEvent) => {
          const dx = (mev.clientX - startClientX) / this.zoom;
          const dy = (mev.clientY - startClientY) / this.zoom;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
          curX = origX + dx;
          curY = origY + dy;

          const snap = findMagneticSnapCandidate(curX, curY, instId, others);
          const previewX = snap ? snap.x : curX;
          const previewY = snap ? snap.y : curY;
          tileEl.classList.toggle("is-snap-preview", Boolean(snap));
          tileEl.style.left = `${Math.round(previewX)}px`;
          tileEl.style.top = `${Math.round(previewY)}px`;
        };

        const onUp = () => {
          tileEl.removeEventListener("pointermove", onMove);
          tileEl.removeEventListener("pointerup", onUp);
          tileEl.removeEventListener("pointercancel", onUp);
          tileEl.classList.remove("is-dragging", "is-snap-preview");

          if (!moved) {
            this.render(container, progress, lang, callbacks);
            return;
          }
          this.commitPlacement(tid, curX, curY, instId, progress, activeBonds, callbacks);
        };

        tileEl.addEventListener("pointermove", onMove);
        tileEl.addEventListener("pointerup", onUp);
        tileEl.addEventListener("pointercancel", onUp);
      });
    });

    // Keyboard operation of blocks (WCAG 2.1.1): select / move / remove
    container.querySelectorAll<HTMLElement>(".av-tile").forEach((tileEl) => {
      tileEl.addEventListener("keydown", (ev) => {
        if (ev.target !== tileEl) return;
        const instId = tileEl.dataset.instanceId!;
        const tid = tileEl.dataset.tileId!;
        const record = progress.placedTiles.find((p) => p.instanceId === instId);
        if (!record) return;

        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          this.selectedTileId = tid;
          this.pendingFocusInstance = instId;
          this.render(container, progress, lang, callbacks);
          return;
        }
        if (ev.key === "Delete" || ev.key === "Backspace") {
          ev.preventDefault();
          this.rejectedFlash = null;
          callbacks.onUpdateSynthesis({
            ...progress,
            placedTiles: progress.placedTiles.filter((p) => p.instanceId !== instId),
          });
          return;
        }
        const dir = ARROW_DIRECTIONS[ev.key];
        if (!dir) return;
        ev.preventDefault();
        const stepX = ev.shiftKey ? TILE_WIDTH : KEYBOARD_STEP_PX;
        const stepY = ev.shiftKey ? TILE_HEIGHT : KEYBOARD_STEP_PX;
        this.pendingFocusInstance = instId;
        this.commitPlacement(tid, record.x + dir[0] * stepX, record.y + dir[1] * stepY, instId, progress, activeBonds, callbacks, true);
      });
    });

    viewport.addEventListener("keydown", (ev) => {
      const dir = ARROW_DIRECTIONS[ev.key];
      if (ev.target !== viewport || !dir) return;
      ev.preventDefault();
      this.panX -= dir[0] * KEYBOARD_PAN_PX;
      this.panY -= dir[1] * KEYBOARD_PAN_PX;
      board.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
    });

    // Background Pan on empty viewport area
    viewport.addEventListener("pointerdown", (ev) => {
      if ((ev.target as HTMLElement).closest(".av-tile, [data-synth-edge-panel], .av-synth-edge-panel-toggle")) return;
      const startX = ev.clientX;
      const startY = ev.clientY;
      const origPanX = this.panX;
      const origPanY = this.panY;

      try {
        viewport.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore in synthetic test environments.
      }

      const onPanMove = (mev: PointerEvent) => {
        this.panX = Math.round(origPanX + (mev.clientX - startX));
        this.panY = Math.round(origPanY + (mev.clientY - startY));
        board.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
      };

      const onPanEnd = () => {
        viewport.removeEventListener("pointermove", onPanMove);
        viewport.removeEventListener("pointerup", onPanEnd);
        viewport.removeEventListener("pointercancel", onPanEnd);
      };

      viewport.addEventListener("pointermove", onPanMove);
      viewport.addEventListener("pointerup", onPanEnd);
      viewport.addEventListener("pointercancel", onPanEnd);
    });
  }
}
