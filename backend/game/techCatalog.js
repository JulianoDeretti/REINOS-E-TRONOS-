// game/techCatalog.js
// Catalogo ESTATICO da arvore tecnologica. As tecnologias sao geradas a
// partir de listas por categoria (cada uma com um efeito proprio, escalado
// pelo nivel), com pre-requisitos em cadeia dentro da categoria e
// combinacoes ENTRE categorias (ex.: Agricultura + Engenharia).

const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// eff: efeito de CADA tecnologia da categoria (somado ao concluir)
// Chaves: foodPct woodPct stonePct ironPct coalPct copperPct silverPct crystalsPct manaPct goldPct
//         buildSpeed maintenancePct happiness stability growth knowledgePct health corruption
const CATS = {
  agricultura: { name: 'Agricultura', icon: '🌾', eff: { foodPct: 4 }, list: ['Irrigação', 'Rotação de Culturas', 'Arados Avançados', 'Fertilização', 'Seleção de Sementes', 'Agricultura Intensiva', 'Estufas', 'Agricultura Mecanizada'] },
  pecuaria: { name: 'Pecuária', icon: '🐄', eff: { foodPct: 2, growth: 0.2 }, list: ['Criação Seletiva', 'Pastoreio Organizado', 'Veterinária', 'Reprodução Controlada', 'Melhoramento Animal'] },
  mineracao: { name: 'Mineração', icon: '⛏️', eff: { stonePct: 4, ironPct: 4, coalPct: 3, copperPct: 3 }, list: ['Ferramentas Melhores', 'Túneis Reforçados', 'Ventilação de Minas', 'Mineração Profunda', 'Perfuração', 'Exploração de Recursos Raros'] },
  metalurgia: { name: 'Metalurgia', icon: '⚒️', eff: { ironPct: 3, goldPct: 1.5 }, list: ['Fundição Avançada', 'Forjamento Avançado', 'Aço', 'Ligas Metálicas', 'Materiais Resistentes'] },
  construcao: { name: 'Construção', icon: '🧱', eff: { buildSpeed: 6 }, list: ['Alvenaria Avançada', 'Arquitetura Avançada', 'Estradas Avançadas', 'Pontes Avançadas', 'Grandes Obras'] },
  engenharia: { name: 'Engenharia', icon: '⚙️', eff: { buildSpeed: 4, maintenancePct: -1 }, list: ['Engenharia Estrutural', 'Aquedutos', 'Máquinas Simples', 'Engrenagens', 'Engenharia Civil'] },
  industria: { name: 'Indústria', icon: '🏭', eff: { goldPct: 2.5, woodPct: 2 }, list: ['Oficinas Organizadas', 'Produção em Massa', 'Ferramentas Avançadas', 'Fábricas', 'Automação Inicial'] },
  comercio: { name: 'Comércio', icon: '🏪', eff: { goldPct: 3 }, list: ['Contabilidade', 'Crédito', 'Bancos', 'Seguros', 'Bolsa', 'Grandes Companhias'] },
  economia: { name: 'Economia', icon: '💰', eff: { goldPct: 2, maintenancePct: -1.5 }, list: ['Moeda Padronizada', 'Sistemas Fiscais', 'Investimentos', 'Comércio Internacional', 'Economia Planejada'] },
  navegacao: { name: 'Navegação', icon: '⛵', eff: { goldPct: 1.5, foodPct: 1.5 }, list: ['Cartografia', 'Navegação Costeira', 'Construção Naval', 'Navegação Oceânica', 'Navegação Astronômica', 'Grandes Embarcações'] },
  militar: { name: 'Militar', icon: '⚔️', eff: { stability: 0.6 }, list: ['Táticas', 'Formação de Tropas', 'Armaduras Avançadas', 'Armas Avançadas', 'Estratégia'] },
  defesa: { name: 'Defesa', icon: '🛡️', eff: { stability: 0.6 }, list: ['Muralhas Reforçadas', 'Fortificações Avançadas', 'Torres de Vigia', 'Engenharia Militar', 'Artilharia'] },
  medicina: { name: 'Medicina', icon: '⚕️', eff: { health: 6, growth: 0.2 }, list: ['Higiene', 'Anatomia', 'Farmácia', 'Cirurgia', 'Epidemiologia', 'Vacinação', 'Hospitais Avançados', 'Pesquisa Médica'] },
  educacao: { name: 'Educação', icon: '🎓', eff: { knowledgePct: 8, happiness: 0.3 }, list: ['Ensino Básico', 'Escrita Difundida', 'Escolas Organizadas', 'Ensino Superior', 'Universidades', 'Ensino Técnico'] },
  ciencia: { name: 'Ciência', icon: '🔬', eff: { knowledgePct: 10 }, list: ['Método Experimental', 'Matemática', 'Astronomia', 'Química', 'Física', 'Pesquisa Sistemática'] },
  administracao: { name: 'Administração', icon: '📋', eff: { maintenancePct: -3, corruption: -1 }, list: ['Arquivos', 'Censo', 'Burocracia', 'Estatísticas', 'Planejamento Estatal'] },
  governo: { name: 'Governo', icon: '🏛️', eff: { stability: 0.7 }, list: ['Direito Codificado', 'Sistemas Jurídicos', 'Administração Regional', 'Diplomacia Formal', 'Serviço Civil'] },
  cultura: { name: 'Cultura', icon: '🎭', eff: { happiness: 0.6 }, list: ['Escrita e Literatura', 'Teatro Organizado', 'Artes Plásticas', 'Imprensa', 'Festivais Organizados'] },
  comunicacao: { name: 'Comunicação', icon: '✉️', eff: { goldPct: 1, stability: 0.3 }, list: ['Mensageiros', 'Torres de Sinais', 'Sistema Postal', 'Redes Administrativas', 'Comunicação Militar'] },
  transporte: { name: 'Transporte', icon: '🚚', eff: { goldPct: 2 }, list: ['Carroças Melhoradas', 'Estradas de Pedra', 'Caravanas Organizadas', 'Canais', 'Transporte Fluvial'] },
  energia: { name: 'Energia', icon: '⚡', eff: { woodPct: 2, stonePct: 2, ironPct: 2, goldPct: 1 }, list: ['Moinhos de Vento', 'Moinhos de Água', 'Carvão Refinado', 'Vapor Primitivo', 'Energia Mecânica'] },
  magia: { name: 'Magia e Magitecnologia', icon: '🔮', eff: { manaPct: 10, crystalsPct: 6 }, list: ['Estudo de Cristais', 'Magitecnologia', 'Engenharia Mágica', 'Medicina Mágica', 'Armas Mágicas', 'Energia Mágica'] },
  exploracao: { name: 'Exploração', icon: '🗺️', eff: { crystalsPct: 4, silverPct: 4 }, list: ['Expedições Organizadas', 'Prospecção', 'Arqueologia', 'Mapeamento de Rotas', 'Exploração Subterrânea'] },
  arquitetura: { name: 'Arquitetura', icon: '🏰', eff: { happiness: 0.5 }, list: ['Fundações Profundas', 'Cúpulas e Arcos', 'Grandes Edifícios', 'Urbanismo', 'Monumentalidade'] },
  sociedade: { name: 'Sociedade', icon: '🤝', eff: { happiness: 0.5, growth: 0.15 }, list: ['Assistência Comunitária', 'Direitos Civis', 'Planejamento Urbano', 'Previdência', 'Qualidade de Vida'] },
};
const CAT_KEYS = Object.keys(CATS);

// Combinacoes entre categorias: "cat:indice" exige tambem "cat2:indice2"
const CROSS = {
  'agricultura:5': ['engenharia:1'], 'medicina:2': ['ciencia:3'], 'industria:2': ['metalurgia:2'], 'industria:3': ['engenharia:2'],
  'navegacao:3': ['ciencia:2'], 'magia:1': ['engenharia:2'], 'magia:3': ['medicina:1'], 'militar:3': ['metalurgia:2'], 'defesa:4': ['ciencia:3', 'metalurgia:3'],
  'comercio:4': ['economia:2'], 'energia:3': ['engenharia:2', 'metalurgia:2'], 'educacao:4': ['ciencia:1'], 'ciencia:5': ['educacao:4'],
  'comunicacao:3': ['administracao:2'], 'cultura:3': ['industria:1'], 'medicina:6': ['construcao:2'], 'mineracao:4': ['engenharia:3'],
  'construcao:4': ['engenharia:4'], 'transporte:3': ['engenharia:1'], 'exploracao:3': ['navegacao:0'], 'magia:4': ['militar:3'], 'magia:5': ['energia:4'],
  'agricultura:7': ['industria:3'], 'governo:4': ['administracao:2'], 'sociedade:3': ['economia:1'], 'pecuaria:2': ['medicina:0'],
};
// Tecnologias que RISCAM acidente (alem de tier alto)
const RISKY_CATS = new Set(['ciencia', 'energia', 'magia', 'medicina', 'metalurgia']);

const TECHS = [];
const BY_KEY = {};
const posKey = (cat, idx) => `${cat}:${idx}`;
const posToKey = {};
for (const cat of CAT_KEYS) {
  CATS[cat].list.forEach((name, idx) => {
    const key = `${cat}_${slug(name)}`;
    posToKey[posKey(cat, idx)] = key;
  });
}
for (const cat of CAT_KEYS) {
  CATS[cat].list.forEach((name, idx) => {
    const tier = idx + 1;
    const key = posToKey[posKey(cat, idx)];
    const requires = [];
    if (idx > 0) requires.push(posToKey[posKey(cat, idx - 1)]);
    for (const c of (CROSS[posKey(cat, idx)] || [])) {
      if (!posToKey[c]) throw new Error(`Pre-requisito invalido: ${c}`);
      requires.push(posToKey[c]);
    }
    const t = {
      key, name, category: cat, categoryName: CATS[cat].name, icon: CATS[cat].icon, tier, requires,
      combo: (CROSS[posKey(cat, idx)] || []).length > 0,
      costGold: Math.round(60 * Math.pow(tier, 1.7)),
      costKnowledge: Math.round(8 * Math.pow(tier, 1.6)),
      days: 5 + tier * 3,
      effects: { ...CATS[cat].eff },
      risky: RISKY_CATS.has(cat) && tier >= 3,
      description: `${name} (${CATS[cat].name}, nível ${tier})${idx > 0 ? ` — evolui a partir de ${CATS[cat].list[idx - 1]}` : ' — tecnologia básica da categoria'}.`,
    };
    TECHS.push(t); BY_KEY[key] = t;
  });
}

// Construcoes que exigem tecnologia ("cat:indice")
const BUILDING_TECH_POS = {
  banco_central: 'comercio:2', bolsa_valores: 'comercio:4', centro_financeiro: 'comercio:5', casa_seguros: 'comercio:3', cassino: 'comercio:3', agencia_investimentos: 'economia:2',
  grande_porto: 'navegacao:5', porto_comercial: 'navegacao:2', fundicao: 'metalurgia:0', fabrica_armas: 'militar:3', fabrica_armaduras: 'militar:2',
  fortaleza: 'defesa:1', cidadela: 'defesa:4', hospital: 'medicina:3', hospital_militar: 'medicina:6', mina_profunda: 'mineracao:3', coliseu: 'arquitetura:2',
  catedral: 'arquitetura:1', fabrica_ferramentas: 'industria:2',
  universidade: 'educacao:4', laboratorio: 'ciencia:3', observatorio: 'ciencia:2', escola_engenharia: 'engenharia:2', instituto_pesquisa: 'ciencia:5',
  arquivo_nacional: 'administracao:0', escola_tecnica: 'educacao:5', escola_medica: 'medicina:4', centro_tecnologico: 'industria:4', grande_biblioteca: 'cultura:3',
};
const UNIT_TECH_POS = { besteiro: 'militar:1', cavalaria_pesada: 'militar:2', guarda_elite: 'militar:4', engenheiro_militar: 'defesa:3', invocador: 'magia:1', elementalista: 'magia:2', mago_batalha: 'magia:0' };
const toKeys = (m) => Object.fromEntries(Object.entries(m).map(([k, p]) => [k, posToKey[p]]));
const BUILDING_TECH = toKeys(BUILDING_TECH_POS);
const UNIT_TECH = toKeys(UNIT_TECH_POS);
const TECH_UNLOCKS = {};
for (const [b, t] of Object.entries(BUILDING_TECH)) (TECH_UNLOCKS[t] = TECH_UNLOCKS[t] || { buildings: [], units: [] }).buildings.push(b);
for (const [u, t] of Object.entries(UNIT_TECH)) (TECH_UNLOCKS[t] = TECH_UNLOCKS[t] || { buildings: [], units: [] }).units.push(u);

// Conhecimento (pontos/dia) por construcao existente + preservacao de acervo
const KNOWLEDGE_BY_BUILDING = {
  escola: 3, biblioteca: 4, biblioteca_publica: 2, academia_arquitetura: 3, casa_livros: 1, museu: 2, casa_arte: 1,
  universidade: 12, laboratorio: 10, observatorio: 6, escola_engenharia: 6, instituto_pesquisa: 14, arquivo_nacional: 3,
  escola_tecnica: 5, escola_medica: 6, centro_tecnologico: 10, grande_biblioteca: 8,
};
const PRESERVING_BUILDINGS = new Set(['biblioteca', 'arquivo_real', 'arquivo_nacional', 'grande_biblioteca', 'museu']);

// Construcoes novas da Fase 10
const NEW_BUILDINGS = [
  { key: 'universidade', name: 'Universidade', category: 'conhecimento', icon: '🎓', profession: 'Professor', description: 'Forma estudiosos, engenheiros e médicos e produz muito conhecimento.',
    maxLevel: 5, buildDays: 6, baseCost: { gold: 700, stone: 200, wood: 120 }, workersBase: 6, workersPerLevel: 3, happinessBonus: 1, maintenance: 5 },
  { key: 'laboratorio', name: 'Laboratório', category: 'conhecimento', icon: '⚗️', profession: 'Cientista', description: 'Experimentos controlados aceleram descobertas (e às vezes causam acidentes).',
    maxLevel: 5, buildDays: 5, baseCost: { gold: 500, stone: 100, iron: 30 }, workersBase: 4, workersPerLevel: 2, maintenance: 4 },
  { key: 'observatorio', name: 'Observatório', category: 'conhecimento', icon: '🔭', profession: 'Astrônomo', description: 'Estuda os astros; base da navegação astronômica e da matemática.',
    maxLevel: 5, buildDays: 5, baseCost: { gold: 450, stone: 150 }, workersBase: 3, workersPerLevel: 2, maintenance: 3 },
  { key: 'escola_engenharia', name: 'Escola de Engenharia', category: 'conhecimento', icon: '📐', profession: 'Engenheiro', description: 'Forma engenheiros para as grandes obras do reino.',
    maxLevel: 5, buildDays: 4, baseCost: { gold: 400, stone: 120, wood: 80 }, workersBase: 4, workersPerLevel: 2, builderBonus: 6, builderBonusPerLevel: 3, maintenance: 3 },
  { key: 'instituto_pesquisa', name: 'Instituto de Pesquisa', category: 'conhecimento', icon: '⚗️', profession: 'Pesquisador', description: 'O coração da pesquisa avançada; permite mais pesquisas simultâneas.',
    maxLevel: 5, buildDays: 7, baseCost: { gold: 900, stone: 250, crystals: 20 }, workersBase: 6, workersPerLevel: 3, maintenance: 6 },
  { key: 'arquivo_nacional', name: 'Arquivo Nacional', category: 'conhecimento', icon: '🗃️', profession: 'Arquivista', description: 'Preserva registros e protege o conhecimento contra desastres.',
    maxLevel: 5, buildDays: 4, baseCost: { gold: 350, stone: 120, wood: 60 }, workersBase: 3, workersPerLevel: 1, stabilityBonus: 1, maintenance: 2 },
  { key: 'escola_tecnica', name: 'Escola Técnica', category: 'conhecimento', icon: '🛠️', profession: 'Instrutor Técnico', description: 'Requalifica trabalhadores e forma técnicos para novas profissões.',
    maxLevel: 5, buildDays: 4, baseCost: { gold: 380, wood: 120, stone: 60 }, workersBase: 4, workersPerLevel: 2, happinessBonus: 1, maintenance: 3 },
  { key: 'escola_medica', name: 'Escola Médica', category: 'saude', icon: '💉', profession: 'Professor de Medicina', description: 'Forma médicos e impulsiona a pesquisa médica.',
    maxLevel: 5, buildDays: 5, baseCost: { gold: 500, stone: 120, wood: 80 }, workersBase: 4, workersPerLevel: 2, growthBonus: 0.03, maintenance: 4 },
  { key: 'centro_tecnologico', name: 'Centro Tecnológico', category: 'industria', icon: '🖥️', profession: 'Técnico', description: 'Une indústria e ciência para produzir invenções.',
    maxLevel: 5, buildDays: 6, baseCost: { gold: 800, iron: 80, stone: 200 }, workersBase: 5, workersPerLevel: 3, production: { gold: 20 }, productionPerLevel: { gold: 10 }, maintenance: 5 },
  { key: 'grande_biblioteca', name: 'Grande Biblioteca', category: 'cultura', icon: '📜', profession: 'Bibliotecário-Chefe', description: 'Um acervo imenso; preserva o saber do reino e atrai estudiosos.',
    maxLevel: 5, buildDays: 7, baseCost: { gold: 750, stone: 250, marble: 40 }, workersBase: 5, workersPerLevel: 2, happinessBonus: 2, maintenance: 4 },
];

// Eras (por "nivel tecnologico" = soma dos niveis das tecnologias concluidas)
const ERAS = [
  { key: 'primitiva', name: 'Era Primitiva', icon: '🪨', min: 0 }, { key: 'agricola', name: 'Era Agrícola', icon: '🌾', min: 12 },
  { key: 'artesanal', name: 'Era Artesanal', icon: '🔨', min: 35 }, { key: 'metalurgica', name: 'Era Metalúrgica', icon: '⚒️', min: 70 },
  { key: 'industrial', name: 'Era Industrial', icon: '🏭', min: 120 }, { key: 'cientifica', name: 'Era Científica', icon: '🔬', min: 180 },
  { key: 'tecnologica', name: 'Era Tecnológica', icon: '⚙️', min: 250 }, { key: 'avancada', name: 'Era Avançada', icon: '🚀', min: 330 },
];
ERAS[0].icon = '🌑';

const BUDGETS = {
  baixo: { label: 'Baixo', speed: 0.75, dailyCost: 0 },
  moderado: { label: 'Moderado', speed: 1, dailyCost: 8 },
  alto: { label: 'Alto', speed: 1.4, dailyCost: 25 },
  muito_alto: { label: 'Muito alto', speed: 1.9, dailyCost: 60 },
};

// Categorias favorecidas por governo (categoria de governo ou governo especifico)
const GOV_FAVORED = {
  autocracias: ['militar', 'defesa'], monarquias: ['militar', 'arquitetura', 'cultura'], democracias: ['educacao', 'sociedade', 'ciencia'],
  oligarquias: ['comercio', 'economia'], estruturas: ['administracao', 'governo'],
  tecnocracia: ['ciencia', 'educacao', 'engenharia'], teocracia: ['magia', 'cultura'], plutocracia: ['comercio', 'economia', 'navegacao'],
};

// Descobertas aleatorias. p = chance de dar CERTO (modificada pelos pesquisadores)
const DISCOVERIES = [
  { key: 'mineral', icon: '💎', title: 'Novo mineral', p: 0.75, good: { crystals: 15, knowledge: 8 }, goodText: 'Geólogos catalogaram um mineral raro e extraíram cristais.', bad: { gold: -60 }, badText: 'A prospecção do mineral foi cara e não deu em nada.' },
  { key: 'mineral_ferro', icon: '⛏️', title: 'Veio de metal descoberto', p: 0.8, good: { iron: 60, knowledge: 6 }, goodText: 'Um novo veio de ferro foi mapeado.', bad: { gold: -40 }, badText: 'O veio era pobre demais.' },
  { key: 'planta', icon: '🌿', title: 'Nova planta cultivável', p: 0.75, good: { food: 220, knowledge: 6 }, goodText: 'Naturalistas domesticaram uma planta nutritiva.', bad: { food: -60 }, badText: 'A nova planta estragou parte das colheitas.' },
  { key: 'planta_medicinal', icon: '🍃', title: 'Planta medicinal', p: 0.7, good: { happiness: 2, population: 15, knowledge: 6 }, goodText: 'Uma erva medicinal aliviou doenças comuns.', bad: { happiness: -1 }, badText: 'A erva causou intoxicações leves.' },
  { key: 'doenca', icon: '🦠', title: 'Nova doença identificada', p: 0.45, good: { knowledge: 20, happiness: 1 }, goodText: 'A doença foi estudada a tempo e contida.', bad: { population: -25, happiness: -2, removeWorkers: 8 }, badText: 'Uma doença desconhecida se espalhou antes de ser compreendida.' },
  { key: 'medicamento', icon: '💊', title: 'Novo medicamento', p: 0.7, good: { population: 20, happiness: 2, knowledge: 8 }, goodText: 'Boticários criaram um medicamento eficaz.', bad: { gold: -80 }, badText: 'O medicamento não funcionou.' },
  { key: 'processo', icon: '⚙️', title: 'Novo processo industrial', p: 0.7, good: { gold: 220, knowledge: 8, invention: true }, goodText: 'Um processo mais eficiente rendeu lucro imediato.', bad: { gold: -90 }, badText: 'O novo processo falhou e desperdiçou material.' },
  { key: 'ruina', icon: '🏛️', title: 'Ruína antiga encontrada', p: 0.65, good: { knowledge: 30, gold: 100 }, goodText: 'Arqueólogos vasculharam a ruína e encontraram relíquias.', bad: { removeWorkers: 4, gold: -50 }, badText: 'A expedição foi atacada por saqueadores.' },
  { key: 'tecnologia_perdida', icon: '📜', title: 'Tecnologia esquecida', p: 0.6, good: { lostTech: true, knowledge: 10 }, goodText: 'Registros antigos revelaram uma técnica esquecida!', bad: { knowledge: -10 }, badText: 'Os registros estavam ilegíveis e se perderam.' },
  { key: 'manuscrito', icon: '📖', title: 'Manuscrito antigo', p: 0.8, good: { knowledge: 40 }, goodText: 'Um manuscrito raro ampliou o acervo do reino.', bad: { knowledge: 5 }, badText: 'O manuscrito era uma cópia deteriorada.' },
  { key: 'maquina_antiga', icon: '🕰️', title: 'Máquina antiga', p: 0.55, good: { gold: 150, knowledge: 15, invention: true }, goodText: 'Engenheiros restauraram uma máquina antiga.', bad: { gold: -100 }, badText: 'A máquina desmontou ao ser ligada.' },
  { key: 'recurso_raro', icon: '🥈', title: 'Recurso raro', p: 0.7, good: { marble: 35, silver: 25 }, goodText: 'Foram descobertos depósitos de mármore e prata.', bad: { gold: -30 }, badText: 'O depósito estava esgotado.' },
  { key: 'metodo_agricola', icon: '🚜', title: 'Método agrícola', p: 0.75, good: { food: 180, knowledge: 6, invention: true }, goodText: 'Um novo método aumentou a colheita.', bad: { food: -40 }, badText: 'O método exauriu o solo.' },
  { key: 'tecnica_militar', icon: '⚔️', title: 'Técnica militar', p: 0.7, good: { stability: 1, knowledge: 8 }, goodText: 'Um novo método de treinamento fortaleceu a guarda.', bad: { stability: -1 }, badText: 'A técnica desagradou os veteranos.' },
  { key: 'acidente_lab', icon: '💥', title: 'Acidente de laboratório', p: 0.0, good: {}, goodText: '', bad: { gold: -120, removeWorkers: 4, happiness: -1 }, badText: 'Um experimento saiu do controle e feriu pesquisadores.' },
  { key: 'espionagem_sofrida', icon: '🕵️', title: 'Espionagem científica', p: 0.35, good: { knowledge: 5 }, goodText: 'Um espião foi flagrado antes de roubar pesquisas.', bad: { knowledge: -20 }, badText: 'Agentes estrangeiros copiaram parte das pesquisas.' },
  { key: 'cientista_famoso', icon: '🎓', title: 'Cientista famoso chega ao reino', p: 0.9, good: { researcher: true, knowledge: 10 }, goodText: 'Um cientista renomado se mudou para o reino atraído pelo ambiente de pesquisa.', bad: {}, badText: '' },
  { key: 'academia_pede', icon: '🏫', title: 'Academia pede financiamento', p: 0.6, good: { knowledge: 15, happiness: 1 }, goodText: 'Uma academia recebeu apoio e produziu bons resultados.', bad: { gold: -70 }, badText: 'A academia gastou o dinheiro sem resultados.' },
  { key: 'fenomeno', icon: '🌠', title: 'Fenômeno natural observado', p: 0.8, good: { knowledge: 18 }, goodText: 'Astrônomos registraram um fenômeno raro.', bad: { knowledge: 4 }, badText: 'As nuvens impediram a observação.' },
  { key: 'nova_especie', icon: '🦌', title: 'Nova espécie', p: 0.8, good: { food: 100, knowledge: 10 }, goodText: 'Naturalistas descreveram uma espécie útil ao reino.', bad: {}, badText: '' },
  { key: 'patente_disputa', icon: '⚖️', title: 'Disputa de patente', p: 0.5, good: { gold: 120, reputation: 2 }, goodText: 'A disputa foi vencida e rendeu indenização.', bad: { gold: -100, reputation: -2 }, badText: 'A disputa foi perdida e cara.' },
];

const INVENTION_NAMES = {
  agricultura: ['Arado Reforçado', 'Semeadora', 'Bomba de Irrigação'], mineracao: ['Broca de Ferro', 'Carrinho de Mina', 'Escora Móvel'],
  metalurgia: ['Liga Resistente', 'Forno Aprimorado'], construcao: ['Guindaste de Roda', 'Argamassa Forte'], engenharia: ['Sistema de Polias', 'Engrenagem de Precisão'],
  industria: ['Tear Mecânico', 'Prensa de Oficina'], comercio: ['Livro-Caixa', 'Letra de Câmbio'], medicina: ['Tônico Curativo', 'Bisturi Fino'],
  navegacao: ['Bússola', 'Astrolábio'], militar: ['Formação em Cunha', 'Escudo Composto'], ciencia: ['Lente Polida', 'Balança de Precisão'],
  magia: ['Cristal Amplificador', 'Runa de Contenção'], energia: ['Roda d\'Água Dupla', 'Moinho Compacto'], comunicacao: ['Código de Sinais', 'Sinalizador Luminoso'],
};

module.exports = {
  CATS, CAT_KEYS, TECHS, BY_KEY, CROSS, BUILDING_TECH, UNIT_TECH, TECH_UNLOCKS, KNOWLEDGE_BY_BUILDING, PRESERVING_BUILDINGS, NEW_BUILDINGS,
  ERAS, BUDGETS, GOV_FAVORED, DISCOVERIES, INVENTION_NAMES, slug, posToKey,
};
