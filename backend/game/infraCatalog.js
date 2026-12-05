// game/infraCatalog.js
// Catalogo ESTATICO da Fase 27: tipos de estrada, estruturas (pontes,
// tuneis), portos, navios, instalacoes logisticas, politicas de pedagio,
// niveis de seguranca de rota e estrategias de infraestrutura de IA.

// Custo de movimento por terreno (dias por regiao a pe, sem estrada) e dificuldade de obra
const TERRAIN_MOVE = {
  planicie: 1, vale: 1, savana: 1.1, costa: 1.2, magico: 1.5, ruinas: 1.3, antigas: 1.3, floresta: 1.6, deserto: 1.7,
  colina: 1.8, tundra: 1.8, pantano: 2.4, selva: 2.4, congelada: 2.6, montanha: 3.2, vulcanica: 3.4,
};
const WATER = new Set(['oceano', 'recife']);
const BASE_DAYS_PER_TILE = 0.6; // dias para cruzar 1 regiao de planicie a pe
const TERRAIN_ROAD_NAME = { montanha: 'de montanha', vulcanica: 'de montanha', floresta: 'florestal', selva: 'florestal', deserto: 'desértica', costa: 'costeira', pantano: 'elevada sobre o pântano', congelada: 'de neve' };
const TERRAIN_DECAY = { montanha: 1.5, vulcanica: 1.6, pantano: 1.4, selva: 1.3, floresta: 1.1, congelada: 1.4, deserto: 1.1, costa: 1.2 };
const TERRAIN_DISASTER = { montanha: 'deslizamento', vulcanica: 'deslizamento', colina: 'deslizamento', pantano: 'enchente', costa: 'enchente', vale: 'enchente', planicie: 'enchente', floresta: 'incendio', selva: 'incendio' };

// rank = poder da estrada (uma de rank maior substitui a menor). mult = fator de tempo de viagem.
const ROAD_TYPES = {
  trilha: { rank: 1, name: 'Trilha', icon: '🥾', cost: { gold: 4, wood: 2 }, days: 0.4, mult: 0.8, decay: 1.5, maint: 0.2, capacity: 20, security: 0, commerce: 0.3, military: 0.1, color: '#a98b5b' },
  terra: { rank: 2, name: 'Caminho de Terra', icon: '🟫', cost: { gold: 8, wood: 4 }, days: 0.6, mult: 0.6, decay: 1.2, maint: 0.4, capacity: 50, security: 1, commerce: 0.5, military: 0.2, color: '#8b6b3f' },
  rural: { rank: 3, name: 'Estrada Rural', icon: '🛤️', cost: { gold: 14, wood: 6, stone: 4 }, days: 0.8, mult: 0.5, decay: 1.0, maint: 0.6, capacity: 80, security: 2, commerce: 0.7, military: 0.3, color: '#7a6a4a' },
  pavimentada: { rank: 4, name: 'Estrada Pavimentada', icon: '⬜', cost: { gold: 28, stone: 12 }, days: 1.1, mult: 0.35, decay: 0.7, maint: 1.0, capacity: 120, security: 4, commerce: 1.0, military: 0.6, tech: 'transporte_estradas_de_pedra', color: '#b0b0b0' },
  comercial: { rank: 5, name: 'Estrada Comercial', icon: '🛒', cost: { gold: 40, stone: 16, wood: 4 }, days: 1.3, mult: 0.3, decay: 0.7, maint: 1.3, capacity: 200, security: 5, commerce: 1.5, military: 0.5, tech: 'transporte_estradas_de_pedra', color: '#d9a441' },
  militar: { rank: 5, name: 'Estrada Militar', icon: '⚔️', cost: { gold: 55, stone: 20, iron: 6 }, days: 1.4, mult: 0.28, decay: 0.8, maint: 1.5, capacity: 150, security: 9, commerce: 0.6, military: 1.6, tech: 'defesa_engenharia_militar', color: '#8a3b3b' },
  real: { rank: 6, name: 'Estrada Real', icon: '👑', cost: { gold: 70, stone: 28, iron: 2 }, days: 1.6, mult: 0.25, decay: 0.55, maint: 2.0, capacity: 280, security: 8, commerce: 1.7, military: 1.0, tech: 'construcao_estradas_avancadas', color: '#6b4fa3' },
  imperial: { rank: 7, name: 'Estrada Imperial', icon: '🏛️', cost: { gold: 110, stone: 40, iron: 8 }, days: 2.0, mult: 0.2, decay: 0.45, maint: 3.0, capacity: 450, security: 10, commerce: 2.2, military: 1.5, tech: 'construcao_grandes_obras', color: '#3f7fbf' },
  canal: { rank: 0, name: 'Canal Artificial', icon: '🌊', cost: { gold: 90, wood: 20, stone: 30 }, days: 1.8, mult: 1, decay: 0.6, maint: 2.0, capacity: 900, security: 0, commerce: 1.4, military: 0, tech: 'transporte_canais', water: true, color: '#3f8fd9' },
  ferrovia: { rank: 8, name: 'Ferrovia', icon: '🚂', cost: { gold: 160, iron: 40, stone: 20 }, days: 2.6, mult: 0.08, decay: 0.6, maint: 3.5, capacity: 1200, security: 6, commerce: 3.0, military: 2.5, tech: 'energia_vapor_primitivo', fuel: { coal: 0.05 }, color: '#2f2f2f' },
};
const ROAD_BY_RANK = Object.entries(ROAD_TYPES).sort((a, b) => a[1].rank - b[1].rank);

// Estruturas que cruzam agua (pontes) ou montanha (tuneis): multiplicam o custo e o tempo
const BRIDGE_TYPES = {
  ponte_madeira: { name: 'Ponte de Madeira', icon: '🌉', costMult: 6, daysMult: 4, maxRank: 3, decay: 2.0 },
  ponte_pedra: { name: 'Ponte de Pedra', icon: '🌉', costMult: 8, daysMult: 5, maxRank: 5, decay: 1.0 },
  ponte_fortificada: { name: 'Ponte Fortificada', icon: '🏰', costMult: 10, daysMult: 6, maxRank: 6, decay: 0.8 },
  ponte_monumental: { name: 'Ponte Monumental', icon: '🌁', costMult: 14, daysMult: 8, maxRank: 8, decay: 0.5 },
};
const TUNNEL = { name: 'Túnel de Montanha', icon: '🕳️', costMult: 10, daysMult: 7, decay: 0.8 };
const FORD = { name: 'Vau (travessia rasa do rio)', icon: '〰️', costMult: 1.5, daysMult: 1.5, decay: 1.8 };
const MAX_WATER_RUN = 5; // maximo de regioes de agua consecutivas cobertas por ponte

// Portos: nivel -> nome; especializacoes a partir do nivel 3
const PORT_LEVELS = [
  null,
  { name: 'Pequeno Cais', cost: { gold: 200, wood: 120 }, days: 6, ships: 3, capacity: 300, tax: 0.5, maint: 4 },
  { name: 'Porto Pesqueiro', cost: { gold: 380, wood: 180, stone: 60 }, days: 9, ships: 6, capacity: 600, tax: 1.0, maint: 8 },
  { name: 'Porto Comercial', cost: { gold: 700, wood: 240, stone: 160 }, days: 14, ships: 10, capacity: 1200, tax: 2.0, maint: 14 },
  { name: 'Porto Regional', cost: { gold: 1300, stone: 320, iron: 60 }, days: 20, ships: 16, capacity: 2400, tax: 3.5, maint: 24 },
  { name: 'Porto Internacional', cost: { gold: 2400, stone: 520, iron: 140 }, days: 30, ships: 26, capacity: 5000, tax: 5.5, maint: 40 },
  { name: 'Grande Porto', cost: { gold: 4200, stone: 800, iron: 260, marble: 60 }, days: 45, ships: 40, capacity: 10000, tax: 8.0, maint: 70 },
];
const PORT_SPECIALTIES = {
  nenhuma: { name: 'Generalista', icon: '⚓', desc: 'Sem especialização.' },
  comercial: { name: 'Porto Comercial', icon: '💰', desc: 'Mais comércio e taxas.' },
  pesqueiro: { name: 'Porto Pesqueiro', icon: '🐟', desc: 'Produz alimento todos os ciclos.' },
  militar: { name: 'Porto Militar / Arsenal Naval', icon: '⚔️', desc: 'Reforça a defesa e o alcance militar.' },
  exploracao: { name: 'Porto de Exploração', icon: '🧭', desc: 'Gera conhecimento com expedições costeiras.' },
  magico: { name: 'Porto Mágico', icon: '🔮', desc: 'Gera mana, mas custa manutenção arcana.', needsMage: true },
};
const PORT_SPECIALTY_COST = 300;
const RIVER_PORT_MAX_LEVEL = 3;

// Navios (17). capacity=carga, speed=dias/regiao relativo, crew=tripulantes, maint=ouro/ciclo
const SHIP_TYPES = {
  canoa: { river: true, name: 'Canoa', icon: '🛶', capacity: 20, speed: 0.8, crew: 1, maint: 0.2, cost: { gold: 30, wood: 20 }, minPort: 1, purpose: 'pesca', risk: 1.4 },
  barco_pequeno: { river: true, name: 'Barco Pequeno', icon: '⛵', capacity: 60, speed: 1.0, crew: 2, maint: 0.5, cost: { gold: 60, wood: 40 }, minPort: 1, purpose: 'geral', risk: 1.2 },
  barco_pesqueiro: { river: true, name: 'Barco Pesqueiro', icon: '🎣', capacity: 100, speed: 1.0, crew: 4, maint: 1, cost: { gold: 90, wood: 60 }, minPort: 2, purpose: 'pesca', risk: 1.1 },
  barcaca: { river: true, name: 'Barcaça', icon: '🚢', capacity: 250, speed: 0.7, crew: 4, maint: 1.2, cost: { gold: 120, wood: 90 }, minPort: 2, purpose: 'carga', risk: 1.0 },
  navio_mercante: { name: 'Navio Mercante', icon: '🚢', capacity: 600, speed: 1.1, crew: 8, maint: 3, cost: { gold: 260, wood: 160, iron: 10 }, minPort: 3, tech: 'navegacao_navegacao_costeira', purpose: 'comercio', risk: 0.9 },
  navio_transporte: { name: 'Navio de Transporte', icon: '📦', capacity: 900, speed: 1.0, crew: 10, maint: 4, cost: { gold: 340, wood: 200, iron: 20 }, minPort: 3, tech: 'navegacao_navegacao_costeira', purpose: 'carga', risk: 0.9 },
  galera: { name: 'Galera', icon: '🛳️', capacity: 400, speed: 1.2, crew: 20, maint: 4, cost: { gold: 320, wood: 180, iron: 20 }, minPort: 3, tech: 'navegacao_construcao_naval', purpose: 'guerra', risk: 0.8 },
  caravela: { name: 'Caravela', icon: '⛵', capacity: 500, speed: 1.5, crew: 14, maint: 5, cost: { gold: 480, wood: 240, iron: 30 }, minPort: 4, tech: 'navegacao_navegacao_oceanica', purpose: 'exploracao', risk: 0.8 },
  navio_exploracao: { name: 'Navio de Exploração', icon: '🧭', capacity: 300, speed: 1.6, crew: 16, maint: 6, cost: { gold: 560, wood: 260, iron: 40 }, minPort: 4, tech: 'navegacao_navegacao_oceanica', purpose: 'exploracao', risk: 0.8 },
  navio_cientifico: { name: 'Navio Científico', icon: '🔬', capacity: 200, speed: 1.3, crew: 14, maint: 6, cost: { gold: 620, wood: 260, iron: 40 }, minPort: 4, tech: 'navegacao_navegacao_astronomica', purpose: 'ciencia', risk: 0.8 },
  navio_passageiros: { name: 'Navio de Passageiros', icon: '🛳️', capacity: 350, speed: 1.2, crew: 18, maint: 6, cost: { gold: 640, wood: 300, iron: 40 }, minPort: 4, tech: 'navegacao_grandes_embarcacoes', purpose: 'passageiros', risk: 0.8 },
  navio_luxo: { name: 'Navio de Luxo', icon: '💎', capacity: 200, speed: 1.3, crew: 24, maint: 9, cost: { gold: 1200, wood: 400, iron: 60, marble: 20 }, minPort: 5, tech: 'navegacao_grandes_embarcacoes', purpose: 'turismo', risk: 0.7 },
  navio_guerra: { name: 'Navio de Guerra', icon: '⚔️', capacity: 300, speed: 1.3, crew: 40, maint: 10, cost: { gold: 900, wood: 360, iron: 120 }, minPort: 4, tech: 'navegacao_grandes_embarcacoes', purpose: 'guerra', risk: 0.6 },
  navio_escolta: { name: 'Navio de Escolta', icon: '🛡️', capacity: 150, speed: 1.4, crew: 24, maint: 7, cost: { gold: 640, wood: 260, iron: 80 }, minPort: 4, tech: 'navegacao_construcao_naval', purpose: 'escolta', risk: 0.5 },
  navio_magico: { name: 'Navio Mágico', icon: '🔮', capacity: 500, speed: 1.9, crew: 10, maint: 8, mana: 3, cost: { gold: 1500, wood: 300, crystals: 40 }, minPort: 5, tech: 'magia_engenharia_magica', purpose: 'magico', risk: 0.5 },
  navio_vapor: { name: 'Navio a Vapor', icon: '🚢', capacity: 1500, speed: 2.0, crew: 22, maint: 14, coal: 0.4, cost: { gold: 1800, iron: 220, wood: 160 }, minPort: 5, tech: 'energia_vapor_primitivo', purpose: 'carga', risk: 0.6 },
};
const SHIP_MISSIONS = {
  comercio_costeiro: { name: 'Comércio Costeiro', icon: '💰', days: 8, desc: 'Vende carga em portos vizinhos. Lucro ∝ capacidade.', sea: true },
  pesca: { name: 'Expedição de Pesca', icon: '🎣', days: 5, desc: 'Traz alimento.' },
  comercio_fluvial: { name: 'Comércio Fluvial', icon: '🛶', days: 6, desc: 'Vende carga ao longo do rio (só portos fluviais).', fluvial: true },
  exploracao_costeira: { name: 'Exploração Costeira', icon: '🧭', days: 10, desc: 'Rende conhecimento e, às vezes, tesouros.', sea: true },
};

// Instalacoes logisticas (por cidade/capital), niveis 1-3
const FACILITY_TYPES = {
  centro_logistico: { name: 'Centro Logístico', icon: '📦', cost: { gold: 300, wood: 120, stone: 80 }, days: 10, maint: 6, mod: { goldPct: 0.5 }, shipments: 0.15, desc: 'Organiza grandes cargas: mais ouro e comboios mais rápidos.' },
  hospedaria: { name: 'Hospedaria de Estrada', icon: '🏨', cost: { gold: 140, wood: 80 }, days: 5, maint: 2, mod: { happiness: 0.15, goldPct: 0.15 }, security: 3, desc: 'Abriga viajantes e torna as rotas mais seguras.' },
  posto_correio: { name: 'Posto de Correio', icon: '✉️', cost: { gold: 160, wood: 60, stone: 30 }, days: 6, maint: 3, comm: 1, tech: 'comunicacao_mensageiros', desc: 'Mensageiros regulares: dá mais tempo para responder a eventos.' },
  torre_sinal: { name: 'Torre de Sinais', icon: '🗼', cost: { gold: 260, stone: 120 }, days: 9, maint: 4, comm: 0.8, mod: { crime: -0.2 }, security: 2, tech: 'comunicacao_torres_de_sinais', desc: 'Comunicação visual rápida e vigilância.' },
  posto_fronteira: { name: 'Posto de Fronteira', icon: '🛂', cost: { gold: 220, stone: 100, wood: 40 }, days: 8, maint: 4, mod: { crime: -0.4, stability: 0.1 }, border: 1, desc: 'Controla pessoas, caravanas e contrabando; arrecada tarifas.' },
  alfandega: { name: 'Alfândega', icon: '🧾', cost: { gold: 340, stone: 140 }, days: 10, maint: 6, mod: { crime: -0.3 }, border: 1.5, desc: 'Inspeção de mercadorias: mais receita de tarifas, menos contrabando.' },
  farol: { name: 'Farol', icon: '🏮', cost: { gold: 200, stone: 100 }, days: 7, maint: 3, shipSafety: 6, needsCoast: true, desc: 'Reduz naufrágios nas costas próximas.' },
  estacao_ferroviaria: { name: 'Estação Ferroviária', icon: '🚉', cost: { gold: 500, stone: 160, iron: 60 }, days: 14, maint: 8, mod: { goldPct: 0.6 }, tech: 'energia_vapor_primitivo', desc: 'Terminal de trens: bônus comercial e conexão ferroviária.' },
  fortaleza_estrada: { name: 'Fortaleza de Estrada', icon: '🏰', cost: { gold: 420, stone: 220, iron: 30 }, days: 14, maint: 8, mod: { stability: 0.25 }, security: 8, military: 1, desc: 'Guarnição que protege rotas e estende o alcance militar.' },
  deposito_militar: { name: 'Depósito Militar', icon: '🛡️', cost: { gold: 300, stone: 120, iron: 30 }, days: 10, maint: 5, military: 1.5, desc: 'Armazena suprimentos: o exército alcança mais longe.' },
  centro_exploracao: { name: 'Centro de Exploração', icon: '🧭', cost: { gold: 320, wood: 140, stone: 60 }, days: 9, maint: 5, mod: { knowledgePct: 0.4 }, desc: 'Base de expedições: conhecimento e abastecimento.' },
  terminal_carga: { name: 'Terminal de Carga', icon: '🏗️', cost: { gold: 380, wood: 120, stone: 120 }, days: 11, maint: 6, mod: { goldPct: 0.4 }, shipments: 0.2, desc: 'Carga e descarga em escala: comboios mais baratos.' },
  torre_teletransporte: { name: 'Torre de Teletransporte', icon: '🌀', cost: { gold: 700, stone: 200, crystals: 30 }, days: 16, maint: 10, mana: 4, needsMage: true, tech: 'magia_engenharia_magica', magicLink: true, desc: 'Duas torres ativas ligam as cidades instantaneamente — consome mana e pode falhar.' },
  porto_aereo: { name: 'Porto Aéreo', icon: '🛫', cost: { gold: 600, wood: 200, stone: 150, iron: 40 }, days: 14, maint: 8, mod: { goldPct: 0.3 }, minTechLevel: 120, levelNames: ['Torre de Pouso', 'Porto Aéreo', 'Aeroporto'], desc: 'Base de aeronaves: balões, dirigíveis, aeronaves e criaturas voadoras.' },
  transporte_publico: { name: 'Transporte Público', icon: '🚋', cost: { gold: 350, wood: 120, stone: 80 }, days: 10, maint: 5, mod: { happiness: 0.2 }, levelMinTech: [0, 120, 250], levelNames: ['Carruagens Públicas', 'Ônibus e Bondes', 'Metrô e Trens Urbanos'], desc: 'Reduz o congestionamento da cidade e melhora o acesso a serviços.' },
  posto_contraespionagem: { name: 'Posto de Contraespionagem', icon: '🕵️', cost: { gold: 380, stone: 120 }, days: 9, maint: 6, counter: 12, desc: 'Agentes que protegem estradas, portos e comboios contra espiões e sabotadores.' },
};
const FACILITY_MAX_LEVEL = 3;

// Seguranca de rota (6 niveis)
const SECURITY_LEVELS = [
  { max: 15, name: 'Perigosíssima', icon: '☠️' }, { max: 30, name: 'Perigosa', icon: '🔴' }, { max: 45, name: 'Insegura', icon: '🟠' },
  { max: 60, name: 'Moderada', icon: '🟡' }, { max: 78, name: 'Segura', icon: '🟢' }, { max: 101, name: 'Muito Segura', icon: '🛡️' },
];
const secLabel = (v) => SECURITY_LEVELS.find(s => v < s.max) || SECURITY_LEVELS[SECURITY_LEVELS.length - 1];

// Comboios internos (cargas entre capital e cidades)
const VEHICLE_CAPACITY = 200; // por carroca
const SHIPMENT_BASE_COST = 15, SHIPMENT_DAY_COST = 4, GUARD_COST = 10;

const MAINT_LEVELS = { 0: { name: 'Nenhuma', factor: 0, decayMult: 1.0 }, 1: { name: 'Básica', factor: 0.5, decayMult: 0.5 }, 2: { name: 'Completa', factor: 1.0, decayMult: 0.2 } };
const AI_STRATEGIES = { estradas: '🛣️ Estradas', portos: '⚓ Portos', ferrovias: '🚂 Ferrovias', logistica_militar: '⚔️ Logística militar', comercio: '💰 Comércio', exploracao: '🧭 Exploração', transporte_magico: '🔮 Transporte mágico', religiosa: '⛪ Infraestrutura religiosa' };

const AIRCRAFT_TYPES = {
  balao: { name: 'Balão de Carga', icon: '🎈', capacity: 40, speed: 0.6, crew: 2, maint: 1.5, cost: { gold: 300, wood: 80 }, minTech: 120, minFacility: 1, risk: 1.4, fuel: {} },
  grifo: { name: 'Grifo Domado', icon: '🦅', capacity: 60, speed: 1.0, crew: 1, maint: 2, cost: { gold: 250, food: 120 }, needsCreature: 'grifo', minFacility: 1, risk: 1.1, fuel: {} },
  dirigivel: { name: 'Dirigível', icon: '🛩️', capacity: 220, speed: 1.0, crew: 8, maint: 5, cost: { gold: 900, iron: 60, wood: 80 }, minTech: 180, minFacility: 2, risk: 0.9, fuel: { coal: 6 } },
  navio_voador: { name: 'Navio Voador Mágico', icon: '🚀', capacity: 300, speed: 1.4, crew: 10, maint: 8, cost: { gold: 1600, wood: 200, crystals: 40 }, tech: 'magia_engenharia_magica', needsMage: true, minFacility: 2, risk: 0.7, fuel: { mana: 8 } },
  aeronave: { name: 'Aeronave', icon: '✈️', capacity: 400, speed: 2.2, crew: 6, maint: 9, cost: { gold: 2200, iron: 140 }, minTech: 250, minFacility: 3, risk: 0.6, fuel: { coal: 10 } },
};
const AIR_MISSIONS = {
  transporte_aereo: { name: 'Transporte Aéreo', icon: '📦', days: 3, desc: 'Leva carga rápida a outras regiões: renda ∝ capacidade.' },
  reconhecimento: { name: 'Reconhecimento Aéreo', icon: '🔭', days: 4, desc: 'Revela regiões do mapa ao redor da base e rende conhecimento.' },
};
const URBAN_TIER_NAMES = ['Sem transporte público', 'Carruagens Públicas', 'Ônibus e Bondes', 'Metrô e Trens Urbanos'];
const COMPANY_KINDS = {
  companhia_caravanas: { name: 'Companhia de Caravanas', icon: '🐫', min: 300, freight: 0.04 },
  empresa_naval: { name: 'Empresa Naval', icon: '🚢', min: 500, needsPort: true, freight: 0.03 },
  empresa_ferroviaria: { name: 'Empresa Ferroviária', icon: '🚂', min: 900, needsRail: true, freight: 0.06 },
  empresa_transporte: { name: 'Empresa de Transporte', icon: '🚚', min: 400, freight: 0.04 },
  empresa_logistica: { name: 'Empresa Logística', icon: '📦', min: 600, freight: 0.05 },
  companhia_portuaria: { name: 'Companhia Portuária', icon: '⚓', min: 600, needsPort: true, freight: 0.03 },
  empresa_construcao: { name: 'Empresa de Construção', icon: '🏗️', min: 500, build: 0.06 },
  companhia_exploracao: { name: 'Companhia de Exploração', icon: '🧭', min: 450, freight: 0.02 },
};
const COMPANY_NAMES = ['Aurora', 'Boa Viagem', 'Trilha Dourada', 'Horizonte', 'Três Rios', 'Cruzeiro', 'Estrela do Norte', 'Real', 'Grande Via', 'Marés'];
const DISPUTE_KINDS = {
  pedagio: { name: 'Pedágio Exigido', icon: '🛂', desc: 'Um reino vizinho passa a cobrar pedágio pelas suas rotas na fronteira.' },
  bloqueio: { name: 'Bloqueio de Passagem', icon: '🚧', desc: 'Um reino hostil fecha a passagem e os portos para o seu comércio.' },
  passagem: { name: 'Pedido de Passagem', icon: '🧭', desc: 'Um reino pede para usar as suas estradas em troca de benefícios.' },
};
const SUPPLY_VEHICLE_COST = { gold: 40, food: 40 };
const SUPPLY_PER_VEHICLE = 8;
const INFRA_SPY_MISSIONS = {
  espiar_infra: { name: 'Espiar Infraestrutura', icon: '🔭', cost: 120, desc: 'Revela o nível e a estratégia de infraestrutura do reino por 60 dias.' },
  sabotar_infra: { name: 'Sabotar Infraestrutura', icon: '💣', cost: 220, desc: 'Reduz o desenvolvimento de estradas e portos do reino alvo.' },
  roubar_planos: { name: 'Roubar Planos de Engenharia', icon: '📐', cost: 180, desc: 'Pode render conhecimento e ouro.' },
};
const ENEMY_SPY_KINDS = ['sabotar_ponte', 'interceptar_comboio', 'roubar_documentos', 'bloquear_rota'];

module.exports = {
  TERRAIN_MOVE, WATER, BASE_DAYS_PER_TILE, TERRAIN_ROAD_NAME, TERRAIN_DECAY, TERRAIN_DISASTER, ROAD_TYPES, ROAD_BY_RANK, BRIDGE_TYPES, TUNNEL, MAX_WATER_RUN,
  PORT_LEVELS, PORT_SPECIALTIES, PORT_SPECIALTY_COST, SHIP_TYPES, SHIP_MISSIONS, FACILITY_TYPES, FACILITY_MAX_LEVEL, SECURITY_LEVELS, secLabel,
  FORD, RIVER_PORT_MAX_LEVEL, AIRCRAFT_TYPES, AIR_MISSIONS, URBAN_TIER_NAMES, COMPANY_KINDS, COMPANY_NAMES, DISPUTE_KINDS, SUPPLY_VEHICLE_COST, SUPPLY_PER_VEHICLE, INFRA_SPY_MISSIONS, ENEMY_SPY_KINDS,
  VEHICLE_CAPACITY, SHIPMENT_BASE_COST, SHIPMENT_DAY_COST, GUARD_COST, MAINT_LEVELS, AI_STRATEGIES,
};
