// game/diplomacyCatalog.js
// Catalogo ESTATICO da diplomacia: tratados, diplomatas, presentes,
// eventos e decisoes com sorteio (mesmo padrao das outras fases), e
// titulos diplomaticos conquistados pelo historico real do reino.

const STANCES = [
  { max: 20, key: 'hostil', name: 'Hostil', icon: '💢' },
  { max: 35, key: 'desconfiado', name: 'Desconfiado', icon: '🤨' },
  { max: 50, key: 'cauteloso', name: 'Cauteloso', icon: '🧐' },
  { max: 65, key: 'neutro', name: 'Neutro', icon: '😐' },
  { max: 80, key: 'amigavel', name: 'Amigável', icon: '🙂' },
  { max: 101, key: 'aliado_potencial', name: 'Muito Amigável', icon: '😊' },
];

const TREATY_TYPES = {
  cessar_fogo: { name: 'Cessar-Fogo', icon: '🏳️', days: 30, cost: 0, minTrust: 0, onlyAtWar: true, desc: 'Suspende a guerra temporariamente, sem resolver as causas.', effects: {} },
  paz: { name: 'Tratado de Paz', icon: '🕊️', days: 0, cost: 100, minTrust: 0, onlyAtWar: true, desc: 'Encerra formalmente a guerra.', effects: {} },
  nao_agressao: { name: 'Pacto de Não Agressão', icon: '🤝', days: 180, cost: 80, minTrust: 30, desc: 'Reduz muito a chance de agressão ou guerra entre os reinos.', effects: { aggressionMult: 0.15 } },
  comercial: { name: 'Tratado Comercial', icon: '💰', days: 120, cost: 120, minTrust: 35, desc: 'Reduz tarifas nas rotas e caravanas com este reino.', effects: { tariffDelta: -6 } },
  livre_comercio: { name: 'Livre Comércio', icon: '🛒', days: 150, cost: 220, minTrust: 55, desc: 'Elimina praticamente todas as tarifas com este reino.', effects: { tariffDelta: -14 } },
  defesa: { name: 'Tratado de Defesa Mútua', icon: '🛡️', days: 200, cost: 300, minTrust: 60, desc: 'Em caso de guerra, a estabilidade do reino resiste melhor a ataques.', effects: { stabilityShield: 0.35 } },
  passagem: { name: 'Acordo de Passagem', icon: '🚪', days: 120, cost: 60, minTrust: 30, desc: 'Permite que expedições e caravanas atravessem o território com mais segurança.', effects: { travelSafety: 0.15 } },
  cientifico: { name: 'Tratado Científico', icon: '🔬', days: 150, cost: 150, minTrust: 45, desc: 'Acelera levemente a pesquisa através da troca de conhecimento.', effects: { knowledgePct: 5 } },
  cultural: { name: 'Tratado Cultural', icon: '🎭', days: 150, cost: 100, minTrust: 40, desc: 'Intercâmbio cultural aumenta a felicidade do reino.', effects: { happiness: 1 } },
  alianca: { name: 'Aliança', icon: '⚔️', days: 365, cost: 400, minTrust: 70, desc: 'O mais forte laço diplomático: defesa mútua, comércio livre e apoio mútuo em crises.', effects: { tariffDelta: -10, stabilityShield: 0.5, aggressionMult: 0.05 } },
  fronteira: { name: 'Tratado de Fronteiras', icon: '🗺️', days: 200, cost: 90, minTrust: 35, desc: 'Reconhece formalmente as fronteiras atuais, reduzindo disputas territoriais.', effects: { borderDisputeMult: 0.3 } },
  pesquisa: { name: 'Tratado de Pesquisa Conjunta', icon: '🔬', days: 150, cost: 180, minTrust: 50, desc: 'Pesquisadores dos dois reinos colaboram, acelerando a tecnologia.', effects: { knowledgePct: 8 } },
  magico: { name: 'Tratado Mágico', icon: '🔮', days: 150, cost: 200, minTrust: 50, desc: 'Permite intercâmbio de magos e conhecimento arcano entre os reinos.', effects: { manaPct: 6 } },
  vassalagem: { name: 'Tratado de Vassalagem', icon: '👑', days: 365, cost: 500, minTrust: 80, desc: 'Este reino se torna um protetorado: paga tributo, mas recebe proteção.', effects: { tariffDelta: -12, tributeGold: 15 } },
  extradicao: { name: 'Tratado de Extradição', icon: '🛂', days: 200, cost: 70, minTrust: 40, desc: 'Facilita a extradição de criminosos foragidos entre os dois reinos.', effects: { extraditionBonus: 20 } },
};

// ------------------------------------------------------------------
// Etapa 23: sancoes, casamento diplomatico, ajuda internacional,
// espionagem diplomatica dedicada, disputas de fronteira
// ------------------------------------------------------------------
const SANCTION_TYPES = {
  embargo_comercial: { name: 'Embargo Comercial', icon: '🚫', effect: { tariffDelta: 20 }, desc: 'Impõe tarifas pesadas ao comércio com este reino.' },
  bloqueio_portos: { name: 'Bloqueio de Portos', icon: '⚓', effect: { tariffDelta: 35 }, desc: 'Bloqueia rotas marítimas quase completamente.' },
  restricao_tecnologica: { name: 'Restrição Tecnológica', icon: '🔬', effect: { knowledgePct: -5 }, desc: 'Impede o compartilhamento de conhecimento com este reino.' },
  restricao_magica: { name: 'Restrição Mágica', icon: '🔮', effect: { manaPct: -5 }, desc: 'Proíbe o intercâmbio de recursos e conhecimento mágico.' },
};
const SANCTION_COST = 150;

const MARRIAGE_COST = 600;
const MARRIAGE_MIN_TRUST = 55;

const AID_TYPES = {
  ouro: { name: 'Ouro', icon: '💰', amounts: [100, 300, 600] },
  comida: { name: 'Comida', icon: '🌾', amounts: [200, 500, 1000] },
  tropas: { name: 'Tropas de Apoio', icon: '⚔️', amounts: [1, 1, 1] },
  medicos: { name: 'Médicos', icon: '⚕️', amounts: [1, 1, 1] },
};

const DIPLOMATIC_SPY_MISSIONS = {
  descobrir_tratados: { name: 'Descobrir Tratados Secretos', icon: '📜', cost: 120, desc: 'Revela os tratados e alianças ativas de um reino.' },
  sabotar_negociacao: { name: 'Sabotar Negociação', icon: '💣', cost: 200, desc: 'Reduz temporariamente a confiança entre o alvo e seus aliados.' },
  roubar_documentos: { name: 'Roubar Documentos Diplomáticos', icon: '🗂️', cost: 160, desc: 'Pode revelar informações valiosas, com risco de ser descoberto.' },
};

const BORDER_DISPUTE_CHANCE = 0.01;

const DIPLOMAT_SPECIALTIES = {
  diplomata: { name: 'Diplomata', icon: '🕊️', bonus: 'trust' },
  embaixador: { name: 'Embaixador', icon: '🎖️', bonus: 'embassy' },
  negociador: { name: 'Negociador', icon: '🤝', bonus: 'negotiation' },
  ministro: { name: 'Ministro das Relações Exteriores', icon: '📜', bonus: 'influence' },
  enviado_real: { name: 'Enviado Real', icon: '👑', bonus: 'trust' },
  mediador: { name: 'Mediador', icon: '⚖️', bonus: 'negotiation' },
};

const EMBASSY_LEVELS = [
  { level: 1, name: 'Escritório Diplomático', icon: '📋', cost: 200, trustPerDay: 0.06, reveal: false },
  { level: 2, name: 'Consulado', icon: '🏛️', cost: 350, trustPerDay: 0.1, reveal: true },
  { level: 3, name: 'Embaixada', icon: '🏰', cost: 550, trustPerDay: 0.16, reveal: true },
  { level: 4, name: 'Grande Embaixada', icon: '🏯', cost: 850, trustPerDay: 0.24, reveal: true },
];

const GIFT_TYPES = {
  ouro: { name: 'Presente em Ouro', icon: '💰', trustGain: (amt) => Math.min(8, amt / 40) },
  recursos: { name: 'Recursos', icon: '📦', trustGain: (amt) => Math.min(6, amt / 60) },
};

const AUTO_EVENTS = [
  { key: 'embaixador_chega', icon: '🎖️', text: ai => `Um embaixador de ${ai} chegou à corte com cumprimentos formais.`, effect: { trust: 2 } },
  { key: 'presente_estrangeiro', icon: '🎁', text: ai => `${ai} enviou um presente como gesto de boa vontade.`, effect: { trust: 3, gold: 40 } },
  { key: 'incidente_fronteira', icon: '⚠️', text: ai => `Um pequeno incidente de fronteira tensionou as relações com ${ai}.`, effect: { trust: -4 } },
  { key: 'elogio_publico', icon: '📢', text: ai => `${ai} elogiou publicamente as conquistas do seu reino.`, effect: { trust: 2, influence: 1 } },
  { key: 'boato_hostil', icon: '🗯️', text: ai => `Boatos hostis vindos de ${ai} circulam pela corte.`, effect: { trust: -3 } },
];

const DECISIONS = [
  { key: 'pedido_dinheiro', icon: '💰', title: ai => `${ai} pede ajuda financeira`, text: ai => `${ai} atravessa dificuldades e pede um empréstimo ao seu reino.`,
    options: [
      { key: 'ajudar', label: '💰 Conceder ajuda (150 ouro)', cost: { gold: 150 }, base: 100, good: { trust: 10, influence: 1 }, goodText: 'A ajuda é recebida com gratidão duradoura.' },
      { key: 'recusar', label: '❌ Recusar', base: 100, good: { trust: -4 }, goodText: 'A recusa é registrada com desagrado.' },
    ] },
  { key: 'pedido_alianca', icon: '⚔️', title: ai => `${ai} propõe uma aliança`, text: ai => `${ai} sugere formalizar uma aliança entre os dois reinos.`,
    options: [
      { key: 'aceitar', label: '⚔️ Considerar (abre negociação de tratado)', base: 100, good: { trust: 5 }, goodText: 'Você sinaliza interesse; negocie o tratado de Aliança na aba Tratados.' },
      { key: 'recusar', label: '❌ Recusar por ora', base: 100, good: { trust: -3 }, goodText: 'O reino entende, mas fica frustrado.' },
    ] },
  { key: 'ultimato', icon: '📯', title: ai => `Ultimato de ${ai}`, text: ai => `${ai} exige concessões, ameaçando romper relações.`,
    options: [
      { key: 'ceder', label: '💰 Ceder (100 ouro)', cost: { gold: 100 }, base: 100, good: { trust: 6 }, goodText: 'A concessão evita uma crise maior.' },
      { key: 'resistir', label: '🛡️ Resistir', base: 55, good: { trust: 2, influence: 1 }, bad: { trust: -12 }, goodText: 'A firmeza é respeitada.', badText: 'O ultimato piora as relações drasticamente.' },
    ] },
  { key: 'espionagem_descoberta', icon: '🕵️', title: ai => `Espiões de ${ai} descobertos`, text: ai => `Sua guarda descobriu espiões de ${ai} agindo no reino.`,
    options: [
      { key: 'expulsar', label: '🚪 Expulsar discretamente', base: 70, good: { trust: -2 }, bad: { trust: -10 }, goodText: 'Os espiões são expulsos sem alarde.', badText: 'O incidente vira escândalo público.' },
      { key: 'denunciar', label: '📢 Denunciar publicamente', base: 60, good: { trust: -8, influence: 2 }, bad: { trust: -18 }, goodText: 'A denúncia fortalece sua reputação, mas azeda a relação.', badText: 'A denúncia gera uma crise diplomática grave.' },
    ] },
];

const TITLES = [
  { key: 'potencia_diplomatica', name: 'Potência Diplomática', icon: '🌍', check: s => s.treatiesActive >= 5 },
  { key: 'grande_mediador', name: 'Grande Mediador', icon: '⚖️', check: s => s.peacesMediated >= 1 },
  { key: 'reino_prestigiado', name: 'Reino Prestigiado', icon: '🏅', check: s => s.prestige >= 50 },
  { key: 'guardiao_regional', name: 'Guardião Regional', icon: '🛡️', check: s => s.alliancesActive >= 2 },
  { key: 'centro_diplomatico', name: 'Centro Diplomático', icon: '🏛️', check: s => s.embassiesBuilt >= 4 },
];

// ------------------------------------------------------------------
// Etapa 24: organizacoes internacionais multiplas e votaveis, com peso
// de voto proporcional (influencia + poder militar + populacao)
// ------------------------------------------------------------------
const ORGANIZATIONS = {
  liga_comercial: { name: 'Liga Comercial', icon: '💰', desc: 'Reduz tarifas entre membros e facilita acordos comerciais.', minInfluence: 15, effect: { tariffDelta: -4 } },
  conselho_magico: { name: 'Conselho Mágico', icon: '🔮', desc: 'Reúne reinos com desenvolvimento arcano para trocar conhecimento.', minInfluence: 20, effect: { manaPct: 3 } },
  conselho_cientifico: { name: 'Conselho Científico', icon: '🔬', desc: 'Promove pesquisa conjunta entre os membros.', minInfluence: 20, effect: { knowledgePct: 3 } },
  tribunal_internacional: { name: 'Tribunal Internacional', icon: '⚖️', desc: 'Resolve disputas e facilita extradições entre membros.', minInfluence: 25, effect: { extraditionBonus: 10 } },
  uniao_militar: { name: 'União Militar', icon: '🛡️', desc: 'Aumenta a proteção coletiva dos membros contra agressão.', minInfluence: 30, effect: { stabilityShield: 0.15 } },
};

const RESOLUTION_TEMPLATES = {
  sancao_coletiva: { name: 'Sanção Coletiva', icon: '🚫', desc: 'Propõe que a organização sancione um reino-alvo em conjunto.', needsTarget: true },
  fundo_ajuda: { name: 'Fundo de Ajuda Mútua', icon: '🤲', desc: 'Propõe criar um fundo para ajudar membros em crise (custa ouro a todos os membros, inclusive você).', needsTarget: false, cost: 100 },
  admitir_membro: { name: 'Admitir Novo Membro', icon: '🤝', desc: 'Propõe convidar outro reino para a organização.', needsTarget: true },
  condenar_agressao: { name: 'Condenar Agressão', icon: '📢', desc: 'Condena formalmente um reino por quebra de tratado ou agressão.', needsTarget: true },
};
const RESOLUTION_VOTE_DAYS = 5;

// ------------------------------------------------------------------
// Etapa 24: refugiados e migracao internacional (sistema dedicado)
// ------------------------------------------------------------------
const REFUGEE_WAVE_CHANCE = 0.006; // por dia, por reino de IA em guerra ou com baixa estabilidade
const REFUGEE_SIZE_RANGE = [40, 260];

// ------------------------------------------------------------------
// Etapa 24: diplomacia municipal (pactos entre uma cidade do jogador e
// um reino de IA vizinho)
// ------------------------------------------------------------------
const CITY_PACT_COST = 120;
const CITY_PACT_EFFECT = { tariffDelta: -3, happiness: 0.3 };

module.exports = {
  STANCES, TREATY_TYPES, DIPLOMAT_SPECIALTIES, EMBASSY_LEVELS, GIFT_TYPES, AUTO_EVENTS, DECISIONS, TITLES,
  SANCTION_TYPES, SANCTION_COST, MARRIAGE_COST, MARRIAGE_MIN_TRUST, AID_TYPES, DIPLOMATIC_SPY_MISSIONS, BORDER_DISPUTE_CHANCE,
  ORGANIZATIONS, RESOLUTION_TEMPLATES, RESOLUTION_VOTE_DAYS, REFUGEE_WAVE_CHANCE, REFUGEE_SIZE_RANGE, CITY_PACT_COST, CITY_PACT_EFFECT,
};
