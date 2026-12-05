// game/dynastyCatalog.js
// Catalogo ESTATICO de dinastias: personalidades, educacao, titulos de
// nobreza, tipos de familia, leis de sucessao e doencas hereditarias.

const STAT_KEYS = ['administracao', 'diplomacia', 'militar', 'economia', 'religiao', 'ciencia', 'magia', 'carisma'];
const STAT_LABELS = {
  administracao: '🏛️ Administração', diplomacia: '🕊️ Diplomacia', militar: '⚔️ Militar', economia: '💰 Economia',
  religiao: '⛪ Religião', ciencia: '🔬 Ciência', magia: '🔮 Magia', carisma: '😊 Carisma',
};

// Personalidades (27) com efeito pequeno e real quando a pessoa governa
const PERSONALITIES = {
  ambicioso: { name: 'Ambicioso', icon: '🔥', mod: { goldPct: 0.6, stability: -0.3 } },
  generoso: { name: 'Generoso', icon: '🤲', mod: { happiness: 0.6, goldPct: -0.3 } },
  cruel: { name: 'Cruel', icon: '🗡️', mod: { stability: 0.5, happiness: -0.8 } },
  justo: { name: 'Justo', icon: '⚖️', mod: { stability: 0.5, happiness: 0.3 } },
  inteligente: { name: 'Inteligente', icon: '🧠', mod: { knowledgePct: 1.5 } },
  impulsivo: { name: 'Impulsivo', icon: '⚡', mod: { stability: -0.5 } },
  calmo: { name: 'Calmo', icon: '🍃', mod: { stability: 0.4 } },
  estrategico: { name: 'Estratégico', icon: '♟️', mod: { goldPct: 0.3, stability: 0.2 } },
  diplomatico: { name: 'Diplomático', icon: '🤝', mod: { happiness: 0.2, stability: 0.3 } },
  militarista: { name: 'Militarista', icon: '🛡️', mod: { stability: 0.2, happiness: -0.3 } },
  pacifista: { name: 'Pacifista', icon: '🕊️', mod: { happiness: 0.5 } },
  religioso: { name: 'Religioso', icon: '⛪', mod: { happiness: 0.3, knowledgePct: -0.5 } },
  cetico: { name: 'Cético', icon: '🧐', mod: { knowledgePct: 1 } },
  ganancioso: { name: 'Ganancioso', icon: '💎', mod: { goldPct: 0.9, happiness: -0.5 } },
  leal: { name: 'Leal', icon: '🛡️', mod: { stability: 0.5 } },
  traicoeiro: { name: 'Traiçoeiro', icon: '🐍', mod: { stability: -0.7, goldPct: 0.3 } },
  corajoso: { name: 'Corajoso', icon: '🦁', mod: { stability: 0.2 } },
  covarde: { name: 'Covarde', icon: '🐇', mod: { stability: -0.3 } },
  curioso: { name: 'Curioso', icon: '🔭', mod: { knowledgePct: 2 } },
  autoritario: { name: 'Autoritário', icon: '👑', mod: { stability: 0.7, happiness: -0.6 } },
  popular: { name: 'Popular', icon: '🎉', mod: { happiness: 0.8 } },
  manipulador: { name: 'Manipulador', icon: '🎭', mod: { goldPct: 0.4, stability: -0.2 } },
  carismatico: { name: 'Carismático', icon: '✨', mod: { happiness: 0.5, stability: 0.3 } },
  reservado: { name: 'Reservado', icon: '🤫', mod: { happiness: -0.2, stability: 0.2 } },
  visionario: { name: 'Visionário', icon: '🌅', mod: { knowledgePct: 1.5, goldPct: 0.3 } },
  tradicionalista: { name: 'Tradicionalista', icon: '📜', mod: { stability: 0.6, knowledgePct: -0.8 } },
  reformista: { name: 'Reformista', icon: '🛠️', mod: { knowledgePct: 1, stability: -0.4 } },
};

// Educacao: cada area treina uma estatistica
const EDUCATION_AREAS = {
  politica: { name: 'Política e Administração', icon: '🏛️', stat: 'administracao' },
  economia: { name: 'Economia e Comércio', icon: '💰', stat: 'economia' },
  diplomacia: { name: 'Diplomacia', icon: '🕊️', stat: 'diplomacia' },
  guerra: { name: 'Estratégia e Guerra', icon: '⚔️', stat: 'militar' },
  religiao: { name: 'Religião', icon: '⛪', stat: 'religiao' },
  ciencia: { name: 'Ciência e Tecnologia', icon: '🔬', stat: 'ciencia' },
  magia: { name: 'Magia', icon: '🔮', stat: 'magia' },
  lideranca: { name: 'Liderança e Cultura', icon: '👑', stat: 'carisma' },
};
const EDUCATION_COST = 80;

// Titulos de nobreza (rank crescente). tribute = ouro por ciclo de 5 dias quando a casa e leal.
const NOBLE_TITLES = [
  { rank: 1, key: 'barao', m: 'Barão', f: 'Baronesa', icon: '🛡️', cost: 120, tribute: 4 },
  { rank: 2, key: 'visconde', m: 'Visconde', f: 'Viscondessa', icon: '🏰', cost: 200, tribute: 7 },
  { rank: 3, key: 'conde', m: 'Conde', f: 'Condessa', icon: '🏰', cost: 320, tribute: 11 },
  { rank: 4, key: 'marques', m: 'Marquês', f: 'Marquesa', icon: '⚜️', cost: 500, tribute: 16 },
  { rank: 5, key: 'duque', m: 'Duque', f: 'Duquesa', icon: '⚜️', cost: 800, tribute: 24 },
  { rank: 6, key: 'principe', m: 'Príncipe', f: 'Princesa', icon: '👑', cost: 0, tribute: 0, royalOnly: true },
];
const titleByKey = Object.fromEntries(NOBLE_TITLES.map(t => [t.key, t]));
function titleName(key, sex) { const t = titleByKey[key]; return t ? (sex === 'F' ? t.f : t.m) : null; }

const FAMILY_KINDS = {
  real: { name: 'Família Real', icon: '👑', effect: {} },
  nobre: { name: 'Casa Nobre', icon: '🏰', effect: { stability: 0.25 } },
  comercial: { name: 'Família Comerciante', icon: '💰', effect: { goldPct: 0.35 } },
  militar: { name: 'Família Militar', icon: '⚔️', effect: { stability: 0.3 } },
  religiosa: { name: 'Família Religiosa', icon: '⛪', effect: { happiness: 0.25 } },
  magica: { name: 'Linhagem Mágica', icon: '🔮', effect: { manaPct: 0.5 } },
  cientifica: { name: 'Família Científica', icon: '🔬', effect: { knowledgePct: 0.6 } },
  comum: { name: 'Família Comum', icon: '🏡', effect: {} },
};
const FOUND_FAMILY_COST = 150;
const FAMILY_SYMBOLS = ['🦁', '🐺', '🦅', '🐉', '🌹', '⚓', '🗡️', '🛡️', '🌾', '🔥', '🌙', '⭐', '🦌', '🐻'];
const FAMILY_ORIGINS = ['antigos senhores das colinas', 'mercadores vindos do litoral', 'veteranos de uma velha guerra', 'sacerdotes de um templo esquecido', 'estudiosos da biblioteca real', 'camponeses enriquecidos', 'exilados de outro reino', 'ferreiros e artesãos'];

const DISEASES = {
  hemofilia: { name: 'Hemofilia', hereditary: true, healthPenalty: 25 },
  fragilidade: { name: 'Fragilidade Hereditária', hereditary: true, healthPenalty: 15 },
  melancolia: { name: 'Melancolia Real', hereditary: true, healthPenalty: 12 },
  febre_pantano: { name: 'Febre do Pântano', hereditary: false, healthPenalty: 20 },
  peste_leve: { name: 'Peste Leve', hereditary: false, healthPenalty: 18 },
  maldicao_arcana: { name: 'Maldição Arcana', hereditary: false, healthPenalty: 22 },
};

// Lei de sucessao por governo (tecnica explicada no ⓘ)
const SUCCESSION_LAWS = {
  primogenitura: { name: 'Primogenitura', desc: 'O filho legítimo mais velho herda, sem distinção de sexo.' },
  primogenitura_masculina: { name: 'Primogenitura Masculina', desc: 'Filhos homens têm precedência; filhas só herdam se não houver filhos.' },
  merito: { name: 'Sucessão por Mérito', desc: 'O descendente mais capaz (soma das habilidades) é preferido.' },
  religiosa: { name: 'Sucessão Religiosa', desc: 'O clero prefere o herdeiro de maior devoção e conhecimento religioso.' },
  nobreza: { name: 'Votação da Nobreza', desc: 'As casas nobres escolhem entre os descendentes pelo apoio e prestígio.' },
  eleicao: { name: 'Eleição', desc: 'O governo é eleito; a família não tem direito automático ao poder.' },
  militar: { name: 'Sucessão Militar', desc: 'O poder cabe a quem tem mais apoio militar.' },
};
const LAW_BY_GOVERNMENT = {
  monarquia_absoluta: 'primogenitura_masculina', imperio: 'primogenitura', monarquia_constitucional: 'primogenitura',
  aristocracia: 'nobreza', teocracia: 'religiosa', monarquia_eletiva: 'eleicao', democracia_direta: 'eleicao',
  democracia_representativa: 'eleicao', parlamentarismo: 'eleicao', semipresidencialismo: 'eleicao', presidencialismo: 'eleicao',
  republica: 'eleicao', federacao: 'eleicao',
};
function lawFor(government) { return LAW_BY_GOVERNMENT[government] || 'militar'; }

const MALE_NAMES = ['Aldric', 'Bertram', 'Corwin', 'Dorian', 'Edmund', 'Faolan', 'Godric', 'Hadrian', 'Ivar', 'Jorin', 'Kael', 'Leofric', 'Merek', 'Osric', 'Piers', 'Roderic', 'Theron', 'Ulric', 'Wystan'];
const FEMALE_NAMES = ['Adela', 'Brenna', 'Cassia', 'Delia', 'Elowen', 'Freya', 'Gwenna', 'Helena', 'Isolde', 'Jessa', 'Lyra', 'Maren', 'Nerys', 'Orla', 'Rowena', 'Sigrid', 'Thea', 'Ysolde'];
const SURNAMES = ['Voss', 'Marsh', 'Sterling', 'Blackwood', 'Ashford', 'Thorne', 'Hale', 'Greymont', 'Dunmore', 'Falkner', 'Ravenscar', 'Whitlock', 'Stormvale', 'Ironwood', 'Coldwater', 'Aldermere', 'Brightwater', 'Crowhurst', 'Eastwick', 'Highcliff', 'Moorland', 'Northcott', 'Oakhaven', 'Redfern'];

const LIFE_STAGES = [
  { max: 2, name: 'Bebê', icon: '👶' }, { max: 11, name: 'Criança', icon: '🧒' }, { max: 17, name: 'Adolescente', icon: '🧑' },
  { max: 29, name: 'Jovem', icon: '🧑' }, { max: 49, name: 'Adulto', icon: '🧔' }, { max: 64, name: 'Adulto Maduro', icon: '👨' }, { max: 200, name: 'Idoso', icon: '👴' },
];
function stageOf(age) { return LIFE_STAGES.find(s => age <= s.max) || LIFE_STAGES[LIFE_STAGES.length - 1]; }

module.exports = {
  STAT_KEYS, STAT_LABELS, PERSONALITIES, EDUCATION_AREAS, EDUCATION_COST, NOBLE_TITLES, titleByKey, titleName,
  FAMILY_KINDS, FOUND_FAMILY_COST, FAMILY_SYMBOLS, FAMILY_ORIGINS, DISEASES, SUCCESSION_LAWS, lawFor,
  MALE_NAMES, FEMALE_NAMES, SURNAMES, stageOf,
};
