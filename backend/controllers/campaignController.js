// controllers/campaignController.js — Etapa 34
const Campaign = require('../game/campaignEngine');
const { getKingdomIdForUser } = require('./buildingsController');

const wrap = (fn) => (req, res) => { try { return res.json(fn(getKingdomIdForUser(req.userId), req)); } catch (err) { return res.status(err.status || 400).json({ error: err.message }); } };
module.exports = {
  getCampaign: wrap((k) => Campaign.getView(k)),
  setDifficulty: wrap((k, req) => Campaign.setDifficulty(k, (req.body || {}).difficulty)),
  enableIronman: wrap((k, req) => Campaign.enableIronman(k, (req.body || {}).confirm === true)),
  crisisDecision: wrap((k, req) => Campaign.crisisDecision(k, Number(req.params.id), (req.body || {}).option)),
  buildProject: wrap((k, req) => Campaign.buildProject(k, req.params.key)),
  continueFree: wrap((k) => Campaign.continueFree(k)),
};
