// controllers/politicsController.js
const db = require('../database/db');
const Engine = require('../game/gameEngine');
const Politics = require('../game/politicsEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try {
      const kingdomId = getKingdomIdForUser(req.userId);
      return res.json(fn(kingdomId, req));
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  };
}

const getPolitics = wrap((kingdomId) => {
  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const kingdom = db.prepare('SELECT tax_rate, happiness FROM kingdoms WHERE id = ?').get(kingdomId);
  return Politics.getOverview(kingdomId, Engine.computeEconomicClasses(population, kingdom));
});
const enactLaw = wrap((kingdomId, req) => Politics.enactLaw(kingdomId, req.body.lawKey, req.body.optionKey));
const resolveDemand = wrap((kingdomId, req) => Politics.resolveDemand(kingdomId, Number(req.params.id), req.body.action));
const startReform = wrap((kingdomId, req) => Politics.startReform(kingdomId, req.body.reformKey));
const investigate = wrap((kingdomId) => Politics.investigate(kingdomId));

module.exports = { getPolitics, enactLaw, resolveDemand, startReform, investigate };
