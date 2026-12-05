// controllers/diplomacyTalkController.js — Etapa 135: conversa diplomática (ver game/diplomacyTalk.js)
const T = require('../game/diplomacyTalk');
const { getKingdomIdForUser } = require('./buildingsController');
function wrap(fn) { return (req, res) => { try { return res.json(fn(getKingdomIdForUser(req.userId), req)); } catch (err) { return res.status(err.status || 400).json({ error: err.message }); } }; }
module.exports = {
  overview: wrap((k, req) => T.overviewFor(k, Number(req.params.aiId))),
  start: wrap((k, req) => T.start(k, Number(req.body.aiKingdomId))),
  say: wrap((k, req) => T.say(k, Number(req.params.id), req.body.text)),
  deal: wrap((k, req) => T.decide(k, Number(req.params.id), !!req.body.accept)),
  end: wrap((k, req) => T.end(k, Number(req.params.id))),
};
