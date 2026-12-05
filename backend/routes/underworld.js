// routes/underworld.js — Etapa 122
const express = require('express'); const router = express.Router(); const { requireAuth } = require('../middleware/auth'); const { getKingdomIdForUser } = require('../controllers/buildingsController'); const U = require('../game/underworld');
router.use(requireAuth);
const run = (f) => (req, res) => { try { return res.json(f(getKingdomIdForUser(req.userId), req)); } catch (e) { return res.status(e.status || 400).json({ error: e.message }); } };
router.get('/', run((kid) => U.view(kid)));
router.post('/act', run((kid, req) => U.act(kid, String((req.body || {}).action || ''), (req.body || {}).orgId)));
router.post('/op', run((kid, req) => { const b = req.body || {}; return b.step === 'start' ? U.opStart(kid, b.orgId) : U.opChoose(kid, b.orgId, String(b.choice || '')); }));
module.exports = router;
