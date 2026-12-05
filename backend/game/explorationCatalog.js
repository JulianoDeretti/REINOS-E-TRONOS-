// game/explorationCatalog.js
// Catalogo ESTATICO da exploracao: tipos de expedicao, transportes,
// especialidades, tipos de sitio (segredos do mundo), bestiario, flora,
// artefatos, recursos raros, projetos, eventos automaticos e decisoes.

// ------------------------------------------------------------------
// Niveis de conhecimento das regioes (1 = desconhecida ... 5 = completa)
// ------------------------------------------------------------------
const KNOWLEDGE_LEVELS = {
  1: { name: 'Desconhecida', icon: '❓', text: 'Região desconhecida' },
  2: { name: 'Avistada', icon: '👁️', text: 'Região avistada por uma expedição' },
  3: { name: 'Parcialmente mapeada', icon: '🧭', text: 'Terreno, clima e recursos aparentes conhecidos' },
  4: { name: 'Explorada', icon: '🗺️', text: 'Visitada; informações relevantes registradas' },
  5: { name: 'Completamente conhecida', icon: '📖', text: 'Praticamente tudo sobre a região é conhecido' },
};

// ------------------------------------------------------------------
// Tipos de expedicao
// ------------------------------------------------------------------
const EXPEDITION_TYPES = {
  exploracao: { name: 'Exploração', icon: '🧭', desc: 'Descobrir e avistar novas terras.', costMult: 1, skill: 'exploracao', reveal: 1.0, families: ['todos'] },
  cientifica: { name: 'Científica', icon: '🔬', desc: 'Estudar fenômenos, minerais e plantas.', costMult: 1.2, skill: 'ciencia', reveal: 0.7, families: ['flora_rara', 'fenomeno_magico', 'fonte', 'toca_criatura'] },
  arqueologica: { name: 'Arqueológica', icon: '🏺', desc: 'Investigar ruínas, templos e relíquias.', costMult: 1.3, skill: 'arqueologia', reveal: 0.6, families: ['ruina', 'cidade_abandonada', 'templo', 'inscricao', 'mapa_antigo', 'artefato_local', 'civilizacao', 'tecnologia_perdida'] },
  militar: { name: 'Militar', icon: '⚔️', desc: 'Limpar perigos e proteger caminhos.', costMult: 1.4, skill: 'combate', reveal: 0.6, families: ['toca_criatura', 'tesouro'] },
  comercial: { name: 'Comercial', icon: '🛒', desc: 'Buscar mercados, tesouros e rotas.', costMult: 1.1, skill: 'diplomacia', reveal: 0.8, families: ['tesouro', 'deposito', 'naufragio'] },
  maritima: { name: 'Marítima', icon: '⚓', desc: 'Explorar mares, costas e ilhas.', costMult: 1.5, skill: 'navegacao', reveal: 1.2, families: ['naufragio', 'rare_resource', 'toca_criatura'] },
  magica: { name: 'Mágica', icon: '🔮', desc: 'Detectar zonas mágicas e portais.', costMult: 1.5, skill: 'magia', reveal: 0.7, families: ['fenomeno_magico', 'portal', 'rare_resource', 'artefato_local'] },
  religiosa: { name: 'Religiosa', icon: '⛪', desc: 'Peregrinar a locais sagrados.', costMult: 1.0, skill: 'conhecimento_historico', reveal: 0.6, families: ['templo', 'inscricao', 'fonte'] },
  resgate: { name: 'Resgate', icon: '🆘', desc: 'Procurar desaparecidos e navios perdidos.', costMult: 1.1, skill: 'sobrevivencia', reveal: 0.8, families: ['naufragio', 'cidade_abandonada'] },
  colonizacao: { name: 'Colonização', icon: '🏕️', desc: 'Preparar o terreno para uma nova cidade.', costMult: 1.6, skill: 'lideranca', reveal: 1.3, families: ['fonte', 'deposito'] },
  cartografica: { name: 'Cartográfica', icon: '🗺️', desc: 'Mapear regiões com precisão.', costMult: 1.0, skill: 'cartografia', reveal: 1.6, families: ['mapa_antigo'] },
  medica: { name: 'Médica', icon: '⚕️', desc: 'Procurar curas e plantas medicinais.', costMult: 1.1, skill: 'medicina', reveal: 0.6, families: ['flora_rara', 'fonte'] },
  geologica: { name: 'Geológica', icon: '⛏️', desc: 'Buscar minérios e recursos raros.', costMult: 1.2, skill: 'ciencia', reveal: 0.7, families: ['deposito', 'mina_antiga', 'rare_resource'] },
  caca: { name: 'Caça e Criaturas', icon: '🏹', desc: 'Estudar ou caçar animais e monstros.', costMult: 1.2, skill: 'combate', reveal: 0.7, families: ['toca_criatura', 'flora_rara'] },
  diplomatica: { name: 'Diplomática', icon: '🕊️', desc: 'Contatar povos e reinos distantes.', costMult: 1.2, skill: 'diplomacia', reveal: 0.9, families: ['civilizacao', 'tesouro'] },
};

// ------------------------------------------------------------------
// Transportes (tecnologias da Fase 10 exigidas por chave)
// ------------------------------------------------------------------
const TRANSPORTS = {
  caminhada: { name: 'A pé', icon: '🥾', speed: 1.0, gold: 0, mana: 0, range: 14, sea: false, land: true, supply: 1.0 },
  cavalos: { name: 'Cavalos', icon: '🐴', speed: 1.7, gold: 60, mana: 0, range: 20, sea: false, land: true, supply: 1.0 },
  carrocas: { name: 'Carroças', icon: '🛞', speed: 1.3, gold: 40, mana: 0, range: 18, sea: false, land: true, supply: 1.3 },
  barco: { name: 'Barco', icon: '⛵', speed: 2.2, gold: 120, mana: 0, range: 26, sea: true, land: false, supply: 1.0, tech: 'navegacao_navegacao_costeira' },
  navio: { name: 'Navio de exploração', icon: '🚢', speed: 2.8, gold: 300, mana: 0, range: 50, sea: true, land: false, supply: 1.4, tech: 'navegacao_construcao_naval' },
  magico: { name: 'Meio mágico', icon: '🌀', speed: 3.6, gold: 150, mana: 30, range: 60, sea: true, land: true, supply: 1.0, tech: 'magia_estudo_de_cristais' },
};
TRANSPORTS.carrocas.icon = '🚚';

// ------------------------------------------------------------------
// Especialidades de exploradores (personagens)
// ------------------------------------------------------------------
const SPECIALTIES = {
  explorador: { name: 'Explorador', icon: '🧭', main: 'exploracao' }, cartografo: { name: 'Cartógrafo', icon: '🗺️', main: 'cartografia' },
  navegador: { name: 'Navegador', icon: '⚓', main: 'navegacao' }, arqueologo: { name: 'Arqueólogo', icon: '🏺', main: 'arqueologia' },
  cientista: { name: 'Cientista', icon: '🔬', main: 'ciencia' }, naturalista: { name: 'Naturalista', icon: '🌿', main: 'ciencia' },
  medico: { name: 'Médico', icon: '⚕️', main: 'medicina' }, engenheiro: { name: 'Engenheiro', icon: '⚙️', main: 'engenharia' },
  cacador: { name: 'Caçador', icon: '🏹', main: 'combate' }, guerreiro: { name: 'Guerreiro', icon: '⚔️', main: 'combate' },
  mago: { name: 'Mago', icon: '🔮', main: 'magia' }, sacerdote: { name: 'Sacerdote', icon: '⛪', main: 'conhecimento_historico' },
  diplomata: { name: 'Diplomata', icon: '🕊️', main: 'diplomacia' }, guia: { name: 'Guia', icon: '🥾', main: 'sobrevivencia' },
  marinheiro: { name: 'Marinheiro', icon: '⛵', main: 'navegacao' }, comerciante: { name: 'Comerciante', icon: '🛒', main: 'diplomacia' },
  historiador: { name: 'Historiador', icon: '📜', main: 'conhecimento_historico' }, geologo: { name: 'Geólogo', icon: '⛏️', main: 'ciencia' },
  pesquisador: { name: 'Pesquisador', icon: '📚', main: 'ciencia' }, aventureiro: { name: 'Aventureiro', icon: '🎒', main: 'coragem' },
};
const SKILLS = ['exploracao', 'sobrevivencia', 'navegacao', 'lideranca', 'combate', 'medicina', 'ciencia', 'arqueologia', 'engenharia', 'cartografia',
  'diplomacia', 'magia', 'percepcao', 'resistencia', 'inteligencia', 'coragem', 'sorte', 'conhecimento_historico'];
const SKILL_LABELS = { exploracao: 'Exploração', sobrevivencia: 'Sobrevivência', navegacao: 'Navegação', lideranca: 'Liderança', combate: 'Combate', medicina: 'Medicina',
  ciencia: 'Ciência', arqueologia: 'Arqueologia', engenharia: 'Engenharia', cartografia: 'Cartografia', diplomacia: 'Diplomacia', magia: 'Magia', percepcao: 'Percepção',
  resistencia: 'Resistência', inteligencia: 'Inteligência', coragem: 'Coragem', sorte: 'Sorte', conhecimento_historico: 'Conhec. Histórico' };

// ------------------------------------------------------------------
// Sitios (segredos do mundo)
// w: peso por terreno (default 1); rarity 1-5
// ------------------------------------------------------------------
const SITE_TYPES = {
  deposito: { name: 'Depósito de recursos', icon: '⛏️', rarity: 1, w: { montanha: 5, colina: 4, vulcanica: 3, deserto: 2, planicie: 1, tundra: 2, floresta: 1 }, weight: 10 },
  mina_antiga: { name: 'Mina antiga', icon: '🕳️', rarity: 2, w: { montanha: 5, colina: 4, vulcanica: 2 }, weight: 4 },
  ruina: { name: 'Ruína', icon: '🏛️', rarity: 2, w: { planicie: 2, floresta: 2, deserto: 2, ruinas: 8, antigas: 8, colina: 1 }, weight: 6 },
  cidade_abandonada: { name: 'Cidade abandonada', icon: '🏚️', rarity: 3, w: { planicie: 2, deserto: 2, ruinas: 5, antigas: 6, vale: 2 }, weight: 3 },
  templo: { name: 'Templo', icon: '⛩️', rarity: 3, w: { montanha: 2, floresta: 2, selva: 3, antigas: 6, magico: 3, deserto: 2 }, weight: 3 },
  inscricao: { name: 'Inscrição antiga', icon: '📜', rarity: 2, w: { ruinas: 4, antigas: 4, montanha: 2, deserto: 2 }, weight: 3 },
  mapa_antigo: { name: 'Mapa antigo', icon: '🗺️', rarity: 2, w: { ruinas: 4, antigas: 4, costa: 2, planicie: 1 }, weight: 3 },
  artefato_local: { name: 'Câmara de artefato', icon: '🏺', rarity: 4, w: { antigas: 6, ruinas: 5, magico: 4, montanha: 1 }, weight: 1.5 },
  civilizacao: { name: 'Vestígios de civilização perdida', icon: '🗿', rarity: 5, w: { antigas: 6, ruinas: 5, selva: 3, deserto: 2 }, weight: 1 },
  tecnologia_perdida: { name: 'Oficina esquecida', icon: '⚙️', rarity: 5, w: { antigas: 4, ruinas: 4, montanha: 2 }, weight: 0.5 },
  tesouro: { name: 'Tesouro enterrado', icon: '💰', rarity: 3, w: { costa: 3, deserto: 2, floresta: 2, montanha: 2, pantano: 2 }, weight: 3 },
  toca_criatura: { name: 'Covil de criatura', icon: '🐾', rarity: 2, w: { floresta: 4, montanha: 3, pantano: 3, selva: 4, tundra: 3, deserto: 2, vulcanica: 2, congelada: 2, oceano: 3, costa: 2 }, weight: 9 },
  flora_rara: { name: 'Flora rara', icon: '🌿', rarity: 2, w: { floresta: 4, selva: 5, pantano: 3, vale: 3, magico: 4 }, weight: 6 },
  fonte: { name: 'Fonte natural', icon: '💧', rarity: 1, w: { montanha: 2, floresta: 2, deserto: 3, vale: 3, planicie: 1 }, weight: 4 },
  rare_resource: { name: 'Recurso raro', icon: '💎', rarity: 4, w: { vulcanica: 5, magico: 5, montanha: 2, oceano: 3, antigas: 3, congelada: 3, floresta: 1 }, weight: 2.5 },
  portal: { name: 'Portal misterioso', icon: '🌀', rarity: 5, w: { magico: 8, antigas: 3, ruinas: 2 }, weight: 0.7, magical: true },
  fenomeno_magico: { name: 'Fenômeno mágico', icon: '✨', rarity: 3, w: { magico: 8, floresta: 1, pantano: 1, antigas: 2 }, weight: 3, magical: true },
  naufragio: { name: 'Naufrágio', icon: '🚢', rarity: 2, w: { oceano: 6, costa: 4 }, weight: 4, sea: true },
  clareira_bestas: { name: 'Clareira das Bestas', icon: '🐗', rarity: 3, w: { floresta: 6, selva: 5, pantano: 3, tundra: 2, magico: 3 }, weight: 2.5, magical: true },
  clareira_monstros_marinhos: { name: 'Clareira dos Monstros Marinhos', icon: '🐙', rarity: 4, w: { oceano: 7, costa: 3, magico: 2 }, weight: 1.5, magical: true, sea: true },
};
SITE_TYPES.naufragio.icon = '⚓';

// cadeia de descobertas
const CHAIN = ['mapa_antigo', 'ruina', 'inscricao', 'templo', 'artefato_local', 'civilizacao', 'tecnologia_perdida'];
const SITE_NAMES_A = ['Karn', 'Ulvar', 'Zeth', 'Marrow', 'Ashen', 'Velor', 'Draeth', 'Oldmere', 'Sunken', 'Whisper', 'Ironvein', 'Glimmer', 'Hollow', 'Thorn', 'Silent', 'Frost', 'Ember', 'Twilight'];
const SITE_NAMES_B = ['Dur', 'Hollow', 'Reach', 'Spire', 'Gate', 'Vale', 'Keep', 'Barrow', 'Fall', 'Crown', 'Deep', 'Watch', 'Rest', 'Moor', 'Haven', 'Ridge'];

// ------------------------------------------------------------------
// Recursos raros e projetos unicos
// ------------------------------------------------------------------
const RARE_RESOURCES = {
  cristal_astral: { name: 'Cristal Astral', icon: '💠', desc: 'Cristal que guarda luz das estrelas.', effects: { knowledgePct: 6 } },
  minerio_celestial: { name: 'Minério Celestial', icon: '☄️', desc: 'Metal caído do céu, leve e resistente.', effects: { ironPct: 8, stability: 1 } },
  pedra_lunar: { name: 'Pedra Lunar', icon: '🌙', desc: 'Pedra pálida que brilha à noite.', effects: { happiness: 1, manaPct: 4 } },
  ferro_negro: { name: 'Ferro Negro', icon: '⚫', desc: 'Ferro escuro de dureza incomum.', effects: { ironPct: 6, stability: 0.5 } },
  madeira_ancestral: { name: 'Madeira Ancestral', icon: '🌳', desc: 'Madeira de árvores milenares.', effects: { buildSpeed: 6, woodPct: 6 } },
  cristal_arcano: { name: 'Cristal Arcano', icon: '🔷', desc: 'Cristal que amplifica magia.', effects: { manaPct: 8, crystalsPct: 6 } },
  essencia_espiritual: { name: 'Essência Espiritual', icon: '🕯️', desc: 'Substância que acalma corpo e alma.', effects: { health: 8, happiness: 1 } },
  fragmento_draconico: { name: 'Fragmento Dracônico', icon: '🐉', desc: 'Escama ou osso de um dragão.', effects: { stability: 1.5, goldPct: 1 } },
  minerio_vulcanico: { name: 'Minério Vulcânico', icon: '🌋', desc: 'Rocha forjada em vulcões.', effects: { stonePct: 6, coalPct: 6 } },
  perola_abissal: { name: 'Pérola Abissal', icon: '⚪', desc: 'Pérola rara das profundezas.', effects: { goldPct: 3 } },
  cristal_de_mana: { name: 'Cristal de Mana', icon: '🔮', desc: 'Cristal saturado de mana pura.', effects: { manaPct: 10 } },
  metal_vivo: { name: 'Metal Vivo', icon: '🧬', desc: 'Metal que parece se mover sozinho.', effects: { buildSpeed: 5, maintenancePct: -3 } },
};
const RARE_ICONS_FIX = { minerio_celestial: '⭐', metal_vivo: '⚙️', perola_abissal: '⚪' };
for (const [k, v] of Object.entries(RARE_ICONS_FIX)) RARE_RESOURCES[k].icon = v;

const PROJECTS = [
  { key: 'observatorio_astral', name: 'Observatório Astral', icon: '🔭', cost: { gold: 900, knowledge: 60, rare: { cristal_astral: 5 } }, effects: { knowledgePct: 15 }, desc: 'Um observatório alinhado às estrelas.' },
  { key: 'forja_celestial', name: 'Forja Celestial', icon: '🔥', cost: { gold: 1000, knowledge: 50, rare: { minerio_celestial: 3, ferro_negro: 3 } }, effects: { ironPct: 15, goldPct: 2 }, desc: 'Uma forja lendária para metais extraordinários.' },
  { key: 'grande_farol', name: 'Grande Farol', icon: '🗼', cost: { gold: 800, knowledge: 30, rare: { perola_abissal: 2 } }, effects: { goldPct: 4, foodPct: 3 }, desc: 'Guia navios e atrai o comércio.' },
  { key: 'biblioteca_ancestral', name: 'Biblioteca Ancestral', icon: '📚', cost: { gold: 900, knowledge: 40, rare: { madeira_ancestral: 4 } }, effects: { knowledgePct: 12, happiness: 1 }, desc: 'Estantes de madeira milenar guardam o saber.' },
  { key: 'santuario_espiritual', name: 'Santuário Espiritual', icon: '⛲', cost: { gold: 700, knowledge: 30, rare: { essencia_espiritual: 4 } }, effects: { health: 15, happiness: 2 }, desc: 'Um santuário de cura e paz.' },
  { key: 'torre_arcana_suprema', name: 'Torre Arcana Suprema', icon: '🏰', cost: { gold: 1200, knowledge: 80, rare: { cristal_arcano: 4, cristal_de_mana: 3 } }, effects: { manaPct: 25, crystalsPct: 10 }, desc: 'O ápice da magia do reino.' },
  { key: 'cidadela_draconica', name: 'Cidadela Dracônica', icon: '🐲', cost: { gold: 1500, knowledge: 60, rare: { fragmento_draconico: 3 } }, effects: { stability: 4 }, desc: 'Muralhas forjadas com fragmentos de dragão.' },
  { key: 'oficina_metal_vivo', name: 'Oficina do Metal Vivo', icon: '🛠️', cost: { gold: 1100, knowledge: 70, rare: { metal_vivo: 3 } }, effects: { buildSpeed: 15, maintenancePct: -5 }, desc: 'Ferramentas que se consertam sozinhas.' },
];

// ------------------------------------------------------------------
// Artefatos
// ------------------------------------------------------------------
const ARTIFACTS = [
  { key: 'coroa_rei_esquecido', name: 'Coroa do Rei Esquecido', icon: '👑', origin: 'Civilização das Areias', rarity: 4, effects: { stability: 2, goldPct: 1 }, limit: 'Amaldiçoa quem a usa por muito tempo.' },
  { key: 'espada_aurora', name: 'Espada da Aurora', icon: '🗡️', origin: 'Reino de Sildar', rarity: 4, effects: { stability: 2 }, limit: 'Só brilha nas mãos de um líder justo.' },
  { key: 'tabuas_lei', name: 'Tábuas da Lei Antiga', icon: '📜', origin: 'Templo de Karn-Dur', rarity: 3, effects: { stability: 1, happiness: 1 }, limit: 'Escrita em língua morta; só parte é legível.' },
  { key: 'globo_estelar', name: 'Globo Estelar', icon: '🔮', origin: 'Observatório perdido', rarity: 4, effects: { knowledgePct: 8 }, limit: 'Precisa de céu limpo para funcionar.' },
  { key: 'amuleto_vida', name: 'Amuleto da Vida Serena', icon: '🧿', origin: 'Santuário Espiritual', rarity: 3, effects: { health: 8 }, limit: 'Enfraquece a cada epidemia.' },
  { key: 'martelo_montanha', name: 'Martelo do Rei da Montanha', icon: '🔨', origin: 'Forjas anãs', rarity: 3, effects: { ironPct: 6, buildSpeed: 4 }, limit: 'Pesado demais para mãos comuns.' },
  { key: 'cetro_mares', name: 'Cetro dos Mares', icon: '🔱', origin: 'Navio-templo naufragado', rarity: 4, effects: { goldPct: 3, foodPct: 3 }, limit: 'Atrai tempestades quando usado.' },
  { key: 'livro_sem_fim', name: 'Livro Sem Fim', icon: '📖', origin: 'Biblioteca submersa', rarity: 5, effects: { knowledgePct: 12 }, limit: 'Suas páginas mudam a cada leitura.' },
  { key: 'lanterna_espectral', name: 'Lanterna Espectral', icon: '🏮', origin: 'Ruínas sombrias', rarity: 3, effects: { stability: 1 }, limit: 'Revela criaturas invisíveis... e atrai outras.' },
  { key: 'semente_mundo', name: 'Semente do Mundo', icon: '🌱', origin: 'Jardim ancestral', rarity: 4, effects: { foodPct: 8, growth: 0.3 }, limit: 'Precisa de cuidados constantes.' },
  { key: 'bussola_impossivel', name: 'Bússola Impossível', icon: '🧭', origin: 'Mapa sem origem', rarity: 4, effects: { goldPct: 2, buildSpeed: 3 }, limit: 'Aponta sempre para algo — nem sempre o norte.' },
  { key: 'espelho_verdades', name: 'Espelho das Verdades', icon: '🔍', origin: 'Palácio esquecido', rarity: 3, effects: { corruption: -3 }, limit: 'Mostra também verdades incômodas.' },
  { key: 'harpa_vento', name: 'Harpa do Vento', icon: '🎼', origin: 'Templo do Céu', rarity: 2, effects: { happiness: 2 }, limit: 'Só toca quando sopra vento do oeste.' },
  { key: 'pedra_filosofal', name: 'Pedra dos Alquimistas', icon: '⚗️', origin: 'Laboratório antigo', rarity: 5, effects: { goldPct: 4, knowledgePct: 6 }, limit: 'Consome cristais raros ao ser usada.' },
  { key: 'elmo_dragao', name: 'Elmo de Escamas', icon: '⛑️', origin: 'Covil dracônico', rarity: 4, effects: { stability: 2.5 }, limit: 'Chama a atenção de caçadores de dragões.' },
  { key: 'talisma_caminhante', name: 'Talismã do Caminhante', icon: '🥾', origin: 'Rota esquecida', rarity: 2, effects: { buildSpeed: 5 }, limit: 'Perde o poder longe de estradas.' },
  { key: 'balanca_justica', name: 'Balança da Justiça Cega', icon: '⚖️', origin: 'Tribunal antigo', rarity: 3, effects: { corruption: -2, stability: 1 }, limit: 'Pune quem tenta enganá-la.' },
  { key: 'graal_cinzas', name: 'Cálice de Cinzas', icon: '🏆', origin: 'Altar profanado', rarity: 4, effects: { health: 6, happiness: 1 }, limit: 'Cobra um preço de quem bebe.' },
  { key: 'engrenagem_ancestral', name: 'Engrenagem Ancestral', icon: '⚙️', origin: 'Máquina antiga', rarity: 4, effects: { buildSpeed: 6, maintenancePct: -3 }, limit: 'Ninguém entende como funciona.' },
  { key: 'estatueta_sortuda', name: 'Estatueta da Sorte', icon: '🗿', origin: 'Tumba de mercador', rarity: 2, effects: { goldPct: 2 }, limit: 'A sorte também tem seus caprichos.' },
];

// ------------------------------------------------------------------
// Bestiario e flora (descoberta gradual)
// ------------------------------------------------------------------
function C(key, name, icon, kind, terrains, danger, rarity, habitat, behavior, diet, size, weakness, utility, resources) {
  return { key, name, icon, kind, terrains, danger, rarity, habitat, behavior, diet, size, weakness, utility, resources };
}
const SPECIES = [
  C('lobo_cinzento', 'Lobo Cinzento', '🐺', 'fauna', ['floresta', 'tundra', 'montanha'], 2, 1, 'Florestas frias e encostas', 'Caça em matilhas', 'Carnívoro', 'Médio', 'Fogo', 'Peles e caça', ['couro']),
  C('urso_pardo', 'Urso Pardo', '🐻', 'fauna', ['floresta', 'montanha', 'colina'], 3, 1, 'Florestas densas', 'Solitário e territorial', 'Onívoro', 'Grande', 'Armadilhas', 'Peles e carne', ['couro', 'comida']),
  C('cervo_dourado', 'Cervo Dourado', '🦌', 'fauna', ['floresta', 'vale', 'planicie'], 1, 3, 'Clareiras', 'Arisco e silencioso', 'Herbívoro', 'Grande', 'Nenhuma', 'Símbolo de sorte; chifres raros', ['chifre']),
  C('javali_bravo', 'Javali Bravo', '🐗', 'fauna', ['floresta', 'pantano', 'selva'], 2, 1, 'Matas baixas', 'Investe contra intrusos', 'Onívoro', 'Médio', 'Fossos', 'Carne farta', ['comida']),
  C('aguia_real', 'Águia Real', '🦅', 'fauna', ['montanha', 'colina'], 2, 2, 'Penhascos', 'Observa de cima', 'Carnívoro', 'Médio', 'Redes', 'Mensageira treinável', []),
  C('cobra_venenosa', 'Naja das Dunas', '🐍', 'fauna', ['deserto', 'selva', 'pantano'], 3, 2, 'Areais quentes', 'Emboscada', 'Carnívoro', 'Pequeno', 'Frio', 'Veneno para remédios', ['veneno']),
  C('crocodilo_gigante', 'Crocodilo Gigante', '🐊', 'fauna', ['pantano', 'selva', 'costa'], 4, 3, 'Rios lamacentos', 'Espreita na água', 'Carnívoro', 'Gigante', 'Olhos', 'Couro resistente', ['couro']),
  C('aranha_cavernas', 'Aranha das Cavernas', '🕷️', 'fauna', ['montanha', 'vulcanica', 'floresta'], 3, 2, 'Cavernas escuras', 'Tece armadilhas', 'Carnívoro', 'Grande', 'Fogo', 'Seda resistente', ['seda']),
  C('escorpiao_areia', 'Escorpião Real', '🦂', 'fauna', ['deserto'], 3, 2, 'Dunas', 'Enterra-se e ataca', 'Carnívoro', 'Médio', 'Água fria', 'Ferrão medicinal', ['veneno']),
  C('mamute_lanoso', 'Mamute Lanoso', '🐘', 'fauna', ['tundra', 'congelada'], 4, 3, 'Planícies geladas', 'Manada lenta e poderosa', 'Herbívoro', 'Gigante', 'Nenhuma', 'Marfim e carga', ['marfim']),
  C('urso_polar', 'Urso Polar', '🐻', 'fauna', ['congelada', 'tundra'], 4, 3, 'Gelo eterno', 'Caçador solitário', 'Carnívoro', 'Grande', 'Fogo', 'Peles grossas', ['couro']),
  C('morcego_gigante', 'Morcego Gigante', '🦇', 'fauna', ['montanha', 'vulcanica', 'magico'], 2, 2, 'Cavernas', 'Noturno, guiado pelo som', 'Frugívoro', 'Médio', 'Luz', 'Guano fertilizante', ['adubo']),
  C('polvo_abissal', 'Polvo Abissal', '🐙', 'fauna', ['oceano', 'costa'], 4, 3, 'Profundezas', 'Afunda navios curiosos', 'Carnívoro', 'Gigante', 'Eletricidade', 'Tinta rara', ['tinta']),
  C('tubarao_branco', 'Tubarão Branco', '🦈', 'fauna', ['oceano', 'costa'], 4, 2, 'Mar aberto', 'Predador implacável', 'Carnívoro', 'Grande', 'Barulho', 'Dentes valiosos', ['dente']),
  C('baleia_azul', 'Baleia Antiga', '🐋', 'fauna', ['oceano'], 1, 4, 'Mares frios', 'Migra em silêncio', 'Filtrador', 'Colossal', 'Nenhuma', 'Óleo e admiração', ['oleo']),
  C('coruja_arcana', 'Coruja Arcana', '🦉', 'fauna', ['magico', 'floresta', 'antigas'], 2, 3, 'Ruínas e bosques mágicos', 'Guarda segredos', 'Carnívoro', 'Pequeno', 'Nenhuma', 'Sinaliza magia próxima', []),
  C('leao_das_sombras', 'Leão das Sombras', '🦁', 'fauna', ['planicie', 'deserto', 'antigas'], 4, 4, 'Savanas antigas', 'Caça de tocaia ao anoitecer', 'Carnívoro', 'Grande', 'Luz forte', 'Símbolo de poder', ['juba']),
  C('unicornio', 'Unicórnio', '🦄', 'fauna', ['magico', 'floresta', 'vale'], 1, 5, 'Bosques encantados', 'Foge de quem tem más intenções', 'Herbívoro', 'Grande', 'Nenhuma', 'Cura e prestígio', ['essencia']),
  C('dragao_vermelho', 'Dragão das Cinzas', '🐉', 'fauna', ['vulcanica', 'montanha'], 5, 5, 'Vulcões', 'Domina seu território', 'Carnívoro', 'Colossal', 'Escamas do ventre', 'Fragmentos dracônicos', ['fragmento_draconico']),
  C('grifo', 'Grifo', '🦅', 'fauna', ['montanha', 'colina', 'antigas'], 3, 4, 'Picos altos', 'Orgulhoso e leal a quem vence', 'Carnívoro', 'Grande', 'Redes', 'Montaria lendária', ['pena']),
  C('lagarto_vulcanico', 'Lagarto Vulcânico', '🦎', 'fauna', ['vulcanica', 'deserto'], 3, 3, 'Rochas quentes', 'Resiste ao calor extremo', 'Insetívoro', 'Médio', 'Frio', 'Escamas termorresistentes', ['escama']),
  C('serpente_marinha', 'Serpente Marinha', '🐍', 'fauna', ['oceano'], 5, 5, 'Mares tempestuosos', 'Emerge sob tempestades', 'Carnívoro', 'Colossal', 'Fogo', 'Escamas raras', ['perola_abissal']),
  C('golem_pedra', 'Golem de Pedra', '🗿', 'fauna', ['antigas', 'ruinas', 'montanha'], 4, 5, 'Ruínas antigas', 'Guardião que obedece a comandos esquecidos', 'Nenhuma', 'Colossal', 'Runas no peito', 'Núcleo mágico', ['cristal_arcano']),
  C('erva_curativa', 'Erva-de-Sol', '🌿', 'flora', ['planicie', 'vale', 'floresta'], 0, 1, 'Campos abertos', 'Floresce sob o sol', 'Fotossíntese', 'Pequena', 'Geada', 'Remédio comum', ['erva']),
  C('cogumelo_luminoso', 'Cogumelo Luminoso', '🍄', 'flora', ['floresta', 'pantano', 'magico'], 1, 2, 'Sombras úmidas', 'Brilha à noite', 'Decomposição', 'Pequena', 'Sol forte', 'Ilumina cavernas; alucinógeno', ['cogumelo']),
  C('flor_lunar', 'Flor Lunar', '🌺', 'flora', ['magico', 'vale'], 0, 4, 'Clareiras mágicas', 'Só abre sob a lua', 'Mana ambiente', 'Pequena', 'Sol', 'Poções poderosas', ['essencia']),
  C('carvalho_milenar', 'Carvalho Milenar', '🌳', 'flora', ['floresta', 'antigas'], 0, 4, 'Bosques antigos', 'Cresce por séculos', 'Fotossíntese', 'Colossal', 'Fogo', 'Madeira ancestral', ['madeira_ancestral']),
  C('cacto_agua', 'Cacto-Cisterna', '🌵', 'flora', ['deserto'], 0, 2, 'Dunas', 'Armazena água', 'Fotossíntese', 'Médio', 'Geada', 'Fonte de água no deserto', ['agua']),
  C('trevo_sorte', 'Trevo de Quatro Folhas Gigante', '🍀', 'flora', ['planicie', 'vale'], 0, 4, 'Prados', 'Raríssimo', 'Fotossíntese', 'Pequena', 'Nenhuma', 'Amuletos de sorte', []),
  C('trigo_selvagem', 'Trigo Selvagem Dourado', '🌾', 'flora', ['planicie', 'vale'], 0, 2, 'Campos férteis', 'Cresce sem cuidado', 'Fotossíntese', 'Pequena', 'Seca', 'Melhora sementes agrícolas', ['semente']),
  C('flor_venenosa', 'Dama-da-Noite Negra', '🥀', 'flora', ['pantano', 'selva'], 3, 3, 'Pântanos', 'Perfume tóxico', 'Fotossíntese', 'Pequena', 'Fogo', 'Venenos e antídotos', ['veneno']),
  C('palmeira_mel', 'Palmeira-de-Mel', '🌴', 'flora', ['selva', 'costa'], 0, 2, 'Litorais quentes', 'Frutos adocicados', 'Fotossíntese', 'Grande', 'Geada', 'Alimento nutritivo', ['comida']),
  C('musgo_cura', 'Musgo Curativo', '🌱', 'flora', ['floresta', 'pantano', 'tundra'], 0, 3, 'Rochas úmidas', 'Estanca sangramentos', 'Umidade', 'Pequena', 'Seca', 'Curativos', ['erva']),
  C('arvore_cristal', 'Árvore de Cristal', '💎', 'flora', ['magico', 'antigas'], 1, 5, 'Bosques arcanos', 'Frutos de cristal', 'Mana', 'Grande', 'Nenhuma', 'Cristais vivos', ['cristal_arcano']),
  C('videira_gelo', 'Videira-de-Gelo', '❄️', 'flora', ['congelada', 'tundra'], 0, 3, 'Geleiras', 'Sobrevive ao frio extremo', 'Neve derretida', 'Médio', 'Calor', 'Bebida rara', ['bebida']),
  C('figueira_estrangula', 'Figueira Estranguladora', '🌳', 'flora', ['selva'], 2, 2, 'Florestas tropicais', 'Sufoca outras árvores', 'Fotossíntese', 'Gigante', 'Fogo', 'Madeira dura', ['madeira']),
  C('lirio_cura', 'Lírio-de-Vida', '🌷', 'flora', ['vale', 'floresta'], 0, 4, 'Vales protegidos', 'Floresce uma vez por ano', 'Fotossíntese', 'Pequena', 'Nenhuma', 'Cura doenças graves', ['essencia']),
  C('cipó_sangue', 'Cipó-Sangue', '🌿', 'flora', ['selva', 'pantano'], 3, 3, 'Selvas densas', 'Prende quem passa', 'Fotossíntese', 'Médio', 'Fogo', 'Corante e coagulante', ['corante']),
  C('bambu_gigante', 'Bambu Gigante', '🎋', 'flora', ['selva', 'floresta'], 0, 1, 'Selvas', 'Cresce rápido', 'Fotossíntese', 'Grande', 'Fogo', 'Construção leve', ['madeira']),
];

// ------------------------------------------------------------------
// Eventos automaticos de expedicao (peso, efeito por rolagem)
// kind: bom | ruim | neutro. effects: dead, injured, supplies, days, gold, food, knowledge, fame, species, rare, site
// ------------------------------------------------------------------
const AUTO_EVENTS = [
  { key: 'ervas', icon: '🌿', kind: 'bom', w: 4, text: 'A expedição encontrou ervas medicinais.', good: { supplies: 4, injuredHeal: 1 }, bad: {}, skill: 'sobrevivencia', terr: null },
  { key: 'fonte_agua', icon: '💧', kind: 'bom', w: 4, text: 'Uma fonte de água limpa foi encontrada.', good: { supplies: 8 }, bad: {}, skill: 'sobrevivencia', terr: ['deserto', 'montanha', 'vale', 'colina'] },
  { key: 'estrada_antiga', icon: '🛤️', kind: 'bom', w: 2, text: 'Uma antiga estrada acelerou a marcha.', good: { days: -1, knowledge: 3 }, bad: { days: 1 }, skill: 'exploracao', terr: null },
  { key: 'pegadas', icon: '🐾', kind: 'bom', w: 3, text: 'Pegadas de uma criatura desconhecida foram seguidas.', good: { species: 1, knowledge: 4 }, bad: { injured: 1 }, skill: 'percepcao', terr: null },
  { key: 'viajantes', icon: '🚶', kind: 'bom', w: 2, text: 'Viajantes amistosos trocaram notícias e um mapa rabiscado.', good: { knowledge: 6, reveal: 1 }, bad: { supplies: -3 }, skill: 'diplomacia', terr: null },
  { key: 'mineral_curioso', icon: '💎', kind: 'bom', w: 2, text: 'Um mineral curioso foi encontrado à beira do caminho.', good: { gold: 60, knowledge: 4 }, bad: {}, skill: 'ciencia', terr: ['montanha', 'colina', 'vulcanica', 'deserto'] },
  { key: 'chuva', icon: '🌧️', kind: 'ruim', w: 4, text: 'Chuvas fortes atrasaram a marcha.', good: { days: 0 }, bad: { days: 1, supplies: -2 }, skill: 'sobrevivencia', terr: null },
  { key: 'tempestade_areia', icon: '🌪️', kind: 'ruim', w: 2, text: 'Uma tempestade de areia varreu o acampamento.', good: { days: 0 }, bad: { days: 1, injured: 1, supplies: -4 }, skill: 'resistencia', terr: ['deserto'] },
  { key: 'nevasca', icon: '❄️', kind: 'ruim', w: 2, text: 'Uma nevasca congelou o caminho.', good: { days: 0 }, bad: { days: 2, injured: 1, supplies: -3 }, skill: 'resistencia', terr: ['congelada', 'tundra'] },
  { key: 'animais_suprimentos', icon: '🐗', kind: 'ruim', w: 3, text: 'Animais famintos atacaram os suprimentos.', good: { supplies: 0 }, bad: { supplies: -6 }, skill: 'sobrevivencia', terr: ['floresta', 'selva', 'pantano', 'montanha'] },
  { key: 'doenca_leve', icon: '🤒', kind: 'ruim', w: 3, text: 'Alguns integrantes adoeceram.', good: { injured: 0 }, bad: { injured: 2 }, skill: 'medicina', terr: ['pantano', 'selva', 'costa'] },
  { key: 'queda', icon: '⛰️', kind: 'ruim', w: 2, text: 'Um deslizamento ferou membros da expedição.', good: { injured: 0 }, bad: { injured: 2, dead: 1 }, skill: 'resistencia', terr: ['montanha', 'colina', 'vulcanica'] },
  { key: 'perda_equip', icon: '🎒', kind: 'ruim', w: 3, text: 'Equipamentos foram perdidos na travessia.', good: { supplies: 0 }, bad: { supplies: -5 }, skill: 'engenharia', terr: null },
  { key: 'atoleiro', icon: '🟤', kind: 'ruim', w: 2, text: 'A carga atolou no pântano.', good: { days: 0 }, bad: { days: 2 }, skill: 'engenharia', terr: ['pantano', 'selva'] },
  { key: 'miragem', icon: '🌫️', kind: 'neutro', w: 2, text: 'Uma miragem confundiu o rumo.', good: { knowledge: 3 }, bad: { days: 1 }, skill: 'navegacao', terr: ['deserto', 'costa', 'oceano'] },
  { key: 'ossos_gigantes', icon: '🦴', kind: 'neutro', w: 1, text: 'Ossos gigantescos foram encontrados na areia.', good: { knowledge: 8, species: 1 }, bad: {}, skill: 'ciencia', terr: null },
  { key: 'mar_calmo', icon: '🌊', kind: 'bom', w: 3, text: 'Ventos favoráveis empurraram a embarcação.', good: { days: -1 }, bad: { days: 0 }, skill: 'navegacao', terr: ['oceano', 'costa'] },
  { key: 'mar_tempestade', icon: '⛈️', kind: 'ruim', w: 3, text: 'Uma tempestade marítima castigou o navio.', good: { days: 0 }, bad: { days: 2, injured: 2, dead: 1, supplies: -5 }, skill: 'navegacao', terr: ['oceano', 'costa'] },
];

// ------------------------------------------------------------------
// Decisoes (o jogador escolhe; cada opcao tem rolagem de sucesso)
// opt: { key, label, skill, base, good:{}, bad:{}, goodText, badText, needs? }
// ------------------------------------------------------------------
const DECISIONS = [
  { key: 'ruina_guardada', icon: '🏛️', title: 'Ruína guardada por criaturas', text: 'Uma ruína promissora é vigiada por criaturas hostis.', terr: null,
    options: [
      { key: 'soldados', label: '⚔️ Enviar os guerreiros', skill: 'combate', base: 50, good: { knowledge: 12, gold: 80, fame: 1 }, bad: { dead: 2, injured: 2 }, goodText: 'Os guerreiros expulsaram as criaturas e vasculharam a ruína.', badText: 'O combate foi duro: houve baixas.' },
      { key: 'magos', label: '🔮 Enviar magos', skill: 'magia', base: 40, good: { knowledge: 18, species: 1 }, bad: { injured: 2 }, goodText: 'Feitiços acalmaram as criaturas.', badText: 'A magia falhou e feriu alguns.' },
      { key: 'negociar', label: '🕊️ Tentar negociar', skill: 'diplomacia', base: 30, good: { knowledge: 10, species: 1 }, bad: { supplies: -4, days: 1 }, goodText: 'As criaturas permitiram a passagem.', badText: 'A tentativa fracassou e custou tempo.' },
      { key: 'furtivo', label: '🌑 Entrar furtivamente', skill: 'percepcao', base: 45, good: { knowledge: 10, gold: 60 }, bad: { injured: 1, dead: 1 }, goodText: 'A equipe entrou e saiu sem ser vista.', badText: 'Foram descobertos e perseguidos.' },
      { key: 'outra_entrada', label: '🔍 Procurar outra entrada', skill: 'exploracao', base: 45, good: { knowledge: 8, days: 1 }, bad: { days: 2, supplies: -3 }, goodText: 'Uma entrada lateral foi achada.', badText: 'Nada foi achado e o tempo passou.' },
      { key: 'abandonar', label: '↩️ Abandonar a missão', skill: null, base: 100, good: { abort: true }, bad: {}, goodText: 'A expedição decidiu recuar.', badText: '' },
    ] },
  { key: 'tempestade', icon: '⛈️', title: 'Tempestade se aproxima', text: 'O céu escurece. Uma grande tempestade vem em direção à expedição.', terr: null,
    options: [
      { key: 'abrigar', label: '⛺ Abrigar-se e esperar', skill: 'sobrevivencia', base: 60, good: { days: 1, supplies: -2 }, bad: { injured: 2, supplies: -5, days: 2 }, goodText: 'O acampamento resistiu à tempestade.', badText: 'O abrigo desabou.' },
      { key: 'seguir', label: '🥾 Seguir em frente', skill: 'resistencia', base: 35, good: { knowledge: 2 }, bad: { injured: 3, dead: 1, supplies: -4 }, goodText: 'Passaram antes que a tempestade fechasse.', badText: 'A tempestade os alcançou em campo aberto.' },
      { key: 'retornar', label: '↩️ Retornar', skill: null, base: 100, good: { abort: true }, bad: {}, goodText: 'A expedição voltou para casa.', badText: '' },
    ] },
  { key: 'bandidos', icon: '🗡️', title: 'Bandidos na estrada', text: 'Um grupo armado bloqueia o caminho e exige pagamento.', terr: ['planicie', 'floresta', 'colina', 'vale', 'deserto'],
    options: [
      { key: 'lutar', label: '⚔️ Lutar', skill: 'combate', base: 50, good: { gold: 70, fame: 1 }, bad: { dead: 2, injured: 2, supplies: -4 }, goodText: 'Os bandidos foram dispersos e deixaram um butim.', badText: 'A luta foi desastrosa.' },
      { key: 'pagar', label: '💰 Pagar a passagem', skill: 'diplomacia', base: 65, good: { gold: -60 }, bad: { gold: -120, supplies: -3 }, goodText: 'O pagamento resolveu o impasse.', badText: 'Os bandidos pegaram mais do que o combinado.' },
      { key: 'fugir', label: '🏃 Fugir', skill: 'exploracao', base: 40, good: { days: 1 }, bad: { injured: 2, supplies: -5 }, goodText: 'A expedição escapou por outro caminho.', badText: 'A fuga foi caótica.' },
    ] },
  { key: 'surto', icon: '🤒', title: 'Surto de doença', text: 'Vários integrantes apresentam febre alta.', terr: ['pantano', 'selva', 'costa', 'vale'],
    options: [
      { key: 'quarentena', label: '🚧 Isolar os doentes', skill: 'medicina', base: 55, good: { injured: 1, days: 1 }, bad: { injured: 3, dead: 1 }, goodText: 'O isolamento conteve a doença.', badText: 'A doença se espalhou mesmo assim.' },
      { key: 'tratar', label: '⚕️ Tratar com ervas', skill: 'medicina', base: 50, good: { injuredHeal: 2, species: 1 }, bad: { injured: 2, dead: 1, supplies: -3 }, goodText: 'As ervas funcionaram.', badText: 'O tratamento falhou.' },
      { key: 'continuar', label: '🥾 Continuar marchando', skill: 'resistencia', base: 30, good: { knowledge: 2 }, bad: { injured: 3, dead: 2 }, goodText: 'A doença cedeu sozinha.', badText: 'A marcha piorou tudo.' },
    ] },
  { key: 'rio_cheia', icon: '🌊', title: 'Rio em cheia', text: 'Um rio caudaloso corta o caminho.', terr: ['floresta', 'planicie', 'vale', 'selva', 'pantano'],
    options: [
      { key: 'ponte', label: '🌉 Construir uma ponte', skill: 'engenharia', base: 45, good: { days: 1, knowledge: 3 }, bad: { dead: 1, injured: 1, days: 2 }, goodText: 'A ponte improvisada aguentou.', badText: 'A ponte desabou.' },
      { key: 'vau', label: '🔍 Procurar um vau', skill: 'exploracao', base: 50, good: { days: 1 }, bad: { days: 2, supplies: -3 }, goodText: 'Um trecho raso foi achado.', badText: 'A busca foi longa.' },
      { key: 'esperar', label: '⏳ Esperar baixar', skill: null, base: 80, good: { days: 3, supplies: -3 }, bad: { days: 4, supplies: -5 }, goodText: 'O rio baixou depois de alguns dias.', badText: 'A espera foi longa.' },
    ] },
  { key: 'caverna', icon: '🕳️', title: 'Caverna instável', text: 'Uma caverna escura pode ter minérios... ou desabar.', terr: ['montanha', 'colina', 'vulcanica'],
    options: [
      { key: 'entrar', label: '🔦 Entrar', skill: 'coragem', base: 45, good: { gold: 100, knowledge: 8, rare: 1 }, bad: { dead: 2, injured: 2 }, goodText: 'Dentro da caverna havia veios ricos.', badText: 'Houve um desabamento.' },
      { key: 'escorar', label: '⚙️ Escorar antes de entrar', skill: 'engenharia', base: 60, good: { gold: 70, knowledge: 6, days: 1 }, bad: { injured: 1, days: 2 }, goodText: 'Com escoras, a exploração foi segura.', badText: 'As escoras cederam.' },
      { key: 'evitar', label: '↪️ Evitar', skill: null, base: 100, good: {}, bad: {}, goodText: 'A caverna foi deixada em paz.', badText: '' },
    ] },
  { key: 'nativos', icon: '🏕️', title: 'Povo desconhecido', text: 'Um povo desconhecido observa a expedição de longe.', terr: ['floresta', 'selva', 'planicie', 'montanha', 'deserto'],
    options: [
      { key: 'comerciar', label: '🤝 Oferecer comércio', skill: 'diplomacia', base: 55, good: { knowledge: 10, gold: 50, fame: 1, reveal: 1 }, bad: { supplies: -4, injured: 1 }, goodText: 'Trocas amistosas renderam saber e um guia.', badText: 'Houve mal-entendidos.' },
      { key: 'evitar', label: '↪️ Evitar contato', skill: 'percepcao', base: 65, good: { days: 1 }, bad: { injured: 1 }, goodText: 'A expedição passou despercebida.', badText: 'Foram vistos e hostilizados.' },
      { key: 'intimidar', label: '⚔️ Mostrar força', skill: 'combate', base: 40, good: { fame: 1 }, bad: { dead: 2, injured: 2 }, goodText: 'O povo recuou.', badText: 'O povo revidou.' },
    ] },
  { key: 'navio_abandonado', icon: '🚢', title: 'Navio abandonado', text: 'Um navio à deriva, sem tripulação visível.', terr: ['oceano', 'costa'],
    options: [
      { key: 'abordar', label: '⚓ Abordar', skill: 'coragem', base: 50, good: { gold: 120, knowledge: 8, rare: 1 }, bad: { dead: 1, injured: 2 }, goodText: 'O porão guardava riquezas.', badText: 'Uma armadilha atingiu a equipe.' },
      { key: 'rebocar', label: '⚓ Rebocar', skill: 'navegacao', base: 45, good: { gold: 80, days: 1 }, bad: { days: 2, supplies: -4 }, goodText: 'O navio foi rebocado com sucesso.', badText: 'O reboque falhou.' },
      { key: 'ignorar', label: '↪️ Ignorar', skill: null, base: 100, good: {}, bad: {}, goodText: 'O navio ficou para trás.', badText: '' },
    ] },
  { key: 'portal', icon: '🌀', title: 'Portal cintilante', text: 'Um portal instável cintila entre duas pedras.', terr: ['magico', 'antigas', 'ruinas'],
    options: [
      { key: 'investigar', label: '🔮 Investigar com magos', skill: 'magia', base: 40, good: { knowledge: 25, rare: 1, fame: 2 }, bad: { dead: 2, injured: 2, days: 2 }, goodText: 'O portal revelou um bolsão mágico repleto de cristais.', badText: 'O portal engoliu parte da equipe.' },
      { key: 'selar', label: '🛡️ Selar com runas', skill: 'conhecimento_historico', base: 55, good: { knowledge: 10 }, bad: { injured: 1, days: 1 }, goodText: 'O portal foi selado com segurança.', badText: 'As runas falharam parcialmente.' },
      { key: 'ignorar', label: '↪️ Ignorar', skill: null, base: 100, good: {}, bad: {}, goodText: 'A expedição se afastou do portal.', badText: '' },
    ] },
  { key: 'animais_gigantes', icon: '🐘', title: 'Manada de animais gigantes', text: 'Animais colossais bloqueiam o vale.', terr: ['tundra', 'planicie', 'selva', 'vale', 'congelada'],
    options: [
      { key: 'estudar', label: '📖 Estudar de longe', skill: 'ciencia', base: 60, good: { species: 1, knowledge: 8 }, bad: { days: 1 }, goodText: 'O comportamento da manada foi registrado.', badText: 'Nada foi aprendido.' },
      { key: 'cacar', label: '🏹 Caçar', skill: 'combate', base: 40, good: { food: 80, gold: 60, species: 1 }, bad: { dead: 2, injured: 2 }, goodText: 'A caçada rendeu carne e marfim.', badText: 'A manada se enfureceu.' },
      { key: 'afastar', label: '🔥 Afastar com fogo', skill: 'sobrevivencia', base: 55, good: { days: 1 }, bad: { injured: 1, supplies: -3 }, goodText: 'A manada se afastou.', badText: 'Os animais dispersaram a equipe.' },
    ] },
  { key: 'guia_misterioso', icon: '🧙', title: 'Guia misterioso', text: 'Um estranho oferece guiar a expedição a um lugar secreto.', terr: null,
    options: [
      { key: 'seguir', label: '🤝 Aceitar o guia', skill: 'percepcao', base: 45, good: { knowledge: 12, reveal: 2, site: 1 }, bad: { supplies: -6, injured: 1, days: 2 }, goodText: 'O guia levou a expedição a um lugar valioso.', badText: 'Era um golpe: houve roubo e desvio.' },
      { key: 'interrogar', label: '🗣️ Interrogá-lo', skill: 'diplomacia', base: 55, good: { knowledge: 8, reveal: 1 }, bad: { days: 1 }, goodText: 'O estranho revelou algumas pistas.', badText: 'O estranho desapareceu.' },
      { key: 'recusar', label: '↪️ Recusar', skill: null, base: 100, good: {}, bad: {}, goodText: 'A oferta foi recusada.', badText: '' },
    ] },
  { key: 'falta_agua', icon: '🏜️', title: 'Falta de água', text: 'Os cantis estão quase vazios.', terr: ['deserto', 'montanha', 'vulcanica', 'tundra'],
    options: [
      { key: 'racionar', label: '💧 Racionar', skill: 'sobrevivencia', base: 60, good: { supplies: -2 }, bad: { injured: 2, dead: 1 }, goodText: 'O racionamento bastou.', badText: 'A sede castigou o grupo.' },
      { key: 'procurar', label: '🔍 Procurar uma fonte', skill: 'percepcao', base: 45, good: { supplies: 8, knowledge: 4 }, bad: { supplies: -4, days: 1, injured: 1 }, goodText: 'Uma fonte foi encontrada.', badText: 'A busca não deu em nada.' },
      { key: 'retornar', label: '↩️ Retornar', skill: null, base: 100, good: { abort: true }, bad: {}, goodText: 'A expedição recuou.', badText: '' },
    ] },
];


// ------------------------------------------------------------------
// Postos avancados (construcoes de exploracao). exploration: valores por NIVEL
// range = alcance (tiles), safety = % menos perigos, speed = % mais rapido, reveal = raio de vigilancia passiva
// ------------------------------------------------------------------
const OUTPOSTS = [
  { key: 'posto_exploracao', name: 'Posto de Exploração', category: 'exploracao', icon: '🏕️', profession: 'Batedor', description: 'Base de partida para expedições; amplia o alcance e vigia o entorno.',
    maxLevel: 5, buildDays: 3, baseCost: { gold: 220, wood: 120 }, workersBase: 3, workersPerLevel: 1, maintenance: 2, exploration: { range: 3, safety: 2, reveal: 1 } },
  { key: 'acampamento', name: 'Acampamento Avançado', category: 'exploracao', icon: '⛺', profession: 'Guia', description: 'Abrigo e suprimentos para expedições em campo.',
    maxLevel: 5, buildDays: 2, baseCost: { gold: 140, wood: 80 }, workersBase: 2, workersPerLevel: 1, maintenance: 1, exploration: { range: 2, safety: 3, speed: 2 } },
  { key: 'torre_observacao', name: 'Torre de Observação', category: 'exploracao', icon: '🗼', profession: 'Vigia', description: 'Vigia o horizonte e revela terras vizinhas aos poucos.',
    maxLevel: 5, buildDays: 4, baseCost: { gold: 260, stone: 140, wood: 60 }, workersBase: 2, workersPerLevel: 1, maintenance: 2, exploration: { reveal: 2, safety: 1 } },
  { key: 'estacao_cientifica', name: 'Estação Científica', category: 'exploracao', icon: '🔭', profession: 'Cientista de Campo', description: 'Estuda a natureza local e produz conhecimento.',
    maxLevel: 5, buildDays: 5, baseCost: { gold: 380, stone: 100, wood: 80 }, workersBase: 3, workersPerLevel: 2, maintenance: 3, exploration: { reveal: 1 }, knowledge: 3, knowledgePerLevel: 2 },
  { key: 'posto_militar_fronteira', name: 'Posto Militar de Fronteira', category: 'exploracao', icon: '🛡️', profession: 'Sentinela', description: 'Protege rotas e expedições contra bandidos e criaturas.',
    maxLevel: 5, buildDays: 4, baseCost: { gold: 300, stone: 160, iron: 20 }, workersBase: 4, workersPerLevel: 2, maintenance: 3, stabilityBonus: 1, exploration: { safety: 5, reveal: 1 } },
  { key: 'posto_comercial', name: 'Posto Comercial', category: 'exploracao', icon: '🛒', profession: 'Comerciante de Fronteira', description: 'Negocia com viajantes e gera renda.',
    maxLevel: 5, buildDays: 3, baseCost: { gold: 240, wood: 110 }, workersBase: 3, workersPerLevel: 1, maintenance: 2, production: { gold: 8 }, productionPerLevel: { gold: 5 }, exploration: { range: 2 } },
  { key: 'estacao_cartografica', name: 'Estação Cartográfica', category: 'exploracao', icon: '🗺️', profession: 'Cartógrafo', description: 'Atualiza mapas e melhora sua precisão.',
    maxLevel: 5, buildDays: 4, baseCost: { gold: 320, wood: 90, stone: 60 }, workersBase: 3, workersPerLevel: 1, maintenance: 2, exploration: { reveal: 2, mapAccuracy: 4 } },
  { key: 'estacao_medica_campo', name: 'Estação Médica de Campo', category: 'exploracao', icon: '⚕️', profession: 'Médico de Campo', description: 'Trata doentes e feridos das expedições.',
    maxLevel: 5, buildDays: 4, baseCost: { gold: 300, wood: 100, stone: 60 }, workersBase: 3, workersPerLevel: 1, maintenance: 3, exploration: { safety: 4 } },
  { key: 'farol', name: 'Farol', category: 'exploracao', icon: '🏮', profession: 'Faroleiro', description: 'Guia navios e amplia o alcance marítimo.',
    maxLevel: 5, buildDays: 4, baseCost: { gold: 300, stone: 200 }, workersBase: 2, workersPerLevel: 1, maintenance: 2, requiresTech: 'navegacao_cartografia', exploration: { range: 4, reveal: 2, safety: 2 } },
  { key: 'estaleiro_exploracao', name: 'Estaleiro de Exploração', category: 'exploracao', icon: '⚓', profession: 'Construtor Naval', description: 'Constrói navios de exploração mais rápidos e seguros.',
    maxLevel: 5, buildDays: 6, baseCost: { gold: 600, wood: 300, iron: 40 }, workersBase: 5, workersPerLevel: 2, maintenance: 4, requiresTech: 'navegacao_construcao_naval', exploration: { range: 6, speed: 5, safety: 2 } },
];

module.exports = {
  OUTPOSTS,
  KNOWLEDGE_LEVELS, EXPEDITION_TYPES, TRANSPORTS, SPECIALTIES, SKILLS, SKILL_LABELS, SITE_TYPES, CHAIN, SITE_NAMES_A, SITE_NAMES_B,
  RARE_RESOURCES, PROJECTS, ARTIFACTS, SPECIES, AUTO_EVENTS, DECISIONS,
};
