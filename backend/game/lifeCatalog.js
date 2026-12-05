// game/lifeCatalog.js — tracos, narrativa e familia dos personagens (Etapa 29)

// eff: loyalty = deriva da lealdade por ciclo; rep = ganho de reputacao; wealth = ganho; scandal/promo/romance = vies de eventos
const TRAITS = {
  leal_ate_a_morte: { name: 'Leal até a Morte', icon: '🛡️', desc: 'Raramente trai a coroa, mesmo em tempos difíceis.', eff: { loyalty: 0.6 } },
  ambicioso: { name: 'Ambicioso', icon: '🔥', desc: 'Quer subir sempre; promoções são mais prováveis, mas a lealdade oscila.', eff: { promo: 2, loyalty: -0.2 } },
  avarento: { name: 'Avarento', icon: '💰', desc: 'Acumula riqueza e valoriza presentes em ouro.', eff: { wealth: 3, gift: 1.5 } },
  generoso: { name: 'Generoso', icon: '🤲', desc: 'Divide o que tem e é querido pelo povo.', eff: { rep: 0.3, wealth: -1 } },
  corajoso: { name: 'Corajoso', icon: '🦁', desc: 'Não recua diante do perigo.', eff: { rep: 0.2 } },
  covarde: { name: 'Covarde', icon: '🐇', desc: 'Foge de confusão e evita riscos.', eff: { rep: -0.2 } },
  curioso: { name: 'Curioso', icon: '🔎', desc: 'Faz perguntas demais e descobre segredos alheios.', eff: { secrets: 1.5 } },
  reservado: { name: 'Reservado', icon: '🤐', desc: 'Guarda os segredos a sete chaves.', eff: { secrets: -1 } },
  carismatico: { name: 'Carismático', icon: '✨', desc: 'Faz amigos com facilidade.', eff: { bond: 2, rep: 0.2 } },
  rancoroso: { name: 'Rancoroso', icon: '🗡️', desc: 'Nunca esquece uma ofensa; rivalidades duram.', eff: { rival: 2 } },
  boemio: { name: 'Boêmio', icon: '🍷', desc: 'Vive nas tavernas; escândalos são mais frequentes.', eff: { scandal: 2, mood: 4 } },
  devoto: { name: 'Devoto', icon: '🙏', desc: 'Guiado pela fé em cada decisão.', eff: { loyalty: 0.2, mood: 2 } },
  racional: { name: 'Racional', icon: '🧮', desc: 'Pesa cada decisão com frieza.', eff: { promo: 1 } },
  impulsivo: { name: 'Impulsivo', icon: '⚡', desc: 'Age antes de pensar; vive crises e reviravoltas.', eff: { scandal: 1, romance: 1 } },
  romantico: { name: 'Romântico', icon: '💘', desc: 'Apaixona-se com facilidade.', eff: { romance: 2.5 } },
  orgulhoso: { name: 'Orgulhoso', icon: '🦚', desc: 'Não aceita ser contrariado em público.', eff: { loyalty: -0.2, rival: 1 } },
  humilde: { name: 'Humilde', icon: '🌱', desc: 'Trabalha em silêncio, sem buscar fama.', eff: { rep: 0.1, scandal: -1 } },
  trabalhador: { name: 'Trabalhador', icon: '⚒️', desc: 'Dedica-se ao ofício de sol a sol.', eff: { wealth: 1.5, promo: 1 } },
  preguicoso: { name: 'Preguiçoso', icon: '😴', desc: 'Faz o mínimo possível.', eff: { wealth: -1, promo: -1 } },
  honesto: { name: 'Honesto', icon: '⚖️', desc: 'Incapaz de mentir; reputação sólida.', eff: { rep: 0.3, scandal: -1 } },
  mentiroso: { name: 'Mentiroso', icon: '🎭', desc: 'Conta histórias convenientes — e guarda muitos segredos.', eff: { secrets: 2, scandal: 1 } },
  desconfiado: { name: 'Desconfiado', icon: '👁️', desc: 'Vê traição em todo lugar; é difícil conquistar sua confiança.', eff: { gift: -0.5, bond: -1 } },
  curandeiro_nato: { name: 'Mãos de Cura', icon: '🌿', desc: 'Sabe aliviar dores dos outros.', eff: { rep: 0.2, mood: 1 } },
  saudavel: { name: 'Saudável', icon: '💪', desc: 'Adoece pouco e se recupera rápido.', eff: { health: 1.5 } },
  fragil: { name: 'Frágil', icon: '🥀', desc: 'Adoece com facilidade.', eff: { health: -1.5 } },
  sortudo: { name: 'Sortudo', icon: '🍀', desc: 'A fortuna costuma lhe sorrir.', eff: { lucky: 1.5 } },
  azarado: { name: 'Azarado', icon: '🌧️', desc: 'Se algo pode dar errado, dá.', eff: { lucky: -1.5 } },
  estudioso: { name: 'Estudioso', icon: '📚', desc: 'Passa as noites entre livros e pergaminhos.', eff: { promo: 0.5, mood: 1 } },
  patriota: { name: 'Patriota', icon: '🏴', desc: 'Ama o reino acima de tudo.', eff: { loyalty: 0.5 } },
  mercenario: { name: 'Mercenário', icon: '🪙', desc: 'Serve a quem paga melhor.', eff: { loyalty: -0.5, gift: 1.2 } },
  protetor: { name: 'Protetor da Família', icon: '🏡', desc: 'Tudo que faz é pelos seus.', eff: { family: 1.5 } },
};
const PERSONALITY_TRAITS = {
  Ambicioso: ['ambicioso', 'racional', 'orgulhoso'], Leal: ['leal_ate_a_morte', 'patriota', 'honesto'], Honesto: ['honesto', 'humilde', 'racional'],
  Ganancioso: ['avarento', 'mercenario', 'mentiroso'], Corajoso: ['corajoso', 'impulsivo', 'protetor'], Cauteloso: ['desconfiado', 'reservado', 'racional'],
  Generoso: ['generoso', 'carismatico', 'curandeiro_nato'], Cruel: ['rancoroso', 'orgulhoso', 'mentiroso'], Diplomático: ['carismatico', 'racional', 'curioso'],
  Orgulhoso: ['orgulhoso', 'ambicioso', 'rancoroso'], Humilde: ['humilde', 'trabalhador', 'devoto'], Religioso: ['devoto', 'humilde', 'patriota'],
  Racional: ['racional', 'estudioso', 'reservado'], Impulsivo: ['impulsivo', 'romantico', 'boemio'], Pacífico: ['humilde', 'generoso', 'curandeiro_nato'],
  Militarista: ['corajoso', 'patriota', 'orgulhoso'], 'Comerciante nato': ['avarento', 'carismatico', 'trabalhador'], Tradicionalista: ['patriota', 'devoto', 'protetor'],
  Inovador: ['curioso', 'estudioso', 'ambicioso'], Reservado: ['reservado', 'desconfiado', 'estudioso'], Carismático: ['carismatico', 'romantico', 'boemio'], Desconfiado: ['desconfiado', 'reservado', 'rancoroso'],
};

const MALE = ['Bram', 'Cedric', 'Doran', 'Edric', 'Garrick', 'Hollis', 'Ivor', 'Joren', 'Kellan', 'Lucan', 'Magnus', 'Osric', 'Quinlan', 'Roderic', 'Thaddeus', 'Ulric', 'Wystan', 'Alaric', 'Bertram', 'Corwin', 'Dunstan', 'Emeric', 'Fenwick', 'Godwin', 'Harlan'];
const FEMALE = ['Elandra', 'Miriel', 'Sansa', 'Brienne', 'Elowen', 'Isolde', 'Rowena', 'Seraphina', 'Talia', 'Vesper', 'Wren', 'Yselle', 'Ophira', 'Nerys', 'Alina', 'Brigid', 'Cora', 'Dahlia', 'Edda', 'Freya', 'Gwenna', 'Hilda', 'Ilse', 'Joanna', 'Lysa'];
const CHILD_NOTES = ['aprendiz do ofício da família', 'estuda com o clérigo da vila', 'ajuda na lavoura', 'sonha em ser soldado', 'é o orgulho dos pais', 'adora histórias de viagens', 'ainda brinca nas ruas', 'cuida dos animais da casa'];
const PARENT_OCC = { Ferreiro: ['Ferreiro', 'Ferreiro', 'Mineiro'], 'Mestre de Obras': ['Pedreiro', 'Carpinteiro', 'Pedreiro'], Mercador: ['Mercador', 'Tecelão', 'Estalajadeiro'], Sacerdote: ['Sacristão', 'Camponês', 'Escriba'], 'Capitão da Guarda': ['Soldado', 'Sargento', 'Camponês'], 'Guarda Veterano': ['Soldado', 'Camponês', 'Caçador'] };
const GENERIC_OCC = ['Camponês', 'Pescador', 'Tecelão', 'Pastor', 'Moleiro', 'Padeiro', 'Carpinteiro', 'Curtidor', 'Estalajadeiro', 'Lenhador', 'Oleiro', 'Parteira', 'Costureira', 'Cervejeiro'];
const SPOUSE_OCC = ['Tecelã', 'Padeiro', 'Comerciante', 'Curandeiro', 'Escriba', 'Fazendeiro', 'Bordadeira', 'Taberneiro', 'Cervejeira', 'Artesão', 'Cantora'];

const CHILDHOOD = [
  'A infância foi de pouco pão e muito trabalho, mas {pron} nunca reclamava.', 'Cresceu correndo pelos campos e ouvindo as histórias dos mais velhos ao redor da fogueira.',
  'Perdeu um irmão cedo, numa doença que varreu a região, e carrega esse luto até hoje.', 'Era uma criança curiosa demais: desmontava tudo que encontrava para ver como funcionava.',
  'Foi criado{a} quase sempre pela avó, que lhe ensinou provérbios e superstições.', 'Passou a infância em meio a rumores de guerra na fronteira, aprendendo cedo a desconfiar de estranhos.',
  'Teve uma infância confortável para os padrões locais, com direito a aprender as primeiras letras.', 'Fugiu de casa aos nove anos e voltou três dias depois, faminto e orgulhoso da aventura.',
  'Aprendeu a nadar nas águas geladas do rio e a nunca temer a correnteza.', 'Era conhecido{a} na aldeia por cantar durante o trabalho, o que irritava e encantava os vizinhos.',
];
const ROLE_YOUTH = {
  'Conselheira Real': 'Estudou leis e genealogias com um velho escriba, até ser notada por um nobre que a levou para a corte.',
  'Mestre de Obras': 'Começou carregando pedras numa obra e subiu até chefiar equipes inteiras de pedreiros.',
  'Capitão da Guarda': 'Entrou para a guarda ainda adolescente e foi promovido após uma noite em que defendeu o portão sozinho.',
  Mercador: 'Aprendeu a barganhar nas feiras desde pequeno e fez fortuna em sua primeira caravana.',
  Ferreiro: 'Passou a juventude diante da forja, aprendendo a ouvir o metal antes de martelá-lo.',
  Agricultora: 'Aprendeu a ler o céu e a terra com a mãe e recuperou campos que todos davam como perdidos.',
  Sacerdote: 'Serviu como noviço num pequeno templo e ficou conhecido por consolar doentes e moribundos.',
  Médica: 'Foi aprendiz de uma curandeira e viu de perto como a ignorância custava vidas; decidiu mudar isso.',
  Professor: 'Ensinou crianças a ler em troca de comida antes de ser reconhecido por sua paciência.',
  Administradora: 'Corrigia as contas do mercado local por diversão, até ser contratada para fazê-lo de verdade.',
  Banqueiro: 'Emprestou suas primeiras moedas a um vizinho e viu que dinheiro bem emprestado volta com filhos.',
  Nobre: 'Cresceu entre salões e intrigas, aprendendo que sorrisos custam mais que espadas.',
  Artesã: 'Suas peças começaram a ser vendidas na feira e logo despertaram a inveja dos mestres mais velhos.',
  Engenheiro: 'Construía engenhocas com sucata e foi tirado da miséria quando uma delas salvou um moinho.',
  Exploradora: 'Mapeava a floresta ao redor da aldeia e sonhava com o que haveria depois do último morro.',
  Escriba: 'Copiou manuscritos à luz de velas até a vista cansar, e sabe de cor mais histórias do que gostaria.',
  'Guarda Veterano': 'Serviu em duas campanhas e carrega cicatrizes e uma disciplina que nunca o abandonou.',
  'Líder Religiosa': 'Pregava nas praças e, aos poucos, reuniu seguidores que a chamaram de guia.',
  'Mestre Comerciante': 'Atravessou desertos e mares em caravanas e conhece cada pedágio de memória.',
  'Governador Local': 'Foi juiz de paz numa vila violenta e a pacificou sem derramar sangue, para espanto de todos.',
};
const ARRIVAL = [
  'Chegou ao reino atraído{a} pelas histórias de oportunidades e logo conquistou um lugar de confiança.', 'Veio de longe, fugindo de dívidas antigas, e encontrou aqui uma segunda chance.',
  'Foi convidado{a} pessoalmente pela coroa depois que sua fama chegou à capital.', 'Nasceu aqui e nunca quis partir; cada pedra do reino lhe é familiar.',
  'Acompanhou uma caravana até a capital e decidiu ficar quando viu o que podia construir.', 'Chegou ferido{a} e foi acolhido{a} por uma família local; nunca esqueceu o gesto.',
];
const MOTTOS = ['Quem planta paciência colhe respeito.', 'Palavra dada, dívida paga.', 'A noite é longa, mas o dia sempre volta.', 'O que não se mede não se melhora.', 'Pedra sobre pedra, um reino se ergue.', 'Melhor um inimigo claro que um amigo incerto.', 'O ouro vai e vem; o nome fica.', 'Quem escuta, governa.', 'Nem todo silêncio é ausência.', 'Cada ferida ensina, cada cicatriz lembra.'];
const HOBBIES = ['coleciona moedas antigas', 'toca flauta ao entardecer', 'caça aos fins de semana', 'joga xadrez nas tavernas', 'cultiva rosas raras', 'escreve poemas em segredo', 'esculpe pequenas estátuas de madeira', 'observa as estrelas', 'cozinha para os vizinhos', 'treina cães de caça', 'pesca ao amanhecer', 'colecionando mapas'];
const FEARS = ['teme a pobreza acima de tudo', 'tem medo de águas profundas', 'teme ser esquecido(a)', 'tem pavor de traição', 'teme perder a família', 'tem medo de doenças contagiosas', 'teme o fogo desde criança', 'tem medo de fracassar em público', 'teme a velhice solitária'];
const AMBITIONS = ['quer ser lembrado(a) como o(a) melhor do reino no ofício', 'sonha em fundar uma dinastia própria', 'quer enriquecer o bastante para comprar terras', 'deseja ver o reino em paz duradoura', 'quer provar seu valor a um antigo rival', 'planeja se aposentar num sítio junto ao mar', 'quer descobrir a origem de sua família', 'sonha com um assento no conselho do reino'];
const SECRETS = ['esconde dívidas de jogo com agiotas da região', 'mantém correspondência secreta com um reino estrangeiro', 'tem um filho ilegítimo numa aldeia distante', 'desviou pequenas somas do tesouro no passado', 'guarda um manuscrito proibido', 'foi cúmplice de um crime na juventude', 'é amante de uma pessoa casada', 'fingiu uma origem nobre que não tem', 'sabe de um conluio que poderia derrubar um aliado', 'jamais foi tão corajoso(a) quanto contam'];

const LIFE_EVENTS = [
  { key: 'casamento', icon: '💍', weight: 3, ok: (c, l) => l.marital === 'solteiro' && c.age >= 20 && c.age <= 48, bias: 'romance' },
  { key: 'filho', icon: '👶', weight: 3, ok: (c, l, kids) => l.marital === 'casado' && c.age >= 20 && c.age <= 44 && kids < 5, bias: 'family' },
  { key: 'promocao', icon: '📈', weight: 3, ok: () => true, bias: 'promo' },
  { key: 'conquista', icon: '🏅', weight: 3, ok: () => true, bias: 'lucky' },
  { key: 'heranca', icon: '💎', weight: 1.5, ok: () => true, bias: 'lucky' },
  { key: 'doenca', icon: '🤒', weight: 2.5, ok: () => true, bias: 'health' },
  { key: 'escandalo', icon: '🗯️', weight: 2, ok: () => true, bias: 'scandal' },
  { key: 'amizade', icon: '🤝', weight: 3, ok: () => true, bias: 'bond' },
  { key: 'rivalidade', icon: '⚔️', weight: 2, ok: () => true, bias: 'rival' },
  { key: 'luto', icon: '🕯️', weight: 2, ok: (c, l, kids, parents) => parents > 0, bias: 'none' },
  { key: 'viagem', icon: '🧳', weight: 2, ok: () => true, bias: 'none' },
  { key: 'crise_financeira', icon: '📉', weight: 1.5, ok: () => true, bias: 'lucky_neg' },
  { key: 'festa_familia', icon: '🎉', weight: 2, ok: (c, l, kids) => l.marital === 'casado' || kids > 0, bias: 'family' },
];

module.exports = { TRAITS, PERSONALITY_TRAITS, MALE, FEMALE, CHILD_NOTES, PARENT_OCC, GENERIC_OCC, SPOUSE_OCC, CHILDHOOD, ROLE_YOUTH, ARRIVAL, MOTTOS, HOBBIES, FEARS, AMBITIONS, SECRETS, LIFE_EVENTS };

// ------------------------------------------------------------------
// Etapa 30: segredos com consequencias jogaveis e TERCEIROS envolvidos
// partner: 'char' (outro personagem do reino) | 'ai' (reino estrangeiro)
// drip: efeito oculto periodico; leak: o que acontece se vazar (fx, p = efeito no terceiro, ai = no reino)
// opcoes: chance (100 = certo); good/bad = efeitos {loyalty, reputation, influence, wealth, mood, gold, knowledge, stability, trust, dismiss,
//   p:{...} no outro personagem, ai:{trust,fear} no reino envolvido, bond:'romance', revealPartner:true}
// ------------------------------------------------------------------
const SECRET_KINDS = {
  dividas: { partner: 'char', pref: ['Banqueiro', 'Mercador', 'Mestre Comerciante', 'Nobre'], text: 'deve dinheiro a agiotas da região', textP: 'deve uma fortuna a {p}, que o cobra em silêncio',
    drip: { p: 0.35, fx: { gold: -18 }, txt: 'Moedas do tesouro sumiram para pagar as dívidas de {n}.' },
    leak: { fx: { reputation: -8, mood: -10 }, p: { reputation: 2 }, txt: '{p} cobrou publicamente as dívidas de {n}.' }, options: [
      { key: 'quitar', label: 'Quitar a dívida (💰150)', cost: 150, chance: 100, good: { loyalty: 12, mood: 10, p: { wealth: 150, loyalty: 3 }, txt: '{n} chorou de gratidão: a dívida com {p} foi quitada.' } },
      { key: 'chantagear', label: 'Chantagear', chance: 70, good: { gold: 120, loyalty: -8, txt: '{n} pagou para manter o silêncio.' }, bad: { loyalty: -20, reputation: -2, p: { loyalty: -4 }, txt: '{n} reagiu com ódio e {p} ficou sabendo da chantagem.' } },
      { key: 'expor', label: 'Expor publicamente', chance: 100, good: { reputation: -15, loyalty: -15, p: { reputation: 3 }, txt: 'A dívida de {n} com {p} virou escândalo.' } },
      { key: 'ignorar', label: 'Deixar como está', chance: 100, good: { txt: 'Você decidiu não agir.' } } ] },
  espiao: { partner: 'ai', text: 'mantém correspondência secreta com um reino estrangeiro', textP: 'mantém correspondência secreta com {p}',
    drip: { p: 0.3, fx: { gold: -25 }, ai: { trust: 1 }, txt: 'Informações do reino foram vendidas por {n} a {p}.' },
    leak: { fx: { loyalty: -20, reputation: -12 }, ai: { trust: -6 }, txt: '{n} foi flagrado trocando cartas com {p}.' }, options: [
      { key: 'prender', label: 'Prender por traição', chance: 80, good: { dismiss: 'preso', gold: 60, stability: 0.5, ai: { trust: -8, fear: 2 }, txt: '{n} foi preso; {p} protestou contra a prisão.' }, bad: { dismiss: 'fugiu', gold: -40, ai: { trust: 3 }, txt: '{n} escapou levando documentos para {p}.' } },
      { key: 'duplo', label: 'Virar agente duplo (💰80)', cost: 80, chance: 55, good: { knowledge: 40, gold: 100, loyalty: -4, ai: { trust: 4 }, agent: 'duplo', txt: '{n} agora engana {p} a seu favor.' }, bad: { loyalty: -15, gold: -80, ai: { trust: 2 }, txt: '{n} percebeu o jogo e contou tudo a {p}.' } },
      { key: 'perdoar', label: 'Confrontar e perdoar', chance: 60, good: { loyalty: 10, agent: 'afastado', txt: '{n} jurou lealdade e encerrou as cartas com {p}.' }, bad: { loyalty: -10, txt: '{n} prometeu parar, mas continuou escrevendo a {p}.' } } ] },
  filho: { partner: 'char', text: 'tem um filho ilegítimo numa aldeia distante', textP: 'tem um filho ilegítimo com {p}',
    leak: { fx: { reputation: -10, mood: -8 }, p: { reputation: -8, mood: -8 }, txt: 'Descobriu-se que {n} tem um filho ilegítimo com {p}.' }, options: [
      { key: 'apoiar', label: 'Apoiar a criança (💰60)', cost: 60, chance: 100, good: { loyalty: 10, reputation: 3, bond: 'romance', p: { loyalty: 6 }, txt: '{n} e {p} agradeceram: a criança será sustentada.' } },
      { key: 'negar', label: 'Fingir que não sabe', chance: 100, good: { loyalty: -3, txt: 'O assunto foi varrido para baixo do tapete.' } },
      { key: 'expor', label: 'Expor o caso', chance: 100, good: { reputation: -14, loyalty: -12, p: { reputation: -12, loyalty: -8 }, txt: 'O escândalo de {n} e {p} se espalhou.' } } ] },
  desvio: { partner: 'char', text: 'desviou pequenas somas do tesouro no passado', textP: 'desvia moedas do tesouro com a ajuda de {p}',
    drip: { p: 0.4, fx: { gold: -35 }, txt: '{n} e {p} continuam desviando moedas do tesouro.' },
    leak: { fx: { reputation: -15, loyalty: -15 }, p: { reputation: -15, loyalty: -15 }, txt: 'Auditores descobriram o esquema de {n} e {p}.' }, options: [
      { key: 'restituir', label: 'Exigir restituição de ambos', chance: 75, good: { gold: 200, loyalty: -6, p: { loyalty: -6, wealth: -60 }, txt: '{n} e {p} devolveram o dinheiro desviado.' }, bad: { loyalty: -15, p: { loyalty: -8 }, txt: '{n} e {p} negaram tudo e ficaram rancorosos.' } },
      { key: 'punir', label: 'Punir e afastar os dois', chance: 100, good: { dismiss: 'afastado', gold: 100, stability: 0.5, p: { dismiss: 'afastado' }, txt: '{n} e {p} foram afastados e os bens confiscados.' } },
      { key: 'perdoar', label: 'Perdoar', chance: 100, good: { loyalty: 6, stopDrip: true, p: { loyalty: 4 }, txt: '{n} e {p} agradeceram e juraram honestidade.' } } ] },
  manuscrito: { partner: 'char', pref: ['Sacerdote', 'Líder Religiosa', 'Escriba', 'Professor'], text: 'guarda um manuscrito proibido', textP: 'guarda um manuscrito proibido que {p} também conhece',
    leak: { fx: { reputation: -8, stability: -1 }, p: { reputation: -4 }, txt: '{p} denunciou o manuscrito proibido de {n}.' }, options: [
      { key: 'confiscar', label: 'Confiscar o manuscrito', chance: 100, good: { knowledge: 25, loyalty: -6, p: { loyalty: -2 }, txt: 'O manuscrito foi estudado em segredo; {p} manteve silêncio.' } },
      { key: 'proteger', label: 'Permitir o estudo', chance: 60, good: { knowledge: 45, loyalty: 6, p: { loyalty: 4 }, txt: '{n} e {p} decifraram ensinamentos valiosos.' }, bad: { stability: -2, loyalty: 2, p: { reputation: -4 }, txt: 'O estudo vazou e o clero protestou, culpando {p}.' } },
      { key: 'queimar', label: 'Queimar o manuscrito', chance: 100, good: { stability: 1, loyalty: -10, p: { loyalty: 4 }, txt: '{p} aplaudiu; {n} jamais perdoará.' } } ] },
  crime: { partner: 'char', text: 'foi cúmplice de um crime na juventude', textP: 'foi cúmplice de {p} num crime na juventude',
    leak: { fx: { reputation: -12, mood: -8 }, p: { reputation: -12, mood: -8 }, txt: 'O velho crime de {n} e {p} veio à tona.' }, options: [
      { key: 'perdoar', label: 'Perdoar os dois', chance: 100, good: { loyalty: 10, p: { loyalty: 8 }, txt: '{n} e {p} se emocionaram com a clemência.' } },
      { key: 'punir', label: 'Punir e afastar os dois', chance: 100, good: { dismiss: 'afastado', stability: 1, p: { dismiss: 'afastado' }, txt: '{n} e {p} cumpriram pena e deixaram os cargos.' } },
      { key: 'pressionar', label: 'Fazer um delatar o outro', chance: 100, good: { loyalty: 5, mood: -10, revealPartner: true, p: { loyalty: -8 }, txt: '{n} delatou {p} — e um segredo de {p} veio à tona.' } } ] },
  amante: { partner: 'char', text: 'é amante de uma pessoa casada', textP: 'mantém um caso secreto com {p}',
    leak: { fx: { reputation: -12, mood: -6 }, p: { reputation: -12, mood: -6 }, txt: 'O romance proibido de {n} e {p} virou fofoca.' }, options: [
      { key: 'encobrir', label: 'Encobrir (💰40)', cost: 40, chance: 100, good: { loyalty: 8, bond: 'romance', p: { loyalty: 6 }, txt: '{n} e {p} ficaram em dívida com você.' } },
      { key: 'expor', label: 'Expor', chance: 100, good: { reputation: -15, loyalty: -10, p: { reputation: -15, loyalty: -10 }, txt: 'O caso de {n} e {p} foi exposto.' } },
      { key: 'aconselhar', label: 'Aconselhar a terminar', chance: 55, good: { loyalty: 6, mood: -6, p: { mood: -6, loyalty: 2 }, txt: '{n} terminou com {p}.' }, bad: { loyalty: -4, bond: 'romance', txt: '{n} ignorou o conselho e continua com {p}.' } } ] },
  falsa_nobreza: { partner: 'char', pref: ['Nobre', 'Governador Local', 'Administradora'], text: 'fingiu uma origem nobre que não tem', textP: 'fingiu ser parente de {p} para ganhar uma origem nobre',
    leak: { fx: { influence: -15, reputation: -10 }, p: { reputation: -6 }, txt: 'A falsa nobreza de {n} foi desmascarada; {p} negou o parentesco.' }, options: [
      { key: 'expor', label: 'Desmascarar', chance: 100, good: { influence: -20, reputation: -20, loyalty: -10, p: { reputation: 2, loyalty: -3 }, txt: '{n} foi humilhado diante de {p}.' } },
      { key: 'manter', label: 'Manter o segredo', chance: 100, good: { loyalty: 8, p: { loyalty: 3 }, txt: '{n} e {p} agradeceram em silêncio.' } },
      { key: 'chantagear', label: 'Chantagear', chance: 70, good: { gold: 100, loyalty: -10, p: { loyalty: -5 }, txt: '{n} pagou para não ser exposto a {p}.' }, bad: { loyalty: -20, txt: '{n} jurou vingança.' } } ] },
  conluio: { partner: 'ai', text: 'sabe de um conluio que poderia derrubar um aliado', textP: 'sabe de um conluio contra {p}, um aliado do reino',
    options: [
      { key: 'usar', label: 'Usar contra o aliado', chance: 70, good: { gold: 100, ai: { trust: -8, fear: 2 }, txt: 'A informação rendeu vantagem — e inimizade com {p}.' }, bad: { ai: { trust: -12 }, reputation: -3, txt: '{p} descobriu a manobra.' } },
      { key: 'avisar', label: 'Avisar o aliado', chance: 100, good: { loyalty: 4, ai: { trust: 8 }, txt: '{p} ficou muito grato pelo aviso.' } },
      { key: 'vender', label: 'Vender a informação', chance: 70, good: { gold: 160, ai: { trust: -3 }, txt: 'Um comprador pagou bem pelo segredo contra {p}.' }, bad: { reputation: -6, ai: { trust: -5 }, txt: 'O comprador espalhou que você trafica segredos; {p} soube.' } } ] },
  falsa_coragem: { partner: 'char', pref: ['Capitão da Guarda', 'Guarda Veterano', 'Exploradora'], text: 'jamais foi tão corajoso quanto contam', textP: 'jamais foi tão corajoso quanto contam — {p} sabe a verdade',
    leak: { fx: { reputation: -12, influence: -5 }, p: { reputation: 2 }, txt: '{p} revelou que a fama de bravura de {n} era exagerada.' }, options: [
      { key: 'expor', label: 'Expor a farsa', chance: 100, good: { reputation: -18, influence: -8, loyalty: -8, p: { reputation: 3 }, txt: 'A lenda de {n} ruiu; {p} foi vindicado.' } },
      { key: 'proteger', label: 'Proteger a fama', chance: 100, good: { loyalty: 8, p: { loyalty: 5 }, txt: '{n} agradeceu; {p} jurou silêncio.' } },
      { key: 'transferir', label: 'Transferir para função civil', chance: 100, good: { loyalty: 3, influence: -4, txt: '{n} aceitou um posto longe do perigo.' } } ] },
};
module.exports.SECRET_KINDS = SECRET_KINDS;

// ------------------------------------------------------------------
// Etapa 32: agentes estrangeiros nomeados e conspiracoes em rede
// ------------------------------------------------------------------
const AGENT_ROLES = ['Enviado Diplomático', 'Mercador Itinerante', 'Embaixador', 'Espião Residente', 'Emissário', 'Cônsul'];
const AGENT_HOUSES = ['de Valmont', 'Corvain', 'Ashgrove', 'Tellar', 'Duskmoor', 'Brightwater', 'de Sorel', 'Nightingale'];
const CONSPIRACY_NAMES = ['Círculo da Aurora Negra', 'Irmandade do Selo Quebrado', 'Os Corvos do Conselho', 'Liga das Chaves de Ferro', 'Sociedade do Último Inverno', 'Mão Oculta da Coroa', 'Pacto dos Sete Selos', 'Confraria da Rosa Pálida'];
const CONSPIRACY_GOALS = {
  golpe: { name: 'Golpe de Estado', icon: '🗡️', desc: 'derrubar o governante e tomar o poder', tick: { stability: -0.3 } },
  desvio: { name: 'Desvio em Massa do Tesouro', icon: '💰', desc: 'esvaziar o tesouro do reino em silêncio', tick: { gold: -45 } },
  traicao: { name: 'Traição a Serviço de um Reino Rival', icon: '🕸️', desc: 'entregar segredos do reino a uma potência estrangeira', tick: { gold: -15 }, needsAi: true },
  revolta: { name: 'Agitação Popular', icon: '🔥', desc: 'insuflar o povo contra a coroa', tick: { happiness: -0.25 } },
};
module.exports.AGENT_ROLES = AGENT_ROLES; module.exports.AGENT_HOUSES = AGENT_HOUSES; module.exports.CONSPIRACY_NAMES = CONSPIRACY_NAMES; module.exports.CONSPIRACY_GOALS = CONSPIRACY_GOALS;
