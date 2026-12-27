import type { AvataraGameMode, AvataraLang, StudyDimension } from "./types.js";

export interface AvataraStrings {
  readonly moduleTitle: string;
  readonly moduleSubtitle: string;
  readonly navLabel: string;
  readonly tabStudy: string;
  readonly tabGame: string;
  readonly tabSynthesis: string;
  readonly tabQuest: string;
  readonly tabAnki: string;
  readonly backupBtn: string;
  readonly importBtn: string;
  readonly importMerge: string;
  readonly importReplace: string;
  readonly backupExported: string;
  readonly backupImported: string;
  readonly backupInvalid: string;
  readonly backupFailed: string;
  readonly loadingDataset: string;
  readonly loadDatasetError: string;
  readonly retryBtn: string;
  readonly studyOverviewTitle: string;
  readonly studyChaptersCount: string;
  readonly studyAllActs: string;
  readonly studyAllDimensions: string;
  readonly studyUnitsRead: string;
  readonly studySrsMastered: string;
  readonly studyDueCards: string;
  readonly studyStreak: string;
  readonly studyStartSrs: string;
  readonly studyOpenChapter: string;
  readonly studyBackToMap: string;
  readonly studyLayerMula: string;
  readonly studyLayerPurana: string;
  readonly studyLayerAbhinava: string;
  readonly studyBridgeLabel: string;
  readonly studyTetradTitle: string;
  readonly studyLakkhana: string;
  readonly studyRasa: string;
  readonly studyPaccupatthana: string;
  readonly studyPadatthana: string;
  readonly studySimileLabel: string;
  readonly studyMarkRead: string;
  readonly studyMarkedRead: string;
  readonly studyNotePlaceholder: string;
  readonly studyNoteLabel: string;
  readonly studyChapterProgress: string;
  readonly studySaveNote: string;
  readonly studyNoteSaved: string;
  readonly studyNoDueCards: string;
  readonly studyRevealAnswer: string;
  readonly studyRateAgain: string;
  readonly studyRateHard: string;
  readonly studyRateGood: string;
  readonly studyRateEasy: string;
  readonly studyChapterSrsBtn: string;
  readonly studyChapterGameBtn: string;
  readonly studyDimensionLabels: Readonly<Record<StudyDimension, string>>;
  readonly gameLobbyTitle: string;
  readonly gameLobbySubtitle: string;
  readonly gameChapterFilterAll: string;
  readonly gameChapterFilterLabel: string;
  readonly gameChallengeSingular: string;
  readonly gameChallengePlural: string;
  readonly gamePlayBtn: string;
  readonly gameScore: string;
  readonly gameStreak: string;
  readonly gameBestStreak: string;
  readonly gameAccuracy: string;
  readonly gameMastered: string;
  readonly gameSubmitBtn: string;
  readonly gameNextBtn: string;
  readonly gameFinishBtn: string;
  readonly gameBackToLobby: string;
  readonly gameCorrectFeedback: string;
  readonly gameWrongFeedback: string;
  readonly gameSessionSummary: string;
  readonly gameNoChallenges: string;
  readonly gameRecentHistory: string;
  readonly gameGathaStepTokens: string;
  readonly gameGathaStepTika: string;
  readonly gameGathaClearTokens: string;
  readonly gameCodanaObjection: string;
  readonly gameCodanaStepFallacy: string;
  readonly gameCodanaStepRefutation: string;
  readonly gameCodanaAuthority: string;
  readonly gameMatrixFormula: string;
  readonly gameModeNames: Readonly<Record<AvataraGameMode, string>>;
  readonly gameModeDescriptions: Readonly<Record<AvataraGameMode, string>>;
}

const PT: AvataraStrings = {
  moduleTitle: "Estudo do Abhidhammāvatāra",
  moduleSubtitle: "Estudo Exegético em 3 Camadas (Mūla · Purāṇa-ṭīkā · Vikāsinī) & Arena de Memorização",
  navLabel: "Abhi-Avatāra",
  tabStudy: "Estudo (Study)",
  tabGame: "Jogo (Game)",
  tabSynthesis: "Combinatória",
  tabQuest: "Versos (Quest)",
  tabAnki: "Anki",
  backupBtn: "Exportar JSON",
  importBtn: "Importar JSON",
  importMerge: "Mesclar com progresso atual",
  importReplace: "Substituir progresso atual",
  backupExported: "Backup JSON exportado com sucesso.",
  backupImported: "Progresso importado e salvo localmente.",
  backupFailed: "Não foi possível salvar o arquivo de backup neste navegador.",
  backupInvalid: "Arquivo JSON inválido ou incompatível com o esquema do Abhidhammāvatāra.",
  loadingDataset: "Carregando os 24 capítulos do Abhidhammāvatāra…",
  loadDatasetError: "Não foi possível carregar o dataset do Abhidhammāvatāra.",
  retryBtn: "Tentar novamente",
  studyOverviewTitle: "Mapa dos 24 Paricchedas (4 Macro-Atos)",
  studyChaptersCount: "24 capítulos · navegação livre",
  studyAllActs: "Todos os 4 Macro-Atos",
  studyAllDimensions: "Todas as 4 dimensões",
  studyUnitsRead: "Unidades estudadas",
  studySrsMastered: "Cartões consolidados",
  studyDueCards: "Revisões pendentes",
  studyStreak: "Sequência",
  studyStartSrs: "Iniciar Revisão SRS",
  studyOpenChapter: "Abrir Estudo 3 Camadas",
  studyBackToMap: "← Mapa dos 24 Capítulos",
  studyLayerMula: "Mūla (Ācariya Buddhadatta)",
  studyLayerPurana: "Purāṇa-ṭīkā (Comentário Antigo)",
  studyLayerAbhinava: "Abhidhammatthavikāsinī (Abhinava-ṭīkā)",
  studyBridgeLabel: "Chave Exegética (Mūla ↔ Ṭīkā)",
  studyTetradTitle: "Tétrade Definicional (Lakkhaṇa-catukka)",
  studyLakkhana: "Lakkhaṇa (Característica)",
  studyRasa: "Rasa (Função)",
  studyPaccupatthana: "Paccupaṭṭhāna (Manifestação)",
  studyPadatthana: "Padaṭṭhāna (Causa Próxima)",
  studySimileLabel: "Símile Clássico (Upamā)",
  studyMarkRead: "Marcar unidade como estudada",
  studyMarkedRead: "Estudada ✓",
  studyNoteLabel: "Sua nota",
  studyChapterProgress: "Progresso do capítulo",
  studyNotePlaceholder: "Anote conexões exegéticas, dúvidas ou paralelos entre Mūla e Vikāsinī…",
  studySaveNote: "Salvar nota",
  studyNoteSaved: "Nota salva neste aparelho",
  studyNoDueCards: "Nenhuma revisão pendente neste filtro. Explore outro capítulo ou pratique no modo Game.",
  studyRevealAnswer: "Revelar resposta e comentários",
  studyRateAgain: "De novo (1)",
  studyRateHard: "Difícil (2)",
  studyRateGood: "Bom (3)",
  studyRateEasy: "Fácil (4)",
  studyChapterSrsBtn: "SRS deste Capítulo",
  studyChapterGameBtn: "Jogar este Capítulo",
  studyDimensionLabels: {
    mula_gatha: "Gāthā & Prosa (Mūla)",
    tetrad_simile: "Tétrade & Símiles",
    numerical_method: "Métodos Numéricos",
    tika_bridge: "Elo Mūla ↔ Ṭīkā",
  },
  gameLobbyTitle: "Abhidhammāvatāra Game — 4 Modos Sob Medida",
  gameLobbySubtitle: "Mecânicas desenhadas para a estrutura própria dos 24 paricchedas, seus versos, matrizes numéricas e debates dos comentários.",
  gameChapterFilterAll: "Todos os 24 capítulos",
  gameChapterFilterLabel: "Escopo do desafio",
  gameChallengeSingular: "desafio",
  gameChallengePlural: "desafios",
  gamePlayBtn: "Jogar Modo",
  gameScore: "Pontuação",
  gameStreak: "Combo",
  gameBestStreak: "Melhor combo",
  gameAccuracy: "Precisão",
  gameMastered: "Dominados",
  gameSubmitBtn: "Confirmar Resposta",
  gameNextBtn: "Próximo Desafio →",
  gameFinishBtn: "Ver Resumo da Sessão",
  gameBackToLobby: "← Lobby de Jogos",
  gameCorrectFeedback: "Exato! Síntese canônica confirmada.",
  gameWrongFeedback: "Ajuste necessário — revise a chave do comentário abaixo.",
  gameSessionSummary: "Resumo da Partida",
  gameNoChallenges: "Não há desafios disponíveis para o filtro atual. Selecione 'Todos os 24 capítulos' ou outro capítulo.",
  gameRecentHistory: "Histórico Recente de Partidas",
  gameGathaStepTokens: "1. Reconstrua os termos Pāḷi omitidos na gāthā (na ordem):",
  gameGathaStepTika: "2. Selecione a explicação da Ṭīkā que ilumina este verso:",
  gameGathaClearTokens: "Limpar seleção",
  gameCodanaObjection: "Tese / Objeção (Codanā)",
  gameCodanaStepFallacy: "1. Qual é o erro doutrinário ou lógico na objeção?",
  gameCodanaStepRefutation: "2. Qual é a refutação (Parihāra) canônica de Buddhadatta?",
  gameCodanaAuthority: "Autoridade dos comentários (Purāṇa-ṭīkā / Vikāsinī)",
  gameMatrixFormula: "Estrutura Numérica",
  gameModeNames: {
    gatha_forge: "Gāthā Forge",
    ekavidhadi_matrix: "Ekavidhādi Matrix",
    codana_arena: "Codanā Arena",
    lakkhana_upama: "Lakkhaṇa & Upamā",
  },
  gameModeDescriptions: {
    gatha_forge: "Reconstrua versos-âncora do Mūla e conecte cada gāthā à glosa exata da Purāṇa-ṭīkā ou Vikāsinī.",
    ekavidhadi_matrix: "Domine os métodos de 1 a 14 dobras, planos × indivíduos (bhūmi-puggala), objetos, rūpa e abhiññās.",
    codana_arena: "Duelo dialético de objeções (codanā) e refutações (parihāra): middha-rūpa, Nibbāna, kamma e Kārakapaṭivedha.",
    lakkhana_upama: "Associe a tétrade definicional (lakkhaṇa / rasa / paccupaṭṭhāna / padaṭṭhāna) e símiles clássicos aos dhammas.",
  },
};

const EN: AvataraStrings = {
  moduleTitle: "Study Abhidhammāvatāra",
  moduleSubtitle: "3-Layer Exegetical Study (Mūla · Purāṇa-ṭīkā · Vikāsinī) & Mastery Arena",
  navLabel: "Abhi-Avatāra",
  tabStudy: "Study",
  tabGame: "Game",
  tabSynthesis: "Abhidhammic Synthesis",
  tabQuest: "Verse Quest",
  tabAnki: "Anki",
  backupBtn: "Export JSON",
  importBtn: "Import JSON",
  importMerge: "Merge with current progress",
  importReplace: "Replace current progress",
  backupExported: "JSON backup exported successfully.",
  backupImported: "Progress imported and persisted locally.",
  backupFailed: "The backup file could not be saved in this browser.",
  backupInvalid: "Invalid JSON file or incompatible Abhidhammāvatāra backup schema.",
  loadingDataset: "Loading the 24 chapters of the Abhidhammāvatāra…",
  loadDatasetError: "Unable to load the Abhidhammāvatāra study dataset.",
  retryBtn: "Try again",
  studyOverviewTitle: "Map of the 24 Paricchedas (4 Macro-Acts)",
  studyChaptersCount: "24 chapters · open navigation",
  studyAllActs: "All 4 Macro-Acts",
  studyAllDimensions: "All 4 dimensions",
  studyUnitsRead: "Units studied",
  studySrsMastered: "Cards consolidated",
  studyDueCards: "Due reviews",
  studyStreak: "Streak",
  studyStartSrs: "Start SRS Review",
  studyOpenChapter: "Open 3-Layer Study",
  studyBackToMap: "← 24-Chapter Map",
  studyLayerMula: "Mūla (Ācariya Buddhadatta)",
  studyLayerPurana: "Purāṇa-ṭīkā (Old Sub-Commentary)",
  studyLayerAbhinava: "Abhidhammatthavikāsinī (Abhinava-ṭīkā)",
  studyBridgeLabel: "Exegetical Bridge (Mūla ↔ Ṭīkā)",
  studyTetradTitle: "Definitional Tetrad (Lakkhaṇa-catukka)",
  studyLakkhana: "Lakkhaṇa (Characteristic)",
  studyRasa: "Rasa (Function)",
  studyPaccupatthana: "Paccupaṭṭhāna (Manifestation)",
  studyPadatthana: "Padaṭṭhāna (Proximate Cause)",
  studySimileLabel: "Canonical Simile (Upamā)",
  studyMarkRead: "Mark unit as studied",
  studyMarkedRead: "Studied ✓",
  studyNoteLabel: "Your note",
  studyChapterProgress: "Progress of chapter",
  studyNotePlaceholder: "Write exegetical connections, questions, or Mūla ↔ Vikāsinī parallels…",
  studySaveNote: "Save note",
  studyNoteSaved: "Note saved on this device",
  studyNoDueCards: "No due reviews for this filter. Explore another chapter or practice in Game mode.",
  studyRevealAnswer: "Reveal Answer & Commentarial Apparatus",
  studyRateAgain: "Again (1)",
  studyRateHard: "Hard (2)",
  studyRateGood: "Good (3)",
  studyRateEasy: "Easy (4)",
  studyChapterSrsBtn: "Chapter SRS",
  studyChapterGameBtn: "Play Chapter",
  studyDimensionLabels: {
    mula_gatha: "Gāthā & Prose (Mūla)",
    tetrad_simile: "Tetrad & Similes",
    numerical_method: "Numerical Methods",
    tika_bridge: "Mūla ↔ Ṭīkā Bridge",
  },
  gameLobbyTitle: "Abhidhammāvatāra Game — 4 Tailored Modes",
  gameLobbySubtitle: "Mechanics crafted for the distinct architecture of the 24 paricchedas, mnemonic verses, numerical matrices, and scholastic debates.",
  gameChapterFilterAll: "All 24 chapters",
  gameChapterFilterLabel: "Challenge scope",
  gameChallengeSingular: "challenge",
  gameChallengePlural: "challenges",
  gamePlayBtn: "Play Mode",
  gameScore: "Score",
  gameStreak: "Streak",
  gameBestStreak: "Best streak",
  gameAccuracy: "Accuracy",
  gameMastered: "Mastered",
  gameSubmitBtn: "Submit Answer",
  gameNextBtn: "Next Challenge →",
  gameFinishBtn: "View Session Summary",
  gameBackToLobby: "← Game Lobby",
  gameCorrectFeedback: "Exact! Canonical synthesis confirmed.",
  gameWrongFeedback: "Adjustment needed — inspect the commentarial anchor below.",
  gameSessionSummary: "Session Summary",
  gameNoChallenges: "No challenges match the current filter. Choose 'All 24 chapters' or another chapter.",
  gameRecentHistory: "Recent Match History",
  gameGathaStepTokens: "1. Reconstruct the omitted Pāḷi terms in the gāthā (in order):",
  gameGathaStepTika: "2. Select the Ṭīkā gloss that illuminates this verse:",
  gameGathaClearTokens: "Clear selection",
  gameCodanaObjection: "Thesis / Objection (Codanā)",
  gameCodanaStepFallacy: "1. What is the doctrinal or logical error in the objection?",
  gameCodanaStepRefutation: "2. What is Buddhadatta's canonical refutation (Parihāra)?",
  gameCodanaAuthority: "Commentarial Authority (Purāṇa-ṭīkā / Vikāsinī)",
  gameMatrixFormula: "Numerical Structure",
  gameModeNames: {
    gatha_forge: "Gāthā Forge",
    ekavidhadi_matrix: "Ekavidhādi Matrix",
    codana_arena: "Codanā Arena",
    lakkhana_upama: "Lakkhaṇa & Upamā",
  },
  gameModeDescriptions: {
    gatha_forge: "Reconstruct anchor Mūla verses and bind each gāthā to its exact Purāṇa-ṭīkā or Vikāsinī gloss.",
    ekavidhadi_matrix: "Master 1-to-14-fold methods, plane × individual counts (bhūmi-puggala), objects, rūpa, and abhiññās.",
    codana_arena: "Dialectical duel of objections (codanā) and refutations (parihāra): middha-rūpa, Nibbāna, kamma, and Kārakapaṭivedha.",
    lakkhana_upama: "Match the fourfold definition (lakkhaṇa / rasa / paccupaṭṭhāna / padaṭṭhāna) and classic similes to their dhammas.",
  },
};

const ES: AvataraStrings = {
  moduleTitle: "Estudio del Abhidhammāvatāra",
  moduleSubtitle: "Estudio Exegético en 3 Capas (Mūla · Purāṇa-ṭīkā · Vikāsinī) y Arena de Memorización",
  navLabel: "Abhi-Avatāra",
  tabStudy: "Estudio (Study)",
  tabGame: "Juego (Game)",
  tabSynthesis: "Combinatoria",
  tabQuest: "Versos (Quest)",
  tabAnki: "Anki",
  backupBtn: "Exportar JSON",
  importBtn: "Importar JSON",
  importMerge: "Combinar con progreso actual",
  importReplace: "Reemplazar progreso actual",
  backupExported: "Respaldo JSON exportado con éxito.",
  backupImported: "Progreso importado y guardado localmente.",
  backupFailed: "No se pudo guardar el archivo de copia de seguridad en este navegador.",
  backupInvalid: "Archivo JSON inválido o incompatible con el esquema de Abhidhammāvatāra.",
  loadingDataset: "Cargando los 24 capítulos del Abhidhammāvatāra…",
  loadDatasetError: "No se pudo cargar el dataset del Abhidhammāvatāra.",
  retryBtn: "Intentar de nuevo",
  studyOverviewTitle: "Mapa de los 24 Paricchedas (4 Macro-Actos)",
  studyChaptersCount: "24 capítulos · navegación libre",
  studyAllActs: "Todos los 4 Macro-Actos",
  studyAllDimensions: "Las 4 dimensiones",
  studyUnitsRead: "Unidades estudiadas",
  studySrsMastered: "Tarjetas consolidadas",
  studyDueCards: "Revisiones pendientes",
  studyStreak: "Racha",
  studyStartSrs: "Iniciar Revisión SRS",
  studyOpenChapter: "Abrir Estudio 3 Capas",
  studyBackToMap: "← Mapa de 24 Capítulos",
  studyLayerMula: "Mūla (Ācariya Buddhadatta)",
  studyLayerPurana: "Purāṇa-ṭīkā (Comentario Antiguo)",
  studyLayerAbhinava: "Abhidhammatthavikāsinī (Abhinava-ṭīkā)",
  studyBridgeLabel: "Puente Exegético (Mūla ↔ Ṭīkā)",
  studyTetradTitle: "Tétrada Definicional (Lakkhaṇa-catukka)",
  studyLakkhana: "Lakkhaṇa (Característica)",
  studyRasa: "Rasa (Función)",
  studyPaccupatthana: "Paccupaṭṭhāna (Manifestación)",
  studyPadatthana: "Padaṭṭhāna (Causa Próxima)",
  studySimileLabel: "Símil Clásico (Upamā)",
  studyMarkRead: "Marcar unidad como estudiada",
  studyMarkedRead: "Estudiada ✓",
  studyNoteLabel: "Tu nota",
  studyChapterProgress: "Progreso del capítulo",
  studyNotePlaceholder: "Anota conexiones exegéticas, dudas o paralelos entre Mūla y Vikāsinī…",
  studySaveNote: "Guardar nota",
  studyNoteSaved: "Nota guardada en este dispositivo",
  studyNoDueCards: "No hay revisiones pendientes con este filtro. Explora otro capítulo o practica en modo Game.",
  studyRevealAnswer: "Revelar respuesta y comentarios",
  studyRateAgain: "Otra vez (1)",
  studyRateHard: "Difícil (2)",
  studyRateGood: "Bien (3)",
  studyRateEasy: "Fácil (4)",
  studyChapterSrsBtn: "SRS de este Capítulo",
  studyChapterGameBtn: "Jugar este Capítulo",
  studyDimensionLabels: {
    mula_gatha: "Gāthā y Prosa (Mūla)",
    tetrad_simile: "Tétrada y Símiles",
    numerical_method: "Métodos Numéricos",
    tika_bridge: "Vínculo Mūla ↔ Ṭīkā",
  },
  gameLobbyTitle: "Abhidhammāvatāra Game — 4 Modos a Medida",
  gameLobbySubtitle: "Mecánicas diseñadas para la arquitectura propia de los 24 paricchedas, sus versos, matrices numéricas y debates de los comentarios.",
  gameChapterFilterAll: "Todos los 24 capítulos",
  gameChapterFilterLabel: "Alcance del desafío",
  gameChallengeSingular: "desafío",
  gameChallengePlural: "desafíos",
  gamePlayBtn: "Jugar Modo",
  gameScore: "Puntuación",
  gameStreak: "Racha",
  gameBestStreak: "Mejor racha",
  gameAccuracy: "Precisión",
  gameMastered: "Dominados",
  gameSubmitBtn: "Confirmar Respuesta",
  gameNextBtn: "Siguiente Desafío →",
  gameFinishBtn: "Ver Resumen de Sesión",
  gameBackToLobby: "← Lobby de Juegos",
  gameCorrectFeedback: "¡Exacto! Síntesis canónica confirmada.",
  gameWrongFeedback: "Requiere ajuste — revisa la clave del comentario abajo.",
  gameSessionSummary: "Resumen de la Partida",
  gameNoChallenges: "No hay desafíos para este filtro. Selecciona 'Todos los 24 capítulos' u otro capítulo.",
  gameRecentHistory: "Historial Reciente de Partidas",
  gameGathaStepTokens: "1. Reconstruye los términos Pāḷi omitidos en la gāthā (en orden):",
  gameGathaStepTika: "2. Selecciona la glosa de la Ṭīkā que ilumina este verso:",
  gameGathaClearTokens: "Limpiar selección",
  gameCodanaObjection: "Tesis / Objeción (Codanā)",
  gameCodanaStepFallacy: "1. ¿Cuál es el error doctrinal o lógico en la objeción?",
  gameCodanaStepRefutation: "2. ¿Cuál es la refutación (Parihāra) canónica de Buddhadatta?",
  gameCodanaAuthority: "Autoridad de los comentarios (Purāṇa-ṭīkā / Vikāsinī)",
  gameMatrixFormula: "Estructura Numérica",
  gameModeNames: {
    gatha_forge: "Gāthā Forge",
    ekavidhadi_matrix: "Ekavidhādi Matrix",
    codana_arena: "Codanā Arena",
    lakkhana_upama: "Lakkhaṇa & Upamā",
  },
  gameModeDescriptions: {
    gatha_forge: "Reconstruye versos clave del Mūla y vincula cada gāthā con su glosa exacta en Purāṇa-ṭīkā o Vikāsinī.",
    ekavidhadi_matrix: "Domina los métodos de 1 a 14 divisiones, planos × individuos (bhūmi-puggala), objetos, rūpa y abhiññās.",
    codana_arena: "Duelo dialéctico de objeciones (codanā) y refutaciones (parihāra): middha-rūpa, Nibbāna, kamma y Kārakapaṭivedha.",
    lakkhana_upama: "Asocia la tétrada definicional (lakkhaṇa / rasa / paccupaṭṭhāna / padaṭṭhāna) y símiles clásicos con sus dhammas.",
  },
};

const DICT: Readonly<Record<AvataraLang, AvataraStrings>> = { pt: PT, en: EN, es: ES };

export function getAvataraStrings(lang: AvataraLang): AvataraStrings {
  return DICT[lang] ?? PT;
}
