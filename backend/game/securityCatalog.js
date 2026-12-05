// game/securityCatalog.js
// Catalogo ESTATICO de crime, seguranca e justica: tipos de crime (por
// era), guardas/detetives/juizes, sentencas, operacoes policiais (com
// sorteio, como nas demais fases), organizacoes criminosas e procurados.

// ------------------------------------------------------------------
// Tipos de crime. minEra referencia o indice de era da Fase 10 (0=Primitiva).
// weight: peso base; factors: quais condicoes do reino aumentam a chance.
// ------------------------------------------------------------------
const CRIME_TYPES = [
  { key: 'furto', name: 'Furto', icon: '👛', severity: 1, minEra: 0, weight: 10, factors: ['poverty', 'unemployment'], sentence: 'advertencia' },
  { key: 'roubo', name: 'Roubo', icon: '🗡️', severity: 2, minEra: 0, weight: 8, factors: ['poverty', 'unemployment'], sentence: 'multa' },
  { key: 'assalto', name: 'Assalto', icon: '🔪', severity: 3, minEra: 0, weight: 5, factors: ['unemployment', 'instability'], sentence: 'prisao_curta' },
  { key: 'invasao', name: 'Invasão de Propriedade', icon: '🚪', severity: 2, minEra: 0, weight: 5, factors: ['poverty'], sentence: 'multa' },
  { key: 'vandalismo', name: 'Vandalismo', icon: '🔨', severity: 1, minEra: 0, weight: 6, factors: ['unemployment', 'instability'], sentence: 'advertencia' },
  { key: 'incendio_criminoso', name: 'Incêndio Criminoso', icon: '🔥', severity: 4, minEra: 0, weight: 2, factors: ['instability'], sentence: 'prisao_longa' },
  { key: 'contrabando', name: 'Contrabando', icon: '📦', severity: 2, minEra: 0, weight: 6, factors: ['corruption'], sentence: 'multa' },
  { key: 'extorsao', name: 'Extorsão', icon: '💰', severity: 3, minEra: 0, weight: 4, factors: ['corruption', 'unemployment'], sentence: 'prisao_curta' },
  { key: 'sequestro', name: 'Sequestro', icon: '⛓️', severity: 4, minEra: 0, weight: 2, factors: ['instability'], sentence: 'prisao_longa' },
  { key: 'assassinato', name: 'Assassinato', icon: '💀', severity: 5, minEra: 0, weight: 1, factors: ['instability'], sentence: 'prisao_longa' },
  { key: 'falsificacao', name: 'Falsificação', icon: '📜', severity: 2, minEra: 1, weight: 4, factors: ['corruption'], sentence: 'multa' },
  { key: 'fraude', name: 'Fraude', icon: '🎭', severity: 3, minEra: 2, weight: 5, factors: ['corruption'], sentence: 'multa' },
  { key: 'corrupcao_func', name: 'Corrupção de Funcionário', icon: '🤝', severity: 3, minEra: 2, weight: 4, factors: ['corruption'], sentence: 'prisao_curta' },
  { key: 'roubo_comercial', name: 'Roubo de Mercadorias', icon: '🛒', severity: 2, minEra: 2, weight: 5, factors: ['poverty'], sentence: 'multa' },
  { key: 'evasao_impostos', name: 'Evasão de Impostos', icon: '🧾', severity: 2, minEra: 3, weight: 4, factors: ['corruption'], sentence: 'multa' },
  { key: 'roubo_reliquia', name: 'Roubo de Relíquia', icon: '🏺', severity: 4, minEra: 3, weight: 1, factors: ['corruption'], sentence: 'prisao_longa' },
  { key: 'espionagem_industrial', name: 'Espionagem Industrial', icon: '🔎', severity: 3, minEra: 4, weight: 2, factors: ['corruption'], sentence: 'prisao_curta' },
  { key: 'lavagem_dinheiro', name: 'Lavagem de Dinheiro', icon: '💵', severity: 3, minEra: 4, weight: 3, factors: ['corruption'], sentence: 'prisao_curta' },
  { key: 'sabotagem_tec', name: 'Sabotagem Tecnológica', icon: '⚙️', severity: 4, minEra: 5, weight: 1, factors: ['instability'], sentence: 'prisao_longa' },
  { key: 'profanacao', name: 'Profanação de Templo', icon: '🪦', severity: 3, minEra: 0, weight: 3, factors: ['instability'], sentence: 'prisao_curta' },
  { key: 'vandalismo_religioso', name: 'Vandalismo Religioso', icon: '🔨', severity: 2, minEra: 0, weight: 3, factors: ['instability'], sentence: 'multa' },
  { key: 'fraude_religiosa', name: 'Fraude Religiosa', icon: '🎭', severity: 3, minEra: 0, weight: 2, factors: ['corruption'], sentence: 'multa' },
  { key: 'falsificacao_reliquia', name: 'Falsificação de Relíquia', icon: '🏺', severity: 3, minEra: 1, weight: 2, factors: ['corruption'], sentence: 'prisao_curta' },
  { key: 'corrupcao_sacerdote', name: 'Corrupção de Sacerdote', icon: '🤝', severity: 3, minEra: 0, weight: 2, factors: ['corruption'], sentence: 'multa' },
  { key: 'culto_criminoso', name: 'Culto Criminoso', icon: '🕯️', severity: 4, minEra: 0, weight: 0, factors: ['instability'], sentence: 'prisao_longa' },
  { key: 'sacrificio_ilegal', name: 'Sacrifício Ilegal', icon: '🩸', severity: 5, minEra: 0, weight: 0, factors: ['instability'], sentence: 'prisao_longa' },
  { key: 'contrabando_sagrado', name: 'Contrabando de Artefatos Sagrados', icon: '📦', severity: 3, minEra: 1, weight: 2, factors: ['corruption'], sentence: 'prisao_curta' },
  { key: 'perseguicao_religiosa', name: 'Perseguição Religiosa Violenta', icon: '🔥', severity: 4, minEra: 0, weight: 1, factors: ['instability'], sentence: 'prisao_longa' },
  { key: 'crime_magico', name: 'Uso Ilegal de Magia', icon: '🔮', severity: 4, minEra: 5, weight: 1, factors: ['corruption'], sentence: 'prisao_longa' },
];

// ------------------------------------------------------------------
// Pessoal de segurança e justica (personagens, como as demais fases)
// ------------------------------------------------------------------
const PERSONNEL = {
  guarda: { name: 'Guarda', icon: '👮', role: 'patrulha' },
  detetive: { name: 'Detetive', icon: '🕵️', role: 'investigacao' },
  juiz: { name: 'Juiz', icon: '⚖️', role: 'julgamento' },
  cacador_recompensas: { name: 'Caçador de Recompensas', icon: '🎯', role: 'captura' },
  investigador_magico: { name: 'Investigador Mágico', icon: '🔮', role: 'investigacao_magica' },
};

// ------------------------------------------------------------------
// Sentencas
// ------------------------------------------------------------------
const SENTENCE_TYPES = {
  advertencia: { name: 'Advertência', icon: '📋', days: 0, fine: 0 },
  multa: { name: 'Multa', icon: '💰', days: 0, fine: 80 },
  prisao_curta: { name: 'Prisão Curta', icon: '🔒', days: 20, fine: 0 },
  prisao_longa: { name: 'Prisão Longa', icon: '⛓️', days: 60, fine: 0 },
  exilio: { name: 'Exílio', icon: '🚪', days: 0, fine: 0, exile: true },
};

// ------------------------------------------------------------------
// Eventos de risco durante uma investigacao (mesmo padrao de sorteio)
// ------------------------------------------------------------------
const CASE_EVENTS = [
  { key: 'testemunha_mente', icon: '🗣️', text: 'Uma testemunha parece estar mentindo.', mod: -0.1 },
  { key: 'prova_nova', icon: '🔍', text: 'Uma nova pista foi encontrada.', mod: 0.15 },
  { key: 'suborno', icon: '💰', text: 'Alguém tentou subornar o investigador.', mod: -0.15 },
  { key: 'prova_falsa', icon: '⚠️', text: 'Uma prova aparentemente falsa foi descoberta.', mod: -0.1 },
  { key: 'confissao', icon: '😰', text: 'Um suspeito quase confessou sob pressão.', mod: 0.2 },
];

// ------------------------------------------------------------------
// Organizacoes criminosas
// ------------------------------------------------------------------
const ORG_NAMES = ['Os Corvos da Noite', 'A Mão Negra', 'O Sindicato do Porto', 'Os Lobos das Sombras', 'A Irmandade Cinzenta', 'Os Filhos da Rua'];
const ORG_GROWTH_THRESHOLD = 4; // crimes nao solucionados para formar/crescer uma organizacao

// ------------------------------------------------------------------
// Operacoes policiais (com custo e sorteio)
// ------------------------------------------------------------------
const OPERATIONS = {
  patrulha_extra: { name: 'Patrulha Reforçada', icon: '👮', cost: 100, desc: 'Reduz a criminalidade por alguns dias.', duration: 15 },
  batida: { name: 'Batida Policial', icon: '🚓', cost: 200, desc: 'Tenta resolver casos abertos rapidamente.', instant: true },
  anticorrupcao: { name: 'Operação Anticorrupção', icon: '🕵️', cost: 300, desc: 'Investiga corrupção no governo (afeta a Fase 9).', instant: true },
  operacao_org: { name: 'Operação Contra Organização', icon: '💣', cost: 400, desc: 'Tenta enfraquecer ou desmontar uma organização criminosa.', instant: true },
  cacar_procurado: { name: 'Caçar Procurado', icon: '🎯', cost: 150, desc: 'Tenta capturar um criminoso procurado.', instant: true },
};

// ------------------------------------------------------------------
// Titulos de reconhecido pela seguranca do reino (mostrado ao jogador)
// ------------------------------------------------------------------
const SAFETY_LABELS = [
  { max: 20, key: 'dominado', name: 'Dominado pelo Crime', icon: '🏴' },
  { max: 40, key: 'perigoso', name: 'Perigoso', icon: '⚠️' },
  { max: 60, key: 'instavel', name: 'Instável', icon: '🧭' },
  { max: 80, key: 'seguro', name: 'Seguro', icon: '🛡️' },
  { max: 101, key: 'muito_seguro', name: 'Muito Seguro', icon: '✅' },
];


// ------------------------------------------------------------------
// Etapa 19: provas, testemunhas, suspeitos, reabilitacao, seguranca do
// governante, mercado negro de itens roubados e extradicao
// ------------------------------------------------------------------
const EVIDENCE_TYPES = [
  { key: 'testemunho', name: 'Testemunho', icon: '🗣️', reliability: [30, 70] },
  { key: 'objeto', name: 'Objeto Encontrado', icon: '📦', reliability: [40, 80] },
  { key: 'arma', name: 'Arma do Crime', icon: '🗡️', reliability: [60, 90] },
  { key: 'documento', name: 'Documento', icon: '📜', reliability: [50, 85] },
  { key: 'pegada', name: 'Pegadas/Marcas', icon: '👣', reliability: [20, 55] },
  { key: 'prova_falsa', name: 'Prova Suspeita', icon: '⚠️', reliability: [5, 25] },
];

// Reabilitacao: cada programa exige (opcionalmente) uma construcao ativa, tem duracao e reduz reincidencia
const REHAB_PROGRAMS = {
  educacao: { name: 'Educação', icon: '📚', building: null, days: 20, recidivismCut: 0.35, cost: 60 },
  trabalho: { name: 'Trabalho Penal', icon: '⚒️', building: null, days: 15, recidivismCut: 0.2, cost: 0, goldPerDay: 2 },
  religiao: { name: 'Assistência Religiosa', icon: '🙏', building: 'templo', days: 20, recidivismCut: 0.3, cost: 40 },
  terapia_social: { name: 'Terapia Social', icon: '💬', building: 'casa_justica', days: 25, recidivismCut: 0.45, cost: 100 },
};
const BASE_RECIDIVISM = { overcrowded: 0.3, normal: 0.15 };

// Ameacas ao governante
const RULER_THREATS = {
  assassinato: { name: 'Tentativa de Assassinato', icon: '🗡️', baseChance: 0.0025 },
  sequestro: { name: 'Tentativa de Sequestro', icon: '⛓️', baseChance: 0.0018 },
};
const PROTECTION_LEVELS = {
  minima: { name: 'Proteção Mínima', icon: '🙂', mult: 1.3, cost: 0 },
  normal: { name: 'Proteção Normal', icon: '🛡️', mult: 1, cost: 3 },
  reforcada: { name: 'Guarda Reforçada', icon: '⚔️', mult: 0.55, cost: 8 },
  maxima: { name: 'Segurança Máxima', icon: '🏰', mult: 0.25, cost: 18 },
};

// Itens roubados (mercado negro dedicado, distinto do mercado negro de recursos da Fase 12)
const STOLEN_ITEM_NAMES = {
  roubo: ['Bolsa de Moedas', 'Joia Avulsa', 'Talher de Prata'], roubo_comercial: ['Lote de Mercadorias', 'Barril de Especiarias', 'Rolo de Tecido Fino'],
  roubo_reliquia: ['Relíquia Sagrada', 'Ícone Antigo', 'Fragmento Ritual'], extorsao: ['Cofre Extorquido'], contrabando: ['Carga Contrabandeada'],
};

// Extradicao
const EXTRADITION_MIN_TRUST = 40;

module.exports = {
  CRIME_TYPES, PERSONNEL, SENTENCE_TYPES, CASE_EVENTS, ORG_NAMES, ORG_GROWTH_THRESHOLD, OPERATIONS, SAFETY_LABELS,
  EVIDENCE_TYPES, REHAB_PROGRAMS, BASE_RECIDIVISM, RULER_THREATS, PROTECTION_LEVELS, STOLEN_ITEM_NAMES, EXTRADITION_MIN_TRUST,
};
