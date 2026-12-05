// routes/casino.js — Etapa 121
const express = require('express'); const router = express.Router(); const { requireAuth } = require('../middleware/auth'); const { getKingdomIdForUser } = require('../controllers/buildingsController'); const C = require('../game/casino');
router.use(requireAuth);
const run = (f) => (req, res) => { try { return res.json(f(getKingdomIdForUser(req.userId), req)); } catch (e) { return res.status(e.status || 400).json({ error: e.message }); } };
router.get('/', run((kid) => C.status(kid)));
router.get('/:id', run((kid, req) => C.get(kid, Number(req.params.id))));
router.post('/start/:game', run((kid, req) => C.start(kid, String(req.params.game), req.body || {})));
router.post('/:id/act', run((kid, req) => C.act(kid, Number(req.params.id), req.body || {})));
module.exports = router;
