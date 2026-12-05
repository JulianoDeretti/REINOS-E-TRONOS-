// controllers/explorationController.js
const db = require('../database/db');
const X = require('../game/explorationEngine');
const M = require('../game/mineEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
const slice = (key) => wrap((k) => ({ [key]: X.getOverview(k)[key] }));

module.exports = {
  getExploration: wrap((k) => { M.ensureStarterMine(k); return X.getOverview(k); }),
  listMines: wrap((k) => M.listMines(k)),
  openMine: wrap((k, req) => M.openMine(k, req.body && req.body.siteId)),
  getMineRun: wrap((k, req) => M.getRun(k, Number(req.params.id))),
  digMine: wrap((k, req) => M.dig(k, Number(req.params.id), req.body && req.body.x, req.body && req.body.y, req.body && req.body.mode)),
  leaveMine: wrap((k, req) => M.leave(k, Number(req.params.id))),
  getRegion: wrap((k, req) => X.territoryExploration(k, Number(req.params.id))),
  getExpedition: wrap((k, req) => { const e = X.getOverview(k).expeditions.find(x => x.id === Number(req.params.id)); if (!e) { const err = new Error('Expedição não encontrada.'); err.status = 404; throw err; } return e; }),
  getEvents: wrap((k, req) => { const own = db.prepare('SELECT id FROM expeditions WHERE id = ? AND kingdom_id = ?').get(Number(req.params.id), k); if (!own) { const err = new Error('Expedição não encontrada.'); err.status = 404; throw err; } return { log: db.prepare('SELECT day, icon, text FROM expedition_log WHERE expedition_id = ? ORDER BY id').all(own.id) }; }),
  listDiscoveries: slice('sites'), listMaps: slice('maps'), listCreatures: slice('bestiary'), listArtifacts: slice('artifacts'), listMissions: slice('missions'),
  listExpeditions: slice('expeditions'), listHistory: slice('history'),
  launch: wrap((k, req) => X.launchExpedition(k, req.body || {})),
  decide: wrap((k, req) => X.decideExpedition(k, Number(req.params.id), req.body.option)),
  recall: wrap((k, req) => X.recallExpedition(k, Number(req.params.id))),
  hireExplorer: wrap((k, req) => X.hireExplorer(k, req.body.specialty)),
  createMap: wrap((k, req) => X.createMap(k, req.body || {})),
  updateMap: wrap((k, req) => X.updateMap(k, Number(req.params.id), req.body && req.body.cartographerId)),
  artifact: wrap((k, req) => X.decideArtifact(k, Number(req.params.id), req.body.action)),
  project: wrap((k, req) => X.startProject(k, req.body.key)),
};
