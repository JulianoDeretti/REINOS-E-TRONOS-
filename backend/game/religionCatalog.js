// game/religionCatalog.js
// Catalogo ESTATICO da camada de sociedade religiosa (Fase 25): tipos de
// religiao, dominios de divindades, doutrinas, hierarquias, ordens,
// milagres, reliquias e textos sagrados. Estende o sistema de religiao
// unica da Etapa 16/17 (culture_state) com varias religioes em disputa.

const RELIGION_TYPES = {
  monoteismo: { name: 'Monoteísmo', icon: '☝️' }, politeismo: { name: 'Politeísmo', icon: '🏛️' }, henoteismo: { name: 'Henoteísmo', icon: '🔱' },
  panteismo: { name: 'Panteísmo', icon: '🌌' }, animismo: { name: 'Animismo', icon: '🦌' }, culto_ancestral: { name: 'Culto Ancestral', icon: '🕯️' },
  culto_natureza: { name: 'Culto à Natureza', icon: '🌿' }, culto_solar: { name: 'Culto Solar', icon: '☀️' }, culto_lunar: { name: 'Culto Lunar', icon: '🌙' },
  culto_estelar: { name: 'Culto Estelar', icon: '⭐' }, culto_elemental: { name: 'Culto Elemental', icon: '🔥' }, culto_mortos: { name: 'Culto aos Mortos', icon: '💀' },
  culto_espiritos: { name: 'Culto aos Espíritos', icon: '👻' }, filosofica: { name: 'Religião Filosófica', icon: '📖' }, imperial: { name: 'Religião Imperial', icon: '👑' },
  tribal: { name: 'Religião Tribal', icon: '🪶' }, popular: { name: 'Religião Popular', icon: '🎎' }, mistica: { name: 'Religião Mística', icon: '🔮' },
  magica: { name: 'Religião Mágica', icon: '✨' }, draconica: { name: 'Religião Dracônica', icon: '🐉' }, celestial: { name: 'Religião Celestial', icon: '😇' },
  abissal: { name: 'Religião Abissal', icon: '😈' }, arcana: { name: 'Religião Arcana', icon: '🧙' }, profetas: { name: 'Religião de Profetas', icon: '📣' },
  santos: { name: 'Religião de Santos', icon: '😇' }, herois: { name: 'Religião de Heróis', icon: '🗡️' }, cosmica: { name: 'Entidades Cósmicas', icon: '🌠' },
};

// 40 dominios (com pequeno efeito, valores baixos para nao duplicar o sistema de dominios da Etapa 16)
const DEITY_DOMAINS = {
  guerra: ['Guerra', '⚔️', 'stability', 0.2], paz: ['Paz', '🕊️', 'happiness', 0.3], agricultura: ['Agricultura', '🌾', 'goldPct', 0.3], natureza: ['Natureza', '🌿', 'happiness', 0.25],
  morte: ['Morte', '💀', 'stability', 0.15], vida: ['Vida', '💚', 'happiness', 0.3], cura: ['Cura', '⚕️', 'happiness', 0.35], conhecimento: ['Conhecimento', '📚', 'knowledgePct', 0.6],
  magia: ['Magia', '🔮', 'manaPct', 0.4], fogo: ['Fogo', '🔥', 'goldPct', 0.2], agua: ['Água', '💧', 'happiness', 0.2], terra: ['Terra', '🪨', 'stability', 0.2],
  ar: ['Ar', '🌬️', 'goldPct', 0.2], luz: ['Luz', '✨', 'happiness', 0.3], trevas: ['Trevas', '🌑', 'stability', 0.1], justica: ['Justiça', '⚖️', 'stability', 0.35],
  comercio: ['Comércio', '💰', 'goldPct', 0.5], riqueza: ['Riqueza', '💎', 'goldPct', 0.45], pobreza: ['Pobreza', '🍂', 'happiness', 0.15], amor: ['Amor', '❤️', 'happiness', 0.35],
  familia: ['Família', '👪', 'stability', 0.25], fertilidade: ['Fertilidade', '🌱', 'goldPct', 0.25], caca: ['Caça', '🏹', 'goldPct', 0.2], viagens: ['Viagens', '🧭', 'goldPct', 0.3],
  mar: ['Mar', '🌊', 'goldPct', 0.3], tempestades: ['Tempestades', '⛈️', 'stability', 0.1], ciencia: ['Ciência', '🔬', 'knowledgePct', 0.6], arte: ['Arte', '🎨', 'happiness', 0.3],
  musica: ['Música', '🎵', 'happiness', 0.3], reis: ['Reis', '👑', 'stability', 0.4], reis_mortos: ['Reis Mortos', '⚰️', 'stability', 0.2], protecao: ['Proteção', '🛡️', 'stability', 0.35],
  destino: ['Destino', '🧵', 'stability', 0.2], tempo: ['Tempo', '⏳', 'knowledgePct', 0.3], espaco: ['Espaço', '🌀', 'manaPct', 0.3], estrelas: ['Estrelas', '⭐', 'knowledgePct', 0.35],
  lua: ['Lua', '🌙', 'happiness', 0.2], sol: ['Sol', '☀️', 'happiness', 0.3], espiritos: ['Espíritos', '👻', 'manaPct', 0.25], sonhos: ['Sonhos', '💭', 'happiness', 0.2],
  coragem: ['Coragem', '🦁', 'stability', 0.3], sabedoria: ['Sabedoria', '🦉', 'knowledgePct', 0.5],
};
const DEITY_SYL_A = ['Sol', 'Lyr', 'Mor', 'Ael', 'Thar', 'Vel', 'Ka', 'Ori', 'Nyx', 'Eld', 'Ur', 'Isa', 'Bor', 'Cae', 'Dra', 'Fen', 'Gal', 'Hel', 'Ith', 'Jor'];
const DEITY_SYL_B = ['aris', 'iel', 'gan', 'dor', 'thas', 'ora', 'mir', 'vyn', 'eth', 'ula', 'ion', 'ax', 'eon', 'ara', 'os', 'ys'];
const DEITY_TITLES = ['o Eterno', 'a Senhora das Marés', 'o Guardião', 'a Tecelã', 'o Vigilante', 'a Mãe de Todos', 'o Pai das Tempestades', 'a Luz Primeva', 'o Silencioso', 'a Dançarina das Estrelas'];

// Doutrinas (cada eixo tem 3 posturas; tudo com consequencia real). hostility = quanto a postura alimenta atrito com outras religioes
const DOCTRINES = {
  guerra: { name: 'Posição sobre a Guerra', icon: '⚔️', options: {
    pacifista: { name: 'Pacifista', mod: { stability: 0.3, happiness: 0.2 }, hostility: -0.2 }, defensiva: { name: 'Defensiva', mod: { stability: 0.15 }, hostility: 0 },
    sagrada: { name: 'Guerra Sagrada', mod: { stability: -0.2, combatPower: 0.05 }, hostility: 0.8 } } },
  riqueza: { name: 'Posição sobre a Riqueza', icon: '💰', options: {
    asceta: { name: 'Ascética', mod: { goldPct: -0.3, happiness: 0.2 }, hostility: 0 }, neutra: { name: 'Neutra', mod: {}, hostility: 0 },
    prosperidade: { name: 'Teologia da Prosperidade', mod: { goldPct: 0.4, happiness: -0.1 }, hostility: 0.1 } } },
  ciencia: { name: 'Posição sobre a Ciência', icon: '🔬', options: {
    apoia: { name: 'Apoia a ciência', mod: { knowledgePct: 1.2 }, hostility: -0.1 }, neutra: { name: 'Neutra', mod: {}, hostility: 0 },
    rejeita: { name: 'Rejeita a ciência', mod: { knowledgePct: -1, stability: 0.2 }, hostility: 0.4 } } },
  magia: { name: 'Posição sobre a Magia', icon: '🔮', options: {
    divina: { name: 'Magia é dom divino', mod: { manaPct: 0.5 }, hostility: 0.1 }, neutra: { name: 'Neutra', mod: {}, hostility: 0 },
    profana: { name: 'Magia é profana', mod: { manaPct: -0.4, stability: 0.1 }, hostility: 0.5 } } },
  estrangeiros: { name: 'Posição sobre Estrangeiros', icon: '🌍', options: {
    acolhe: { name: 'Acolhe estrangeiros', mod: { goldPct: 0.25 }, hostility: -0.3 }, neutra: { name: 'Neutra', mod: {}, hostility: 0 },
    hostil: { name: 'Desconfia de estrangeiros', mod: { stability: 0.1, goldPct: -0.2 }, hostility: 0.6 } } },
  familia: { name: 'Posição sobre a Família', icon: '👪', options: {
    tradicional: { name: 'Família tradicional', mod: { stability: 0.35 }, hostility: 0.1 }, livre: { name: 'Liberdade pessoal', mod: { happiness: 0.3 }, hostility: 0 },
    comunitaria: { name: 'Vida comunitária', mod: { happiness: 0.15, stability: 0.15 }, hostility: 0 } } },
  punicao: { name: 'Posição sobre Punições', icon: '⚖️', options: {
    clemente: { name: 'Clemente', mod: { happiness: 0.25, crime: 0.6 }, hostility: -0.1 }, justa: { name: 'Justa', mod: { stability: 0.2 }, hostility: 0 },
    severa: { name: 'Severa', mod: { crime: -0.8, happiness: -0.3 }, hostility: 0.3 } } },
  educacao: { name: 'Posição sobre a Educação', icon: '🎓', options: {
    universal: { name: 'Ensino para todos', mod: { knowledgePct: 0.8, happiness: 0.1 }, hostility: -0.1 }, clero: { name: 'Só o clero ensina', mod: { knowledgePct: 0.2 }, hostility: 0.1 },
    proibida: { name: 'Desencoraja o estudo', mod: { knowledgePct: -0.8, stability: 0.15 }, hostility: 0.3 } } },
  comercio: { name: 'Posição sobre o Comércio', icon: '🛒', options: {
    livre: { name: 'Comércio livre', mod: { goldPct: 0.3 }, hostility: 0 }, regulado: { name: 'Regulado pela fé', mod: { stability: 0.15, goldPct: 0.1 }, hostility: 0.1 },
    desconfiada: { name: 'Desconfia do lucro', mod: { goldPct: -0.2, happiness: 0.1 }, hostility: 0.1 } } },
};
const DEFAULT_DOCTRINES = { guerra: 'defensiva', riqueza: 'neutra', ciencia: 'neutra', magia: 'neutra', estrangeiros: 'neutra', familia: 'tradicional', punicao: 'justa', educacao: 'clero', comercio: 'regulado' };

// Hierarquias (modelos diferentes)
const HIERARCHIES = {
  simples: { name: 'Simples', ranks: ['Fiel', 'Pregador', 'Sacerdote', 'Líder Regional', 'Líder Nacional'], org: 0.8 },
  complexa: { name: 'Complexa', ranks: ['Fiel', 'Acólito', 'Sacerdote', 'Bispo', 'Arcebispo', 'Cardeal', 'Patriarca', 'Líder Máximo'], org: 1.3 },
  tribal: { name: 'Tribal', ranks: ['Membro', 'Ancião', 'Xamã', 'Grande Xamã'], org: 0.7 },
  profetica: { name: 'Profética', ranks: ['Discípulo', 'Pregador', 'Profeta', 'Profeta-Mor'], org: 1.0 },
  monastica: { name: 'Monástica', ranks: ['Noviço', 'Monge', 'Prior', 'Abade', 'Abade-Geral'], org: 1.1 },
};

const TOLERANCE_FACTOR = { liberdade: 0.4, parcial: 0.7, oficial: 1.0, restricao: 1.3, perseguicao: 1.7 };

// Ordens religiosas (12)
const ORDERS = {
  guardioes: { name: 'Ordem dos Guardiões', icon: '🛡️', cost: 300, mod: { crime: -0.6, stability: 0.15 }, desc: 'Protegem templos e fiéis.' },
  curadores: { name: 'Ordem dos Curadores', icon: '⚕️', cost: 320, mod: { happiness: 0.5 }, desc: 'Cuidam dos doentes em nome da fé.' },
  monges: { name: 'Ordem dos Monges', icon: '🧘', cost: 260, mod: { knowledgePct: 0.4, happiness: 0.2 }, desc: 'Vida contemplativa e estudo.' },
  cavaleiros: { name: 'Ordem dos Cavaleiros Sagrados', icon: '⚔️', cost: 450, mod: { stability: 0.4, combatPower: 0.03 }, desc: 'Guerreiros consagrados.' },
  escribas: { name: 'Ordem dos Escribas', icon: '✒️', cost: 280, mod: { knowledgePct: 0.7 }, desc: 'Copiam e preservam textos sagrados.' },
  peregrinos: { name: 'Ordem dos Peregrinos', icon: '🥾', cost: 240, mod: { goldPct: 0.3 }, desc: 'Guiam e hospedam peregrinos.' },
  relicarios: { name: 'Ordem dos Guardiões de Relíquias', icon: '🏺', cost: 350, mod: { stability: 0.2, goldPct: 0.15 }, desc: 'Protegem as relíquias contra roubo.' },
  magos_sacerdotes: { name: 'Ordem dos Magos Sacerdotes', icon: '🔮', cost: 500, mod: { manaPct: 0.6 }, desc: 'Unem fé e magia.' },
  inquisidores: { name: 'Ordem dos Inquisidores', icon: '🔥', cost: 380, mod: { crime: -0.5, stability: 0.3, happiness: -0.5 }, desc: 'Perseguem heresias e cultos secretos.' },
  missionarios: { name: 'Ordem dos Missionários', icon: '📣', cost: 270, mod: { goldPct: 0.1 }, desc: 'Espalham a fé (aumenta a conversão).', conversion: 0.15 },
  monges_guerreiros: { name: 'Ordem dos Monges Guerreiros', icon: '🥋', cost: 420, mod: { stability: 0.3, combatPower: 0.02 }, desc: 'Disciplina monástica e combate.' },
  profetas: { name: 'Ordem dos Profetas', icon: '📜', cost: 330, mod: { happiness: 0.3, stability: 0.1 }, desc: 'Interpretam sinais e profecias.', conversion: 0.08 },
};

// Milagres (12) -- sempre com sorteio
const MIRACLES = {
  cura: { name: 'Cura Milagrosa', icon: '⚕️', difficulty: 10, domain: 'cura', eff: { happiness: 1.5 }, prestige: 3 },
  chuva: { name: 'Chuva em Tempo de Seca', icon: '🌧️', difficulty: 15, domain: 'agua', eff: { food: 150 }, prestige: 3 },
  colheita: { name: 'Colheita Abundante', icon: '🌾', difficulty: 20, domain: 'agricultura', eff: { food: 300 }, prestige: 4 },
  protecao: { name: 'Proteção Divina', icon: '🛡️', difficulty: 15, domain: 'protecao', eff: { stability: 1.5 }, prestige: 3 },
  descoberta: { name: 'Descoberta Inspirada', icon: '💡', difficulty: 20, domain: 'conhecimento', eff: { gold: 120 }, prestige: 3 },
  visao: { name: 'Visão Profética', icon: '👁️', difficulty: 25, domain: 'destino', eff: { stability: 1, happiness: 0.5 }, prestige: 4 },
  aparicao: { name: 'Aparição', icon: '🌟', difficulty: 35, domain: 'luz', eff: { happiness: 2 }, prestige: 8 },
  recuperacao: { name: 'Recuperação de Doença', icon: '💚', difficulty: 18, domain: 'vida', eff: { happiness: 1 }, prestige: 3 },
  protecao_cidade: { name: 'Proteção da Cidade', icon: '🏰', difficulty: 25, domain: 'protecao', eff: { stability: 2 }, prestige: 5 },
  reliquia: { name: 'Revelação de Relíquia', icon: '🏺', difficulty: 30, domain: 'sabedoria', eff: {}, prestige: 5, relic: true },
  fenomeno: { name: 'Fenômeno Celeste', icon: '☄️', difficulty: 30, domain: 'estrelas', eff: { happiness: 2.5 }, prestige: 7 },
  desastre: { name: 'Proteção contra Desastre', icon: '⛈️', difficulty: 28, domain: 'tempestades', eff: { stability: 1.5, gold: 60 }, prestige: 5 },
};
const MIRACLE_COST = 60;

// Reliquias (procedurais: tipo x adjetivo x origem = centenas de combinacoes)
const RELIC_KINDS = ['Coroa', 'Espada', 'Escudo', 'Anel', 'Cajado', 'Livro', 'Osso', 'Estátua', 'Pedra', 'Cristal', 'Lança', 'Manto', 'Fragmento', 'Amuleto', 'Cálice', 'Sino'];
const RELIC_ADJ = ['Sagrada(o)', 'Ancestral', 'Luminosa(o)', 'Esquecida(o)', 'Abençoada(o)', 'Eterna(o)', 'Profética(o)', 'Chorosa(o)', 'Radiante', 'Silenciosa(o)', 'Flamejante', 'Gélida(o)'];
const RELIC_ORIGINS = ['do Primeiro Profeta', 'dos Santos Mártires', 'do Rei Esquecido', 'da Grande Peregrinação', 'do Templo Submerso', 'do Último Herói', 'da Aurora do Mundo', 'dos Anciãos', 'da Santa Fundadora', 'do Monte Sagrado'];
const RELIC_RARITIES = [
  { key: 'comum', name: 'Comum', icon: '⚪', chance: 0.4, power: 1 }, { key: 'rara', name: 'Rara', icon: '🔵', chance: 0.3, power: 2 },
  { key: 'epica', name: 'Épica', icon: '🟣', chance: 0.18, power: 3.5 }, { key: 'lendaria', name: 'Lendária', icon: '🟡', chance: 0.09, power: 6 },
  { key: 'divina', name: 'Divina', icon: '⭐', chance: 0.03, power: 10 },
];
const RELIC_SEARCH_COST = 180;
const FAKE_RELIC_CHANCE = 0.22;

const TEXT_KINDS = {
  livro_sagrado: { name: 'Livro Sagrado', icon: '📖', prefix: ['O Livro de', 'As Escrituras de', 'O Cânone de'] },
  manuscrito: { name: 'Manuscrito', icon: '📜', prefix: ['O Manuscrito de', 'Os Fólios de'] },
  profecia: { name: 'Profecia', icon: '🔮', prefix: ['A Profecia de', 'As Visões de'] },
  tratado: { name: 'Tratado Teológico', icon: '📘', prefix: ['O Tratado sobre', 'Meditações sobre'] },
  comentario: { name: 'Comentário', icon: '📝', prefix: ['Comentários a'] },
  registro: { name: 'Registro Histórico', icon: '🗂️', prefix: ['Crônicas de', 'Anais de'] },
  genealogia: { name: 'Genealogia Sagrada', icon: '🌳', prefix: ['A Linhagem de'] },
  proibido: { name: 'Texto Proibido', icon: '🚫', prefix: ['O Livro Negro de', 'Os Segredos de'] },
  perdido: { name: 'Texto Perdido', icon: '🕳️', prefix: ['O Cântico Perdido de'] },
};
const TEXT_SUBJECTS = ['Aurora', 'Cinzas', 'Marés', 'Estrelas', 'Raízes', 'Silêncio', 'Chama', 'Orvalho', 'Montanhas', 'Ventos', 'Sombras', 'Ouro', 'Sangue', 'Névoa', 'Trovão'];
const TEXT_COST = 120;

const SCHISM_NAMES = ['Igreja de {n}', 'Ordem Solar de {n}', 'Filhos do Amanhecer de {n}', 'Discípulos da Chama de {n}', 'Reforma de {n}', 'Caminho Renovado de {n}', 'Irmandade de {n}', 'Culto Dissidente de {n}'];
const CULT_NAMES = ['Círculo das Cinzas', 'Irmandade do Véu', 'Filhos da Lua Negra', 'Sociedade do Último Sino', 'Seita das Raízes Profundas', 'Ordem do Olho Aberto', 'Coro dos Esquecidos', 'Mão do Abismo', 'Culto da Fenda Estelar'];
const CULT_GOALS = ['influenciar o governo', 'realizar rituais proibidos', 'esconder artefatos antigos', 'recrutar os descontentes', 'despertar uma entidade antiga', 'provocar uma revolta'];
const RELIGION_NAME_PARTS = { a: ['Caminho', 'Ordem', 'Fé', 'Culto', 'Igreja', 'Irmandade', 'Doutrina'], b: ['da Luz', 'das Marés', 'dos Ancestrais', 'da Chama', 'do Silêncio', 'das Estrelas', 'da Terra Mãe', 'do Verbo', 'da Aurora'] };
const CUSTOM_RELIGION_COST = 400;

const ANCIENT_RELIGIONS = [
  { name: 'O Culto do Primeiro Rio', type: 'culto_elemental', domain: 'agua' }, { name: 'A Ordem das Sete Estrelas', type: 'culto_estelar', domain: 'estrelas' },
  { name: 'Os Filhos do Rei Dormente', type: 'culto_mortos', domain: 'reis_mortos' }, { name: 'A Fé do Grande Dragão', type: 'draconica', domain: 'fogo' },
  { name: 'O Coro dos Espíritos Antigos', type: 'culto_espiritos', domain: 'espiritos' }, { name: 'A Religião do Sol Caído', type: 'culto_solar', domain: 'sol' },
];

const CONFLICT_KINDS = {
  heresia: { name: 'Acusação de Heresia', icon: '🔥' }, disputa_sacerdotes: { name: 'Disputa entre Sacerdotes', icon: '🗣️' },
  disputa_templos: { name: 'Disputa entre Templos', icon: '⛪' }, religiao_ciencia: { name: 'Religião × Ciência', icon: '🔬' },
  religiao_magia: { name: 'Religião × Magia', icon: '🔮' }, revolta_religiosa: { name: 'Revolta Religiosa', icon: '⚔️' },
  intolerancia: { name: 'Onda de Intolerância', icon: '😠' },
};

module.exports = {
  RELIGION_TYPES, DEITY_DOMAINS, DEITY_SYL_A, DEITY_SYL_B, DEITY_TITLES, DOCTRINES, DEFAULT_DOCTRINES, HIERARCHIES, TOLERANCE_FACTOR,
  ORDERS, MIRACLES, MIRACLE_COST, RELIC_KINDS, RELIC_ADJ, RELIC_ORIGINS, RELIC_RARITIES, RELIC_SEARCH_COST, FAKE_RELIC_CHANCE,
  TEXT_KINDS, TEXT_SUBJECTS, TEXT_COST, SCHISM_NAMES, CULT_NAMES, CULT_GOALS, RELIGION_NAME_PARTS, CUSTOM_RELIGION_COST, ANCIENT_RELIGIONS, CONFLICT_KINDS,
};
