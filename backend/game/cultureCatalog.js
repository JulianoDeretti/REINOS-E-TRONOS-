// game/cultureCatalog.js
// Catalogo ESTATICO de religiao, cultura e entretenimento: religioes
// pre-definidas com dominio e visao de mundo, niveis de tolerancia,
// sacerdotes, artistas e obras, festivais (com risco de dar errado, como
// em todas as fases anteriores) e eventos comemorativos para monumentos.

// ------------------------------------------------------------------
// Dominios divinos: cada um da um pequeno efeito mecanico real
// ------------------------------------------------------------------
const DOMAINS = {
  guerra: { name: 'Guerra', icon: '⚔️', effect: { aggressionShield: 0.08 } },
  agricultura: { name: 'Agricultura', icon: '🌾', effect: { foodPct: 4 } },
  natureza: { name: 'Natureza', icon: '🌿', effect: { woodPct: 3, happiness: 0.3 } },
  mar: { name: 'Mar', icon: '🌊', effect: { goldPct: 2 } },
  conhecimento: { name: 'Conhecimento', icon: '📚', effect: { knowledgePct: 5 } },
  comercio: { name: 'Comércio', icon: '💰', effect: { goldPct: 3 } },
  riqueza: { name: 'Riqueza', icon: '💎', effect: { goldPct: 2, happiness: 0.3 } },
  justica: { name: 'Justiça', icon: '⚖️', effect: { corruption: -2 } },
  vida_morte: { name: 'Vida e Morte', icon: '💀', effect: { health: 4 } },
  cura: { name: 'Cura', icon: '💚', effect: { health: 6 } },
  magia: { name: 'Magia', icon: '🔮', effect: { manaPct: 6 } },
  artes: { name: 'Artes', icon: '🎨', effect: { happiness: 0.6 } },
};

// ------------------------------------------------------------------
// Religioes pre-definidas: o jogador funda uma (ligada ao reino, como o
// nome do governante). Cada uma tem 1-2 dominios e uma postura diante de
// guerra/comercio/ciencia/magia que reforça o efeito do dominio.
// ------------------------------------------------------------------
const RELIGIONS = [
  { key: 'luz_eterna', name: 'A Luz Eterna', deity: 'Solaris', icon: '☀️', domains: ['conhecimento', 'justica'], stance: 'favoravel à ciência e à justiça' },
  { key: 'chamas_forja', name: 'As Chamas da Forja', deity: 'Vulkarn', icon: '🔥', domains: ['guerra', 'artes'], stance: 'venera a bravura e o trabalho manual' },
  { key: 'aguas_profundas', name: 'As Águas Profundas', deity: 'Nerion', icon: '🌊', domains: ['mar', 'comercio'], stance: 'favorece navegação e comércio' },
  { key: 'grande_teia', name: 'A Grande Teia da Vida', deity: 'Sylvane', icon: '🌿', domains: ['natureza', 'agricultura'], stance: 'reverencia a natureza e a colheita' },
  { key: 'circulo_arcano', name: 'O Círculo Arcano', deity: 'Mystara', icon: '🔮', domains: ['magia', 'conhecimento'], stance: 'estuda os mistérios arcanos' },
  { key: 'mao_dourada', name: 'A Mão Dourada', deity: 'Aurellius', icon: '💰', domains: ['riqueza', 'comercio'], stance: 'valoriza prosperidade e negócios' },
  { key: 'irmandade_silenciosa', name: 'A Irmandade Silenciosa', deity: 'Umbros', icon: '💀', domains: ['vida_morte', 'justica'], stance: 'honra os ancestrais e a ordem' },
  { key: 'fonte_pura', name: 'A Fonte Pura', deity: 'Lyriel', icon: '💚', domains: ['cura', 'natureza'], stance: 'dedica-se à cura e ao bem-estar' },
  { key: 'punho_ferro', name: 'O Punho de Ferro', deity: 'Kragmar', icon: '⚔️', domains: ['guerra', 'riqueza'], stance: 'crê que a força garante a prosperidade' },
  { key: 'musa_eterna', name: 'A Musa Eterna', deity: 'Calliope', icon: '🎨', domains: ['artes', 'conhecimento'], stance: 'celebra a beleza e a expressão' },
];

// ------------------------------------------------------------------
// Tolerancia religiosa: politica do governo (como uma lei simplificada)
// ------------------------------------------------------------------
const TOLERANCE_LEVELS = {
  liberdade: { name: 'Liberdade Religiosa', icon: '🕊️', happiness: 1.2, followerGrowth: 0.6, stability: -0.2, corruption: 0 },
  parcial: { name: 'Tolerância Parcial', icon: '🤝', happiness: 0.4, followerGrowth: 1, stability: 0, corruption: 0 },
  oficial: { name: 'Religião Oficial', icon: '⛪', happiness: -0.3, followerGrowth: 1.6, stability: 0.6, corruption: 0.3 },
  restricao: { name: 'Restrição a Minorias', icon: '🚫', happiness: -1, followerGrowth: 2, stability: 0.3, corruption: 0.6 },
  perseguicao: { name: 'Perseguição Religiosa', icon: '🔥', happiness: -2.2, followerGrowth: 2.6, stability: -1, corruption: 1 },
};

// ------------------------------------------------------------------
// Sacerdotes: cargos por experiencia (como um "rank" automatico)
// ------------------------------------------------------------------
const PRIEST_RANKS = [
  { min: 0, key: 'sacerdote', name: 'Sacerdote', icon: '🙏' },
  { min: 40, key: 'bispo', name: 'Bispo', icon: '⛪' },
  { min: 90, key: 'sumo_sacerdote', name: 'Sumo Sacerdote', icon: '👳' },
];

// ------------------------------------------------------------------
// Artistas e obras
// ------------------------------------------------------------------
const ARTIST_SPECIALTIES = {
  pintor: { name: 'Pintor', icon: '🎨', works: ['Retrato', 'Paisagem', 'Afresco'] },
  escultor: { name: 'Escultor', icon: '🗿', works: ['Busto', 'Estátua', 'Baixo-relevo'] },
  escritor: { name: 'Escritor', icon: '📖', works: ['Romance', 'Crônica', 'Poema Épico'] },
  musico: { name: 'Músico', icon: '🎻', works: ['Sinfonia', 'Balada', 'Hino'] },
  arquiteto: { name: 'Arquiteto', icon: '📐', works: ['Projeto', 'Fachada', 'Jardim'] },
};
const ARTWORK_QUALITY = [
  { key: 'comum', name: 'Comum', mult: 1, chance: 0.5 },
  { key: 'notavel', name: 'Notável', mult: 2.2, chance: 0.35 },
  { key: 'obra_prima', name: 'Obra-Prima', mult: 4.5, chance: 0.15 },
];

// ------------------------------------------------------------------
// Festivais: custo, duracao (efeito imediato, nao continuo), e riscos
// ------------------------------------------------------------------
const FESTIVAL_TYPES = {
  colheita: { name: 'Festival da Colheita', icon: '🌾', cost: 150, base: { happiness: 3, gold: 80 } },
  religioso: { name: 'Festival Religioso', icon: '⛪', cost: 200, base: { happiness: 3, faith: 5 } },
  real: { name: 'Festival Real', icon: '👑', cost: 350, base: { happiness: 4, influence: 2 } },
  militar: { name: 'Celebração Militar', icon: '⚔️', cost: 250, base: { happiness: 2, stability: 1.5 } },
  primavera: { name: 'Festa da Primavera', icon: '🌸', cost: 150, base: { happiness: 3, growth: 0.2 } },
  lua: { name: 'Festival da Lua', icon: '🌙', cost: 180, base: { happiness: 2, manaPct: 3 } },
  vinho: { name: 'Festival do Vinho', icon: '🍷', cost: 220, base: { happiness: 3, gold: 100 } },
  fundacao: { name: 'Dia da Fundação', icon: '🏰', cost: 300, base: { happiness: 4, stability: 1 } },
  vitoria: { name: 'Comemoração de Vitória', icon: '🏆', cost: 200, base: { happiness: 3, influence: 1.5 } },
  lanternas: { name: 'Festival das Lanternas', icon: '🏮', cost: 170, base: { happiness: 3, gold: 60 } },
};
const FESTIVAL_RISKS = [
  { key: 'sucesso_estrondoso', chance: 0.2, mult: 1.8, text: 'O festival foi um sucesso estrondoso, lembrado por anos!' },
  { key: 'normal', chance: 0.45, mult: 1, text: 'O festival correu bem, como esperado.' },
  { key: 'chuva', chance: 0.15, mult: 0.5, text: 'A chuva atrapalhou parte das celebrações.' },
  { key: 'poucos_visitantes', chance: 0.1, mult: 0.6, text: 'Poucos visitantes compareceram este ano.' },
  { key: 'incidente', chance: 0.07, mult: 0.3, text: 'Um pequeno incidente (briga, incêndio controlado) manchou o evento.' },
  { key: 'sabotagem', chance: 0.03, mult: -0.5, text: 'O festival foi SABOTADO — o prejuízo superou o investimento!' },
];

// ------------------------------------------------------------------
// Eventos comemorativos para dedicar um monumento (requer 'monumento' ou
// 'estatua' ativos). O jogador escolhe qual feito celebrar.
// ------------------------------------------------------------------
function achievementOptions(snapshot) {
  const opts = [];
  if (snapshot.battlesWon > 0) opts.push({ key: 'vitoria_militar', icon: '⚔️', label: `Vitórias em batalha (${snapshot.battlesWon})`, effect: { stability: 1 } });
  if (snapshot.territoriesConquered > 0) opts.push({ key: 'conquista', icon: '🗺️', label: `Territórios conquistados (${snapshot.territoriesConquered})`, effect: { happiness: 1, influence: 1 } });
  if (snapshot.treatiesSigned > 0) opts.push({ key: 'diplomacia', icon: '🕊️', label: `Tratados diplomáticos (${snapshot.treatiesSigned})`, effect: { influence: 2 } });
  if (snapshot.techsDone > 0) opts.push({ key: 'ciencia', icon: '🔬', label: `Avanços tecnológicos (${snapshot.techsDone})`, effect: { knowledgePct: 3 } });
  if (snapshot.sitesInvestigated > 0) opts.push({ key: 'exploracao', icon: '🧭', label: `Descobertas de exploração (${snapshot.sitesInvestigated})`, effect: { happiness: 1 } });
  opts.push({ key: 'fundacao', icon: '🏰', label: 'A fundação do próprio reino', effect: { happiness: 1, stability: 0.5 } });
  return opts;
}


// ------------------------------------------------------------------
// Etapa 17: idiomas, culturas regionais, sincretismo, missionarios,
// peregrinacoes e espionagem cultural
// ------------------------------------------------------------------
const LANGUAGES = [
  { key: 'altfalar', name: 'Altfalar', icon: '🗣️', origin: 'línguas do norte montanhoso' },
  { key: 'meridiano', name: 'Meridiano', icon: '🗣️', origin: 'línguas costeiras e comerciais' },
  { key: 'silvano_antigo', name: 'Silvano Antigo', icon: '🗣️', origin: 'línguas florestais ancestrais' },
  { key: 'runa_arcana', name: 'Runa Arcana', icon: '🗣️', origin: 'línguas mágicas e eruditas' },
  { key: 'comum_das_estradas', name: 'Comum das Estradas', icon: '🗣️', origin: 'língua franca dos mercadores' },
  { key: 'dialeto_desertico', name: 'Dialeto Desértico', icon: '🗣️', origin: 'línguas nômades do deserto' },
];
// Efeito de conhecer um idioma estrangeiro: melhora negociacao/comercio com quem o fala
const LANGUAGE_BONUS = { negotiationBonus: 0.05, tariffDelta: -2 };

// Cultura regional: apenas exibicao/identidade por bioma da cidade (nao move a mecanica de sistemas existentes)
const REGIONAL_CULTURES = {
  montanha: { name: 'Cultura Montanhosa', icon: '⛰️', trait: 'resiliente e mineradora' },
  colina: { name: 'Cultura Montanhosa', icon: '⛰️', trait: 'resiliente e mineradora' },
  floresta: { name: 'Cultura Florestal', icon: '🌲', trait: 'caçadora e conectada à natureza' },
  selva: { name: 'Cultura Florestal', icon: '🌲', trait: 'caçadora e conectada à natureza' },
  costa: { name: 'Cultura Marítima', icon: '⚓', trait: 'navegadora e comerciante' },
  oceano: { name: 'Cultura Marítima', icon: '⚓', trait: 'navegadora e comerciante' },
  deserto: { name: 'Cultura Nômade', icon: '🐫', trait: 'errante e resistente' },
  planicie: { name: 'Cultura Agrícola', icon: '🌾', trait: 'ligada à terra e à colheita' },
  vale: { name: 'Cultura Agrícola', icon: '🌾', trait: 'ligada à terra e à colheita' },
  pantano: { name: 'Cultura Ribeirinha', icon: '🐊', trait: 'adaptada às águas difíceis' },
  tundra: { name: 'Cultura do Gelo', icon: '❄️', trait: 'dura e comunitária' },
  congelada: { name: 'Cultura do Gelo', icon: '❄️', trait: 'dura e comunitária' },
  vulcanica: { name: 'Cultura da Forja', icon: '🔥', trait: 'ligada ao fogo e ao metal' },
  magico: { name: 'Cultura Arcana', icon: '🔮', trait: 'fascinada pelo místico' },
  antigas: { name: 'Cultura Ancestral', icon: '🏛️', trait: 'reverente ao passado' },
  ruinas: { name: 'Cultura Ancestral', icon: '🏛️', trait: 'reverente ao passado' },
};
function regionalCultureOf(terrain) { return REGIONAL_CULTURES[terrain] || { name: 'Cultura Real', icon: '👑', trait: 'segue os costumes da capital' }; }

// Sincretismo: crencas locais que podem surgir quando ha contato com outra fe
const SYNCRETIC_NAMES = ['O Culto do Rio Silencioso', 'A Vigília das Cinzas', 'Os Guardiões do Primeiro Sopro', 'A Irmandade da Colheita Dourada', 'O Sussurro das Marés', 'Os Filhos da Pedra Viva'];
const SYNCRETIC_EFFECTS = [{ happiness: 0.4 }, { stability: 0.3 }, { goldPct: 1 }, { knowledgePct: 1.5 }];

// Missionarios: enviados a um reino de IA para tentar espalhar a fe (negociacao tematica)
const MISSIONARY_BASE_CHANCE = 45;
// Peregrinacao: viagem interna a uma relíquia/templo consagrado do proprio reino
const PILGRIMAGE_COST = 100;
const PILGRIMAGE_DAYS = 6;

// Espionagem cultural dedicada
const CULTURAL_SPY_MISSIONS = {
  inspirar: { name: 'Inspirar Artista Rival', icon: '🎭', cost: 180, desc: 'Tenta atrair a lealdade de um artista talentoso de outro reino.' },
  propaganda: { name: 'Espalhar Propaganda', icon: '📜', cost: 150, desc: 'Espalha boatos favoráveis ao seu reino na corte de outro povo.' },
  furtar_obra: { name: 'Furtar Obra de Arte', icon: '🖼️', cost: 220, desc: 'Tenta roubar uma obra de valor do reino-alvo.' },
};

module.exports = {
  DOMAINS, RELIGIONS, TOLERANCE_LEVELS, PRIEST_RANKS, ARTIST_SPECIALTIES, ARTWORK_QUALITY, FESTIVAL_TYPES, FESTIVAL_RISKS, achievementOptions,
  LANGUAGES, LANGUAGE_BONUS, REGIONAL_CULTURES, regionalCultureOf, SYNCRETIC_NAMES, SYNCRETIC_EFFECTS,
  MISSIONARY_BASE_CHANCE, PILGRIMAGE_COST, PILGRIMAGE_DAYS, CULTURAL_SPY_MISSIONS,
};
