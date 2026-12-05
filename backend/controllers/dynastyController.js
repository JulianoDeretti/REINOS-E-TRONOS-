// controllers/dynastyController.js
const X = require('../game/dynastyEngine');
const XT = require('../game/dynastyExtra');
const { getKingdomIdForUser } = require('./buildingsController');
const db = require('../database/db');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
module.exports = {
  getExtra: wrap((k) => XT.getOverview(k)),
  getWars: wrap((k) => XT.warView(k)),
  warAct: wrap((k, req) => XT.warAct(k, Number(req.params.id), (req.body || {}).kind, (req.body || {}).qty)),
  divorce: wrap((k, req) => XT.divorce(k, Number((req.body || {}).memberId))),
  getEstates: wrap((k) => XT.estateView(k)),
  resolveEstate: wrap((k, req) => XT.resolveEstate(k, Number(req.params.id), (req.body || {}).choice)),
  getCourts: wrap((k) => XT.aiFamilyView(k)),
  getDynasty: wrap((k) => X.getOverview(k)),
  getFamilies: wrap((k) => ({ families: X.getOverview(k).families })),
  getFamily: wrap((k, req) => { const o = X.getOverview(k); const f = o.families.find(x => x.id === Number(req.params.id)); if (!f) throw new Error('Família não encontrada.'); return { family: f, ...X.getGenealogy(k, f.id) }; }),
  getGenealogy: wrap((k, req) => X.getGenealogy(k, Number(req.params.familyId))),
  getMember: wrap((k, req) => X.getMemberDetail(k, Number(req.params.id))),
  getSuccession: wrap((k) => X.getSuccession(k)),
  getHistory: wrap((k) => ({ history: X.getOverview(k).history })),
  designateHeir: wrap((k, req) => X.designateHeir(k, Number(req.body.memberId))),
  educate: wrap((k, req) => X.educateMember(k, Number(req.body.memberId), req.body.area)),
  marry: wrap((k, req) => X.arrangeMarriage(k, Number(req.body.memberId), req.body.partnerType, Number(req.body.partnerId))),
  grantTitle: wrap((k, req) => X.grantTitle(k, Number(req.body.memberId), req.body.titleKey)),
  foundFamily: wrap((k, req) => X.foundFamily(k, req.body.kind)),
  adopt: wrap((k) => X.adoptChild(k)),
  setWill: wrap((k, req) => X.setWill(k, Number(req.body.memberId), Number(req.body.heirId))),
  banish: wrap((k, req) => X.banishMember(k, Number(req.body.memberId), req.body.action)),
  resolveDecision: wrap((k, req) => X.resolveDecision(k, Number(req.params.id), req.body.choice)),
};
