// controllers/minigamesController.js — Etapa 42: /api/minigames/event/:id/{start,act} e /api/festivals
const Mini = require('../game/minigameEngine'); const Fest = require('../game/festivals'); const Core = require('../../frontend/js/minigamesCore.js');
const { getKingdomIdForUser } = require('./buildingsController');
const wrap = (fn) => (req, res) => { try { return res.json(fn(getKingdomIdForUser(req.userId), req)); } catch (err) { return res.status(400).json({ error: err.message }); } };
module.exports = { start: wrap((k, req) => Mini.start(k, Number(req.params.id))), act: wrap((k, req) => Mini.act(k, Number(req.params.id), req.body || {})), festivals: wrap((k) => Fest.overview(k)), list: wrap(() => ({ games: Core.list() })) };
