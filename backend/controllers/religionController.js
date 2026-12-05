// controllers/religionController.js
const X = require('../game/religionEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
const RX = require('../game/religionExtra');
module.exports = {
  getExtra: wrap((k) => RX.overview(k)),
  xConvert: wrap((k, req) => RX.convertUnit(k, (req.body || {}).kind, Number((req.body || {}).unitId), Number((req.body || {}).religionId))),
  xFigure: wrap((k, req) => RX.consecrate(k, (req.body || {}).profession, (req.body || {}).qty)),
  xHolyWar: wrap((k, req) => RX.declareHolyWar(k, Number((req.body || {}).aiId))),
  xHolyWarEnd: wrap((k) => RX.endHolyWar(k)),
  xBless: wrap((k, req) => RX.blessArmy(k, (req.body || {}).qty)),
  xFestival: wrap((k, req) => RX.festival(k, (req.body || {}).kind)),
  xPilgrimage: wrap((k, req) => RX.pilgrimage(k, (req.body || {}).qty)),
  xSect: wrap((k, req) => RX.supportSect(k, Number((req.body || {}).sectId))),
  getReligion: wrap((k) => X.getOverview(k)),
  getHistory: wrap((k) => ({ history: X.getOverview(k).history })),
  getTreasury: wrap((k) => ({ treasury: X.getOverview(k).treasury })),
  setState: wrap((k, req) => X.setStateReligion(k, req.body.religionId ? Number(req.body.religionId) : null)),
  create: wrap((k, req) => X.createReligion(k, req.body || {})),
  setDoctrine: wrap((k, req) => X.setDoctrine(k, Number(req.body.religionId), req.body.axis, req.body.option)),
  setPolicy: wrap((k, req) => X.setPolicy(k, req.body.tithePct, req.body.subsidy)),
  setStatus: wrap((k, req) => X.setStatus(k, Number(req.body.religionId), req.body.status)),
  foundOrder: wrap((k, req) => X.foundOrder(k, Number(req.body.religionId), req.body.orderKey)),
  growOrder: wrap((k, req) => X.growOrder(k, Number(req.params.id), req.body.qty)),
  dissolveOrder: wrap((k, req) => X.dissolveOrder(k, Number(req.params.id))),
  miracle: wrap((k, req) => X.attemptMiracle(k, Number(req.body.priestId), req.body.miracleKey)),
  searchRelic: wrap((k, req) => X.searchRelic(k, req.body.religionId ? Number(req.body.religionId) : null)),
  relicAction: wrap((k, req) => X.relicAction(k, Number(req.params.id), req.body.action)),
  commissionText: wrap((k, req) => X.commissionText(k, Number(req.body.religionId), req.body.kind)),
  convert: wrap((k, req) => X.convertAction(k, Number(req.body.religionId), req.body.qty)),
  revive: wrap((k, req) => X.reviveAncient(k, Number(req.body.religionId))),
  resolveDecision: wrap((k, req) => X.resolveDecision(k, Number(req.params.id), req.body.choice)),
  setTolerance: wrap((k, req) => X.setTolerance(k, req.body.level)),
};
