// controllers/govController.js — Etapa 35
const Gov = require('../game/govEngine');
const { getKingdomIdForUser } = require('./buildingsController');

const wrap = (fn) => (req, res) => { try { return res.json(fn(getKingdomIdForUser(req.userId), req)); } catch (err) { return res.status(err.status || 400).json({ error: err.message }); } };
const B = () => require('../game/govBudget');
const P = () => require('../game/govPolitics');
const F = () => require('../game/govFactions');
module.exports = {
  factionAct: wrap((k, req) => F().act(k, req.params.key, req.params.action)),
  negotiateParty: wrap((k, req) => P().negotiate(k, Number(req.params.id), req.body.offer, req.body.ministry)),
  campaignAction: wrap((k, req) => P().campaignAction(k, req.params.action, Number(req.body.partyId))),
  promise: wrap((k, req) => P().promise(k, req.body.type)),
  proposeConst: wrap((k, req) => P().proposeConst(k, req.body.article, req.body.option)),
  proposeReferendum: wrap((k, req) => P().proposeReferendum(k, req.body.topic)),
  pollProposal: wrap((k, req) => P().poll(k, Number(req.params.id))),
  voteProposal: wrap((k, req) => P().vote(k, Number(req.params.id))),
  appoint: wrap((k, req) => B().appoint(k, req.body.ministry, { characterId: Number(req.body.characterId), partyId: Number(req.body.partyId) })),
  dismiss: wrap((k, req) => B().dismiss(k, req.body.ministry)),
  setBudget: wrap((k, req) => B().setBudget(k, Number(req.body.rate) / 100, req.body.alloc)),
  emergency: wrap((k, req) => B().emergency(k, req.body.ministry, req.body.amount)),
  issueDebt: wrap((k, req) => B().issueDebt(k, req.body.amount)),
  repayDebt: wrap((k, req) => B().repayDebt(k, req.body.amount)),
  audit: wrap((k) => B().audit(k)),
  getGovernment: wrap((k) => Gov.getView(k)),
  getCatalog: (req, res) => res.json({ governments: Gov.catalogView() }),
  doDecree: wrap((k, req) => Gov.doDecree(k, req.params.key, (req.body || {}).option)),
  resolveCrisis: wrap((k, req) => Gov.resolveCrisis(k, Number(req.params.id), (req.body || {}).option)),
  changeRegime: wrap((k, req) => Gov.changeRegime(k, (req.body || {}).path, (req.body || {}).target)),
};
