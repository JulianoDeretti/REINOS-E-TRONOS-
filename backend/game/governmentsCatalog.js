// game/governmentsCatalog.js
// Catalogo ESTATICO de formas de governo. Cada uma pertence a uma
// categoria e possui um conjunto de EFEITOS numericos que o motor do jogo
// (gameEngine.js) aplica todo dia: bonus/penalidade de estabilidade,
// multiplicador de economia, felicidade, crescimento populacional,
// corrupcao (reduz eficiencia de impostos) e eficiencia administrativa
// (reduz manutencao). Os valores sao pequenos e conservadores -- o
// objetivo e diferenciar o "sabor" de cada governo, nao quebrar o jogo.

const CATEGORY_LABELS = {
  democracias: 'Democracias',
  autocracias: 'Autocracias e Regimes Autoritários',
  monarquias: 'Monarquias',
  oligarquias: 'Oligarquias',
  estruturas: 'Estruturas de Estado e Outros Sistemas',
};

const GOVERNMENTS = [
  // ---------------- DEMOCRACIAS ----------------
  { key: 'democracia_direta', name: 'Democracia Direta', category: 'democracias', icon: '🗳️',
    description: 'O povo vota diretamente nas decisões do reino.',
    traits: ['Alta participação popular', 'Decisões lentas', 'Forte legitimidade'],
    effects: { stability: 2, happiness: 4, economyMult: 0.98, growthMult: 1.0, corruption: -3, adminEfficiency: -2 } },
  { key: 'democracia_representativa', name: 'Democracia Representativa', category: 'democracias', icon: '🏛️',
    description: 'Representantes eleitos governam em nome do povo.',
    traits: ['Equilíbrio entre povo e governo', 'Estável a longo prazo'],
    effects: { stability: 4, happiness: 3, economyMult: 1.02, growthMult: 1.0, corruption: -2, adminEfficiency: 2 } },
  { key: 'presidencialismo', name: 'Presidencialismo', category: 'democracias', icon: '🎖️',
    description: 'Um presidente eleito concentra o poder executivo.',
    traits: ['Liderança forte e única', 'Decisões rápidas'],
    effects: { stability: 3, happiness: 1, economyMult: 1.03, growthMult: 1.0, corruption: 0, adminEfficiency: 3 } },
  { key: 'parlamentarismo', name: 'Parlamentarismo', category: 'democracias', icon: '📜',
    description: 'O parlamento escolhe e supervisiona o governo.',
    traits: ['Checks and balances fortes', 'Boa resposta a crises'],
    effects: { stability: 5, happiness: 2, economyMult: 1.0, growthMult: 1.0, corruption: -3, adminEfficiency: 1 } },
  { key: 'semipresidencialismo', name: 'Semipresidencialismo', category: 'democracias', icon: '⚖️',
    description: 'Poder dividido entre presidente e primeiro-ministro.',
    traits: ['Equilíbrio de poder', 'Flexibilidade política'],
    effects: { stability: 3, happiness: 2, economyMult: 1.01, growthMult: 1.0, corruption: -1, adminEfficiency: 1 } },

  // ---------------- AUTOCRACIAS E REGIMES AUTORITÁRIOS ----------------
  { key: 'ditadura', name: 'Ditadura', category: 'autocracias', icon: '✊',
    description: 'Um único líder controla o Estado sem oposição formal.',
    traits: ['Controle absoluto', 'Baixa participação popular', 'Forte repressão ao descontentamento'],
    effects: { stability: 6, happiness: -6, economyMult: 1.0, growthMult: 0.98, corruption: 6, adminEfficiency: 5 } },
  { key: 'totalitarismo', name: 'Totalitarismo', category: 'autocracias', icon: '🖤',
    description: 'O Estado controla todos os aspectos da vida do povo.',
    traits: ['Controle total', 'Vigilância extrema', 'Zero tolerância à dissidência'],
    effects: { stability: 8, happiness: -10, economyMult: 0.97, growthMult: 0.95, corruption: 8, adminEfficiency: 6 } },

  // ---------------- MONARQUIAS ----------------
  { key: 'monarquia_absoluta', name: 'Monarquia Absoluta', category: 'monarquias', icon: '👑',
    description: 'O poder é hereditário e totalmente centralizado no trono.',
    traits: ['Poder centralizado', 'Forte influência da família real', 'Administração unificada'],
    effects: { stability: 6, happiness: -2, economyMult: 1.0, growthMult: 1.0, corruption: 3, adminEfficiency: 4 } },
  { key: 'monarquia_constitucional', name: 'Monarquia Constitucional', category: 'monarquias', icon: '📘',
    description: 'O monarca reina, mas uma constituição limita seu poder.',
    traits: ['Tradição com moderação', 'Boa estabilidade'],
    effects: { stability: 5, happiness: 3, economyMult: 1.01, growthMult: 1.0, corruption: -1, adminEfficiency: 2 } },
  { key: 'monarquia_eletiva', name: 'Monarquia Eletiva', category: 'monarquias', icon: '🗝️',
    description: 'O monarca é escolhido por um colégio de nobres ou eleitores.',
    traits: ['Legitimidade por escolha', 'Sucessão pode gerar disputas'],
    effects: { stability: 2, happiness: 1, economyMult: 1.0, growthMult: 1.0, corruption: 1, adminEfficiency: 1 } },

  // ---------------- OLIGARQUIAS ----------------
  { key: 'aristocracia', name: 'Aristocracia', category: 'oligarquias', icon: '🎩',
    description: 'A nobreza governa com base em linhagem e tradição.',
    traits: ['Forte relação com nobres', 'Fraca relação com o povo comum'],
    effects: { stability: 3, happiness: -2, economyMult: 1.02, growthMult: 1.0, corruption: 2, adminEfficiency: 2 } },
  { key: 'plutocracia', name: 'Plutocracia', category: 'oligarquias', icon: '💰',
    description: 'Os mais ricos controlam as decisões do Estado.',
    traits: ['Forte relação com comerciantes', 'Alta desigualdade'],
    effects: { stability: -1, happiness: -3, economyMult: 1.08, growthMult: 1.0, corruption: 5, adminEfficiency: 2 } },
  { key: 'teocracia', name: 'Teocracia', category: 'oligarquias', icon: '⛪',
    description: 'Líderes religiosos governam em nome da fé.',
    traits: ['Forte influência religiosa', 'Alta lealdade dos fiéis'],
    effects: { stability: 5, happiness: 2, economyMult: 0.99, growthMult: 1.01, corruption: -1, adminEfficiency: 1 } },
  { key: 'tecnocracia', name: 'Tecnocracia', category: 'oligarquias', icon: '⚙️',
    description: 'Especialistas e engenheiros guiam as decisões do Estado.',
    traits: ['Alta eficiência administrativa', 'Foco em produtividade'],
    effects: { stability: 2, happiness: 0, economyMult: 1.04, growthMult: 1.0, corruption: -2, adminEfficiency: 6 } },
  { key: 'cleptocracia', name: 'Cleptocracia', category: 'oligarquias', icon: '🕵️',
    description: 'Os governantes desviam a riqueza do Estado para si mesmos.',
    traits: ['Alta corrupção', 'Baixa confiança popular'],
    effects: { stability: -3, happiness: -5, economyMult: 0.95, growthMult: 0.99, corruption: 10, adminEfficiency: -3 } },

  // ---------------- ESTRUTURAS DE ESTADO E OUTROS SISTEMAS ----------------
  { key: 'republica', name: 'República', category: 'estruturas', icon: '🏛️',
    description: 'O poder emana do povo através de instituições republicanas.',
    traits: ['Boa relação com comerciantes', 'Instituições fortes'],
    effects: { stability: 3, happiness: 2, economyMult: 1.03, growthMult: 1.0, corruption: -1, adminEfficiency: 2 } },
  { key: 'federacao', name: 'Federação', category: 'estruturas', icon: '🧩',
    description: 'O poder é dividido entre um governo central e regiões autônomas.',
    traits: ['Boa administração territorial', 'Maior autonomia regional'],
    effects: { stability: 3, happiness: 1, economyMult: 1.01, growthMult: 1.0, corruption: 0, adminEfficiency: 1 } },
  { key: 'anarquia', name: 'Anarquia', category: 'estruturas', icon: '🔥',
    description: 'Ausência de governo central formal.',
    traits: ['Liberdade total', 'Instabilidade extrema', 'Sem autoridade central'],
    effects: { stability: -10, happiness: 3, economyMult: 0.9, growthMult: 0.97, corruption: 4, adminEfficiency: -8 } },
  { key: 'imperio', name: 'Império', category: 'estruturas', icon: '⚔️',
    description: 'Um Estado expansionista construído sobre conquista e força militar.',
    traits: ['Forte capacidade militar', 'Administração de múltiplos povos', 'Prestígio internacional'],
    effects: { stability: 2, happiness: -1, economyMult: 1.02, growthMult: 1.0, corruption: 2, adminEfficiency: 3 } },
];

const BY_KEY = Object.fromEntries(GOVERNMENTS.map(g => [g.key, g]));

function getGovernment(key) {
  return BY_KEY[key] || null;
}

function isValidGovernment(key) {
  return !!BY_KEY[key];
}

module.exports = { GOVERNMENTS, CATEGORY_LABELS, getGovernment, isValidGovernment };
