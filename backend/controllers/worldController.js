// controllers/worldController.js — Etapa 37
const { getKingdomIdForUser } = require('./buildingsController');
const wrap = (fn) => (req, res) => { try { return res.json(fn(getKingdomIdForUser(req.userId), req)); } catch (err) { return res.status(err.status || 400).json({ error: err.message }); } };
const A = () => require('../game/worldAttention'), C = () => require('../game/worldChains'), I = () => require('../game/worldAI'), Y = () => require('../game/worldCity'), T = () => require('../game/tacticalEngine');
module.exports = {
  attention: wrap((k) => A().attention(k)), search: wrap((k, req) => ({ results: A().search(k, req.query.q || '') })), animations: wrap((k) => A().animations(k)),
  chains: wrap((k) => C().chainsView(k)), market: wrap((k) => C().marketView(k)), marketCrisis: wrap((k, req) => C().respondMarketCrisis(k, Number(req.params.id), req.params.option)),
  pressure: wrap((k) => require('../game/pressureExtra').overview(k)), pressureRespond: wrap((k, req) => require('../game/pressureExtra').respond(k, Number(req.params.id), (req.body || {}).response)), pressureOp: wrap((k, req) => require('../game/pressureExtra').rivalOp(k, Number((req.body || {}).aiId), (req.body || {}).op)),
  ai: wrap((k) => { I().ensure(k); return I().view(k); }), aiAct: wrap((k, req) => I().act(k, Number(req.params.id), req.params.action)),
  landmarks: wrap((k) => Y().landmarksView(k)), buildLandmark: wrap((k, req) => Y().buildLandmark(k, req.body.key, req.body.settlementId)),
  capital: wrap((k) => Y().decisionsView(k)), decide: wrap((k, req) => Y().decide(k, req.params.key, req.body.option)),
  tacOverview: wrap((k) => T().overview(k)), tacMode: wrap((k, req) => T().setMode(k, req.body.mode)), tacOffense: wrap((k, req) => T().setOffense(k, req.body.mode)), tacClassic: wrap((k, req) => T().classic(k, Number(req.params.id))), tacCancel: wrap((k, req) => T().cancel(k, Number(req.params.id))), tacStart: wrap((k, req) => T().start(k, req.body.kind, req.body.formation)),
  tacGet: wrap((k, req) => T().view(k, Number(req.params.id))), tacFormation: wrap((k, req) => T().setFormation(k, Number(req.params.id), req.body.formation)),
  tacRound: wrap((k, req) => T().round(k, Number(req.params.id), req.body.orders, req.body.tactic)), tacAuto: wrap((k, req) => T().auto(k, Number(req.params.id))),
};
