// controllers/warController.js
const X = require('../game/militaryEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
module.exports = {
  getWar: wrap((k) => X.getOverview(k)),
  hireMercenary: wrap((k, req) => X.hireMercenary(k, req.body.unitKey, req.body.quantity)),
  lostTerritories: wrap((k) => X.listLostTerritories(k)),
  ransomTerritory: wrap((k, req) => X.ransomTerritory(k, req.body.territoryId)),
  setMobilization: wrap((k, req) => X.setMobilization(k, req.body.level)),
  appointGeneral: wrap((k, req) => X.appointGeneral(k, req.body.specialty)),
  createArmy: wrap((k, req) => X.createArmy(k, req.body.name, req.body.generalId || null, req.body.composition || {}, req.body.mageId || null)),
  disbandArmy: wrap((k, req) => X.disbandArmy(k, Number(req.params.id))),
  attack: wrap((k, req) => X.attackTerritory(k, Number(req.body.armyId), Number(req.body.territoryId), req.body.stance || null, { command: req.body.command })),
  assaultSiege: wrap((k, req) => X.assaultSiege(k, Number(req.params.id), req.body.stance || null, { command: req.body.command })),
  abandonSiege: wrap((k, req) => X.abandonSiege(k, Number(req.params.id))),
  ransomPrisoners: wrap((k, req) => X.ransomPrisoners(k, req.body.amount)),
  laborPrisoners: wrap((k, req) => X.assignPrisonersLabor(k, req.body.amount)),
  releasePrisoners: wrap((k, req) => X.releasePrisoners(k, req.body.amount)),
  spy: wrap((k, req) => X.militarySpy(k, Number(req.body.aiKingdomId), req.body.missionKey)),
};
