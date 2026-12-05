// game/warCatalog.js
// Catalogo ESTATICO da guerra: vantagens entre categorias de unidade,
// especialidades de general, modificadores de terreno, bonus de
// fortificacoes e eventos aleatorios de batalha (mesmo padrao de sorteio
// usado nas demais fases).

// Triangulo classico: cavalaria > arqueiros > infantaria > cavalaria.
// Magica e apoio nao tem vantagem/desvantagem de categoria (mas magica tem
// dano bruto alto e apoio da bonus de cerco/engenharia calculado a parte).
const COUNTER = {
  cavalaria: { strongVs: 'arqueiros', weakVs: 'infantaria', bonus: 0.3 },
  arqueiros: { strongVs: 'infantaria', weakVs: 'cavalaria', bonus: 0.3 },
  infantaria: { strongVs: 'cavalaria', weakVs: 'arqueiros', bonus: 0.3 },
};

const GENERAL_SPECIALTIES = {
  ataque: { name: 'Especialista em Ataque', icon: '⚔️', atkBonus: 0.15, defBonus: 0 },
  defesa: { name: 'Especialista em Defesa', icon: '🛡️', atkBonus: 0, defBonus: 0.18 },
  cavalaria: { name: 'Especialista em Cavalaria', icon: '🐴', atkBonus: 0.08, cavalryBonus: 0.25 },
  cerco: { name: 'Especialista em Cerco', icon: '🏰', atkBonus: 0.05, siegeBonus: 0.3 },
  logistica: { name: 'Especialista em Logística', icon: '🚚', atkBonus: 0, supplyBonus: 0.3 },
  guerrilha: { name: 'Especialista em Guerrilha', icon: '🌲', atkBonus: 0.1, ambushBonus: 0.2 },
};

// Bonus de defesa do TERRENO do territorio-alvo (favorece quem defende)
const TERRAIN_DEFENSE = {
  montanha: 0.35, colina: 0.2, floresta: 0.18, pantano: 0.15, vulcanica: 0.15,
  congelada: 0.12, selva: 0.15, tundra: 0.1, ruinas: 0.15, antigas: 0.15,
  planicie: 0, vale: 0.05, deserto: 0.05, costa: 0.08, magico: 0.1, oceano: 0,
};
// Penalidade ao ATACANTE por terreno dificil (cansaco, logistica)
const TERRAIN_ATTACK_PENALTY = {
  montanha: 0.15, pantano: 0.15, deserto: 0.12, congelada: 0.15, selva: 0.12, vulcanica: 0.1,
};

// Bonus de defesa por construcao de fortificacao ativa no territorio (capital do jogador)
const FORTRESS_BONUS = {
  torre_vigia: 0.08, muralha: 0.12, fortaleza: 0.25, cidadela: 0.4, quartel: 0.05,
  delegacia: 0.05, posto_militar_fronteira: 0.15,
};

const BATTLE_EVENTS = [
  { key: 'emboscada', icon: '🌲', side: 'attacker', text: 'O inimigo preparou uma emboscada!', mod: -0.15 },
  { key: 'reforcos', icon: '📯', side: 'defender', text: 'Reforços surpresa chegaram para o defensor!', mod: 0.2 },
  { key: 'general_ferido', icon: '🩸', side: 'general', text: 'O general foi ferido durante o combate.', mod: -0.1 },
  { key: 'heroi', icon: '⭐', side: 'attacker', text: 'Um soldado se destacou como herói da batalha!', mod: 0.12 },
  { key: 'tempestade', icon: '⛈️', side: 'both', text: 'Uma tempestade atrapalhou os dois lados.', mod: -0.08 },
  { key: 'desercao', icon: '🏃', side: 'attacker', text: 'Alguns soldados desertaram antes do combate.', mod: -0.1 },
  { key: 'moral_alta', icon: '🔥', side: 'attacker', text: 'A tropa avançou com moral elevadíssima!', mod: 0.1 },
  { key: 'terreno_dificil', icon: '⛰️', side: 'attacker', text: 'O terreno atrasou o avanço das tropas.', mod: -0.08 },
];

const RESULT_TIERS = [
  { key: 'vitoria_decisiva', min: 0.68, label: 'Vitória Decisiva', icon: '🏆' },
  { key: 'vitoria', min: 0.55, label: 'Vitória', icon: '✅' },
  { key: 'empate', min: 0.45, label: 'Combate Indeciso', icon: '⚖️' },
  { key: 'derrota', min: 0.32, label: 'Derrota', icon: '❌' },
  { key: 'derrota_decisiva', min: 0, label: 'Derrota Decisiva', icon: '💀' },
];


// ------------------------------------------------------------------
// Etapa 17: posturas de batalha (ordens dadas ANTES do combate)
// ------------------------------------------------------------------
const BATTLE_STANCES = {
  ofensiva: { name: 'Ofensiva Total', icon: '⚔️', atkMult: 1.2, defMult: 0.85, desc: 'Máximo ataque, mas expõe o exército.' },
  defensiva: { name: 'Postura Defensiva', icon: '🛡️', atkMult: 0.85, defMult: 1.2, desc: 'Prioriza minimizar baixas.' },
  flanqueamento: { name: 'Flanqueamento', icon: '🌀', atkMult: 1.05, defMult: 1.0, ambushChance: 0.15, desc: 'Tenta surpreender o inimigo pelo flanco.' },
  cautelosa: { name: 'Avanço Cauteloso', icon: '🧭', atkMult: 0.95, defMult: 1.05, retreatBonus: 0.15, desc: 'Avança devagar, pronto para recuar se necessário.' },
};

// ------------------------------------------------------------------
// Cercos plurianuais: territorios "fortificados" (nivel tecnologico alto
// ou personalidade militarista/defensiva do dono) exigem cerco em vez de
// batalha unica. O cerco consome suprimentos do exercito por dia; a
// defesa do territorio-alvo se desgasta lentamente (fome, isolamento).
// ------------------------------------------------------------------
const SIEGE_THRESHOLD_TECH = 15; // nivel tecnologico do dono a partir do qual o alvo exige cerco
const SIEGE = {
  attackerSupplyDrainPerDay: 3, defenderDefenseDecayPerDay: 0.018,
  skirmishChance: 0.12, maxDays: 60,
};

// ------------------------------------------------------------------
// Prisioneiros de guerra
// ------------------------------------------------------------------
const PRISONER_CAPTURE_CHANCE = 0.35; // por vitoria (nao decisiva conta menos)
const PRISONER_RANSOM_GOLD = 12; // por prisioneiro
const PRISONER_LABOR_WORKERS = 1; // cada prisioneiro em trabalho forcado conta como 1 trabalhador temporario

// ------------------------------------------------------------------
// Espionagem militar
// ------------------------------------------------------------------
const SPY_MISSIONS = {
  reconhecer: { name: 'Reconhecer Defesas', icon: '🔭', cost: 150, desc: 'Revela uma estimativa da força defensiva do reino-alvo.' },
  sabotar: { name: 'Sabotar Fortificações', icon: '💣', cost: 250, desc: 'Reduz temporariamente a defesa de um território inimigo.' },
  resgatar: { name: 'Libertar Prisioneiros', icon: '🔓', cost: 200, desc: 'Tenta libertar prisioneiros capturados pelo inimigo (narrativo: melhora a relação).' },
};

// ------------------------------------------------------------------
// Resistencia em territorio recem-conquistado
// ------------------------------------------------------------------
const UNREST_DAYS = 45; // dias de instabilidade apos conquista
const UNREST_REVOLT_BASE = 0.012; // chance diaria de revolta enquanto ha instabilidade

module.exports = {
  COUNTER, GENERAL_SPECIALTIES, TERRAIN_DEFENSE, TERRAIN_ATTACK_PENALTY, FORTRESS_BONUS, BATTLE_EVENTS, RESULT_TIERS,
  BATTLE_STANCES, SIEGE_THRESHOLD_TECH, SIEGE, PRISONER_CAPTURE_CHANCE, PRISONER_RANSOM_GOLD, PRISONER_LABOR_WORKERS,
  SPY_MISSIONS, UNREST_DAYS, UNREST_REVOLT_BASE,
};
