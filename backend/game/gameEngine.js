require('../database/dev');
// game/gameEngine.js
// O motor central da simulacao. Tudo que acontece "com o tempo" passa por
// aqui -- producao, consumo, populacao, felicidade, estabilidade, eventos.
// Controllers chamam essas funcoes; elas nunca respondem HTTP diretamente.

const db = require('../database/db');
const Buildings = require('./buildingsCatalog');
const Military = require('./militaryUnitsCatalog');
const { getEventDef, pickRandomEvent, pickDecisionEvent, pickAutoEvent } = require('./eventsCatalog');
const Content = require('./contentEngine'); // Narrador: variacao de texto e memoria anti-repeticao
const { OBJECTIVES, evaluateObjectives } = require('./objectivesCatalog');
const { getGovernment } = require('./governmentsCatalog');
const Characters = require('./charactersCatalog');
const Politics = require('./politicsEngine');
const Tech = require('./techEngine');
const Exploration = require('./explorationEngine');
const Trade = require('./tradeEngine');
const Diplomacy = require('./diplomacyEngine');
const War = require('./militaryEngine');
const Culture = require('./cultureEngine');
const Security = require('./securityEngine');
const Magic = require('./magicEngine');
const Dynasty = require('./dynastyEngine');
const Religion = require('./religionEngine');
const Infra = require('./infraEngine');
const Life = require('./lifeEngine');
const Cities = require('./cityEngine');
const Campaign = require('./campaignEngine');
const Gov = require('./govEngine');

// ------------------------------------------------------------------
// Constantes de balanceamento (ajustaveis sem tocar na logica).
// ------------------------------------------------------------------
const Calendar = require('./calendar'); // Etapa 46: ano de 400 dias, estações de 100 dias, 12 meses
const SEASON_LENGTH_DAYS = Calendar.SEASON_DAYS;
const YEAR_LENGTH_DAYS = Calendar.YEAR_DAYS;
const SEASONS = ['primavera', 'verao', 'outono', 'inverno'];
// Etapa 49: ESCALA DOS EVENTOS. Os efeitos materiais (ouro, comida, madeira, pedra, ferro) crescem com a era: x1,0 · x1,4 · x1,8 · x2,2 · x2,6.
// Não escalam: festas, marcos de nível, oportunidades (já escalam por riqueza) e minijogos (o desempenho é quem decide).
const SCALED_RES = ['gold', 'food', 'wood', 'stone', 'iron'];
function eventScaleFor(kingdomId, def, option) { if (!def || (option && option.minigame) || def.festival || /^(fest_|lvl\||op\|)/.test(def.key || '')) return 1; try { const e = require('./campaignEngine').ensureState(kingdomId).era || 1; return 1 + 0.4 * (Math.min(5, Math.max(1, e)) - 1); } catch (_e) { __kotDev(_e); return 1; } }
function scaleEffect(effect, f) { if (!effect || f === 1) return effect; const o = { ...effect }; for (const k of SCALED_RES) if (o[k]) o[k] = Math.round(o[k] * f); return o; }
// Etapa 52: RAMPA DE ENTRADA do inverno. A simulação mostrou que o 1º inverno (100 dias, comida −30%, consumo +12%) derrubava reinos novos: comida zerada no fim do ano 1 em 9 de 12 execuções,
// e a população final variava até 2,15× entre execuções idênticas conforme a sorte de cada uma na fome inicial. O inverno agora chega a 50% da força no ano 1, 75% no ano 2 e 100% do ano 3 em diante.
// Etapa 53: LIMITE RÍGIDO DO CRESCIMENTO. A simulação de 30 anos mostrou a população indo de 102 mil (ano 22) a 13,5 MILHÕES (ano 30) com 834 prédios, com felicidade, comida e ouro em zero:
// os bônus de crescimento acumulados (milhares de evoluções, tecnologias, governo) venciam a penalidade de moradia (−0,6 dentro de uma soma) e a fome não travava nada.
// Agora: a imigração afunila entre 100% e 115% de ocupação e zera acima disso; fome = nenhuma imigração; acima de 150% a população encolhe, até −2% ao dia. (A 1ª versão cortava tudo em 100% e deixou o crescimento lento demais: 31,8 mil contra 48,9 mil no ano 15.)
// Etapa 69: TOLERÂNCIA DE OCUPAÇÃO configurável. PADRÃO 1,05 (antes 1,15; KOT_OCC_TOL=1.15 restaura o comportamento antigo). Medido em simulação (economista e equilibrado+ditadura, 12 anos): sem-teto cai de ~11% e ~8,5% para ~5%, a felicidade sobe 10–13 pontos e a população do ano 12 cai 7%–18%. A imigração afunila de 100% até a tolerância e zera nela; acima dela a população sobrante vai embora devagar (0 → −0,2%/dia até 150%).
// No equilíbrio a população fica em ~tolerância × moradia, então o sem-teto estrutural é (tol − 1) / tol (1,15 → ~13%; 1,05 → ~5%).
const DEFAULT_OCC_TOL = 1.05; const occTolerance = () => { const v = Number(process.env.KOT_OCC_TOL); return v >= 1.01 && v <= 1.4 ? v : DEFAULT_OCC_TOL; };
function capGrowth(rate, occupancy, foodDeficit, tol = occTolerance()) {
  if (process.env.KOT_GROWTH_CAP === '0') return rate;
  if (occupancy > 1.5) return Math.min(rate, -Math.min(0.02, 0.004 * (occupancy - 1))); // muito lotado: a população encolhe (até 2% ao dia)
  if (occupancy > tol) return Math.min(rate, -0.002 * (occupancy - tol) / (1.5 - tol)); // lotado: nenhuma imigração e a população SOBRANTE vai embora devagar (contínuo com o encolhimento forte em 150%)
  if (foodDeficit) return Math.min(rate, 0);                                             // fome: nenhuma imigração
  if (occupancy > 1.0 && rate > 0) return rate * (tol - occupancy) / (tol - 1);          // 100% → tolerância: a imigração afunila de 100% para 0%
  return rate;
}
// Etapa 71 — EMPREGO GRADUAL. Antes: degrau em 30% de desemprego (−10 de felicidade e −0,4 de crescimento acima; +3 e +0,1 abaixo). Com ~3,7 trabalhadores por edifício contra 32 moradores por casa o
// desemprego fica em ~90% por desenho: o limiar era inalcançável e o jogador levava a penalidade máxima o tempo todo, sem como melhorá-la. Agora o efeito cresce de forma contínua com a taxa de OCUPAÇÃO
// (empregados e exército sobre a população) e atinge o máximo com 20% ocupados, que se consegue construindo locais de trabalho. KOT_UNEMP=step restaura o degrau antigo; =solved trata como pleno emprego (experimentos).
const { EMPLOYMENT_FULL, occupiedShare, perceivedUnemployment } = require('./employment');
function employmentEffects(unemploymentRate) {
  const mode = process.env.KOT_UNEMP; if (mode === 'step') return unemploymentRate > 0.3 ? { happiness: -10, growth: -0.4 } : { happiness: 3, growth: 0.1 };
  const occupied = mode === 'solved' ? 1 : occupiedShare(unemploymentRate); // 0..1
  return { happiness: -10 + 13 * occupied, growth: -0.4 + 0.5 * occupied };
}
const WINTER_RAMP = [0.5, 0.75, 1];
const winterRamp = (year) => (process.env.KOT_WINTER_RAMP === '0' ? 1 : WINTER_RAMP[Math.min(WINTER_RAMP.length, Math.max(1, year)) - 1]);
function easeSeason(mod, season, year) { if (season !== 'inverno' || process.env.KOT_WINTER_RAMP === '0') return mod; const r = WINTER_RAMP[Math.min(WINTER_RAMP.length, Math.max(1, year)) - 1]; if (r >= 1) return mod; const out = {}; for (const [k, v] of Object.entries(mod)) { const neutral = /Mult$/.test(k) ? 1 : 0; out[k] = neutral + (v - neutral) * r; } return out; }
const ADMIN_FREE_POP = 3000, ADMIN_RATE = 0.07, ADMIN_QUAD = 0; // admin = RATE·x + QUAD·x² (x = habitantes acima de 3.000). Calibrado por simulação: 0,12 zerava o ouro; a curva progressiva (0,06 + 8e-6·x²) deixou o saldo ~0 desde o ano 2; 0,07 linear foi o melhor (nenhum ano zerado e ouro no teto em metade dos anos tardios)
const BREAKDOWN = new Map(); // Etapa 47: a decomposição dos números do último dia (felicidade, estabilidade, ouro/dia)
const SEASON_LABELS = { primavera: 'Primavera', verao: 'Verão', outono: 'Outono', inverno: 'Inverno' };

const FOOD_PER_CAPITA = 0.45;
// Etapa 129: CARÊNCIA DE COMIDA — nos primeiros 30 dias o povo come metade (celeiros de partida, sobras da viagem). Sem isso, quem explora as telas e clica em "+7 dias" perdia o reino de fome antes de entender o jogo.
const FOOD_GRACE_DAYS = 30, FOOD_GRACE_MULT = 0.5;
const foodGrace = (day) => (process.env.KOT_FOOD_GRACE === '0' ? 1 : (day <= FOOD_GRACE_DAYS ? FOOD_GRACE_MULT : 1));
const BASE_STORAGE_CAP = 5000;
const BASE_GOLD_CAP = 15000;
const BASE_HOUSING = 1100;          // capacidade "de fabrica" da capital, antes de casas construidas
const TAX_INCOME_FACTOR = 0.003;    // ouro/dia por habitante por 1% de imposto
const BASE_GROWTH_RATE = 0.009;     // crescimento populacional maximo por dia (fracao da populacao)
const EVENT_CHANCE_PER_DAY = 0.22;
const MAX_PENDING_EVENTS = 5;
const LAST_RESOLVED = new Map(); // eventId -> resultado da última resolução (dado, efeito, nível)
const DECISION_EVENT_CHANCE_PER_DAY = 0.3; // trilha separada, garante decisoes do jogador com frequencia

const RESOURCE_KEYS = ['gold', 'food', 'wood', 'stone', 'iron', 'crystals', 'coal', 'copper', 'silver', 'marble', 'mana'];
const BASE_BUILDERS = 20;
const EVENTS_PER_DAY_ROLLS = 2; // quantas "tentativas" de evento rolam por dia (mundo vivo = varios acontecimentos)

function getSeason(day) {
  const idx = Math.floor(((day - 1) % YEAR_LENGTH_DAYS) / SEASON_LENGTH_DAYS);
  return SEASONS[idx];
}
function getYear(day) { return Math.floor((day - 1) / YEAR_LENGTH_DAYS) + 1; }

// Modificadores sazonais simples sobre producao/consumo de alimento.
// Etapa 46: as estações (100 dias cada) influenciam a comida, a madeira, a pedra, o ouro, o crescimento, a felicidade, o aquecimento e as obras.
const SEASON_MODIFIERS = {
  primavera: { foodProdMult: 1.15, foodConsumeMult: 1.0, growth: 0.10, happiness: 1.5 },
  verao:     { foodProdMult: 1.05, foodConsumeMult: 1.08, woodMult: 1.1, stoneMult: 1.1, ironMult: 1.05, goldMult: 1.10, growth: 0.05, happiness: 3, buildBonus: 15 },
  outono:    { foodProdMult: 1.25, foodConsumeMult: 1.0, woodMult: 1.15, goldMult: 1.05, happiness: 1, buildBonus: 5 },
  inverno:   { foodProdMult: 0.7, foodConsumeMult: 1.12, woodMult: 0.85, stoneMult: 0.85, ironMult: 0.9, goldMult: 0.92, manaMult: 1.1, growth: -0.12, happiness: -3, heatWood: 0.006, buildStall: 0.2 },
};
// Resumo legível do que cada estação faz (a interface mostra no cabeçalho, no panorama e nos conselhos).
const SEASON_NOTES = {
  primavera: ['🌱 Lavouras +15%', '👶 Povo cresce mais depressa (+)', '😊 Ânimo +1,5'],
  verao: ['☀️ Comércio e turismo: ouro +10%', '⛏️ Madeira e pedra +10%', '🔨 Obras mais rápidas', '😊 Ânimo +3', '🍽️ O povo come +8%'],
  outono: ['🌾 COLHEITA: comida +25% (estoque para o inverno!)', '🪵 Madeira +15% (lenha)', '🔨 Obras um pouco mais rápidas'],
  inverno: ['❄️ Comida −30% e o povo come +12%: CUIDE DO ESTOQUE', '🔥 Aquecimento consome madeira', '🔨 Obras travam às vezes', '👶 Crescimento cai', '⛏️ Madeira/pedra −15%, ouro −8%', '🔮 Noites longas: mana +10%', '😟 Ânimo −3', '🌱 Reinos novos têm invernos mais brandos: 50% da força no 1º ano e 75% no 2º'],
};

// ------------------------------------------------------------------
// Helpers de banco
// ------------------------------------------------------------------
function getKingdomRow(kingdomId) {
  const row = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  if (!row) throw new Error('Reino não encontrado.');
  return row;
}

// Etapa 111: a mesma mensagem não se repete dentro de 10 dias (antes "O estoque de comida chegou a zero!" saía TODO dia: 193 vezes em 200 dias, e afogava os avisos que importam). Se o problema continua, o aviso volta a cada 10 dias.
const NOTIF_DEDUP_DIAS = 10;
function addNotification(kingdomId, day, icon, category, message) {
  if (db.prepare('SELECT 1 x FROM notifications WHERE kingdom_id = ? AND day >= ? AND category = ? AND message = ? LIMIT 1').get(kingdomId, day - NOTIF_DEDUP_DIAS, category, message)) return;
  db.prepare(
    'INSERT INTO notifications (kingdom_id, day, icon, category, message) VALUES (?, ?, ?, ?, ?)'
  ).run(kingdomId, day, icon, category, message);
}

function addHistory(kingdomId, year, icon, title) {
  db.prepare(
    'INSERT INTO history_events (kingdom_id, year, icon, title) VALUES (?, ?, ?, ?)'
  ).run(kingdomId, year, icon, title);
}

// ------------------------------------------------------------------
// Construcoes ativas + estatisticas agregadas
// ------------------------------------------------------------------
// Cache por reino, valido enquanto a tabela de construcoes nao muda (db.buildingsVersion) nem outra conexao escreve (data_version).
const _bCache = new Map();
const _dbVersion = () => `${db.buildingsVersion}:${db.pragma('data_version', { simple: true })}`;
function getBuildingsRaw(kingdomId) {
  const v = _dbVersion(); let c = _bCache.get(kingdomId);
  if (!c || c.v !== v) { c = { v, raw: db.prepare('SELECT * FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL ORDER BY id ASC').all(kingdomId), active: null }; _bCache.set(kingdomId, c); }
  return c.raw.slice();
}

// Etapa 98: uma linha com chave de edifício desconhecida (dado ruim: SQL manual, catálogo que mudou) NÃO pode derrubar a simulação do reino: é ignorada.
const _chavesRuins = new Set();
const okKey = (row) => { try { Buildings.getDef(row.building_key); return true; } catch (_e) { __kotDev(_e); return false; } }; // linha com chave conhecida (as demais são ignoradas)
function safeStats(row) { try { return withStats(row); } catch (e) { if (!_chavesRuins.has(row.building_key)) { _chavesRuins.add(row.building_key); console.warn(`Edifício desconhecido ignorado: ${row.building_key} (id ${row.id})`); } return null; } }
function withStats(row) {
  const def = Buildings.getDef(row.building_key);
  const stats = Buildings.getStatsAtLevel(def, row.level);
  const efficiency = stats.workersRequired > 0
    ? Math.min(1, row.workers_assigned / stats.workersRequired)
    : 1;
  return { row, def, stats, efficiency };
}

function getActiveWithStats(kingdomId) {
  getBuildingsRaw(kingdomId); const c = _bCache.get(kingdomId);
  if (!c.active) c.active = c.raw.filter(b => b.status === 'active').map(safeStats).filter(Boolean);
  return c.active.slice();
}

function computeHousingCapacity(activeList, kingdomId) {
  const base = BASE_HOUSING + activeList.reduce((sum, b) => sum + (b.stats.housing || 0), 0);
  return kingdomId ? Math.round(base * (1 + require('./programs').effects(kingdomId).housingPct / 100)) : base; // Etapa 55: Fundo de Obras Públicas
}

// Etapa 55: CONSTRUTORES ESCALAM COM O REINO. A simulação de 30 anos mostrou o saldo de ouro chegando a +20 mil por dia enquanto os construtores eram FIXOS em 20: o ouro não tinha como virar
// construção/evolução mais rápido, e o cofre ficava no teto. Agora: +1 construtor a cada 1.500 habitantes (até +60) e +5 por era depois da primeira. Interruptor de experimento: KOT_BUILDER_SCALE=0.
function computeBuildersCapacity(activeList, kingdomId) {
  let cap = BASE_BUILDERS + activeList.reduce((sum, b) => sum + (b.stats.builderBonus || 0), 0);
  if (kingdomId && process.env.KOT_BUILDER_SCALE !== '0') {
    const row = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId); let era = 1; try { era = require('./campaignEngine').ensureState(kingdomId).era || 1; } catch (_e) { __kotDev(_e); era = 1; }
    cap += Math.min(60, Math.floor(((row && row.total) || 0) / 1500)) + 5 * (Math.max(1, era) - 1);
  }
  return cap;
}

function computeStorageCapacity(activeList) {
  const caps = {};
  for (const res of RESOURCE_KEYS) caps[res] = res === 'gold' ? BASE_GOLD_CAP : BASE_STORAGE_CAP;
  for (const b of activeList) {
    for (const [res, amt] of Object.entries(b.stats.storageBonus || {})) {
      caps[res] = (caps[res] || 0) + amt;
    }
  }
  return caps;
}

// ------------------------------------------------------------------
// Snapshot: usado por objetivos e por telas de resumo
// ------------------------------------------------------------------
function buildSnapshot(kingdomId) {
  const kingdom = getKingdomRow(kingdomId);
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const allBuildings = getBuildingsRaw(kingdomId);
  const activeList = allBuildings.filter(b => b.status === 'active').map(safeStats).filter(Boolean);

  const buildingLevels = {};
  const buildingCounts = {};
  let maxBuildingLevel = 0;
  for (const b of allBuildings) {
    buildingLevels[b.building_key] = Math.max(buildingLevels[b.building_key] || 0, b.level);
    if (b.level >= 1) buildingCounts[b.building_key] = (buildingCounts[b.building_key] || 0) + 1;
    if (b.level > maxBuildingLevel) maxBuildingLevel = b.level;
  }

  const totalWorkersAssigned = allBuildings.reduce((s, b) => s + (b.workers_assigned || 0), 0);

  const territoryRows = db.prepare('SELECT terrain FROM territories WHERE owner_kingdom_id = ?').all(kingdomId);
  const territoriesCount = territoryRows.length;
  const terrainsControlled = [...new Set(territoryRows.map(t => t.terrain))];

  const charactersCount = db.prepare('SELECT COUNT(*) c FROM characters WHERE kingdom_id = ?').get(kingdomId).c;
  const eventsResolvedCount = db.prepare("SELECT COUNT(*) c FROM kingdom_events WHERE kingdom_id = ? AND status = 'resolved'").get(kingdomId).c;
  const bulkUpgradesDone = db.prepare('SELECT bulk_upgrades_count FROM kingdoms WHERE id = ?').get(kingdomId).bulk_upgrades_count;
  const chainEventsCompleted = db.prepare("SELECT COUNT(*) c FROM kingdom_events WHERE kingdom_id = ? AND event_key = 'comerciante_organizacao_interessada' AND status IN ('resolved','expired')").get(kingdomId).c;
  const timedEventsHandled = db.prepare("SELECT COUNT(*) c FROM kingdom_events WHERE kingdom_id = ? AND status = 'resolved' AND deadline_day IS NOT NULL").get(kingdomId).c;
  const marketTradesCount = db.prepare('SELECT COUNT(*) c FROM market_trades WHERE kingdom_id = ?').get(kingdomId).c;
  const settlementsCount = db.prepare('SELECT COUNT(*) c FROM settlements WHERE kingdom_id = ?').get(kingdomId).c;
  const armyTotal = db.prepare('SELECT COALESCE(SUM(quantity),0) s FROM army_units WHERE kingdom_id = ?').get(kingdomId).s;
  const armyByUnit = Object.fromEntries(
    db.prepare('SELECT unit_key, quantity FROM army_units WHERE kingdom_id = ?').all(kingdomId).map(r => [r.unit_key, r.quantity])
  );
  const buildersCapacity = computeBuildersCapacity(activeList, kingdomId);

  return {
    day: kingdom.current_day,
    season: getSeason(kingdom.current_day),
    year: getYear(kingdom.current_day), ...Calendar.fields(kingdom.current_day),
    government: kingdom.government,
    population: population.total,
    unemployed: population.unemployed,
    resources: {
      gold: resources.gold, food: resources.food, wood: resources.wood, stone: resources.stone,
      iron: resources.iron, crystals: resources.crystals, coal: resources.coal,
      copper: resources.copper, silver: resources.silver, marble: resources.marble, mana: resources.mana,
    },
    buildingLevels,
    buildingCounts,
    activeBuildingsCount: allBuildings.filter(b => b.status === 'active').length,
    totalWorkersAssigned,
    happiness: kingdom.happiness,
    stability: kingdom.stability,
    maxBuildingLevel,
    taxRate: kingdom.tax_rate,
    housingCapacity: computeHousingCapacity(activeList, kingdomId),
    storageCapacity: computeStorageCapacity(activeList),
    territoriesCount,
    terrainsControlled,
    charactersCount,
    eventsResolvedCount,
    bulkUpgradesDone, chainEventsCompleted, timedEventsHandled,
    marketTradesCount,
    settlementsCount,
    armyTotal,
    armyByUnit,
    buildersCapacity,
    ...Politics.getSnapshotFields(kingdomId),
    ...Tech.getSnapshotFields(kingdomId),
    ...Exploration.getSnapshotFields(kingdomId),
    ...Trade.getSnapshotFields(kingdomId),
    ...Diplomacy.getSnapshotFields(kingdomId),
    ...War.getSnapshotFields(kingdomId),
    ...Culture.getSnapshotFields(kingdomId),
    ...Security.getSnapshotFields(kingdomId),
    ...Magic.getSnapshotFields(kingdomId),
    ...Dynasty.getSnapshotFields(kingdomId),
    ...Religion.getSnapshotFields(kingdomId),
    ...Infra.getSnapshotFields(kingdomId),
  };
}

// ------------------------------------------------------------------
// Avancar um dia (o "tick" principal do jogo)
// ------------------------------------------------------------------
function advanceDayCore(kingdomId) {
  const result = db.transaction(() => {
    const kingdom = getKingdomRow(kingdomId);
    const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
    const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
    const nextDay = kingdom.current_day + 1;
    const season = getSeason(nextDay);
    const seasonMod = easeSeason(SEASON_MODIFIERS[season], season, require('./calendar').yearOf(kingdom.current_day + 1));
    const notifications = [];
    const gov = getGovernment(kingdom.government) || { effects: {} };
    const ge = { stability: 0, happiness: 0, economyMult: 1, growthMult: 1, corruption: 0, adminEfficiency: 0, ...gov.effects };
    const pm = Politics.getModifiers(kingdomId); // leis e reformas em vigor
    const tm = Tech.getModifiers(kingdomId);     // tecnologias e educacao

    // 0) Promover construcoes "na fila" (Etapa 14: construcao em massa) para "em obra" quando houver vaga -----
    const Buildings2 = require('./buildingsCatalog');
    const queuedRows = db.prepare("SELECT * FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL AND status = 'queued' ORDER BY id").all(kingdomId).filter(okKey);
    if (queuedRows.length) {
      const inProg = db.prepare("SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL AND days_remaining > 0").get(kingdomId).c;
      const bonus = getActiveWithStats(kingdomId).reduce((s, b) => s + (b.stats.queueSlotBonus || 0), 0);
      const maxSim = 4 + bonus + (() => { try { return require('./buildSlots').activeSlots(kingdomId); } catch (_e) { __kotDev(_e); return 0; } })(); // Etapa 72: as vagas alugadas (Etapa 71) também valem na promoção da fila (antes só valiam ao iniciar obras)
      let free = Math.max(0, maxSim - inProg);
      for (const q of queuedRows) {
        if (free <= 0) break;
        const def = Buildings2.getDef(q.building_key);
        const days = Buildings2.getBuildDaysForLevel(def, q.target_level);
        db.prepare("UPDATE buildings SET status = 'building', days_remaining = ? WHERE id = ?").run(days, q.id);
        free--;
      }
    }

    // 1) Progredir construcoes em andamento (respeitando construtores) ---
    const activeBefore = getActiveWithStats(kingdomId);
    const buildersCapacity = computeBuildersCapacity(activeBefore, kingdomId);
    const buildingsRaw = getBuildingsRaw(kingdomId).filter(b => b.days_remaining > 0).filter(okKey).sort((a, b) => a.id - b.id);
    let buildersUsed = 0;
    let stalledCount = 0;
    for (const b of buildingsRaw) {
      const def = Buildings.getDef(b.building_key);
      // Etapa 53: uma obra que exige MAIS construtores do que a capacidade total (4.676 de 15.228 combinações construção×nível) usa a capacidade inteira — antes ela nunca andava e travava as vagas para sempre
      const buildersNeeded = Math.min(Buildings.getBuildersRequired(def, b.target_level), buildersCapacity);
      if (buildersUsed + buildersNeeded > buildersCapacity) {
        stalledCount++;
        continue; // sem construtores disponiveis -- a obra espera este dia
      }
      buildersUsed += buildersNeeded;
      let step = Math.random() * 100 < tm.buildSpeed + (seasonMod.buildBonus || 0) ? 2 : 1; // tecnologia e verão aceleram obras
      if (seasonMod.buildStall && Math.random() < seasonMod.buildStall) step = 0; // no inverno a obra às vezes não anda
      const remaining = b.days_remaining - step;
      if (remaining <= 0) {
        db.prepare('UPDATE buildings SET level = ?, status = ?, days_remaining = 0 WHERE id = ?')
          .run(b.target_level, 'active', b.id);
        const verb = b.level > 0 ? 'evoluiu para o nível' : 'foi concluída no nível';
        notifications.push({ icon: def.icon, category: 'success', message: `${def.name} ${verb} ${b.target_level}.` });
        // Etapa 45: a cada nível acontece algo (recompensa narrada; nos marcos, um evento de decisão da própria construção)
        const lu = require('./buildingPerks').onLevelUp({ def, level: b.target_level, day: nextDay });
        if (lu) { applyEffectToKingdom(kingdomId, lu.effect); notifications.push({ icon: def.icon, category: 'success', message: lu.message }); if (lu.event) db.prepare("INSERT INTO kingdom_events (kingdom_id, event_key, day, status, deadline_day) VALUES (?, ?, ?, 'pending', ?)").run(kingdomId, lu.event.key, nextDay, nextDay + lu.event.deadlineDays); }
      } else {
        db.prepare('UPDATE buildings SET days_remaining = ? WHERE id = ?').run(remaining, b.id);
      }
    }
    if (stalledCount > 0) {
      notifications.push({ icon: '🔨', category: 'warning', message: `${stalledCount} construção(ões) aguardando construtores disponíveis (capacidade: ${buildersCapacity}).` });
    }

    try { require('./workforce').autoAssignCapital(kingdomId); } catch (_e) { __kotDev(_e); /* a alocação automática nunca derruba o dia */ } // Etapa 72: fazendas recém-prontas recebem trabalhadores sozinhas
    // 2) Agregar producao/consumo/manutencao das construcoes ativas -----
    const activeList = getActiveWithStats(kingdomId);
    const housingCapacity = computeHousingCapacity(activeList, kingdomId);
    const storageCapacity = computeStorageCapacity(activeList);

    const production = Object.fromEntries(RESOURCE_KEYS.map(r => [r, 0]));
    const consumption = Object.fromEntries(RESOURCE_KEYS.map(r => [r, 0]));
    let maintenanceTotal = 0;
    let happinessBonusTotal = 0;
    let stabilityBonusTotal = 0;
    let goldBonusPercentTotal = 0;
    let marketGoldBonus = 0;
    let growthBonusTotal = 0;

    const capLayoutMult = Cities.capitalLayoutMult(kingdomId);
    for (const b of activeList) {
      const eff = b.efficiency;
      for (const [res, amt] of Object.entries(b.stats.production)) {
        production[res] = (production[res] || 0) + amt * eff * (capLayoutMult[b.row.id] || 1);
      }
      for (const [res, amt] of Object.entries(b.stats.consumption)) {
        consumption[res] = (consumption[res] || 0) + amt * eff;
      }
      maintenanceTotal += b.stats.maintenance;
      happinessBonusTotal += b.stats.happinessBonus;
      stabilityBonusTotal += b.stats.stabilityBonus;
      goldBonusPercentTotal += b.stats.goldBonusPercent;
      if (b.stats.populationGoldBonus) marketGoldBonus += b.stats.populationGoldBonus * population.total * eff;
      growthBonusTotal += b.stats.growthBonus;
    }

    // Etapa 46: as estações influenciam muito além da comida
    happinessBonusTotal += seasonMod.happiness || 0; growthBonusTotal += seasonMod.growth || 0;
    for (const r of ['wood', 'stone', 'iron', 'coal', 'copper', 'silver', 'crystals', 'mana']) if (seasonMod[r + 'Mult']) production[r] = (production[r] || 0) * seasonMod[r + 'Mult'];
    if (seasonMod.heatWood) consumption.wood = (consumption.wood || 0) + population.total * seasonMod.heatWood; // aquecimento no inverno
    // modificador sazonal sobre comida
    production.food *= seasonMod.foodProdMult * (require('./scenarios').mods(kingdomId).foodProdMult || 1) * Math.max(0.2, 1 + (Campaign.getModifiers(kingdomId).foodPct + Gov.getModifiers(kingdomId).foodPct) / 100);

    // 3b) Manutencao do exercito (ouro/comida/mana por unidade) -----------
    const armyRows = db.prepare('SELECT * FROM army_units WHERE kingdom_id = ? AND quantity > 0').all(kingdomId);
    let armyUpkeepGold = 0;
    for (const row of armyRows) {
      const unit = Military.getUnit(row.unit_key);
      for (const [res, amt] of Object.entries(unit.upkeep || {})) {
        const total = amt * row.quantity;
        if (res === 'gold') armyUpkeepGold += total * Gov.milUpkeepMult(kingdomId);
        else consumption[res] = (consumption[res] || 0) + total;
      }
    }

    // 3) Consumo da populacao (comida) -----------------------------------
    const foodConsumed = population.total * FOOD_PER_CAPITA * foodGrace(nextDay) * seasonMod.foodConsumeMult * Cities.capitalRationMult(kingdomId);
    consumption.food = (consumption.food || 0) + foodConsumed;

    // 4) Receita de impostos + bonus percentual de ouro -------------------
    // Corrupcao do governo reduz a eficiencia dos impostos coletados.
    for (const res of ['food', 'wood', 'stone', 'iron', 'coal', 'copper', 'silver', 'crystals', 'mana']) {
      if (tm[res + 'Pct']) production[res] = (production[res] || 0) * (1 + tm[res + 'Pct'] / 100);
    }
    const corruptionFactor = Math.max(0.5, 1 - ge.corruption / 100);
    const taxIncome = population.total * (kingdom.tax_rate / 100) * TAX_INCOME_FACTOR * 100 * corruptionFactor;
    const goldBase = [{ label: 'Produção de ouro das construções', value: production.gold || 0 }, { label: 'Mercados e comércio', value: marketGoldBonus }, { label: 'Impostos (' + kingdom.tax_rate + '%)', value: taxIncome }]; const goldFactors = [];
    let goldIncome = (production.gold || 0) + marketGoldBonus + taxIncome;
    const gm = (label, f) => { goldIncome *= f; if (Math.abs(f - 1) >= 0.0005) goldFactors.push({ label, pct: Math.round((f - 1) * 1000) / 10 }); }; // Etapa 47: cada fator fica registrado para explicar o número
    gm('Construções e mercados (bônus %)', (1 + goldBonusPercentTotal / 100));
    gm('Estação', seasonMod.goldMult || 1); // comércio e turismo mudam com a estação
    gm('Eficiência econômica do governo', ge.economyMult); // multiplicador economico do governo
    gm('Leis e política', Math.max(0.3, 1 + pm.goldPct / 100)); // leis, reformas e corrupcao politica
    gm('Tecnologia e educação', 1 + tm.goldPct / 100);  // Etapa 129: agora aparece no detalhamento
    gm('Comércio internacional', 1 + Trade.getModifiers(kingdomId).goldPct / 100); // comercio internacional
    gm('Diplomacia', 1 + Diplomacy.getModifiers(kingdomId).goldPct / 100); // influencia diplomatica
    gm('Cultura e turismo', 1 + Culture.getModifiers(kingdomId).goldPct / 100); // turismo e prestigio cultural
    gm('Criminalidade', 1 + Security.getModifiers(kingdomId).goldPct / 100); // perdas por criminalidade
    gm('Dinastia', 1 + Dynasty.getModifiers(kingdomId).goldPct / 100); // governante e familias
    gm('Religião', 1 + Religion.getModifiers(kingdomId).goldPct / 100); // doutrinas, ordens e reliquias
    gm('Infraestrutura', 1 + Infra.getModifiers(kingdomId).goldPct / 100); // estradas, portos e logistica
    gm('Prefeito da capital', 1 + Cities.capitalModifiers(kingdomId).goldPct / 100); // prefeito da capital
    gm('Dificuldade e crises', Math.max(0.2, 1 + Campaign.getModifiers(kingdomId).goldPct / 100)); // dificuldade e crises
    gm('Decretos e regime', Math.max(0.2, 1 + Gov.getModifiers(kingdomId).goldPct / 100)); // governo: decretos, corrupcao, regime
    try { require('./govBudget').recordIncome(kingdomId, goldIncome); } catch (_e) { __kotDev(_e); /* noop */ }
    gm('Mobilização militar', 1 + War.getModifiers(kingdomId).goldPct / 100); // mobilizacao militar
    // Eficiencia administrativa do governo reduz a manutencao paga.
    const maintenanceFactor = Math.max(0.3, (1 - ge.adminEfficiency / 100) * (1 + tm.maintenancePct / 100));
    // Etapa 50: ADMINISTRAÇÃO DO REINO — um escoadouro de ouro que cresce com o tamanho (a avaliação mostrou o cofre encostado no teto desde o ano 2: sobravam ~560 ouro/dia no ano 3 e ~1.150 no ano 5).
    // Só pesa acima de 3.000 habitantes (o começo não é sufocado) e cresce 15% por era: burocracia, guarnições, correios, obras públicas.
    const eraForAdmin = (() => { try { return require('./campaignEngine').ensureState(kingdomId).era || 1; } catch (_e) { __kotDev(_e); return 1; } })();
    const adminCost = process.env.KOT_ADMIN === '0' ? 0 : (() => { const x = Math.max(0, population.total - ADMIN_FREE_POP); return (ADMIN_RATE * x + ADMIN_QUAD * x * x) * (1 + 0.15 * (eraForAdmin - 1)); })();
    const Programs = require('./programs'); const otherExpenses = maintenanceTotal * maintenanceFactor + armyUpkeepGold + adminCost; const prog = Programs.settle(kingdomId, goldIncome, otherExpenses, resources.gold, storageCapacity.gold); const programsCost = prog.cost; const progFx = Programs.effects(kingdomId); // Etapa 55: Programas do Reino (só a sobra)
    const goldExpense = otherExpenses + programsCost;

    // 5) Aplicar recursos com limite de armazenamento ----------------------
    const newResources = {};
    let anyOverflow = false;
    for (const res of RESOURCE_KEYS) {
      if (res === 'gold') continue;
      const delta = (production[res] || 0) - (consumption[res] || 0);
      const raw = resources[res] + delta;
      const capped = Math.max(0, Math.min(raw, storageCapacity[res]));
      if (raw > storageCapacity[res]) anyOverflow = true;
      newResources[res] = Math.round(capped * 100) / 100;
    }
    const goldRaw = resources.gold + goldIncome - goldExpense;
    newResources.gold = Math.round(Math.max(0, Math.min(goldRaw, storageCapacity.gold)) * 100) / 100;

    const foodDeficit = newResources.food <= 0 && (production.food - consumption.food) < 0;

    db.prepare(`
      UPDATE resources SET gold=@gold, food=@food, wood=@wood, stone=@stone, iron=@iron,
        crystals=@crystals, coal=@coal, copper=@copper, silver=@silver, marble=@marble, mana=@mana
      WHERE kingdom_id=@kingdom_id
    `).run({ ...newResources, kingdom_id: kingdomId });

    db.prepare('INSERT INTO economy_log (kingdom_id, day, income, expense, balance, gold_after) VALUES (?,?,?,?,?,?)')
      .run(kingdomId, nextDay, Math.round(goldIncome), Math.round(goldExpense), Math.round(goldIncome - goldExpense), Math.round(newResources.gold));

    // 6) Populacao: empregos, crescimento e moradia ------------------------
    const totalWorkersAssigned = getBuildingsRaw(kingdomId).reduce((s, b) => s + (b.workers_assigned || 0), 0);
    const totalArmySize = armyRows.reduce((s, r) => s + r.quantity, 0);
    const unemployed = Math.max(0, population.total - totalWorkersAssigned - totalArmySize);

    const housingOccupancy = population.total / Math.max(1, housingCapacity);
    const housingFactor = housingOccupancy > 1 ? -0.6 : (1 - housingOccupancy) * 0.5;
    const foodFactor = foodDeficit ? -1 : Math.min(0.5, (newResources.food / Math.max(1, storageCapacity.food)));
    const happinessFactor = (kingdom.happiness - 50) / 100; // -0.5..0.5
    const unemploymentRate = population.total > 0 ? unemployed / population.total : 0;
    const emp = employmentEffects(unemploymentRate); // Etapa 71: efeito GRADUAL pela taxa de ocupação (antes: degrau em 30% inalcançável)
    const unemploymentFactor = emp.growth;

    let growthRate = BASE_GROWTH_RATE * (0.4 + housingFactor + foodFactor * 0.6 + happinessFactor + unemploymentFactor + growthBonusTotal);
    growthRate *= ge.growthMult; // multiplicador de crescimento do governo
    growthRate *= Math.max(0.5, 1 + (pm.growth + tm.growth) * 0.05);
    growthRate = Math.max(-0.02, Math.min(0.03, growthRate));
    growthRate = capGrowth(growthRate, housingOccupancy, foodDeficit); // Etapa 53: limite rígido contra a explosão populacional de fim de jogo

    let growthBuffer = population.growth_buffer + population.total * growthRate;
    let newTotal = population.total;
    if (growthBuffer >= 1) {
      const gained = Math.floor(growthBuffer);
      newTotal += gained;
      growthBuffer -= gained;
    } else if (growthBuffer <= -1) {
      const lost = Math.floor(-growthBuffer);
      newTotal = Math.max(0, newTotal - lost);
      growthBuffer += lost;
    }
    newTotal = Math.max(50, newTotal); // o reino nunca "some" por completo nesta etapa

    db.prepare('UPDATE population SET total=?, unemployed=?, housing_capacity=?, growth_buffer=?, builders_total=?, last_food_net=? WHERE kingdom_id=?')
      .run(newTotal, Math.max(0, newTotal - totalWorkersAssigned - totalArmySize), housingCapacity, growthBuffer, buildersCapacity, (production.food || 0) - (consumption.food || 0), kingdomId);

    // 6b) Personagens entrando/saindo do reino conforme a populacao muda --
    // (ver README: nao simulamos 1 linha por cidadao, mas o elenco cresce
    // e encolhe de verdade, com nomes e fichas reais, ate um teto sensato)
    const CHARACTER_CAP = 80;
    const charCount = db.prepare('SELECT COUNT(*) c FROM characters WHERE kingdom_id = ? AND status = ?').get(kingdomId, 'ativo').c;
    if (newTotal > population.total && charCount < CHARACTER_CAP && Math.random() < 0.5) {
      const citizen = Characters.generateCitizen();
      const result = db.prepare(`
        INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(kingdomId, citizen.name, citizen.role, citizen.icon, citizen.age, citizen.sex, citizen.personality,
        JSON.stringify(citizen.attributes), citizen.bio, citizen.wealth, citizen.influence, citizen.status,
        citizen.birthplace, citizen.loyalty, citizen.reputation);
      db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)')
        .run(result.lastInsertRowid, nextDay, '📜', `Entrou para o reino como ${citizen.role}.`);
      notifications.push({ icon: '👤', category: 'info', message: `${citizen.name} se juntou ao reino como ${citizen.role}.` });
    } else if (newTotal < population.total && Math.random() < 0.45) {
      const departingRoles = Characters.COMMON_ROLES.map(r => r.role);
      const placeholders = departingRoles.map(() => '?').join(',');
      const candidate = db.prepare(
        `SELECT * FROM characters WHERE kingdom_id = ? AND status = 'ativo' AND role IN (${placeholders}) ORDER BY RANDOM() LIMIT 1`
      ).get(kingdomId, ...departingRoles);
      if (candidate) {
        const departed = Math.random() < 0.5;
        const newStatus = departed ? 'falecido' : 'emigrou';
        const label = departed
          ? `${candidate.name}, ${candidate.age} anos, ${candidate.role.toLowerCase()}, faleceu.`
          : `${candidate.name} deixou o reino em busca de uma vida melhor em outras terras.`;
        db.prepare('UPDATE characters SET status = ? WHERE id = ?').run(newStatus, candidate.id);
        db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)')
          .run(candidate.id, nextDay, departed ? '⚰️' : '🚶', label);
        notifications.push({ icon: departed ? '⚰️' : '🚶', category: 'warning', message: label });
      }
    }

    // 7) Felicidade e estabilidade -------------------------------------
    const BD = { happiness: [], stability: [], gold: null }; const hAdd = (label, v) => { const n = Number(v) || 0; if (Math.abs(n) >= 0.05) BD.happiness.push({ label, value: Math.round(n * 10) / 10 }); return n; };
    let happiness = 50 + hAdd('Construções (templos, teatros, mercados…)', happinessBonusTotal - (seasonMod.happiness || 0)) + hAdd('Estação: ' + SEASON_LABELS[season], seasonMod.happiness || 0) + hAdd('Governo', ge.happiness) + hAdd('Política e leis', pm.happiness) + hAdd('Tecnologia', tm.happiness) + hAdd('Diplomacia', Diplomacy.getModifiers(kingdomId).happiness) + hAdd('Cultura e festas', Culture.getModifiers(kingdomId).happiness) + hAdd('Guerra', War.getModifiers(kingdomId).happiness) + hAdd('Segurança e justiça', Security.getModifiers(kingdomId).happiness) + hAdd('Magia', (Magic.getModifiers(kingdomId).happiness || 0)) + hAdd('Dinastia', Dynasty.getModifiers(kingdomId).happiness) + hAdd('Religião', Religion.getModifiers(kingdomId).happiness) + hAdd('Infraestrutura', Infra.getModifiers(kingdomId).happiness) + hAdd('Capital', Cities.capitalModifiers(kingdomId).happiness) + hAdd('Dificuldade e crises', Campaign.getModifiers(kingdomId).happiness) + hAdd('Decretos e regime', Gov.getModifiers(kingdomId).happiness);
    happiness += hAdd('Comida', foodDeficit ? -12 : Math.min(8, (newResources.food / Math.max(1, storageCapacity.food)) * 10));
    happiness += hAdd('Moradia', housingOccupancy > 1 ? -15 * (housingOccupancy - 1) : 4);
    happiness += hAdd('Emprego', emp.happiness);
    happiness += hAdd('Programas do reino', progFx.happiness);
    happiness -= -hAdd('Impostos altos', -Math.max(0, kingdom.tax_rate - 15) * 0.4); // impostos altos incomodam
    happiness = Math.max(0, Math.min(100, Math.round(happiness)));

    const sAdd = (label, v) => { const n = Number(v) || 0; if (Math.abs(n) >= 0.05) BD.stability.push({ label, value: Math.round(n * 10) / 10 }); return n; };
    let stabilityTarget = 50 + sAdd('Construções (guarnições, tribunais…)', stabilityBonusTotal) + sAdd('Governo', ge.stability) + sAdd('Política e leis', pm.stability) + sAdd('Tecnologia', tm.stability) + sAdd('Segurança e justiça', Security.getModifiers(kingdomId).stability) + sAdd('Dinastia', Dynasty.getModifiers(kingdomId).stability) + sAdd('Religião', Religion.getModifiers(kingdomId).stability) + sAdd('Infraestrutura', Infra.getModifiers(kingdomId).stability) + sAdd('Capital', Cities.capitalModifiers(kingdomId).stability) + sAdd('Dificuldade e crises', Campaign.getModifiers(kingdomId).stability) + sAdd('Decretos e regime', Gov.getModifiers(kingdomId).stability) + sAdd('Programas do reino', progFx.stability) + sAdd('Felicidade do povo', (happiness - 50) * 0.3) + sAdd('Desemprego', -perceivedUnemployment(unemploymentRate) * 20);
    stabilityTarget = Math.max(0, Math.min(100, stabilityTarget));
    let stability = Math.round(kingdom.stability + (stabilityTarget - kingdom.stability) * 0.2);
    BREAKDOWN.set(kingdomId, { day: nextDay, season: SEASON_LABELS[season], happiness: { base: 50, items: BD.happiness, total: happiness }, stability: { base: 50, items: BD.stability, target: Math.round(stabilityTarget), now: stability, note: 'A estabilidade caminha 20% por dia rumo ao alvo.' }, gold: { expenseItems: [{ label: 'Manutenção das construções', value: Math.round(maintenanceTotal * maintenanceFactor) }, { label: 'Exército', value: Math.round(armyUpkeepGold) }, { label: 'Administração do reino (acima de ' + ADMIN_FREE_POP.toLocaleString('pt-BR') + ' habitantes)', value: Math.round(adminCost) }, ...Programs.costItems(kingdomId, goldIncome, prog.ratio)].filter((x) => x.value > 0), base: goldBase, factors: goldFactors, income: Math.round(goldIncome), expenses: Math.round(goldExpense), net: Math.round(goldIncome - goldExpense) } });

    // 8) Eventos aleatorios — DUAS trilhas independentes que podem
    // acontecer no MESMO dia: uma de eventos automaticos (mundo vivo,
    // sabor narrativo) e outra dedicada a eventos de DECISAO (o jogador
    // escolhe o que acontece). Isso garante que as duas coisas aconteçam
    // juntas, em vez de uma competir com a outra no mesmo sorteio.
    let triggeredEvent = null;

    for (let roll = 0; roll < EVENTS_PER_DAY_ROLLS; roll++) {
      if (Math.random() >= EVENT_CHANCE_PER_DAY * require('./custom').mult(kingdomId, 'events')) continue;
      const eventDef = Content.pickAllowed(kingdomId, pickAutoEvent, 14, nextDay);
      if (!eventDef) continue;
      const option = eventDef.options[0];
      const resolved = resolveOptionOutcome(kingdomId, option);
      applyEffectToKingdom(kingdomId, resolved.effect);
      const evSeed = `${nextDay}:${roll}`; const nar = Content.narrate(kingdomId, eventDef, evSeed, nextDay); const narratedOutcome = Content.outcome(kingdomId, eventDef, resolved.outcome, evSeed, nextDay);
      db.prepare(`INSERT INTO kingdom_events (kingdom_id, event_key, day, status, chosen_option, outcome_text, resolved_at)
                  VALUES (?, ?, ?, 'resolved', ?, ?, datetime('now'))`)
        .run(kingdomId, eventDef.key, nextDay, option.key, narratedOutcome);
      notifications.push({ icon: eventDef.icon, category: 'info', message: `${nar.title}: ${narratedOutcome}` });
    }

    const pendingEvents = db.prepare("SELECT COUNT(*) c FROM kingdom_events WHERE kingdom_id=? AND status='pending'").get(kingdomId).c;
    if (pendingEvents < MAX_PENDING_EVENTS && Math.random() < DECISION_EVENT_CHANCE_PER_DAY * require('./custom').mult(kingdomId, 'events')) {
      const decisionDef = require('./arcDirector').pick(kingdomId, nextDay) || Content.pickAllowed(kingdomId, pickDecisionEvent, 14, nextDay); // Etapa 63: o diretor de arcos tem a vez quando é hora de um arco
      if (decisionDef) {
        const deadline = decisionDef.deadlineDays ? nextDay + decisionDef.deadlineDays + Infra.commDays(kingdomId) : null;
        const insRes = db.prepare(`INSERT INTO kingdom_events (kingdom_id, event_key, day, status, deadline_day) VALUES (?, ?, ?, 'pending', ?)`)
          .run(kingdomId, decisionDef.key, nextDay, deadline);
        const decTitle = Content.narrate(kingdomId, decisionDef, insRes.lastInsertRowid, nextDay).title; // mesma semente que a tela do evento
        notifications.push({ icon: decisionDef.icon, category: 'alert', message: `Novo evento requer sua decisão: ${decTitle}.${deadline ? ` (prazo: ${decisionDef.deadlineDays} dia(s))` : ''}` });
        triggeredEvent = decisionDef.key;
      }
    }

    // Etapa 20: eventos com prazo vencido se resolvem sozinhos (pior desfecho) --------
    for (const ev of db.prepare("SELECT * FROM kingdom_events WHERE kingdom_id = ? AND status = 'pending' AND deadline_day IS NOT NULL AND deadline_day <= ?").all(kingdomId, nextDay)) {
      const def = getEventDef(ev.event_key);
      if (!def) continue;
      const effect = def.expireEffect || {};
      applyEffectToKingdom(kingdomId, effect);
      db.prepare(`UPDATE kingdom_events SET status='expired', outcome_text=?, resolved_at=datetime('now') WHERE id=?`)
        .run(def.expireText || 'O evento expirou sem resposta.', ev.id);
      notifications.push({ icon: '⌛', category: 'alert', message: `${def.title}: ${def.expireText || 'O prazo expirou sem resposta.'}` });
      addHistory(kingdomId, getYear(nextDay), '⌛', `${def.title} expirou sem resposta: ${def.expireText || ''}`);
    }

    // Etapa 20: promove eventos agendados (cadeias) quando chega o dia --------
    for (const sch of db.prepare('SELECT * FROM scheduled_events WHERE kingdom_id = ? AND spawn_day <= ?').all(kingdomId, nextDay)) {
      const def = getEventDef(sch.event_key);
      db.prepare('DELETE FROM scheduled_events WHERE id = ?').run(sch.id);
      if (!def) continue;
      const deadline = def.deadlineDays ? nextDay + def.deadlineDays + Infra.commDays(kingdomId) : null;
      db.prepare(`INSERT INTO kingdom_events (kingdom_id, event_key, day, status, deadline_day) VALUES (?, ?, ?, 'pending', ?)`)
        .run(kingdomId, def.key, nextDay, deadline);
      notifications.push({ icon: def.icon, category: 'alert', message: `A história continua: ${def.title}.` });
    }

    // 9) Avisos de estoque ------------------------------------------------
    if (foodDeficit) notifications.push({ icon: '⚠️', category: 'alert', message: 'O estoque de comida chegou a zero! A população está passando fome.' });
    else if (newResources.food < population.total * FOOD_PER_CAPITA * 3) notifications.push({ icon: '🌾', category: 'warning', message: 'O estoque de comida está baixo.' });
    if (anyOverflow) notifications.push({ icon: '📦', category: 'warning', message: 'Alguns armazéns transbordaram — construa mais capacidade de armazenamento.' });
    else {
      const nearFull = Object.keys(storageCapacity).filter(k => k !== 'gold' && storageCapacity[k] > 0 && (newResources[k] || 0) / storageCapacity[k] >= 0.9);
      if (nearFull.length) notifications.push({ icon: '📦', category: 'info', message: `Armazenamento quase cheio: ${nearFull.slice(0, 4).join(', ')}. Considere expandir ou vender o excedente.` });
    }
    if (housingOccupancy > 1) notifications.push({ icon: '🏚️', category: 'warning', message: 'Sua população está maior que a capacidade habitacional. Construa mais moradias.' });

    // 9b) Politica: grupos, demandas, protestos, greves, golpes, sucessao ------
    notifications.push(...Politics.advanceDay(kingdomId, nextDay));
    notifications.push(...Tech.advanceDay(kingdomId, nextDay));
    notifications.push(...Exploration.advanceDay(kingdomId, nextDay));
    notifications.push(...Diplomacy.advanceDay(kingdomId, nextDay));
    notifications.push(...War.advanceDay(kingdomId, nextDay));
    notifications.push(...Culture.advanceDay(kingdomId, nextDay));
    notifications.push(...Security.advanceDay(kingdomId, nextDay));
    try { notifications.push(...require('./underworld').advanceDay(kingdomId, nextDay)); } catch (e) { console.error('underworld:', e && e.message); } // Etapa 122: facções, contrabando e cassinos
    try { notifications.push(...require('./dominion').advanceDay(kingdomId, nextDay)); } catch (e) { console.error('dominion:', e && e.message); } // Etapa 125: governantes locais, domínios, corrupção e mente autônoma
    notifications.push(...Magic.advanceDay(kingdomId, nextDay));
    notifications.push(...Dynasty.advanceDay(kingdomId, nextDay));
    notifications.push(...Religion.advanceDay(kingdomId, nextDay));
    notifications.push(...Infra.advanceDay(kingdomId, nextDay));
    notifications.push(...Life.advanceDay(kingdomId, nextDay));
    notifications.push(...Cities.advanceKingdom(kingdomId, nextDay));
    notifications.push(...Campaign.advanceDay(kingdomId, nextDay));
    notifications.push(...Gov.advanceDay(kingdomId, nextDay));
    try { notifications.push(...require('./worldTick').run(kingdomId, nextDay)); } catch (e) { console.error('worldTick', e.message); }
    notifications.push(...Trade.advanceDay(kingdomId, nextDay));

    // Efeitos de eventos/politica aplicados direto no banco durante o tick
    // (felicidade/estabilidade) NAO podem ser sobrescritos pelos valores locais.
    const afterTick = getKingdomRow(kingdomId);
    happiness = Math.max(0, Math.min(100, happiness + (afterTick.happiness - kingdom.happiness)));
    stability = Math.max(0, Math.min(100, stability + (afterTick.stability - kingdom.stability)));

    // 10) Persistir dia/felicidade/estabilidade ----------------------------
    db.prepare('UPDATE kingdoms SET current_day=?, happiness=?, stability=? WHERE id=?')
      .run(nextDay, happiness, stability, kingdomId);

    for (const n of notifications) addNotification(kingdomId, nextDay, n.icon, n.category, n.message);

    return {
      day: nextDay,
      season, seasonLabel: SEASON_LABELS[season], year: getYear(nextDay), ...Calendar.fields(nextDay),
      notifications, triggeredEvent,
    };
  })();

  return result;
}

// ------------------------------------------------------------------
// Aplica deltas de efeito (usado por eventos) com clamp de estoque
// ------------------------------------------------------------------
function applyEffectToKingdom(kingdomId, effect) {
  if (!effect) return;
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const kingdom = getKingdomRow(kingdomId);
  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const activeList = getActiveWithStats(kingdomId);
  const storageCapacity = computeStorageCapacity(activeList);

  const updates = {};
  for (const res of RESOURCE_KEYS) {
    if (effect[res] === undefined) continue;
    const cap = res === 'gold' ? storageCapacity.gold : storageCapacity[res];
    updates[res] = Math.max(0, Math.min(resources[res] + effect[res], cap));
  }
  if (Object.keys(updates).length) {
    const setClause = Object.keys(updates).map(k => `${k}=@${k}`).join(', ');
    db.prepare(`UPDATE resources SET ${setClause} WHERE kingdom_id=@kingdom_id`).run({ ...updates, kingdom_id: kingdomId });
  }

  if (effect.happiness !== undefined) {
    const h = Math.max(0, Math.min(100, kingdom.happiness + effect.happiness));
    db.prepare('UPDATE kingdoms SET happiness=? WHERE id=?').run(h, kingdomId);
  }
  if (effect.stability !== undefined) {
    const s = Math.max(0, Math.min(100, kingdom.stability + effect.stability));
    db.prepare('UPDATE kingdoms SET stability=? WHERE id=?').run(s, kingdomId);
  }
  if (effect.population !== undefined) {
    const p = Math.max(50, population.total + effect.population);
    db.prepare('UPDATE population SET total=? WHERE kingdom_id=?').run(p, kingdomId);
  }
  if (effect.removeWorkers) {
    reduceRandomWorkers(kingdomId, effect.removeWorkers);
  }
}

/** Tira trabalhadores doentes/indisponiveis de construcoes aleatorias (efeito de doenca/epidemia). */
function reduceRandomWorkers(kingdomId, count) {
  let remaining = count;
  const staffed = getBuildingsRaw(kingdomId)
    .filter(b => b.status === 'active' && b.workers_assigned > 0)
    .sort(() => Math.random() - 0.5);
  for (const b of staffed) {
    if (remaining <= 0) break;
    const take = Math.min(b.workers_assigned, remaining);
    db.prepare('UPDATE buildings SET workers_assigned = workers_assigned - ? WHERE id = ?').run(take, b.id);
    remaining -= take;
  }
  // Etapa 77: quem saiu (greve, doença) fica INDISPONÍVEL por WORKERS_OUT_DAYS dias; antes da alocação automática (Etapa 72) ficava parado até o jogador realocar à mão, e depois dela voltava no dia seguinte (greves e epidemias duravam ~1 dia).
  const removed = count - remaining; if (removed > 0) { try { const day = (db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kingdomId) || { d: 0 }).d; db.prepare('INSERT INTO workers_out (kingdom_id, count, until_day) VALUES (?, ?, ?)').run(kingdomId, removed, day + WORKERS_OUT_DAYS); } catch (_e) { __kotDev(_e); /* o prazo é um extra: nunca derruba o evento */ } }
}
const WORKERS_OUT_DAYS = 6;

/**
 * Resolve o efeito FINAL de uma opcao de evento -- a maioria das opcoes so
 * tem um efeito fixo (compatibilidade com os milhares de eventos gerados),
 * mas quando a opcao define `successChance` ou `resolve`, um sorteio de
 * verdade decide o resultado (pedido explicito: "nem tudo pode dar certo").
 */
// Etapa 50: SORTE DO REINO. A aleatoriedade deve criar histórias, não decidir o resultado.
// O reino guarda o DESVIO ACUMULADO entre o que aconteceu e o que era esperado nos dados d100 (soma de "resultado − chance base"). Muito azar acumulado sobe a chance dos próximos dados (até +20 pontos);
// muita sorte acumulada a reduz (até −12). Como se compensa o desvio em relação à chance BASE, a taxa média de sucesso continua sendo a chance base: muda a dispersão, não a média.
const LUCK_D_MIN = -2.0, LUCK_D_MAX = 1.2, LUCK_GAIN = 0.10;
function luckDev(kingdomId) { const r = db.prepare('SELECT balance b FROM luck_state WHERE kingdom_id = ?').get(kingdomId); return (r && r.b) || 0; }
function luckBonus(kingdomId) { if (process.env.KOT_LUCK === '0') return 0; /* só para experimentos de balanceamento */ return Math.max(-0.12, Math.min(0.20, -LUCK_GAIN * luckDev(kingdomId))); }
function recordLuck(kingdomId, success, baseChance) { if (process.env.KOT_LUCK === '0') return; const nd = Math.max(LUCK_D_MIN, Math.min(LUCK_D_MAX, luckDev(kingdomId) + (success ? 1 : 0) - baseChance)); db.prepare('INSERT INTO luck_state (kingdom_id, balance) VALUES (?, ?) ON CONFLICT(kingdom_id) DO UPDATE SET balance = excluded.balance').run(kingdomId, nd); }
function resolveOptionOutcome(kingdomId, option) {
  if (typeof option.resolve === 'function') {
    const helpers = {
      hasBuilding: (key) => getBuildingsRaw(kingdomId).some(b => b.building_key === key && b.status === 'active'),
      random: Math.random,
    };
    const r = option.resolve(helpers);
    // tecnologia medica reduz mortes e afastamentos em epidemias
    const shield = Math.min(0.7, Tech.getModifiers(kingdomId).health / 100);
    if (shield > 0 && r && r.effect) {
      const eff = { ...r.effect };
      if (eff.population < 0) eff.population = Math.round(eff.population * (1 - shield));
      if (eff.removeWorkers > 0) eff.removeWorkers = Math.round(eff.removeWorkers * (1 - shield));
      return { effect: eff, outcome: shield > 0.05 ? `${r.outcome} (A medicina do reino reduziu as perdas em ${Math.round(shield * 100)}%.)` : r.outcome };
    }
    return r;
  }
  if (typeof option.successChance === 'number') {
    // dado REAL d100, visível para o jogador: sucesso se a rolagem ficar dentro da chance
    const luck = luckBonus(kingdomId); const effChance = Math.min(0.95, Math.max(0.05, option.successChance + luck)); const need = Math.round(effChance * 100); const roll = 1 + Math.floor(Math.random() * 100); const success = roll <= need; recordLuck(kingdomId, success, option.successChance); const dice = { roll, need, success, base: Math.round(option.successChance * 100), luck: Math.round(luck * 100) };
    if (success) return { effect: option.effect, outcome: option.outcome, dice };
    return {
      effect: option.failureEffect !== undefined ? option.failureEffect : {},
      outcome: option.failureOutcome || `${option.outcome} Infelizmente, desta vez não deu certo.`, dice,
    };
  }
  return { effect: option.effect, outcome: option.outcome };
}

// ------------------------------------------------------------------
// ASSENTAMENTOS (cidades) — cada um com sua PROPRIA economia
// ------------------------------------------------------------------
// Diferente da capital (que usa as tabelas resources/population do
// proprio reino), cada cidade fundada pelo jogador tem seu proprio
// estoque, populacao e construcoes -- de verdade administravel de forma
// independente, como pedido. E uma simulacao mais simples que a da
// capital (sem felicidade/estabilidade proprias, sem limite dinamico de
// construtores) para nao duplicar toda a complexidade da engine
// principal, mas a economia e as construcoes sao reais e persistentes.

const SETTLEMENT_STORAGE_CAP = 5000;
const SETTLEMENT_GOLD_CAP = 15000;
const SETTLEMENT_FOOD_PER_CAPITA = 0.4;
const SETTLEMENT_MAX_QUEUE = 2;

// Quao vantajoso e o TIPO de assentamento no TERRENO onde foi fundado --
// afeta a producao de verdade, nao e so decorativo.
const SETTLEMENT_SUITABILITY = {
  cidade_comercial:   { good: ['costa', 'planicie', 'vale'], bad: ['montanha', 'deserto', 'congelada'] },
  cidade_agricola:    { good: ['planicie', 'vale', 'colina'], bad: ['deserto', 'montanha', 'congelada', 'vulcanica'] },
  cidade_mineradora:  { good: ['montanha', 'colina', 'vulcanica'], bad: ['planicie', 'costa', 'pantano'] },
  cidade_militar:     { good: ['colina', 'montanha'], bad: ['planicie', 'pantano'] },
  cidade_magica:      { good: ['magico', 'ruinas', 'antigas'], bad: [] },
  cidade_portuaria:   { good: ['costa'], bad: ['montanha', 'deserto', 'colina', 'vale', 'congelada'] },
  cidade_fortificada: { good: ['montanha', 'colina'], bad: ['planicie'] },
  vila: { good: [], bad: [] },
  aldeia: { good: [], bad: [] },
};

function computeSettlementSuitability(type, terrain) {
  const rule = SETTLEMENT_SUITABILITY[type];
  if (!rule) return { label: 'Neutro', multiplier: 1 };
  if (rule.good.includes(terrain)) return { label: 'Excelente localização', multiplier: 1.4 };
  if (rule.bad.includes(terrain)) return { label: 'Localização desfavorável', multiplier: 0.65 };
  return { label: 'Localização razoável', multiplier: 1 };
}

function getSettlementBuildingsRaw(settlementId) {
  return db.prepare('SELECT * FROM buildings WHERE settlement_id = ? ORDER BY id ASC').all(settlementId);
}

function getSettlementActiveWithStats(settlementId) {
  return getSettlementBuildingsRaw(settlementId).filter(b => b.status === 'active').map(safeStats).filter(Boolean);
}

/** Avanca N dias de todas as cidades (nao-capital) de um reino. */
function advanceSettlementsForKingdom(kingdomId, days) {
  const settlements = db.prepare('SELECT * FROM settlements WHERE kingdom_id = ? AND is_capital = 0').all(kingdomId);
  if (!settlements.length) return [];

  const notifications = [];
  // Etapa 101 (defeito antigo): a capital já simulou os N dias, então o relógio do reino está no dia FINAL; as cidades enxergavam esse mesmo dia nas N iterações
  // (tudo que usa "dia % N" rodava 0 ou N vezes seguidas por pedido, por exemplo o dividendo da cidade livre). Agora o relógio ANDA dia a dia durante a simulação das cidades e é restaurado no fim.
  const diaFinal = db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kingdomId).d; const diaInicial = diaFinal - days;
  // Etapa 129: tudo numa transação (savepoint se já houver uma): se o processo cair no meio, o dia do reino não fica gravado no meio do caminho. (O Node é de uma thread só e o better-sqlite3 é síncrono, então outra requisição nunca lê esse estado intermediário.)
  db.transaction(() => {
    try {
      for (let d = 0; d < days; d++) {
        db.prepare('UPDATE kingdoms SET current_day = ? WHERE id = ?').run(diaInicial + d + 1, kingdomId);
        for (const settlement of settlements) {
          const dayNotifications = advanceOneSettlementDay(settlement.id, settlement.name);
          notifications.push(...dayNotifications);
        }
      }
    } finally { db.prepare('UPDATE kingdoms SET current_day = ? WHERE id = ?').run(diaFinal, kingdomId); }
  })();

  // persiste no sino/historico de notificacoes do reino, nao so na
  // resposta transitoria do avanco de tempo
  if (notifications.length) {
    const kingdom = getKingdomRow(kingdomId);
    for (const n of notifications) addNotification(kingdomId, kingdom.current_day, n.icon, n.category, n.message);
  }

  return notifications;
}

// Etapa 129: UMA física. Antes a cidade ignorava estação, tecnologias, campanha e governo (a capital aplicava tudo); agora a produção
// da cidade recebe os MESMOS multiplicadores que a da capital (estação, % de tecnologia por recurso, % de comida de campanha/governo, modificadores de desafio).
// Não replica o aquecimento de inverno (consumo de madeira), de propósito. KOT_CITY_UNIFIED=0 volta ao comportamento antigo (para comparar).
const PHYS_CACHE = new Map();
function kingdomPhysics(kid, day) {
  const key = kid + ':' + day; const hit = PHYS_CACHE.get(key); if (hit) return hit;
  const season = getSeason(day); const sm = easeSeason(SEASON_MODIFIERS[season], season, require('./calendar').yearOf(day)); const tm = Tech.getModifiers(kid);
  const foodMult = (sm.foodProdMult || 1) * (require('./scenarios').mods(kid).foodProdMult || 1) * Math.max(0.2, 1 + (Campaign.getModifiers(kid).foodPct + Gov.getModifiers(kid).foodPct) / 100) * (1 + (tm.foodPct || 0) / 100);
  const mult = { food: foodMult }; for (const r of ['wood', 'stone', 'iron', 'coal', 'copper', 'silver', 'crystals', 'mana']) mult[r] = (sm[r + 'Mult'] || 1) * (1 + (tm[r + 'Pct'] || 0) / 100);
  if (PHYS_CACHE.size > 400) PHYS_CACHE.clear(); PHYS_CACHE.set(key, mult); return mult;
}
function applyKingdomPhysics(settlementId, production) {
  if (process.env.KOT_CITY_UNIFIED === '0') return; const row = db.prepare('SELECT k.id kid, k.current_day d FROM settlements s JOIN kingdoms k ON k.id = s.kingdom_id WHERE s.id = ?').get(settlementId); if (!row) return;
  const m = kingdomPhysics(row.kid, row.d); for (const r of Object.keys(m)) if (production[r]) production[r] *= m[r];
}
function advanceOneSettlementDay(settlementId, settlementName) {
  const notifications = [];
  const resources = db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(settlementId);
  const population = db.prepare('SELECT * FROM settlement_population WHERE settlement_id = ?').get(settlementId);
  const settlementInfo = db.prepare(`
    SELECT s.type, t.terrain FROM settlements s JOIN territories t ON t.id = s.territory_id WHERE s.id = ?
  `).get(settlementId);
  if (!resources || !population) return notifications;
  const suitability = settlementInfo ? computeSettlementSuitability(settlementInfo.type, settlementInfo.terrain) : { multiplier: 1 };

  // 1) progride construcoes (fila simples, sem construtores dedicados)
  const inProgress = getSettlementBuildingsRaw(settlementId).filter(b => b.days_remaining > 0).filter(okKey).sort((a, b) => a.id - b.id);
  let slot = 0;
  for (const b of inProgress) {
    if (slot >= Cities.maxQueue(settlementId)) break;
    slot++;
    const def = Buildings.getDef(b.building_key);
    const remaining = b.days_remaining - 1;
    if (remaining <= 0) {
      db.prepare('UPDATE buildings SET level = ?, status = ?, days_remaining = 0 WHERE id = ?').run(b.target_level, 'active', b.id);
      notifications.push({ icon: def.icon, category: 'success', message: `${settlementName}: ${def.name} concluída.` });
    } else {
      db.prepare('UPDATE buildings SET days_remaining = ? WHERE id = ?').run(remaining, b.id);
    }
  }

  // 2) producao/consumo das construcoes ativas
  const activeList = getSettlementActiveWithStats(settlementId);
  const production = {}; const consumption = {};
  let maintenanceTotal = 0; let totalWorkersAssigned = 0; let housingBonus = 0;
  const prodMult = Cities.productivity(settlementId);
  const cityLayout = Cities.layoutFor(settlementId);
  for (const b of activeList) {
    const eff = b.stats.workersRequired > 0 ? Math.min(1, b.row.workers_assigned / b.stats.workersRequired) : 1;
    for (const [res, amt] of Object.entries(b.stats.production)) production[res] = (production[res] || 0) + amt * eff * suitability.multiplier * prodMult * (cityLayout.mult[b.row.id] || 1);
    for (const [res, amt] of Object.entries(b.stats.consumption)) consumption[res] = (consumption[res] || 0) + amt * eff;
    maintenanceTotal += b.stats.maintenance;
    totalWorkersAssigned += b.row.workers_assigned;
    housingBonus += b.stats.housing || 0;
  }
  applyKingdomPhysics(settlementId, production); // Etapa 129: a cidade vive no mesmo clima e nas mesmas tecnologias do reino
  const foodConsumed = population.total * SETTLEMENT_FOOD_PER_CAPITA * Cities.rationMult(settlementId);
  consumption.food = (consumption.food || 0) + foodConsumed;

  const updates = {};
  for (const res of RESOURCE_KEYS) {
    if (res === 'gold') continue;
    const delta = (production[res] || 0) - (consumption[res] || 0);
    updates[res] = Math.round(Math.max(0, Math.min(resources[res] + delta, SETTLEMENT_STORAGE_CAP)) * 100) / 100;
  }
  const taxInc = Cities.taxIncome(settlementId, population.total);
  const goldDelta = (production.gold || 0) - maintenanceTotal + taxInc;
  updates.gold = Math.round(Math.max(0, Math.min(resources.gold + goldDelta, SETTLEMENT_GOLD_CAP)) * 100) / 100;

  const setClause = RESOURCE_KEYS.map(k => `${k}=@${k}`).join(', ');
  db.prepare(`UPDATE settlement_resources SET ${setClause} WHERE settlement_id=@settlement_id`)
    .run({ ...updates, settlement_id: settlementId });

  // 3) populacao simples: cresce se ha comida e moradia, encolhe se nao
  const housingCapacity = Cities.housingBase(settlementId) + housingBonus;
  const foodOk = updates.food > 0;
  const housingOk = population.total < housingCapacity;
  let growthRate = (foodOk ? 0.004 : -0.01) + (housingOk ? 0.002 : -0.003) + Cities.growthBonus(settlementId);
  let buffer = population.growth_buffer + population.total * growthRate;
  let newTotal = population.total;
  if (buffer >= 1) { const gained = Math.floor(buffer); newTotal += gained; buffer -= gained; }
  else if (buffer <= -1) { const lost = Math.floor(-buffer); newTotal = Math.max(20, newTotal - lost); buffer += lost; }

  db.prepare('UPDATE settlement_population SET total=?, unemployed=?, housing_capacity=?, growth_buffer=? WHERE settlement_id=?')
    .run(newTotal, Math.max(0, newTotal - totalWorkersAssigned), housingCapacity, buffer, settlementId);
  db.prepare('UPDATE settlements SET population = ? WHERE id = ?').run(newTotal, settlementId);

  const deltas = {}; for (const res of RESOURCE_KEYS) deltas[res] = Math.round((updates[res] - resources[res]) * 100) / 100;
  try { notifications.push(...Cities.afterTick(settlementId, settlementName, { deltas, housingCapacity, newTotal, taxIncome: taxInc })); } catch (e) { console.error('cityEngine.afterTick', e.message); }

  return notifications;
}


function listObjectives(kingdomId) {
  const snapshot = buildSnapshot(kingdomId);
  const claimed = new Set(
    db.prepare('SELECT objective_key FROM objective_claims WHERE kingdom_id = ?').all(kingdomId).map(r => r.objective_key)
  );
  return evaluateObjectives(snapshot, claimed);
}

// Etapa 46: recompensas de objetivos podem ser de qualquer recurso (segue o tema da conquista)
const REWARD_COLS = { gold: ['ouro', '💰'], food: ['de comida', '🌾'], wood: ['de madeira', '🌳'], stone: ['de pedra', '🧱'], iron: ['de ferro', '⛏️'], coal: ['de carvão', '⚫'], copper: ['de cobre', '🟠'], silver: ['de prata', '⚪'], marble: ['de mármore', '🏛️'], crystals: ['de cristais', '💎'], mana: ['de mana', '🔮'] };
function rewardLabel(reward) { return Object.entries(reward || {}).filter(([k, v]) => REWARD_COLS[k] && v).map(([k, v]) => `+${v} ${REWARD_COLS[k][0]} ${REWARD_COLS[k][1]}`).join(' ') || '+0 ouro'; }
// Etapa 129: recompensa NUNCA passa do depósito (antes somava e o tick seguinte apagava o excedente sem aviso). Devolve o que não coube.
function grantResources(kingdomId, reward) {
  const lost = {}; const row = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId); if (!row) return lost;
  const cap = computeStorageCapacity(getActiveWithStats(kingdomId));
  for (const [k, v] of Object.entries(reward || {})) {
    if (!REWARD_COLS[k] || !(v > 0)) continue; const limit = cap[k] === undefined ? Infinity : cap[k]; const cur = row[k] || 0;
    const novo = Math.max(cur, Math.min(cur + v, limit)); const dado = novo - cur; if (v - dado > 0.5) lost[k] = Math.round(v - dado);
    db.prepare(`UPDATE resources SET ${k} = ? WHERE kingdom_id = ?`).run(novo, kingdomId);
  } return lost;
}
const lostLabel = (lost) => { const parts = Object.entries(lost || {}).map(([k, v]) => `${v} ${REWARD_COLS[k] ? REWARD_COLS[k][0] : k}`); return parts.length ? ` (não coube no depósito: ${parts.join(', ')})` : ''; };
function applyObjectiveReward(kingdomId, reward) { return grantResources(kingdomId, reward); }
function claimObjective(kingdomId, key) {
  const list = listObjectives(kingdomId);
  const obj = list.find(o => o.key === key);
  if (!obj) throw new Error('Objetivo não encontrado.');
  if (!obj.completed) throw new Error('Este objetivo ainda não foi concluído.');
  if (obj.claimed) throw new Error('Recompensa já foi resgatada.');

  const kingdom = getKingdomRow(kingdomId);
  db.transaction(() => {
    db.prepare('INSERT INTO objective_claims (kingdom_id, objective_key) VALUES (?, ?)').run(kingdomId, key);
    const perdido = applyObjectiveReward(kingdomId, obj.reward);
    addNotification(kingdomId, kingdom.current_day, obj.icon, 'success', `Objetivo concluído: ${obj.title}! ${rewardLabel(obj.reward)}${lostLabel(perdido)}.`);
    addHistory(kingdomId, getYear(kingdom.current_day), obj.icon, `Objetivo alcançado: ${obj.title}.`);
  })();

  return listObjectives(kingdomId).find(o => o.key === key);
}

/** Resgata TODAS as recompensas de objetivos concluidos e ainda nao resgatados de uma vez. */
function claimAllObjectives(kingdomId) {
  const list = listObjectives(kingdomId);
  const claimable = list.filter(o => o.completed && !o.claimed);
  if (!claimable.length) return { claimedCount: 0, totalGold: 0 };

  const kingdom = getKingdomRow(kingdomId);
  let totalGold = 0, lostAll = {}; const totals = {};
  db.transaction(() => {
    const insertClaim = db.prepare('INSERT INTO objective_claims (kingdom_id, objective_key) VALUES (?, ?)');
    for (const obj of claimable) {
      insertClaim.run(kingdomId, obj.key);
      for (const [k, v] of Object.entries(obj.reward || {})) totals[k] = (totals[k] || 0) + (v || 0);
    }
    totalGold = totals.gold || 0; const perdido = applyObjectiveReward(kingdomId, totals); lostAll = perdido;
    addNotification(kingdomId, kingdom.current_day, '🎯', 'success',
      `${claimable.length} objetivo(s) resgatado(s) de uma vez! ${rewardLabel(totals)}${lostLabel(perdido)}.`);
    addHistory(kingdomId, getYear(kingdom.current_day), '🎯', `${claimable.length} objetivos foram concluídos e suas recompensas resgatadas.`);
  })();

  return { claimedCount: claimable.length, totalGold, totals, lost: lostAll, label: rewardLabel(totals) + lostLabel(lostAll) };
}

// ------------------------------------------------------------------
// Eventos: resolver escolha do jogador
// ------------------------------------------------------------------
function resolveEvent(kingdomId, eventId, optionKey) {
  const eventRow = db.prepare('SELECT * FROM kingdom_events WHERE id = ? AND kingdom_id = ?').get(eventId, kingdomId);
  if (!eventRow) throw new Error('Evento não encontrado.');
  if (eventRow.status !== 'pending') throw new Error('Este evento já foi encerrado.');

  const def = getEventDef(eventRow.event_key);
  if (!def) throw new Error('Definição do evento não encontrada.');
  const option = def.options.find(o => o.key === optionKey);
  if (!option) throw new Error('Opção inválida.');

  const kingdom = getKingdomRow(kingdomId);
  db.transaction(() => {
    let resolved = option.minigame ? require('./minigameEngine').resolveOption(kingdomId, eventId, option) : resolveOptionOutcome(kingdomId, option); // Etapa 42: o desempenho no minijogo escolhe o efeito
    { const f = eventScaleFor(kingdomId, def, option); if (f !== 1) resolved = { ...resolved, effect: scaleEffect(resolved.effect, f) }; } // Etapa 49: no fim de jogo, 50 de ouro não pode ser o mesmo que no começo
    applyEffectToKingdom(kingdomId, resolved.effect);
    if (def.festival) { const t = require('./festivals').celebrate(kingdomId, def, option, resolved); if (t) resolved = { ...resolved, outcome: `${resolved.outcome} ${t}` }; } // festa celebrada: tradição cresce
    LAST_RESOLVED.set(eventId, resolved); // para a interface mostrar o dado e os efeitos aplicados
    const nar = Content.narrate(kingdomId, def, eventId, kingdom.current_day); const outText = Content.outcome(kingdomId, def, resolved.outcome, eventId, kingdom.current_day);
    db.prepare(`UPDATE kingdom_events SET status='resolved', chosen_option=?, outcome_text=?, resolved_at=datetime('now') WHERE id=?`)
      .run(option.key, outText, eventId);
    addNotification(kingdomId, kingdom.current_day, def.icon, 'info', `${nar.title}: ${outText}`);
    addHistory(kingdomId, getYear(kingdom.current_day), def.icon, `${nar.title} — ${outText}`);
    if (option.spawnsEvent) {
      db.prepare('INSERT INTO scheduled_events (kingdom_id, event_key, spawn_day) VALUES (?, ?, ?)')
        .run(kingdomId, option.spawnsEvent, kingdom.current_day + (option.spawnAfterDays || 3));
    }
  })();

  const doneRow = db.prepare('SELECT * FROM kingdom_events WHERE id = ?').get(eventId); const rr = LAST_RESOLVED.get(eventId); LAST_RESOLVED.delete(eventId); if (rr) { doneRow.dice = rr.dice || null; doneRow.applied = rr.effect || {}; doneRow.tier = rr.tier || null; }
  return doneRow;
}

// ------------------------------------------------------------------
// Territorio: custo de reivindicacao de uma regiao livre
// ------------------------------------------------------------------
const SPECIAL_TERRAIN_MULT = { magico: 3, ruinas: 2, antigas: 2, vulcanica: 1.5, congelada: 1.3 };

function computeClaimCost(kingdomId, territory) {
  const kingdom = getKingdomRow(kingdomId);
  const capital = db.prepare('SELECT * FROM territories WHERE id = ?').get(kingdom.territory_id);
  const distance = capital
    ? Math.max(Math.abs(territory.row - capital.row), Math.abs(territory.col - capital.col))
    : 0;
  const mult = SPECIAL_TERRAIN_MULT[territory.terrain] || 1;
  const base = 180 + distance * 35 + (territory.fertility || 0) * 1.5 + (territory.strategic_value || 0) * 2.5;
  return Math.round(base * mult);
}

// ------------------------------------------------------------------
// Classes economicas: nao persistimos cidadao a cidadao (ver decisao de
// escopo no README), mas calculamos uma distribuicao plausivel da
// populacao entre classes a partir de desemprego, impostos e felicidade
// -- o suficiente para o jogador enxergar a estrutura social do reino
// sem precisar simular milhares de linhas por cidadao.
// ------------------------------------------------------------------
const CLASS_META = {
  miseravel: { label: 'Miserável', icon: '😞' },
  pobre: { label: 'Pobre', icon: '😟' },
  trabalhador: { label: 'Trabalhador', icon: '🙂' },
  classe_media: { label: 'Classe Média', icon: '😊' },
  comerciante: { label: 'Comerciante', icon: '💰' },
  rico: { label: 'Rico', icon: '💎' },
  nobre: { label: 'Nobre', icon: '👑' },
  extremamente_rico: { label: 'Extremamente Rico', icon: '🏆' },
};

function computeEconomicClasses(population, kingdom) {
  const unemployedRate = population.total ? perceivedUnemployment(population.unemployed / population.total) : 0;
  const weights = { miseravel: 5, pobre: 20, trabalhador: 40, classe_media: 20, comerciante: 8, rico: 4, nobre: 2, extremamente_rico: 1 };

  const shift = unemployedRate * 30;
  weights.trabalhador -= shift * 0.6;
  weights.classe_media -= shift * 0.2;
  weights.pobre += shift * 0.5;
  weights.miseravel += shift * 0.3;

  const taxEffect = (kingdom.tax_rate - 20) * 0.15;
  weights.rico -= taxEffect * 0.4;
  weights.comerciante -= taxEffect * 0.3;
  weights.classe_media += taxEffect * 0.3;

  const happyEffect = (kingdom.happiness - 50) * 0.1;
  weights.trabalhador += happyEffect * 0.4;
  weights.pobre -= happyEffect * 0.4;

  for (const k in weights) weights[k] = Math.max(0.5, weights[k]);
  const total = Object.values(weights).reduce((a, b) => a + b, 0);

  return Object.entries(weights).map(([key, w]) => ({
    key, label: CLASS_META[key].label, icon: CLASS_META[key].icon,
    percent: Math.round((w / total) * 1000) / 10,
    count: Math.round(population.total * (w / total)),
  }));
}

// Etapa 97: o envoltório aplica os "modos deus" do administrador DEPOIS de cada dia simulado (sem custo para quem não usa: uma consulta barata)
function advanceDay(kingdomId, ...rest) { const r = advanceDayCore(kingdomId, ...rest); try { require('./adminFlags').afterDay(kingdomId); } catch (e) { console.error('adminFlags:', e && e.message); } return r; }
module.exports = {
  FOOD_PER_CAPITA, FOOD_GRACE_DAYS, FOOD_GRACE_MULT, foodGrace, BASE_STORAGE_CAP, BASE_GOLD_CAP, // Etapa 128: o guia lê estes números daqui
  capGrowth, grantResources, kingdomPhysics, SEASON_MODIFIERS, occTolerance, employmentEffects, EMPLOYMENT_FULL, winterRamp, easeSeason, luckBonus, eventScaleFor, scaleEffect, getBreakdown: (kid) => BREAKDOWN.get(kid) || null, rewardLabel,
  SEASON_MODIFIERS, SEASON_NOTES,
  RESOURCE_KEYS, SEASON_LABELS,
  getSeason, getYear,
  getBuildingsRaw, withStats, getActiveWithStats,
  computeHousingCapacity, computeStorageCapacity, computeBuildersCapacity,
  buildSnapshot, advanceDay,
  listObjectives, claimObjective, claimAllObjectives,
  resolveEvent, applyEffectToKingdom,
  addNotification, addHistory,
  computeClaimCost,
  computeEconomicClasses,
  getSettlementBuildingsRaw, getSettlementActiveWithStats, advanceSettlementsForKingdom,
  computeSettlementSuitability,
  SETTLEMENT_STORAGE_CAP, SETTLEMENT_GOLD_CAP, SETTLEMENT_MAX_QUEUE,
};
