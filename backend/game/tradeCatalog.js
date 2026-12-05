// game/tradeCatalog.js
// Catalogo ESTATICO do comercio internacional: transportes (terrestres e
// maritimos), mercadores, empresas, eventos e decisoes de risco (mesmo
// padrao de sorteio usado nas expedicoes), perfil economico de cada
// personalidade de reino de IA, e duracao de contratos.

const TRADEABLE = ['food', 'wood', 'stone', 'iron', 'coal', 'copper', 'silver', 'crystals', 'marble', 'mana'];
const RES_NAME = { food: 'Comida', wood: 'Madeira', stone: 'Pedra', iron: 'Ferro', coal: 'Carvão', copper: 'Cobre', silver: 'Prata', crystals: 'Cristais', marble: 'Mármore', mana: 'Mana', gold: 'Ouro' };
const RES_ICON = { food: '🌾', wood: '🌳', stone: '🧱', iron: '⛏️', coal: '⚫', copper: '🟤', silver: '🥈', crystals: '💎', marble: '⬜', mana: '🔮', gold: '💰' };

const TRANSPORTS = {
  carroca: { name: 'Carroça Comercial', icon: '🛒', sea: false, capacity: 200, speed: 1.0, gold: 30, guardsMax: 2, risk: 1.0 },
  caravana: { name: 'Caravana Grande', icon: '🐫', sea: false, capacity: 600, speed: 0.85, gold: 80, guardsMax: 6, risk: 0.8 },
  navio_mercante: { name: 'Navio Mercante', icon: '⛵', sea: true, capacity: 900, speed: 1.3, gold: 200, guardsMax: 4, risk: 1.1, tech: 'navegacao_navegacao_costeira' },
  frota_mercante: { name: 'Frota Mercante', icon: '🚢', sea: true, capacity: 2200, speed: 1.6, gold: 500, guardsMax: 10, risk: 0.7, tech: 'navegacao_construcao_naval' },
};

const MERCHANT_SPECIALTIES = {
  negociador: { name: 'Negociador', icon: '🤝', bonus: 'negotiation' },
  cambista: { name: 'Cambista', icon: '💱', bonus: 'price' },
  mercador_luxo: { name: 'Mercador de Luxo', icon: '💍', bonus: 'price' },
  mercador_maritimo: { name: 'Mercador Marítimo', icon: '⚓', bonus: 'safety' },
  contrabandista: { name: 'Contrabandista', icon: '🕶️', bonus: 'stealth' },
};

const COMPANY_TYPES = {
  comercial: { name: 'Companhia Comercial', icon: '🏪', cost: 500, dailyReturn: [0.02, 0.05], failChance: 0.006 },
  agricola: { name: 'Companhia Agrícola', icon: '🌾', cost: 450, dailyReturn: [0.015, 0.04], failChance: 0.004 },
  mineradora: { name: 'Companhia Mineradora', icon: '⛏️', cost: 600, dailyReturn: [0.02, 0.06], failChance: 0.007 },
  industrial: { name: 'Companhia Industrial', icon: '🏭', cost: 700, dailyReturn: [0.025, 0.06], failChance: 0.007 },
  maritima: { name: 'Companhia Marítima', icon: '⚓', cost: 800, dailyReturn: [0.03, 0.08], failChance: 0.01 },
  bancaria: { name: 'Casa Bancária Privada', icon: '🏦', cost: 900, dailyReturn: [0.015, 0.035], failChance: 0.003 },
};

const CONTRACT_DURATIONS = {
  curto: { name: 'Curto prazo', days: 30, priceBonus: 0, penalty: 0.5 },
  medio: { name: 'Médio prazo', days: 90, priceBonus: 0.06, penalty: 1 },
  longo: { name: 'Longo prazo', days: 180, priceBonus: 0.12, penalty: 1.8 },
};

const AI_PROFILE = {
  militarista: { surplus: ['iron', 'coal'], deficit: ['food', 'silver'], tariff: 8, label: 'Militar' },
  mercantil: { surplus: ['silver', 'marble', 'crystals'], deficit: ['wood', 'stone'], tariff: 2, label: 'Mercantil' },
  expansionista: { surplus: ['wood', 'stone'], deficit: ['iron', 'gold'], tariff: 5, label: 'Expansionista' },
  diplomatico: { surplus: ['food', 'marble'], deficit: ['crystals', 'mana'], tariff: 3, label: 'Diplomático' },
  isolacionista: { surplus: ['mana', 'crystals'], deficit: ['food', 'iron'], tariff: 15, label: 'Isolacionista' },
};

const AUTO_EVENTS = [
  { key: 'estrada_boa', icon: '🛤️', w: 3, text: 'Estradas em bom estado aceleraram a viagem.', good: { days: -1 }, bad: { days: 0 } },
  { key: 'chuva_forte', icon: '🌧️', w: 3, text: 'Chuvas fortes atrasaram a caravana.', good: { days: 0 }, bad: { days: 1, cargoLoss: 0.03 } },
  { key: 'eixo_quebrado', icon: '🔧', w: 2, text: 'Um eixo quebrou no caminho.', good: { days: 0 }, bad: { days: 1, gold: -20 } },
  { key: 'vento_favoravel', icon: '💨', w: 3, text: 'Ventos favoráveis empurraram o navio.', good: { days: -1 }, bad: { days: 0 } },
  { key: 'mare_ruim', icon: '🌊', w: 2, text: 'Marés ruins atrasaram a travessia.', good: { days: 0 }, bad: { days: 1 } },
  { key: 'mercador_amigo', icon: '🤝', w: 2, text: 'Um mercador amigo compartilhou informações do mercado.', good: { priceBonus: 0.04 }, bad: {} },
];

const DECISIONS = [
  { key: 'bandidos', icon: '🗡️', title: 'Bandidos na estrada', text: 'Um bando armado exige pedágio para deixar a caravana passar.', sea: false,
    options: [
      { key: 'lutar', label: '⚔️ Lutar (guardas)', useGuards: true, base: 40, good: { gold: 0 }, bad: { cargoLoss: 0.25, gold: -30 }, goodText: 'Os guardas expulsaram os bandidos sem perdas.', badText: 'A luta foi dura: parte da carga se perdeu.' },
      { key: 'pagar', label: '💰 Pagar o pedágio', base: 70, good: { gold: -40 }, bad: { gold: -100 }, goodText: 'O pagamento resolveu o impasse.', badText: 'Os bandidos levaram mais do que o combinado.' },
      { key: 'fugir', label: '🏃 Tentar fugir', base: 45, good: { days: 1 }, bad: { cargoLoss: 0.35, days: 2 }, goodText: 'A caravana escapou por um desvio.', badText: 'Parte da carga foi abandonada na fuga.' },
    ] },
  { key: 'piratas', icon: '⚓', title: 'Navio pirata à vista', text: 'Um navio pirata se aproxima rapidamente.', sea: true,
    options: [
      { key: 'lutar', label: '⚔️ Enfrentar (guardas)', useGuards: true, base: 35, good: { gold: 0 }, bad: { cargoLoss: 0.3, shipLoss: 0.15 }, goodText: 'A tripulação repeliu o ataque.', badText: 'O combate danificou parte da carga.' },
      { key: 'fugir', label: '⛵ Tentar fugir', base: 50, good: { days: 1 }, bad: { cargoLoss: 0.2, days: 1 }, goodText: 'O navio escapou em alto-mar.', badText: 'Parte da carga foi jogada ao mar para ganhar velocidade.' },
      { key: 'negociar', label: '🤝 Negociar passagem', base: 55, good: { gold: -60 }, bad: { gold: -150, cargoLoss: 0.15 }, goodText: 'Um pagamento evitou o pior.', badText: 'Os piratas levaram mais do que prometido.' },
    ] },
  { key: 'tempestade', icon: '⛈️', title: 'Tempestade se forma', text: 'Nuvens escuras ameaçam a rota.', sea: null,
    options: [
      { key: 'abrigar', label: '⛺ Abrigar-se', base: 60, good: { days: 1 }, bad: { days: 2, cargoLoss: 0.1 }, goodText: 'O abrigo protegeu a carga.', badText: 'Parte da carga se danificou mesmo assim.' },
      { key: 'seguir', label: '🥾 Seguir em frente', base: 35, good: { days: 0 }, bad: { cargoLoss: 0.3, shipLoss: 0.1, days: 1 }, goodText: 'A tempestade passou ao largo.', badText: 'A tempestade castigou a viagem.' },
    ] },
  { key: 'alfandega_corrupta', icon: '🛃', title: 'Fiscal corrupto', text: 'Um fiscal de fronteira insinua que "taxas extras" agilizariam a passagem.', sea: null,
    options: [
      { key: 'subornar', label: '💰 Subornar', base: 65, good: { gold: -25 }, bad: { gold: -25, corruption: 3 }, goodText: 'A passagem foi liberada sem alarde.', badText: 'O suborno foi descoberto: escândalo evitado a duras penas.' },
      { key: 'recusar', label: '📜 Recusar e mostrar documentos', base: 55, good: { days: 0 }, bad: { days: 2 }, goodText: 'Os documentos convenceram o fiscal.', badText: 'A caravana foi detida por dias.' },
    ] },
];

module.exports = { TRADEABLE, RES_NAME, RES_ICON, TRANSPORTS, MERCHANT_SPECIALTIES, COMPANY_TYPES, CONTRACT_DURATIONS, AI_PROFILE, AUTO_EVENTS, DECISIONS };
