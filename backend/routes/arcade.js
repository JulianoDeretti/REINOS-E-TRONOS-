// routes/arcade.js — Etapa 133 (Fase 3)
const express = require('express'); const router = express.Router(); const { requireAuth } = require('../middleware/auth'); const { getKingdomIdForUser } = require('../controllers/buildingsController'); const C = require('../game/arcade');
router.use(requireAuth); const run = (f) => (req, res) => { try { return res.json(f(getKingdomIdForUser(req.userId), req)); } catch (e) { return res.status(e.status || 400).json({ error: e.message }); } };
router.get('/', run((kid) => C.status(kid))); router.post('/start', run((kid, req) => C.start(kid, req.body || {}))); router.post('/finish', run((kid, req) => C.finish(kid, req.body || {})));
module.exports = router;
