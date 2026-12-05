// game/charactersCatalog.js
// Gera a populacao inicial de personagens importantes do reino, cada um
// com atributos, personalidade e uma biografia gerada por template --
// nao sao apenas nomes soltos, sao fichas completas prontas para ficar
// mais ricas conforme o reino vive sua historia (Etapa 3, secoes 12-17).

const ROLES = [
  { role: 'Conselheira Real', icon: '🧠', sex: 'F', primaryAttrs: ['administracao', 'diplomacia', 'conhecimento'] },
  { role: 'Mestre de Obras', icon: '🛠️', sex: 'M', primaryAttrs: ['construcao', 'engenharia', 'lideranca'] },
  { role: 'Capitão da Guarda', icon: '🛡️', sex: 'M', primaryAttrs: ['combate', 'estrategia', 'coragem'] },
  { role: 'Mercador', icon: '💰', sex: 'M', primaryAttrs: ['comercio', 'diplomacia'] },
  { role: 'Ferreiro', icon: '🔨', sex: 'M', primaryAttrs: ['construcao', 'engenharia'] },
  { role: 'Agricultora', icon: '🌾', sex: 'F', primaryAttrs: ['agricultura', 'lideranca'] },
  { role: 'Sacerdote', icon: '⛪', sex: 'M', primaryAttrs: ['religiao', 'diplomacia'] },
  { role: 'Médica', icon: '⚕️', sex: 'F', primaryAttrs: ['medicina', 'conhecimento'] },
  { role: 'Professor', icon: '📚', sex: 'M', primaryAttrs: ['conhecimento', 'diplomacia'] },
  { role: 'Administradora', icon: '🗂️', sex: 'F', primaryAttrs: ['administracao', 'comercio'] },
  { role: 'Banqueiro', icon: '🏦', sex: 'M', primaryAttrs: ['comercio', 'administracao'] },
  { role: 'Nobre', icon: '🎩', sex: 'M', primaryAttrs: ['influencia', 'diplomacia'] },
  { role: 'Artesã', icon: '🎨', sex: 'F', primaryAttrs: ['construcao', 'comercio'] },
  { role: 'Engenheiro', icon: '⚙️', sex: 'M', primaryAttrs: ['engenharia', 'construcao'] },
  { role: 'Exploradora', icon: '🧭', sex: 'F', primaryAttrs: ['estrategia', 'coragem'] },
  { role: 'Escriba', icon: '🖋️', sex: 'M', primaryAttrs: ['conhecimento', 'administracao'] },
  { role: 'Guarda Veterano', icon: '🗡️', sex: 'M', primaryAttrs: ['combate', 'lealdade'] },
  { role: 'Líder Religiosa', icon: '🕊️', sex: 'F', primaryAttrs: ['religiao', 'influencia'] },
  { role: 'Mestre Comerciante', icon: '🐫', sex: 'M', primaryAttrs: ['comercio', 'estrategia'] },
  { role: 'Governador Local', icon: '🏘️', sex: 'M', primaryAttrs: ['administracao', 'lideranca'] },
];

const ATTRIBUTE_LABELS = {
  administracao: 'Administração', lideranca: 'Liderança', comercio: 'Comércio',
  construcao: 'Construção', agricultura: 'Agricultura', conhecimento: 'Conhecimento',
  diplomacia: 'Diplomacia', estrategia: 'Estratégia', combate: 'Combate',
  espionagem: 'Espionagem', religiao: 'Religião', medicina: 'Medicina',
  engenharia: 'Engenharia', influencia: 'Influência', coragem: 'Coragem', lealdade: 'Lealdade',
};
const ALL_ATTRS = Object.keys(ATTRIBUTE_LABELS);

const PERSONALITIES = [
  'Ambicioso', 'Leal', 'Honesto', 'Ganancioso', 'Corajoso', 'Cauteloso', 'Generoso', 'Cruel',
  'Diplomático', 'Orgulhoso', 'Humilde', 'Religioso', 'Racional', 'Impulsivo', 'Pacífico',
  'Militarista', 'Comerciante nato', 'Tradicionalista', 'Inovador', 'Reservado', 'Carismático', 'Desconfiado',
];

const FEMALE_NAMES = ['Elandra', 'Miriel', 'Sansa', 'Brienne', 'Elowen', 'Isolde', 'Rowena', 'Seraphina', 'Talia', 'Vesper', 'Wren', 'Yselle', 'Ophira', 'Nerys', 'Calantha'];
const MALE_NAMES = ['Bram', 'Cedric', 'Doran', 'Edric', 'Garrick', 'Hollis', 'Ivor', 'Joren', 'Kellan', 'Lucan', 'Magnus', 'Osric', 'Quinlan', 'Roderic', 'Thaddeus'];
const SURNAMES = ['Vosk', 'Cardoso', 'Thorne', 'Ashford', 'Blackwood', 'Hollow', 'Fenwick', 'Marsh', 'Sterling', 'Ravenscroft', 'Wynter', 'Graves', 'Hartley', 'Corvin', 'Fairweather', 'Stonebrook', 'Ellery', 'Duskwood', 'Ironhall', 'Moorland'];
const BIRTHPLACES = ['uma pequena vila próxima à capital', 'uma aldeia de pescadores na costa', 'um vilarejo entre as montanhas', 'uma fazenda isolada nos arredores', 'uma cidade portuária distante', 'um povoado nas fronteiras do reino', 'a própria capital', 'uma vila de artesãos'];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

function rollAttributes(primaryAttrs) {
  const attrs = {};
  for (const key of ALL_ATTRS) {
    const isPrimary = primaryAttrs.includes(key);
    attrs[key] = isPrimary ? randInt(55, 90) : randInt(15, 55);
  }
  return attrs;
}

const BIO_OPENERS = [
  (name, birthplace) => `Nascido(a) em ${birthplace}, ${name} demonstrou desde cedo talento para além do comum.`,
  (name, birthplace) => `${name} veio ao mundo em ${birthplace}, onde passou a infância observando o funcionamento das coisas ao seu redor.`,
  (name, birthplace) => `Pouco se sabia sobre ${name} até que deixou ${birthplace} em busca de um propósito maior.`,
];
const BIO_PERSONALITY = {
  Ambicioso: (name) => `${name} sempre almejou mais do que a vida simples lhe oferecia.`,
  Leal: (name) => `A lealdade de ${name} é conhecida por todos que já trabalharam ao seu lado.`,
  Honesto: (name) => `${name} nunca escondeu suas opiniões, mesmo quando isso lhe custou favores.`,
  Ganancioso: (name) => `Poucos negam que ${name} tem um olho afiado para oportunidades — e lucro.`,
  Corajoso: (name) => `${name} nunca recuou diante do perigo, e isso já lhe rendeu tanto glória quanto cicatrizes.`,
  Cauteloso: (name) => `${name} prefere pensar duas vezes antes de agir uma.`,
  Generoso: (name) => `Diz-se que ${name} jamais deixou um pedido de ajuda sem resposta.`,
  Cruel: (name) => `Há quem evite cruzar o caminho de ${name} sem necessidade.`,
  Diplomático: (name) => `${name} tem o dom raro de fazer aliados até entre rivais.`,
  Orgulhoso: (name) => `${name} carrega a cabeça erguida, mesmo nos dias mais difíceis.`,
  Humilde: (name) => `Apesar de suas conquistas, ${name} prefere não chamar atenção para si.`,
  Religioso: (name) => `A fé guia praticamente todas as decisões de ${name}.`,
  Racional: (name) => `${name} confia mais em números e fatos do que em intuição.`,
  Impulsivo: (name) => `${name} age primeiro e pensa depois — para o bem ou para o mal.`,
  Pacífico: (name) => `${name} evita o conflito sempre que existe outra saída.`,
  Militarista: (name) => `${name} acredita que um reino forte precisa, acima de tudo, de uma boa defesa.`,
  'Comerciante nato': (name) => `${name} nunca perde a chance de fechar um bom negócio.`,
  Tradicionalista: (name) => `${name} valoriza os costumes antigos do reino acima de qualquer moda passageira.`,
  Inovador: (name) => `${name} está sempre em busca de uma forma melhor de fazer as coisas.`,
  Reservado: (name) => `${name} fala pouco, mas quando fala, todos escutam.`,
  Carismático: (name) => `${name} raramente entra em um salão sem conquistar alguns admiradores.`,
  Desconfiado: (name) => `${name} prefere verificar tudo duas vezes antes de confiar em alguém.`,
};
const BIO_CLOSERS = [
  (name, role) => `Com o tempo, ${name} acabou por se tornar ${roleArticle(role)} do reino.`,
  (name, role) => `Foi assim que ${name} conquistou seu lugar como ${roleArticle(role)}.`,
  (name, role) => `Hoje, ${name} serve o reino como ${roleArticle(role)}, e sua história ainda está sendo escrita.`,
];
function roleArticle(role) {
  const feminine = /a$|ã$|esa$/i.test(role.split(' ')[0]) || /^(Conselheira|Administradora|Exploradora|Líder|Artesã|Agricultora|Médica)/.test(role);
  return (feminine ? 'a ' : 'o ') + role;
}

function generateBio(name, role, birthplace, personality) {
  const opener = pick(BIO_OPENERS)(name, birthplace);
  const personalityLine = (BIO_PERSONALITY[personality] || (() => ''))(name);
  const closer = pick(BIO_CLOSERS)(name, role);
  return `${opener} ${personalityLine} ${closer}`;
}

/**
 * Gera a populacao inicial de personagens de um reino recem-fundado.
 * O governante (ja definido na criacao do reino) tambem ganha uma ficha.
 */
function generateStartingCharacters(rulerName) {
  const characters = [];

  characters.push({
    name: rulerName, role: 'Governante', icon: '👑',
    age: randInt(28, 55), sex: pick(['M', 'F']),
    personality: pick(PERSONALITIES),
    attributes: rollAttributes(['lideranca', 'diplomacia', 'estrategia']),
    loyalty: 100, reputation: randInt(55, 75), wealth: randInt(200, 500), influence: randInt(70, 95),
    birthplace: 'a capital do reino', status: 'ativo',
  });

  for (const roleDef of ROLES) {
    const sex = roleDef.sex;
    const firstName = sex === 'F' ? pick(FEMALE_NAMES) : pick(MALE_NAMES);
    const name = `${firstName} ${pick(SURNAMES)}`;
    const birthplace = pick(BIRTHPLACES);
    const personality = pick(PERSONALITIES);
    characters.push({
      name, role: roleDef.role, icon: roleDef.icon,
      age: randInt(20, 65), sex, personality,
      attributes: rollAttributes(roleDef.primaryAttrs),
      loyalty: randInt(50, 90), reputation: randInt(30, 70),
      wealth: randInt(10, 200), influence: randInt(10, 60),
      birthplace, status: 'ativo',
      bio: generateBio(name, roleDef.role, birthplace, personality),
    });
  }

  // a ficha do governante usa um gerador de bio proprio (sem "nascido em")
  characters[0].bio = `${rulerName} assumiu o trono determinado(a) a construir algo duradouro. ` +
    `${(BIO_PERSONALITY[characters[0].personality] || (() => ''))(rulerName)} ` +
    `A história do reino, a partir de agora, é também a sua história.`;

  return characters;
}

// Papeis "comuns" usados para personagens que entram/saem do reino
// conforme a populacao cresce ou diminui (ver Etapa 6). Diferente dos 20
// papeis "importantes" acima, que sao fixos e nunca somem.
const COMMON_ROLES = [
  { role: 'Agricultor', icon: '🌾', sex: 'M', primaryAttrs: ['agricultura'] },
  { role: 'Agricultora', icon: '🌾', sex: 'F', primaryAttrs: ['agricultura'] },
  { role: 'Comerciante', icon: '🛒', sex: 'M', primaryAttrs: ['comercio'] },
  { role: 'Comerciante', icon: '🛒', sex: 'F', primaryAttrs: ['comercio'] },
  { role: 'Artesão', icon: '🔨', sex: 'M', primaryAttrs: ['construcao'] },
  { role: 'Artesã', icon: '🔨', sex: 'F', primaryAttrs: ['construcao'] },
  { role: 'Trabalhador', icon: '👷', sex: 'M', primaryAttrs: ['construcao', 'lideranca'] },
  { role: 'Trabalhadora', icon: '👷', sex: 'F', primaryAttrs: ['construcao', 'lideranca'] },
  { role: 'Guarda', icon: '🛡️', sex: 'M', primaryAttrs: ['combate'] },
  { role: 'Guarda', icon: '🛡️', sex: 'F', primaryAttrs: ['combate'] },
  { role: 'Pescador', icon: '🎣', sex: 'M', primaryAttrs: ['agricultura'] },
  { role: 'Lenhador', icon: '🪓', sex: 'M', primaryAttrs: ['construcao'] },
  { role: 'Estudioso', icon: '📖', sex: 'M', primaryAttrs: ['conhecimento'] },
  { role: 'Estudiosa', icon: '📖', sex: 'F', primaryAttrs: ['conhecimento'] },
  { role: 'Aprendiz', icon: '🧑‍🎓', sex: 'M', primaryAttrs: ['conhecimento', 'construcao'] },
];

/** Gera um unico cidadao comum (usado quando a populacao cresce). */
function generateCitizen() {
  const roleDef = pick(COMMON_ROLES);
  const firstName = roleDef.sex === 'F' ? pick(FEMALE_NAMES) : pick(MALE_NAMES);
  const name = `${firstName} ${pick(SURNAMES)}`;
  const birthplace = pick(BIRTHPLACES);
  const personality = pick(PERSONALITIES);
  return {
    name, role: roleDef.role, icon: roleDef.icon,
    age: randInt(18, 55), sex: roleDef.sex, personality,
    attributes: rollAttributes(roleDef.primaryAttrs),
    loyalty: randInt(40, 80), reputation: randInt(20, 55),
    wealth: randInt(5, 80), influence: randInt(2, 25),
    birthplace, status: 'ativo',
    bio: generateBio(name, roleDef.role, birthplace, personality),
  };
}

module.exports = {
  ROLES, COMMON_ROLES, ATTRIBUTE_LABELS, ALL_ATTRS, PERSONALITIES,
  generateStartingCharacters, generateCitizen, generateBio, pick, randInt,
};
