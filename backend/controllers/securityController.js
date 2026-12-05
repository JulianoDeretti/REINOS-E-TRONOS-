// controllers/securityController.js
const X = require('../game/securityEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
module.exports = {
  getSecurity: wrap((k) => X.getOverview(k)),
  hirePersonnel: wrap((k, req) => X.hirePersonnel(k, req.body.role)),
  assignDetective: wrap((k, req) => X.assignDetective(k, Number(req.params.id), Number(req.body.detectiveId))),
  launchOperation: wrap((k, req) => X.launchOperation(k, req.body.kind, req.body.targetId ? Number(req.body.targetId) : null)),
  interrogate: wrap((k, req) => X.interrogateSuspect(k, Number(req.params.id), Number(req.body.suspectId))),
  enrollRehab: wrap((k, req) => X.enrollRehab(k, Number(req.body.convictId), req.body.program)),
  setProtection: wrap((k, req) => X.setProtectionLevel(k, req.body.level)),
  recoverStolen: wrap((k, req) => X.recoverStolenGood(k, Number(req.body.itemId))),
  ignoreStolen: wrap((k, req) => X.ignoreStolenGood(k, Number(req.body.itemId))),
  requestExtradition: wrap((k, req) => X.requestExtradition(k, Number(req.body.wantedId))),
};
