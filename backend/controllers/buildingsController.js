require('../database/dev');
// controllers/buildingsController.js
const db = require('../database/db');
const Buildings = require('../game/buildingsCatalog');
const Engine = require('../game/gameEngine');
const Tech = require('../game/techEngine');
const TechCat = require('../game/techCatalog');
const Cities = require('../game/cityEngine');
function capitalLot(kingdomId, lot, category) { const cap = db.prepare('SELECT id FROM settlements WHERE kingdom_id = ? AND is_capital = 1').get(kingdomId); if (!cap) return db.prepare('SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ?').get(kingdomId).c; return Cities.pickLot(cap.id, lot, category); }

const BASE_MAX_SIMULTANEOUS_CONSTRUCTIONS = 4;

function getKingdomIdForUser(userId) {
  const kingdom = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(userId);
  if (!kingdom) { const e = new Error('Você ainda não possui um reino.'); e.status = 404; throw e; }
  return kingdom.id;
}

/** Fila base + bonus de construcoes como Oficina de Construcao / Guilda dos Construtores. */
function getMaxSimultaneousConstructions(kingdomId) {
  const activeList = Engine.getActiveWithStats(kingdomId);
  const bonus = activeList.reduce((sum, b) => sum + (b.stats.queueSlotBonus || 0), 0);
  let rented = 0; try { rented = require('../game/buildSlots').activeSlots(kingdomId); } catch (_e) { __kotDev(_e); rented = 0; } // Etapa 71: vagas alugadas com ouro
  return BASE_MAX_SIMULTANEOUS_CONSTRUCTIONS + bonus + rented;
}

function serializeBuilding(row) {
  const def = Buildings.getDef(row.building_key);
  const currentStats = Buildings.getStatsAtLevel(def, row.level);
  const isUpgrading = row.days_remaining > 0;
  const isQueued = row.status === 'queued';
  const nextLevel = isUpgrading ? row.target_level : Math.min(row.level + 1, def.maxLevel);
  const canUpgrade = !isUpgrading && !isQueued && row.level < def.maxLevel && row.status === 'active';
  const constructionTotalDays = isUpgrading ? Buildings.getBuildDaysForLevel(def, row.target_level) : 0;
  return {
    id: row.id,
    key: row.building_key,
    name: def.name,
    icon: def.icon,
    category: def.category,
    categoryLabel: Buildings.CATEGORY_LABELS[def.category],
    description: def.description,
    profession: def.profession,
    level: row.level,
    maxLevel: def.maxLevel,
    status: row.status,
    isUpgrading,
    isQueued,
    daysRemaining: row.days_remaining,
    targetLevel: row.target_level,
    workersAssigned: row.workers_assigned,
    workersRequired: currentStats.workersRequired,
    efficiency: currentStats.workersRequired > 0 ? Math.min(1, row.workers_assigned / currentStats.workersRequired) : 1,
    stats: currentStats,
    canUpgrade,
    upgradeCost: canUpgrade ? Buildings.getCostForLevel(def, row.level + 1) : null,
    upgradeDays: canUpgrade ? Buildings.getBuildDaysForLevel(def, row.level + 1) : null,
    positionIndex: row.position_index,
  };
}

function getCatalog(req, res) {
  let doneTechs = new Set();
  try { const kid = getKingdomIdForUser(req.userId); doneTechs = new Set(db.prepare("SELECT tech_key FROM tech_research WHERE kingdom_id = ? AND status = 'done'").all(kid).map(r => r.tech_key)); } catch (_e) { __kotDev(_e); /* sem reino */ }
  const catalog = Buildings.BUILDINGS.map((def) => ({
    locked: !!(def.requiresTech && !doneTechs.has(def.requiresTech)),
    requiresTech: def.requiresTech ? { key: def.requiresTech, name: TechCat.BY_KEY[def.requiresTech].name } : null,
    knowledge: def.knowledge || 0,
    key: def.key, tier: def.tier || 0, special: def.special || null,
    name: def.name,
    icon: def.icon,
    category: def.category,
    categoryLabel: Buildings.CATEGORY_LABELS[def.category],
    description: def.description,
    profession: def.profession,
    maxLevel: def.maxLevel,
    buildDays: Buildings.getBuildDaysForLevel(def, 1),
    cost: Buildings.getCostForLevel(def, 1),
    statsAtLevel1: Buildings.getStatsAtLevel(def, 1),
  }));
  return res.json({ categories: Buildings.CATEGORY_LABELS, buildings: catalog });
}

function listBuildings(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const rows = Engine.getBuildingsRaw(kingdomId).filter((r) => { try { Buildings.getDef(r.building_key); return true; } catch (_e) { __kotDev(_e); return false; } }); // Etapa 98: chave desconhecida (dado ruim) é ignorada, não derruba a lista
  const activeList = Engine.getActiveWithStats(kingdomId);
  const buildersCapacity = Engine.computeBuildersCapacity(activeList, kingdomId);
  const buildersOccupied = rows
    .filter(b => b.days_remaining > 0)
    .reduce((sum, b) => {
      const def = Buildings.getDef(b.building_key);
      return sum + Math.min(Buildings.getBuildersRequired(def, b.target_level), buildersCapacity);
    }, 0);
  const queueInProgress = rows.filter(b => b.days_remaining > 0).length;
  const queueWaiting = rows.filter(b => b.status === 'queued').length;
  const maxSimultaneous = getMaxSimultaneousConstructions(kingdomId);
  return res.json({
    buildings: rows.map(serializeBuilding),
    builders: {
      capacity: buildersCapacity,
      occupied: Math.min(buildersOccupied, buildersCapacity),
      available: Math.max(0, buildersCapacity - buildersOccupied),
    },
    queue: { inProgress: queueInProgress, waiting: queueWaiting, max: maxSimultaneous },
  });
}

function deductResources(kingdomId, cost) {
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const missing = [];
  for (const [res, amt] of Object.entries(cost)) {
    if ((resources[res] || 0) < amt) missing.push(res);
  }
  if (missing.length) {
    const e = new Error(`Recursos insuficientes: ${missing.join(', ')}.`);
    e.status = 400;
    throw e;
  }
  const setClause = Object.keys(cost).map(k => `${k} = ${k} - @${k}`).join(', ');
  db.prepare(`UPDATE resources SET ${setClause} WHERE kingdom_id = @kingdom_id`).run({ ...cost, kingdom_id: kingdomId });
}

function refundResources(kingdomId, cost) {
  if (!cost || !Object.keys(cost).length) return;
  const setClause = Object.keys(cost).map(k => `${k} = ${k} + @${k}`).join(', ');
  db.prepare(`UPDATE resources SET ${setClause} WHERE kingdom_id = @kingdom_id`).run({ ...cost, kingdom_id: kingdomId });
}

function startConstruction(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const { buildingKey } = req.body || {};
  let def;
  try { def = Buildings.getDef(buildingKey); }
  catch (_e) { __kotDev(_e); return res.status(400).json({ error: 'Construção desconhecida.' }); }

  const lockTech = Tech.buildingLockedBy(kingdomId, def);
  if (lockTech) return res.status(403).json({ error: `🔒 Requer a tecnologia "${lockTech.name}" (aba Tecnologia).` });

  const inProgress = db.prepare("SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL AND days_remaining > 0").get(kingdomId).c;
  const maxSimultaneous = getMaxSimultaneousConstructions(kingdomId);
  if (inProgress >= maxSimultaneous) {
    return res.status(409).json({ error: `Você já tem ${maxSimultaneous} construções em andamento (construa uma Oficina de Construção ou Guilda dos Construtores para aumentar esse limite). Aguarde alguma terminar.` });
  }

  const cost = Buildings.getCostForLevel(def, 1);
  const buildDays = Buildings.getBuildDaysForLevel(def, 1);
  let positionIndex;
  try { positionIndex = capitalLot(kingdomId, (req.body || {}).lot, def.category); } catch (err) { return res.status(409).json({ error: err.message }); }

  try {
    db.transaction(() => {
      deductResources(kingdomId, cost);
      db.prepare(`
        INSERT INTO buildings (kingdom_id, building_key, level, target_level, workers_assigned, days_remaining, status, position_index, cost_paid_json)
        VALUES (?, ?, 0, 1, 0, ?, 'building', ?, ?)
      `).run(kingdomId, buildingKey, buildDays, positionIndex, JSON.stringify(cost));
    })();
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }

  return res.status(201).json({ message: `${def.name} entrou em construção.` });
}

function upgradeBuilding(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const row = db.prepare('SELECT * FROM buildings WHERE id = ? AND kingdom_id = ? AND settlement_id IS NULL').get(req.params.id, kingdomId);
  if (!row) return res.status(404).json({ error: 'Construção não encontrada.' });
  if (row.status !== 'active') return res.status(400).json({ error: 'Aguarde a construção atual terminar.' });
  if (row.days_remaining > 0) return res.status(409).json({ error: 'Esta construção já está evoluindo.' });

  const def = Buildings.getDef(row.building_key);
  if (row.level >= def.maxLevel) return res.status(400).json({ error: 'Esta construção já está no nível máximo.' });

  const inProgress = db.prepare("SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL AND days_remaining > 0").get(kingdomId).c;
  const maxSimultaneous = getMaxSimultaneousConstructions(kingdomId);
  if (inProgress >= maxSimultaneous) {
    return res.status(409).json({ error: `Você já tem ${maxSimultaneous} construções em andamento (construa uma Oficina de Construção ou Guilda dos Construtores para aumentar esse limite). Aguarde alguma terminar.` });
  }

  const nextLevel = row.level + 1;
  const cost = Buildings.getCostForLevel(def, nextLevel);
  const days = Buildings.getBuildDaysForLevel(def, nextLevel);

  try {
    db.transaction(() => {
      deductResources(kingdomId, cost);
      db.prepare('UPDATE buildings SET target_level = ?, days_remaining = ?, cost_paid_json = ? WHERE id = ?')
        .run(nextLevel, days, JSON.stringify(cost), row.id);
    })();
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }

  return res.json({ message: `${def.name} está evoluindo para o nível ${nextLevel}.` });
}

function cancelConstruction(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const row = db.prepare('SELECT * FROM buildings WHERE id = ? AND kingdom_id = ? AND settlement_id IS NULL').get(req.params.id, kingdomId);
  if (!row) return res.status(404).json({ error: 'Construção não encontrada.' });
  if (row.days_remaining <= 0 && row.status !== 'queued') return res.status(400).json({ error: 'Não há nada em andamento para cancelar.' });

  const costPaid = JSON.parse(row.cost_paid_json || '{}');

  db.transaction(() => {
    refundResources(kingdomId, costPaid);
    if (row.level === 0) {
      db.prepare('DELETE FROM buildings WHERE id = ?').run(row.id);
    } else {
      db.prepare('UPDATE buildings SET target_level = ?, days_remaining = 0, cost_paid_json = ? WHERE id = ?')
        .run(row.level, '{}', row.id);
    }
  })();

  return res.json({ message: 'Construção cancelada e recursos reembolsados.' });
}

function assignWorkers(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const row = db.prepare('SELECT * FROM buildings WHERE id = ? AND kingdom_id = ? AND settlement_id IS NULL').get(req.params.id, kingdomId);
  if (!row) return res.status(404).json({ error: 'Construção não encontrada.' });
  if (row.status !== 'active') return res.status(400).json({ error: 'Esta construção ainda não está ativa.' });

  const { workersAssigned } = req.body || {};
  const desired = Math.max(0, Math.round(Number(workersAssigned)));
  if (Number.isNaN(desired)) return res.status(400).json({ error: 'Quantidade de trabalhadores inválida.' });

  const def = Buildings.getDef(row.building_key);
  const stats = Buildings.getStatsAtLevel(def, row.level);
  if (desired > stats.workersRequired) {
    return res.status(400).json({ error: `Esta construção comporta no máximo ${stats.workersRequired} trabalhadores.` });
  }

  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const otherAssigned = db.prepare('SELECT COALESCE(SUM(workers_assigned),0) s FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL AND id != ?')
    .get(kingdomId, row.id).s;
  if (otherAssigned + desired > population.total) {
    return res.status(400).json({ error: 'Você não tem população suficiente disponível para essa alocação.' });
  }

  db.transaction(() => {
    db.prepare('UPDATE buildings SET workers_assigned = ? WHERE id = ?').run(desired, row.id);
    const totalAssigned = otherAssigned + desired;
    db.prepare('UPDATE population SET unemployed = ? WHERE kingdom_id = ?')
      .run(Math.max(0, population.total - totalAssigned), kingdomId);
  })();

  return res.json({ message: 'Trabalhadores realocados.', workersAssigned: desired });
}


// ------------------------------------------------------------------
// Etapa 14 — Realocacao automatica de trabalhadores e construcao em massa
// ------------------------------------------------------------------
const CATEGORY_PRIORITY = {
  agricultura: 1, saude: 2, policia: 3, militar: 4, extracao: 5, industria: 5,
  comercio: 6, conhecimento: 7, governo: 7, infraestrutura: 8, moradia: 8,
  armazenamento: 9, religiao: 9, cultura: 10, turismo: 10, magia: 10, exploracao: 10,
};
function priorityOf(key) { return CATEGORY_PRIORITY[key] !== undefined ? CATEGORY_PRIORITY[key] : 8; }

/** Distribui os desempregados disponiveis (capital + cada cidade, cada um com seu proprio estoque de mao de obra) pelas vagas abertas, por prioridade de categoria. */
function reallocateWorkers(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const pools = [{ settlementId: null, label: 'Capital' }, ...db.prepare('SELECT id, name FROM settlements WHERE kingdom_id = ?').all(kingdomId).map(s => ({ settlementId: s.id, label: s.name }))];
  const report = []; let totalMoved = 0;

  db.transaction(() => {
    for (const pool of pools) {
      const popRow = pool.settlementId
        ? db.prepare('SELECT * FROM settlement_population WHERE settlement_id = ?').get(pool.settlementId)
        : db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
      if (!popRow) continue;
      let available = popRow.unemployed;
      if (available <= 0) continue;

      const rows = db.prepare("SELECT * FROM buildings WHERE kingdom_id = ? AND (settlement_id IS ?) AND status = 'active'").all(kingdomId, pool.settlementId);
      const vacancies = rows.map(row => {
        const def = Buildings.getDef(row.building_key);
        const stats = Buildings.getStatsAtLevel(def, row.level);
        return { row, def, need: Math.max(0, stats.workersRequired - row.workers_assigned) };
      }).filter(v => v.need > 0).sort((a, b) => priorityOf(a.def.category) - priorityOf(b.def.category) || b.need - a.need);

      let moved = 0;
      for (const v of vacancies) {
        if (available <= 0) break;
        const take = Math.min(v.need, available);
        db.prepare('UPDATE buildings SET workers_assigned = workers_assigned + ? WHERE id = ?').run(take, v.row.id);
        available -= take; moved += take;
        report.push({ pool: pool.label, building: v.def.name, added: take });
      }
      if (moved > 0) {
        if (pool.settlementId) db.prepare('UPDATE settlement_population SET unemployed = unemployed - ? WHERE settlement_id = ?').run(moved, pool.settlementId);
        else db.prepare('UPDATE population SET unemployed = MAX(0, unemployed - ?) WHERE kingdom_id = ?').run(moved, kingdomId);
      }
      totalMoved += moved;
    }
  })();

  if (totalMoved === 0) return res.json({ message: 'Nenhum trabalhador foi realocado: não há desempregados disponíveis ou não há vagas abertas.', moved: 0, report: [] });
  const byBuilding = {};
  for (const r of report) byBuilding[`${r.pool} — ${r.building}`] = (byBuilding[`${r.pool} — ${r.building}`] || 0) + r.added;
  const summary = Object.entries(byBuilding).map(([k, v]) => `${k}: +${v}`).join('; ');
  return res.json({ message: `${totalMoved} trabalhador(es) realocado(s). ${summary}`, moved: totalMoved, report });
}

/** Calcula custo/vagas/tempo de N unidades de uma construcao, sem executar (usado pelo seletor de quantidade). */
function quoteBatch(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const { buildingKey, quantity } = req.query;
  let def;
  try { def = Buildings.getDef(buildingKey); } catch (_e) { __kotDev(_e); return res.status(400).json({ error: 'Construção desconhecida.' }); }
  const qty = Math.max(1, Math.min(999, Math.round(Number(quantity) || 1)));
  const unitCost = Buildings.getCostForLevel(def, 1);
  const buildDays = Buildings.getBuildDaysForLevel(def, 1);
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const totalCost = {};
  for (const [k, v] of Object.entries(unitCost)) totalCost[k] = v * qty;
  let maxAffordable = Infinity;
  for (const [k, v] of Object.entries(unitCost)) if (v > 0) maxAffordable = Math.min(maxAffordable, Math.floor((resources[k] || 0) / v));
  if (!Number.isFinite(maxAffordable)) maxAffordable = 999;
  const pop = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const unemployed = pop ? pop.unemployed : 0;
  const workersPerUnit = def.workersBase || 0;
  const missing = Object.entries(totalCost).filter(([k, v]) => v > (resources[k] || 0)).map(([k, v]) => ({ resource: k, need: v, have: resources[k] || 0, missing: Math.round((v - (resources[k] || 0)) * 100) / 100 }));
  return res.json({
    key: def.key, name: def.name, quantity: qty, unitCost, totalCost, buildDaysEach: buildDays,
    workersPerUnit, workersTotal: workersPerUnit * qty, unemployedAvailable: unemployed,
    maxAffordable: Math.max(0, maxAffordable), sufficient: missing.length === 0, missing,
  });
}

/** Inicia ate N construcoes da mesma chave de uma vez, respeitando fila de construtores e recursos (tudo ou nada). */
function startConstructionBatch(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const { buildingKey, quantity } = req.body || {};
  let def;
  try { def = Buildings.getDef(buildingKey); }
  catch (_e) { __kotDev(_e); return res.status(400).json({ error: 'Construção desconhecida.' }); }
  const qty = Math.max(1, Math.min(999, Math.round(Number(quantity) || 1)));

  const lockTech = Tech.buildingLockedBy(kingdomId, def);
  if (lockTech) return res.status(403).json({ error: `🔒 Requer a tecnologia "${lockTech.name}" (aba Tecnologia).` });

  const inProgress = db.prepare("SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL AND days_remaining > 0").get(kingdomId).c;
  const maxSimultaneous = getMaxSimultaneousConstructions(kingdomId);
  const slotsFree = Math.max(0, maxSimultaneous - inProgress);
  if (slotsFree <= 0) return res.status(409).json({ error: `Você já tem ${maxSimultaneous} construções em andamento. Aguarde alguma terminar antes de iniciar mais.` });

  const unitCost = Buildings.getCostForLevel(def, 1);
  const buildDays = Buildings.getBuildDaysForLevel(def, 1);
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const totalCost = {};
  for (const [k, v] of Object.entries(unitCost)) totalCost[k] = v * qty;
  const missing = Object.entries(totalCost).filter(([k, v]) => v > (resources[k] || 0));
  if (missing.length) {
    return res.status(400).json({ error: `Recursos insuficientes para ${qty}x ${def.name}. Faltam: ${missing.map(([k, v]) => `${Math.round((v - (resources[k] || 0)) * 100) / 100} ${k}`).join(', ')}.` });
  }

  const started = Math.min(qty, slotsFree);
  const queued = qty - started;

  db.transaction(() => {
    deductResources(kingdomId, totalCost);
    for (let i = 0; i < started; i++) {
      db.prepare(`INSERT INTO buildings (kingdom_id, building_key, level, target_level, workers_assigned, days_remaining, status, position_index, cost_paid_json)
        VALUES (?, ?, 0, 1, 0, ?, 'building', ?, ?)`).run(kingdomId, buildingKey, buildDays, capitalLot(kingdomId, undefined, def.category), JSON.stringify(unitCost));
    }
    for (let i = 0; i < queued; i++) {
      // fica com days_remaining = 0 e status "queued": o tick diario promove estas assim que houver vaga
      db.prepare(`INSERT INTO buildings (kingdom_id, building_key, level, target_level, workers_assigned, days_remaining, status, position_index, cost_paid_json)
        VALUES (?, ?, 0, 1, 0, 0, 'queued', ?, ?)`).run(kingdomId, buildingKey, capitalLot(kingdomId, undefined, def.category), JSON.stringify(unitCost));
    }
  })();

  const msg = queued > 0
    ? `${qty}x ${def.name}: ${started} em construção agora, ${queued} na fila (entram automaticamente conforme houver vaga de construtores).`
    : `${qty}x ${def.name} em construção!`;
  return res.status(201).json({ message: msg, started, queued });
}


// ------------------------------------------------------------------
// Etapa 20 — Evolucao em massa (selecao multipla de construcoes)
// ------------------------------------------------------------------
function quoteUpgradeBatch(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const ids = (req.query.ids || '').split(',').map(Number).filter(Boolean);
  if (!ids.length) return res.json({ totalCost: {}, count: 0, skipped: [], sufficient: true, missing: [] });
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const totalCost = {}; const skipped = []; let count = 0;
  for (const id of ids) {
    const row = db.prepare('SELECT * FROM buildings WHERE id = ? AND kingdom_id = ? AND settlement_id IS NULL').get(id, kingdomId);
    if (!row) { skipped.push({ id, reason: 'não encontrada' }); continue; }
    if (row.status !== 'active' || row.days_remaining > 0) { skipped.push({ id, reason: 'já evoluindo ou não ativa' }); continue; }
    const def = Buildings.getDef(row.building_key);
    if (row.level >= def.maxLevel) { skipped.push({ id, reason: 'nível máximo' }); continue; }
    const cost = Buildings.getCostForLevel(def, row.level + 1);
    for (const [k, v] of Object.entries(cost)) totalCost[k] = (totalCost[k] || 0) + v;
    count++;
  }
  const missing = Object.entries(totalCost).filter(([k, v]) => v > (resources[k] || 0)).map(([k, v]) => ({ resource: k, need: Math.round(v * 100) / 100, have: Math.round((resources[k] || 0) * 100) / 100 }));
  return res.json({ totalCost, count, skipped, sufficient: missing.length === 0, missing });
}

function upgradeBatch(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const ids = Array.isArray(req.body.buildingIds) ? req.body.buildingIds.map(Number).filter(Boolean) : [];
  if (!ids.length) return res.status(400).json({ error: 'Selecione ao menos uma construção.' });

  const valid = []; const skipped = [];
  for (const id of ids) {
    const row = db.prepare('SELECT * FROM buildings WHERE id = ? AND kingdom_id = ? AND settlement_id IS NULL').get(id, kingdomId);
    if (!row) { skipped.push(`#${id} não encontrada`); continue; }
    const def = Buildings.getDef(row.building_key);
    if (row.status !== 'active' || row.days_remaining > 0) { skipped.push(`${def.name} já está evoluindo`); continue; }
    if (row.level >= def.maxLevel) { skipped.push(`${def.name} já está no nível máximo`); continue; }
    valid.push({ row, def });
  }
  if (!valid.length) return res.status(400).json({ error: `Nenhuma construção pôde evoluir (${skipped.join('; ') || 'motivo desconhecido'}).` });

  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const totalCost = {}; const perBuilding = [];
  for (const { row, def } of valid) {
    const cost = Buildings.getCostForLevel(def, row.level + 1);
    const days = Buildings.getBuildDaysForLevel(def, row.level + 1);
    perBuilding.push({ row, def, cost, days, nextLevel: row.level + 1 });
    for (const [k, v] of Object.entries(cost)) totalCost[k] = (totalCost[k] || 0) + v;
  }
  const missing = Object.entries(totalCost).filter(([k, v]) => v > (resources[k] || 0));
  if (missing.length) {
    return res.status(400).json({ error: `Recursos insuficientes para evoluir ${valid.length} construção(ões). Faltam: ${missing.map(([k, v]) => `${Math.round((v - (resources[k] || 0)) * 100) / 100} ${k}`).join(', ')}.` });
  }

  const inProgress = db.prepare('SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL AND days_remaining > 0').get(kingdomId).c;
  const maxSimultaneous = getMaxSimultaneousConstructions(kingdomId);
  let free = Math.max(0, maxSimultaneous - inProgress);
  let started = 0, queued = 0;

  db.transaction(() => {
    deductResources(kingdomId, totalCost);
    for (const b of perBuilding) {
      if (free > 0) {
        db.prepare('UPDATE buildings SET target_level = ?, days_remaining = ?, cost_paid_json = ?, status = ? WHERE id = ?')
          .run(b.nextLevel, b.days, JSON.stringify(b.cost), 'active', b.row.id);
        free--; started++;
      } else {
        db.prepare('UPDATE buildings SET target_level = ?, days_remaining = 0, cost_paid_json = ?, status = ? WHERE id = ?')
          .run(b.nextLevel, JSON.stringify(b.cost), 'queued', b.row.id);
        queued++;
      }
    }
  })();

  if (valid.length >= 3) db.prepare('UPDATE kingdoms SET bulk_upgrades_count = bulk_upgrades_count + 1 WHERE id = ?').run(kingdomId);
  const msg = `${valid.length} construção(ões) evoluindo: ${started} imediatamente${queued ? `, ${queued} na fila` : ''}.${skipped.length ? ` (${skipped.length} ignorada(s): ${skipped.join('; ')})` : ''}`;
  return res.status(200).json({ message: msg, started, queued, skipped });
}

function slotsStatus(req, res) { try { return res.json(require('../game/buildSlots').status(getKingdomIdForUser(req.userId))); } catch (e) { return res.status(e.status || 400).json({ error: e.message }); } }
function slotsRent(req, res) { try { return res.json(require('../game/buildSlots').rent(getKingdomIdForUser(req.userId), (req.body || {}).count)); } catch (e) { return res.status(e.status || 400).json({ error: e.message }); } }
module.exports = {
  BASE_MAX_SIMULTANEOUS_CONSTRUCTIONS, // Etapa 128: o guia lê este número daqui
  slotsStatus, slotsRent,
  getCatalog, listBuildings, startConstruction, upgradeBuilding,
  cancelConstruction, assignWorkers, getKingdomIdForUser, serializeBuilding,
  reallocateWorkers, quoteBatch, startConstructionBatch,
  quoteUpgradeBatch, upgradeBatch,
};
