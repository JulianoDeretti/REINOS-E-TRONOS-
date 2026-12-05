require('../database/dev');
// controllers/militaryController.js
const db = require('../database/db');
const Military = require('../game/militaryUnitsCatalog');
const Engine = require('../game/gameEngine');
const Tech = require('../game/techEngine');
const War = require('../game/militaryEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function getMilitary(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const armyRows = db.prepare('SELECT * FROM army_units WHERE kingdom_id = ?').all(kingdomId);
  const armyByKey = Object.fromEntries(armyRows.map(r => [r.unit_key, r]));
  const activeBuildingKeys = new Set(
    db.prepare("SELECT building_key FROM buildings WHERE kingdom_id = ? AND status = 'active'").all(kingdomId).map(r => r.building_key)
  );

  const catalog = Military.UNITS.filter(u => !u.noRecruit).map(u => ({
    key: u.key, name: u.name, icon: u.icon, category: u.category, description: u.description,
    cost: u.cost, upkeep: u.upkeep, attack: u.attack, defense: u.defense, speed: u.speed,
    recruitDays: u.recruitDays, requiresBuilding: u.requiresBuilding,
    techLock: (Tech.unitLockedBy(kingdomId, u.key) || {}).name || null,
    unlocked: activeBuildingKeys.has(u.requiresBuilding) && !Tech.unitLockedBy(kingdomId, u.key),
    owned: armyByKey[u.key] ? armyByKey[u.key].quantity : 0,
  }));

  const totalUnits = armyRows.reduce((s, r) => s + r.quantity, 0);
  const upkeepGold = armyRows.reduce((s, r) => {
    const u = Military.getUnit(r.unit_key);
    return s + (u.upkeep.gold || 0) * r.quantity;
  }, 0);
  const totalAttack = armyRows.reduce((s, r) => s + Military.getUnit(r.unit_key).attack * r.quantity, 0);
  const totalDefense = armyRows.reduce((s, r) => s + Military.getUnit(r.unit_key).defense * r.quantity, 0);

  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const totalWorkers = db.prepare('SELECT COALESCE(SUM(workers_assigned),0) s FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL').get(kingdomId).s;
  const availablePopulation = Math.max(0, population.total - totalWorkers - totalUnits);

  return res.json({
    categories: Military.CATEGORY_LABELS,
    catalog,
    army: armyRows.map(r => ({
      unitKey: r.unit_key, name: Military.getUnit(r.unit_key).name, icon: Military.getUnit(r.unit_key).icon,
      quantity: r.quantity, experience: r.experience,
    })),
    totals: { totalUnits, upkeepGold, totalAttack, totalDefense },
    availablePopulation,
  });
}

function recruitUnit(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const { unitKey, quantity } = req.body || {};
  const qty = Math.max(1, Math.round(Number(quantity) || 0));

  let unit;
  try { unit = Military.getUnit(unitKey); }
  catch (_e) { __kotDev(_e); return res.status(400).json({ error: 'Unidade militar desconhecida.' }); }

  if (unit.noRecruit) return res.status(400).json({ error: 'Esta unidade não se recruta: são tropas emprestadas por um vassalo.' });
  const techLock = Tech.unitLockedBy(kingdomId, unitKey);
  if (techLock) return res.status(403).json({ error: `🔒 Requer a tecnologia "${techLock.name}".` });

  try { require('../game/govEngine').checkRecruit(kingdomId, qty); } catch (err) { return res.status(err.status || 403).json({ error: err.message }); }

  const buildingActive = db.prepare(
    "SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND building_key = ? AND status = 'active'"
  ).get(kingdomId, unit.requiresBuilding).c > 0;
  if (!buildingActive) {
    return res.status(400).json({ error: `É necessário ter uma construção ativa do tipo "${unit.requiresBuilding}" para recrutar esta unidade.` });
  }

  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const totalWorkers = db.prepare('SELECT COALESCE(SUM(workers_assigned),0) s FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL').get(kingdomId).s;
  const totalArmy = db.prepare('SELECT COALESCE(SUM(quantity),0) s FROM army_units WHERE kingdom_id = ?').get(kingdomId).s;
  const available = population.total - totalWorkers - totalArmy;
  if (qty > available) {
    return res.status(400).json({ error: `População disponível insuficiente. Apenas ${Math.max(0, available)} habitantes livres.` });
  }

  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const mob = War.mobilizationOf(kingdomId);
  const totalCost = {};
  for (const [res, amt] of Object.entries(unit.cost)) totalCost[res] = Math.round(amt * qty * (1 - (res === 'gold' ? mob.recruitDiscount : 0)) * (res === 'gold' ? require('../game/govWorld').milCost(kingdomId) : 1));
  const missing = Object.entries(totalCost).filter(([res, amt]) => (resources[res] || 0) < amt);
  if (missing.length) {
    return res.status(400).json({ error: `Recursos insuficientes: ${missing.map(([r]) => r).join(', ')}.` });
  }

  const kingdom = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId);

  db.transaction(() => {
    const setClause = Object.keys(totalCost).map(k => `${k} = ${k} - @${k}`).join(', ');
    db.prepare(`UPDATE resources SET ${setClause} WHERE kingdom_id = @kingdom_id`).run({ ...totalCost, kingdom_id: kingdomId });

    const existing = db.prepare('SELECT * FROM army_units WHERE kingdom_id = ? AND unit_key = ?').get(kingdomId, unitKey);
    if (existing) {
      db.prepare('UPDATE army_units SET quantity = quantity + ? WHERE id = ?').run(qty, existing.id);
    } else {
      db.prepare('INSERT INTO army_units (kingdom_id, unit_key, quantity) VALUES (?, ?, ?)').run(kingdomId, unitKey, qty);
    }

    Engine.addNotification(kingdomId, kingdom.current_day, unit.icon, 'success', `${qty}x ${unit.name} recrutado(s) para o exército.`);
    Engine.addHistory(kingdomId, Engine.getYear(kingdom.current_day), unit.icon, `${qty} unidades de ${unit.name} foram recrutadas.`);
  })();

  return res.status(201).json({ message: `${qty}x ${unit.name} recrutado(s) com sucesso.` });
}

module.exports = { getMilitary, recruitUnit };
