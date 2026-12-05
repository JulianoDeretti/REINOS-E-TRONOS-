require('../database/dev');
// controllers/settlementsController.js
const db = require('../database/db');
const Engine = require('../game/gameEngine');
const Buildings = require('../game/buildingsCatalog');
const Tech = require('../game/techEngine');
const Cities = require('../game/cityEngine');
const { getKingdomIdForUser } = require('./buildingsController');

const SETTLEMENT_TYPES = [
  { key: 'vila', name: 'Vila', icon: '🏡', cost: { gold: 200, wood: 150 } },
  { key: 'aldeia', name: 'Aldeia', icon: '🏘️', cost: { gold: 300, wood: 200, stone: 50 } },
  { key: 'cidade_comercial', name: 'Cidade Comercial', icon: '🏪', cost: { gold: 600, wood: 200, stone: 150 } },
  { key: 'cidade_agricola', name: 'Cidade Agrícola', icon: '🌾', cost: { gold: 500, wood: 250, food: 100 } },
  { key: 'cidade_mineradora', name: 'Cidade Mineradora', icon: '⛏️', cost: { gold: 550, stone: 250, iron: 50 } },
  { key: 'cidade_militar', name: 'Cidade Militar', icon: '⚔️', cost: { gold: 700, stone: 300, iron: 100 } },
  { key: 'cidade_magica', name: 'Cidade Mágica', icon: '🔮', cost: { gold: 800, crystals: 100, mana: 50 } },
  { key: 'cidade_portuaria', name: 'Cidade Portuária', icon: '⚓', cost: { gold: 650, wood: 300 } },
  { key: 'cidade_fortificada', name: 'Cidade Fortificada', icon: '🏯', cost: { gold: 900, stone: 400, iron: 100 } },
];

function getSettlementOrThrow(kingdomId, settlementId) {
  const s = db.prepare(`
    SELECT s.*, t.row, t.col, t.terrain FROM settlements s
    JOIN territories t ON t.id = s.territory_id
    WHERE s.id = ? AND s.kingdom_id = ?
  `).get(settlementId, kingdomId);
  if (!s) { const e = new Error('Assentamento não encontrado.'); e.status = 404; throw e; }
  return s;
}

function listSettlements(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const rows = db.prepare(`
    SELECT s.*, t.row, t.col, t.terrain
    FROM settlements s JOIN territories t ON t.id = s.territory_id
    WHERE s.kingdom_id = ? ORDER BY s.is_capital DESC, s.id ASC
  `).all(kingdomId);

  const summaries = Cities.listSummary(kingdomId);
  return res.json({
    settlements: rows.map(r => {
      const suitability = r.is_capital ? null : Engine.computeSettlementSuitability(r.type, r.terrain);
      const localResources = r.is_capital ? null : db.prepare('SELECT gold FROM settlement_resources WHERE settlement_id = ?').get(r.id);
      const pact = db.prepare('SELECT ai_kingdom_id FROM settlement_pacts WHERE settlement_id = ?').get(r.id);
      const pactAi = pact ? db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(pact.ai_kingdom_id) : null;
      return {
        id: r.id, name: r.name, type: r.type, isCapital: !!r.is_capital,
        population: r.population, foundedAt: r.founded_at,
        wealth: r.is_capital ? null : Math.round(localResources?.gold || 0),
        suitability,
        territory: { id: r.territory_id, row: r.row, col: r.col, terrain: r.terrain },
        cityPact: pactAi ? { aiKingdomId: pact.ai_kingdom_id, aiName: pactAi.name } : null,
        summary: summaries[r.id] || null,
      };
    }),
    types: SETTLEMENT_TYPES,
  });
}

function getSettlementDetail(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const s = getSettlementOrThrow(kingdomId, req.params.id);

  if (s.is_capital) {
    return res.status(400).json({ error: 'A capital é gerenciada nas abas Construções, População e Economia do reino.' });
  }

  const resources = db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(s.id);
  const population = db.prepare('SELECT * FROM settlement_population WHERE settlement_id = ?').get(s.id);
  const buildings = Engine.getSettlementBuildingsRaw(s.id).map(row => {
    const def = Buildings.getDef(row.building_key);
    const stats = Buildings.getStatsAtLevel(def, row.level);
    const isUpgrading = row.days_remaining > 0;
    const canUpgrade = !isUpgrading && row.level < def.maxLevel && row.status === 'active';
    return {
      id: row.id, key: row.building_key, name: def.name, icon: def.icon,
      category: def.category, categoryLabel: Buildings.CATEGORY_LABELS[def.category],
      description: def.description, level: row.level, maxLevel: def.maxLevel,
      status: row.status, isUpgrading, daysRemaining: row.days_remaining, targetLevel: row.target_level,
      workersAssigned: row.workers_assigned, workersRequired: stats.workersRequired,
      stats, canUpgrade,
      upgradeCost: canUpgrade ? Buildings.getCostForLevel(def, row.level + 1) : null,
      upgradeDays: canUpgrade ? Buildings.getBuildDaysForLevel(def, row.level + 1) : null,
    };
  });

  const suitability = Engine.computeSettlementSuitability(s.type, s.terrain);
  const queueInProgress = buildings.filter(b => b.daysRemaining > 0).length;

  return res.json({
    id: s.id, name: s.name, type: s.type, terrain: s.terrain,
    territory: { row: s.row, col: s.col, terrain: s.terrain },
    resources, population, buildings, suitability,
    queue: { inProgress: queueInProgress, max: Cities.maxQueue(s.id) },
    storageCapacity: Engine.SETTLEMENT_STORAGE_CAP, goldCapacity: Engine.SETTLEMENT_GOLD_CAP,
  });
}

function wrapCity(fn) { return (req, res) => { try { return res.json(fn(getKingdomIdForUser(req.userId), Number(req.params.id), req.body || {})); } catch (err) { return res.status(err.status || 400).json({ error: err.message }); } }; }
const cityOverview = wrapCity((k, id) => Cities.getOverview(k, id));
const cityPolicy = wrapCity((k, id, b) => Cities.setPolicy(k, id, b));
const cityGovernor = wrapCity((k, id, b) => Cities.appointGovernor(k, id, b.characterId ? Number(b.characterId) : null));
const cityMove = wrapCity((k, id, b) => Cities.moveBuilding(k, id, b.buildingId, b.lot));
const tradeCreate = (req, res) => { try { const b = req.body || {}; return res.json(Cities.createRoute(getKingdomIdForUser(req.userId), Number(b.fromId), Number(b.toId), b.resource, b.qty)); } catch (err) { return res.status(400).json({ error: err.message }); } };
const tradeAction = (req, res) => { try { return res.json(Cities.routeAction(getKingdomIdForUser(req.userId), Number(req.params.rid), (req.body || {}).action)); } catch (err) { return res.status(400).json({ error: err.message }); } };
const cityRealloc = wrapCity((k, id) => Cities.reallocateWorkers(k, id));
const cityFestival = wrapCity((k, id) => Cities.holdFestival(k, id));
const cityColonists = wrapCity((k, id, b) => Cities.moveColonists(k, id, b.amount, b.direction));
const Depth = () => require('../game/cityDepth');
const depthAct = (fn) => (req, res) => { try { return res.json(fn(getKingdomIdForUser(req.userId), Number(req.params.id), req.body || {}, req)); } catch (err) { return res.status(400).json({ error: err.message }); } };
const cityChoice = depthAct((k, id, b, req) => Depth().chooseOption(k, id, Number(req.params.cid), b.option));
const cityDefense = depthAct((k, id, b) => Depth().defenseAction(k, id, b.action, b.count));
const cityCharter = depthAct((k, id, b) => Depth().grantCharter(k, id, b.grant !== false));
const cityRecover = depthAct((k, id, b) => Depth().recover(k, id, b.action));
const cityFreedom = depthAct((k, id) => Depth().grantFreedom(k, id));
const cityAutonomy = depthAct((k, id, b) => Depth().setAutonomy(k, id, b.value));
const cityLevy = depthAct((k, id, b) => require('../game/vassalRulers').levy(k, id, b.percent)); // Etapa 109: convocar tropas do vassalo
const cityReplaceRuler = depthAct((k, id, b) => require('../game/vassalRulers').replaceRuler(k, id, b.candidate)); // Etapa 110: substituir o governante do vassalo
const cityMoveCapital = depthAct((k, id) => require('../game/capitalMove').apply(k, id));
const cityNetwork = (req, res) => { try { return res.json(Depth().network(getKingdomIdForUser(req.userId))); } catch (err) { return res.status(400).json({ error: err.message }); } };
const foundPreview = (req, res) => { try { return res.json(Depth().foundPreview(getKingdomIdForUser(req.userId), Number(req.query.territoryId))); } catch (err) { return res.status(400).json({ error: err.message }); } };
const cityDecision = (req, res) => { try { return res.json(Cities.resolveDecision(getKingdomIdForUser(req.userId), Number(req.params.id), Number(req.params.did), (req.body || {}).choice)); } catch (err) { return res.status(400).json({ error: err.message }); } };

function foundSettlement(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const { territoryId, name, type } = req.body || {};

  let cleanSettlementName; try { cleanSettlementName = require('../middleware/security').sanitizeText(name, { label: 'Nome do assentamento', max: 40 }); } catch (e) { return res.status(400).json({ error: e.message }); }
  const typeDef = SETTLEMENT_TYPES.find(t => t.key === type);
  if (!typeDef) return res.status(400).json({ error: 'Escolha um tipo de assentamento válido.' });

  const territory = db.prepare('SELECT * FROM territories WHERE id = ?').get(territoryId);
  if (!territory) return res.status(404).json({ error: 'Território não encontrado.' });
  if (territory.owner_kingdom_id !== kingdomId) return res.status(400).json({ error: 'Você só pode fundar assentamentos em território próprio.' });

  const alreadySettled = db.prepare('SELECT id FROM settlements WHERE territory_id = ?').get(territoryId);
  if (alreadySettled) return res.status(409).json({ error: 'Já existe um assentamento nesta região.' });

  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const missing = Object.entries(typeDef.cost).filter(([res, amt]) => (resources[res] || 0) < amt);
  if (missing.length) {
    return res.status(400).json({ error: `Recursos insuficientes: ${missing.map(([r]) => r).join(', ')}.` });
  }

  const kingdom = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId);
  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);

  const result = db.transaction(() => {
    const setClause = Object.keys(typeDef.cost).map(k => `${k} = ${k} - @${k}`).join(', ');
    db.prepare(`UPDATE resources SET ${setClause} WHERE kingdom_id = @kingdom_id`).run({ ...typeDef.cost, kingdom_id: kingdomId });

    const totalWorkers = db.prepare('SELECT COALESCE(SUM(workers_assigned),0) s FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL').get(kingdomId).s;
    const unemployed = Math.max(0, population.total - totalWorkers);
    const moving = Math.floor(unemployed / 2);
    const staying = population.total - moving;

    const newSettlement = db.prepare(`
      INSERT INTO settlements (kingdom_id, territory_id, name, type, is_capital, population)
      VALUES (?, ?, ?, ?, 0, ?)
    `).run(kingdomId, territoryId, cleanSettlementName, type, moving);
    const settlementId = newSettlement.lastInsertRowid;

    db.prepare('INSERT INTO settlement_resources (settlement_id) VALUES (?)').run(settlementId);
    try { require('../game/dominion').ensureGovernor(settlementId); } catch (e) { console.error('governante local:', e && e.message); } // Etapa 125: toda cidade nova nasce com governante local
    db.prepare('INSERT INTO settlement_population (settlement_id, total, unemployed, housing_capacity) VALUES (?, ?, ?, 300)')
      .run(settlementId, moving, moving);

    db.prepare('UPDATE population SET total = ?, unemployed = ? WHERE kingdom_id = ?')
      .run(staying, Math.max(0, staying - totalWorkers), kingdomId);

    db.prepare('UPDATE settlements SET population = ? WHERE kingdom_id = ? AND is_capital = 1').run(staying, kingdomId);

    const suitability = Engine.computeSettlementSuitability(type, territory.terrain);
    Engine.addNotification(kingdomId, kingdom.current_day, typeDef.icon, 'success',
      `Novo assentamento fundado: ${cleanSettlementName} (${typeDef.name}). ${moving} habitantes desempregados se mudaram para lá. Localização: ${suitability.label.toLowerCase()}.`);
    Engine.addHistory(kingdomId, Engine.getYear(kingdom.current_day), typeDef.icon,
      `${name.trim()} foi fundada como uma nova ${typeDef.name.toLowerCase()}, expandindo o reino.`);

    const starter = Cities.starterPack(kingdomId, settlementId, type, moving);
    return { settlementId, moving, staying, suitability, starter };
  })();

  return res.status(201).json({
    message: `Assentamento fundado com sucesso. ${result.moving} habitantes desempregados se mudaram para lá; os empregados continuam na capital. A coroa enviou ${result.starter} construções iniciais e suprimentos. ${result.suitability.label}. Para construir mais: abra a cidade (Gerenciar) → aba Construções. Cada cidade usa o PRÓPRIO estoque; mande recursos da capital pela aba Estoque.`,
    settlementId: result.settlementId,
  });
}

function startSettlementConstruction(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const s = getSettlementOrThrow(kingdomId, req.params.id);
  if (s.is_capital) return res.status(400).json({ error: 'Use a aba Construções para a capital.' });

  const { buildingKey } = req.body || {};
  let def;
  try { def = Buildings.getDef(buildingKey); }
  catch (_e) { __kotDev(_e); return res.status(400).json({ error: 'Construção desconhecida.' }); }

  const lockTech = Tech.buildingLockedBy(kingdomId, def);
  if (lockTech) return res.status(403).json({ error: `🔒 Requer a tecnologia "${lockTech.name}".` });

  const inProgress = db.prepare("SELECT COUNT(*) c FROM buildings WHERE settlement_id = ? AND days_remaining > 0").get(s.id).c;
  if (inProgress >= Cities.maxQueue(s.id)) {
    return res.status(409).json({ error: `Esta cidade já tem ${Cities.maxQueue(s.id)} construções em andamento (limite de cidades menores). Aguarde alguma terminar.` });
  }

  let positionIndex;
  try { positionIndex = Cities.pickLot(s.id, (req.body || {}).lot, def.category); } catch (err) { return res.status(409).json({ error: err.message }); }
  const cost = Buildings.getCostForLevel(def, 1);
  const buildDays = Buildings.getBuildDaysForLevel(def, 1);
  const resources = db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(s.id);
  const missing = Object.entries(cost).filter(([res, amt]) => (resources[res] || 0) < amt);
  if (missing.length) {
    const NOMES = { gold: 'ouro', food: 'comida', wood: 'madeira', stone: 'pedra', iron: 'ferro', crystals: 'cristais', coal: 'carvão', copper: 'cobre', silver: 'prata', marble: 'mármore', mana: 'mana' }; return res.status(400).json({ error: `Falta no estoque desta cidade: ${missing.map(([r, amt]) => `${NOMES[r] || r} (faltam ${Math.ceil(amt - (resources[r] || 0))})`).join(', ')}. Cada cidade usa o PRÓPRIO estoque: mande recursos da capital pela aba Estoque (Transferir).` });
  }



  db.transaction(() => {
    const setClause = Object.keys(cost).map(k => `${k} = ${k} - @${k}`).join(', ');
    db.prepare(`UPDATE settlement_resources SET ${setClause} WHERE settlement_id = @settlement_id`).run({ ...cost, settlement_id: s.id });
    db.prepare(`
      INSERT INTO buildings (kingdom_id, settlement_id, building_key, level, target_level, workers_assigned, days_remaining, status, position_index, cost_paid_json)
      VALUES (?, ?, ?, 0, 1, 0, ?, 'building', ?, ?)
    `).run(kingdomId, s.id, buildingKey, buildDays, positionIndex, JSON.stringify(cost));
  })();

  return res.status(201).json({ message: `${def.name} entrou em construção em ${s.name}.` });
}

function upgradeSettlementBuilding(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const s = getSettlementOrThrow(kingdomId, req.params.id);
  const row = db.prepare('SELECT * FROM buildings WHERE id = ? AND settlement_id = ?').get(req.params.buildingId, s.id);
  if (!row) return res.status(404).json({ error: 'Construção não encontrada nesta cidade.' });
  if (row.status !== 'active' || row.days_remaining > 0) return res.status(400).json({ error: 'Esta construção não pode evoluir agora.' });

  const def = Buildings.getDef(row.building_key);
  if (row.level >= def.maxLevel) return res.status(400).json({ error: 'Já está no nível máximo.' });

  const inProgress = db.prepare("SELECT COUNT(*) c FROM buildings WHERE settlement_id = ? AND days_remaining > 0").get(s.id).c;
  if (inProgress >= Cities.maxQueue(s.id)) {
    return res.status(409).json({ error: `Limite de ${Cities.maxQueue(s.id)} obras simultâneas nesta cidade.` });
  }

  const nextLevel = row.level + 1;
  const cost = Buildings.getCostForLevel(def, nextLevel);
  const days = Buildings.getBuildDaysForLevel(def, nextLevel);
  const resources = db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(s.id);
  const missing = Object.entries(cost).filter(([res, amt]) => (resources[res] || 0) < amt);
  if (missing.length) return res.status(400).json({ error: `Recursos insuficientes: ${missing.map(([r]) => r).join(', ')}.` });

  db.transaction(() => {
    const setClause = Object.keys(cost).map(k => `${k} = ${k} - @${k}`).join(', ');
    db.prepare(`UPDATE settlement_resources SET ${setClause} WHERE settlement_id = @settlement_id`).run({ ...cost, settlement_id: s.id });
    db.prepare('UPDATE buildings SET target_level = ?, days_remaining = ?, cost_paid_json = ? WHERE id = ?')
      .run(nextLevel, days, JSON.stringify(cost), row.id);
  })();

  return res.json({ message: `${def.name} está evoluindo para o nível ${nextLevel}.` });
}

function assignSettlementWorkers(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const s = getSettlementOrThrow(kingdomId, req.params.id);
  const row = db.prepare('SELECT * FROM buildings WHERE id = ? AND settlement_id = ?').get(req.params.buildingId, s.id);
  if (!row) return res.status(404).json({ error: 'Construção não encontrada nesta cidade.' });
  if (row.status !== 'active') return res.status(400).json({ error: 'Esta construção ainda não está ativa.' });

  const { workersAssigned } = req.body || {};
  const desired = Math.max(0, Math.round(Number(workersAssigned)));
  if (Number.isNaN(desired)) return res.status(400).json({ error: 'Quantidade inválida.' });

  const def = Buildings.getDef(row.building_key);
  const stats = Buildings.getStatsAtLevel(def, row.level);
  if (desired > stats.workersRequired) return res.status(400).json({ error: `Esta construção comporta no máximo ${stats.workersRequired} trabalhadores.` });

  const population = db.prepare('SELECT * FROM settlement_population WHERE settlement_id = ?').get(s.id);
  const otherAssigned = db.prepare('SELECT COALESCE(SUM(workers_assigned),0) s FROM buildings WHERE settlement_id = ? AND id != ?').get(s.id, row.id).s;
  if (otherAssigned + desired > population.total) return res.status(400).json({ error: 'População insuficiente nesta cidade para essa alocação.' });

  db.transaction(() => {
    db.prepare('UPDATE buildings SET workers_assigned = ? WHERE id = ?').run(desired, row.id);
    db.prepare('UPDATE settlement_population SET unemployed = ? WHERE settlement_id = ?')
      .run(Math.max(0, population.total - otherAssigned - desired), s.id);
  })();

  return res.json({ message: 'Trabalhadores realocados.', workersAssigned: desired });
}

function cancelSettlementConstruction(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const s = getSettlementOrThrow(kingdomId, req.params.id);
  const row = db.prepare('SELECT * FROM buildings WHERE id = ? AND settlement_id = ?').get(req.params.buildingId, s.id);
  if (!row) return res.status(404).json({ error: 'Construção não encontrada nesta cidade.' });
  if (row.days_remaining <= 0) return res.status(400).json({ error: 'Nada em andamento para cancelar.' });

  const costPaid = JSON.parse(row.cost_paid_json || '{}');
  db.transaction(() => {
    if (Object.keys(costPaid).length) {
      const setClause = Object.keys(costPaid).map(k => `${k} = ${k} + @${k}`).join(', ');
      db.prepare(`UPDATE settlement_resources SET ${setClause} WHERE settlement_id = @settlement_id`).run({ ...costPaid, settlement_id: s.id });
    }
    if (row.level === 0) {
      db.prepare('DELETE FROM buildings WHERE id = ?').run(row.id);
    } else {
      db.prepare('UPDATE buildings SET target_level = ?, days_remaining = 0, cost_paid_json = ? WHERE id = ?').run(row.level, '{}', row.id);
    }
  })();

  return res.json({ message: 'Construção cancelada e recursos devolvidos à cidade.' });
}

const TRANSFER_FEE = 0.10; // taxa de transporte perdida no caminho

/** Transfere ouro/recursos entre a capital (tesouro do reino) e uma cidade. */
function transferResources(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const s = getSettlementOrThrow(kingdomId, req.params.id);
  if (s.is_capital) return res.status(400).json({ error: 'Escolha uma cidade (a capital usa o tesouro principal).' });

  const { direction, resource, amount } = req.body || {};
  if (!Engine.RESOURCE_KEYS.includes(resource)) return res.status(400).json({ error: 'Recurso inválido.' });
  if (!['toCity', 'toCapital'].includes(direction)) return res.status(400).json({ error: 'Direção inválida.' });
  const qty = Math.floor(Number(amount));
  if (!qty || qty < 1) return res.status(400).json({ error: 'Informe uma quantidade válida.' });

  const capitalRes = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const cityRes = db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(s.id);
  const fromRes = direction === 'toCity' ? capitalRes : cityRes;
  if ((fromRes[resource] || 0) < qty) return res.status(400).json({ error: 'A origem não tem essa quantidade disponível.' });

  const received = Math.floor(qty * (1 - TRANSFER_FEE));
  const cityCap = resource === 'gold' ? Engine.SETTLEMENT_GOLD_CAP : Engine.SETTLEMENT_STORAGE_CAP;
  if (direction === 'toCity' && (cityRes[resource] || 0) + received > cityCap) {
    return res.status(400).json({ error: `O armazém da cidade só comporta ${cityCap} desse recurso.` });
  }

  db.transaction(() => {
    if (direction === 'toCity') {
      db.prepare(`UPDATE resources SET ${resource} = ${resource} - ? WHERE kingdom_id = ?`).run(qty, kingdomId);
      db.prepare(`UPDATE settlement_resources SET ${resource} = ${resource} + ? WHERE settlement_id = ?`).run(received, s.id);
    } else {
      db.prepare(`UPDATE settlement_resources SET ${resource} = ${resource} - ? WHERE settlement_id = ?`).run(qty, s.id);
      db.prepare(`UPDATE resources SET ${resource} = ${resource} + ? WHERE kingdom_id = ?`).run(received, kingdomId);
    }
  })();

  return res.json({ message: `Transferidos ${qty} (chegaram ${received} após a taxa de transporte de ${Math.round(TRANSFER_FEE * 100)}%).`, sent: qty, received });
}

module.exports = {
  listSettlements, foundSettlement, getSettlementDetail,
  startSettlementConstruction, upgradeSettlementBuilding, assignSettlementWorkers, cancelSettlementConstruction,
  transferResources, SETTLEMENT_TYPES, cityMove, tradeCreate, tradeAction, cityRealloc, cityOverview, cityPolicy, cityGovernor, cityFestival, cityColonists, cityDecision,
  cityChoice, cityDefense, cityCharter, cityRecover, cityFreedom, cityAutonomy, cityLevy, cityReplaceRuler, cityMoveCapital, cityNetwork, foundPreview,
};
