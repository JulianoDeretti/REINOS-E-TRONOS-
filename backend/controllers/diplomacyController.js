// controllers/diplomacyController.js
const X = require('../game/diplomacyEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
module.exports = {
  getOrgs: wrap((k) => ({ orgs: require('../game/diplomacyExtra').orgsView(k) })),
  getDiplomacy: wrap((k) => require('../game/govWorld').decorateOverview(k, X.getOverview(k))),
  hireDiplomat: wrap((k, req) => X.hireDiplomat(k, req.body.specialty)),
  buildEmbassy: wrap((k, req) => X.buildEmbassy(k, Number(req.body.aiKingdomId), req.body.diplomatId || null)),
  sendGift: wrap((k, req) => X.sendGift(k, Number(req.body.aiKingdomId), req.body.kind, req.body.amount)),
  signTreaty: wrap((k, req) => X.signTreaty(k, Number(req.body.aiKingdomId), req.body.type)),
  breakTreaty: wrap((k, req) => X.breakTreaty(k, Number(req.params.id))),
  declareWar: wrap((k, req) => X.declareWar(k, Number(req.body.aiKingdomId))),
  negotiate: wrap((k, req) => X.negotiate(k, Number(req.body.aiKingdomId), req.body.kind)),
  resolveDemand: wrap((k, req) => X.resolveDemand(k, Number(req.params.id), req.body.action)),
  joinCouncil: wrap((k) => X.joinCouncil(k)),
  imposeSanction: wrap((k, req) => X.imposeSanction(k, Number(req.body.aiKingdomId), req.body.type)),
  liftSanction: wrap((k, req) => X.liftSanction(k, Number(req.params.id))),
  requestMarriage: wrap((k, req) => X.requestMarriage(k, Number(req.body.aiKingdomId))),
  requestAid: wrap((k, req) => X.requestAid(k, Number(req.body.aiKingdomId), req.body.aidType, req.body.tier)),
  sendAid: wrap((k, req) => X.sendAid(k, Number(req.body.aiKingdomId), req.body.aidType, req.body.tier)),
  diplomaticSpy: wrap((k, req) => X.diplomaticSpy(k, Number(req.body.aiKingdomId), req.body.missionKey)),
  resolveBorderDispute: wrap((k, req) => X.resolveBorderDispute(k, Number(req.params.id), req.body.action)),
  joinOrganization: wrap((k, req) => X.joinOrganization(k, req.body.orgKey)),
  leaveOrganization: wrap((k, req) => X.leaveOrganization(k, req.body.orgKey)),
  proposeResolution: wrap((k, req) => X.proposeResolution(k, req.body.orgKey, req.body.templateKey, req.body.targetAiId ? Number(req.body.targetAiId) : null)),
  voteResolution: wrap((k, req) => X.voteResolution(k, Number(req.params.id), req.body.choice)),
  respondToRefugees: wrap((k, req) => X.respondToRefugees(k, Number(req.params.id), req.body.action)),
  signCityPact: wrap((k, req) => X.signCityPact(k, Number(req.body.settlementId), Number(req.body.aiKingdomId))),
  breakCityPact: wrap((k, req) => X.breakCityPact(k, Number(req.body.settlementId))),
};
