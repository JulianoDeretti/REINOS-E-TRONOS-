// game/underworldCatalog.js — Etapa 122: o SUBMUNDO do reino (facções criminosas, contrabando e cassinos clandestinos). Só dados e textos.
const FACTIONS = [
  { key: 'dado_falso', name: 'A Irmandade do Dado Falso', icon: '🎲', specialty: 'jogo', start: 12, hq: 'os porões de uma taverna, atrás de uma porta sem placa',
    bosses: ['Madame Vesper', 'Don Álvaro Seis-Dedos', 'A Viúva do Baralho', 'Mestre Lucrécio'],
    blurb: 'Cuida do jogo: cassinos, apostas e dívidas. Quer a sua casa de jogos e a bolsa de quem entra nela.' },
  { key: 'corvos', name: 'Os Corvos da Meia-Noite', icon: '🐦‍⬛', specialty: 'contrabando', start: 10, hq: 'um armazém abandonado no cais, de onde as cargas somem à noite',
    bosses: ['Capitão Ravena', 'Tio Barnabé', 'O Gaivota', 'Dona Cinza'],
    blurb: 'Contrabando de mercadorias, armas e relíquias. Vende tudo no mercado negro e paga menos imposto que qualquer mercador honesto.' },
  { key: 'maos_seda', name: 'As Mãos de Seda', icon: '🧤', specialty: 'extorsao', start: 8, hq: 'uma alfaiataria elegante no bairro dos mercadores',
    bosses: ['Lorde Fenwick', 'Senhora Orquídea', 'O Alfaiate', 'Sir Cornélio Doce'],
    blurb: 'Extorsão educada: "proteção" para comerciantes, e envelopes para quem assina licenças. Vive de subornar oficiais.' },
];
const STAGES = [
  { min: 0, name: 'Boatos', desc: 'Só se ouvem boatos nas tavernas.' },
  { min: 20, name: 'Sombras', desc: 'A facção já opera, discreta, nas ruas do reino.' },
  { min: 40, name: 'Ameaça', desc: 'Pagam-se propinas e as ruas têm dono: já é uma ameaça aberta.' },
  { min: 60, name: 'Crise', desc: 'A facção desafia a guarda e compra oficiais.' },
  { min: 80, name: 'Domínio', desc: 'O submundo manda: o reino negocia com bandidos.' },
];
const STORY = { // texto quando a facção passa de estágio
  jogo: ['', 'Dados rolam em porões: a Irmandade do Dado Falso montou mesas clandestinas e já olha para o seu cassino.', 'A Irmandade aparece na folha de pagamento do cassino: crupiês "emprestados", fichas marcadas e dívidas cobradas na porta.', 'Um nobre perdeu um feudo numa noite de jogo. A Irmandade ri e a guarda não consegue provar nada.', 'O cassino é só de fachada: quem decide as cartas é a Irmandade, e o reino vive de migalhas.'],
  contrabando: ['', 'Barcos sem bandeira atracam de madrugada: os Corvos da Meia-Noite começaram a contrabandear.', 'Caixotes com selo falso circulam pelo mercado: os Corvos já têm sócios entre os carregadores.', 'Cargas inteiras desaparecem das estradas. Os Corvos agora escoltam o que roubam.', 'Os Corvos controlam o porto e o mercado negro; sem a permissão deles nada entra nem sai.'],
  extorsao: ['', 'Comerciantes sussurram sobre "cobranças de proteção": as Mãos de Seda chegaram.', 'Envelopes com moedas trocam de mãos nas repartições. As Mãos de Seda compram a boa vontade dos oficiais.', 'Fiscais desistem de multas e juízes adiam sentenças: as Mãos de Seda têm gente no tribunal.', 'As Mãos de Seda ditam licenças e impostos. O trono é decorativo.'],
};
const EVENTS = { // [texto, efeito]; {n} vira o valor; só dispara se a facção for forte o bastante
  contrabando: [
    { min: 25, text: 'Os Corvos desviaram uma carga de {rec}: perda de {n}.', res: 'iron', pct: .03, minLoss: 10 },
    { min: 35, text: 'Contrabandistas esvaziaram um depósito de {rec}: perda de {n}.', res: 'food', pct: .025, minLoss: 12 },
    { min: 50, text: 'Uma caravana foi emboscada pelos Corvos e perdeu {n} de {rec}.', res: 'wood', pct: .035, minLoss: 12 },
  ],
  extorsao: [
    { min: 25, text: 'As Mãos de Seda cobraram "proteção" dos mercadores: {n} de ouro deixaram de chegar ao tesouro.', res: 'gold', pct: .008, minLoss: 12 },
    { min: 45, text: 'Fiscais subornados deixaram de multar: o tesouro perdeu {n} de ouro em impostos.', res: 'gold', pct: .012, minLoss: 15 },
  ],
  jogo: [
    { min: 30, text: 'Dados viciados foram achados numa mesa clandestina da Irmandade. O povo comenta: o jogo do reino perdeu credibilidade.', happiness: -.4 },
    { min: 55, text: 'Devedores da Irmandade apareceram espancados em vielas. A população tem medo de passar perto do cassino.', happiness: -.6, stability: -.3 },
  ],
};
const EPILOGUE = [ // quando uma facção é desmontada
  'O chefe {boss} foi preso diante de uma multidão. O povo cantou nas ruas; o tesouro confiscado {sei}.',
  '{boss} fugiu de barco durante a batida e deixou tudo para trás: o tesouro confiscado {sei}. Dizem que um dia volta.',
  '{boss} foi achado escondido num barril de vinho. A queda da facção virou balada de taverna; o tesouro confiscado {sei}.',
];
const ACTIONS = {
  investigar: { name: 'Investigar', icon: '🔎', cost: 150, cooldown: 7, desc: 'Espiões descobrem mais sobre a facção: nome, chefe, esconderijo e cofre.' },
  infiltrar: { name: 'Infiltrar um agente', icon: '🕵️', cost: 300, cooldown: 20, needKnown: 30, days: 30, desc: 'Por 30 dias o agente sabota a facção por dentro (enfraquece e desvia o cofre). Pode ser descoberto.' },
  fiscalizar: { name: 'Fiscalizar o cassino', icon: '📋', cost: 200, cooldown: 10, needCasino: true, desc: 'Auditoria nas contas do cassino: tira controle da Irmandade sobre a casa (pode falhar se houver gente comprada).' },
  intervir: { name: 'Intervir no cassino', icon: '⚔️', cost: 500, cooldown: 25, needCasino: true, needKnown: 50, desc: 'A guarda toma a gerência do cassino de volta (controle cai a zero), mas a facção revida.' },
  tolerar: { name: 'Fazer um acordo', icon: '🤝', cost: 0, cooldown: 40, desc: 'Trégua de 40 dias: eles pagam uma propina diária ao tesouro e param os crimes, mas a corrupção sobe e o poder deles continua crescendo.' },
};
/* Operação em 3 etapas contra uma facção: vigilância → cerco financeiro → batida final. Cada etapa tem escolha, custo e prazo. */
const OP = { cost: 600, needKnown: 50, cooldown: 30, stages: [
  null,
  { name: 'Vigilância', icon: '👁️', days: 6, intro: 'Seus homens vigiam esconderijos e rotas. Como agir?', choices: {
    discreta: { name: 'Vigilância discreta', cost: 0, score: 20, leak: .05, text: 'Agentes disfarçados de carregadores e taberneiros anotaram horários, rotas e rostos.' },
    agressiva: { name: 'Interrogar informantes', cost: 100, score: 12, leak: .22, known: 15, text: 'Informantes foram "convencidos" a falar. Rende nomes depressa, mas faz barulho nas ruas.' } } },
  { name: 'Cerco financeiro', icon: '💰', days: 7, intro: 'Hora de secar o dinheiro da facção.', choices: {
    congelar: { name: 'Congelar contas e fichas', cost: 300, score: 15, leak: .08, drain: .5, text: 'Banqueiros e casas de câmbio foram avisados: o cofre da facção perdeu metade do que tinha.' },
    infiltrar: { name: 'Seguir o dinheiro por dentro', cost: 200, score: 8, scoreAgent: 20, leak: .06, text: 'Seus contadores seguiram o dinheiro até o cofre. Com um agente infiltrado, o mapa fica quase completo.' } } },
  { name: 'Batida final', icon: '⚔️', days: 3, intro: 'A noite da batida. Tudo preparado; falta escolher a tática.', choices: {
    cerco: { name: 'Cerco total ao esconderijo', cost: 500, bonus: 10, text: 'A guarda cercou o quarteirão inteiro, sem saída para ninguém.', collateral: true },
    emboscada: { name: 'Emboscada na reunião do chefe', cost: 300, bonus: 0, text: 'Um aviso falso atraiu o chefe e os capitães para uma reunião armada pela guarda.' } } },
] };
const OP_END = {
  total: ['A batida foi perfeita: {boss} e os capitães foram presos e a facção ruiu. Os tesouros confiscados rendem ao reino.', 'Sem um tiro, a guarda pegou {boss} dormindo. A facção se desfez em uma noite.'],
  parcial: ['{boss} escapou por um túnel, mas a facção perdeu a maior parte do dinheiro e do poder. Ela vai jurar vingança.', 'A batida pegou os capitães, mas {boss} fugiu de barco. A facção sobrevive, bem menor.'],
  fracasso: ['A batida falhou: o esconderijo estava vazio e a guarda caiu numa armadilha. A facção está mais ousada e o povo, assustado.', 'Alguém avisou a facção. {boss} riu da guarda de longe, e agora há feridos e boatos de corrupção na própria polícia.'],
  vazou: 'Alguém dentro do reino avisou a facção: a operação foi comprometida (-15 de preparo).',
};
module.exports = { OP, OP_END, FACTIONS, STAGES, STORY, EVENTS, EPILOGUE, ACTIONS };
