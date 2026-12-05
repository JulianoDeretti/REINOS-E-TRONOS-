// controllers/economyController.js
const db = require('../database/db');
const Engine = require('../game/gameEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function getEconomy(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const kingdom = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const activeList = Engine.getActiveWithStats(kingdomId);
  const storageCapacity = Engine.computeStorageCapacity(activeList);
  const log = db.prepare('SELECT day, income, expense, balance, gold_after FROM economy_log WHERE kingdom_id = ? ORDER BY day DESC LIMIT 30')
    .all(kingdomId).reverse();

  const maintenanceTotal = activeList.reduce((s, b) => s + b.stats.maintenance, 0);

  return res.json({
    taxRate: kingdom.tax_rate,
    resources,
    storageCapacity,
    maintenanceTotal: Math.round(maintenanceTotal),
    log,
    lastBalance: log.length ? log[log.length - 1].balance : 0,
  });
}

function setTaxRate(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const { taxRate } = req.body || {};
  const value = Math.round(Number(taxRate));
  if (Number.isNaN(value) || value < 0 || value > 100) {
    return res.status(400).json({ error: 'O imposto deve estar entre 0% e 100%.' });
  }
  try { const cur = db.prepare('SELECT tax_rate FROM kingdoms WHERE id = ?').get(kingdomId).tax_rate; require('../game/govEngine').checkTax(kingdomId, value, cur); }
  catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  db.prepare('UPDATE kingdoms SET tax_rate = ? WHERE id = ?').run(value, kingdomId);
  return res.json({ message: 'Taxa de imposto atualizada.', taxRate: value });
}

module.exports = { getEconomy, setTaxRate };
