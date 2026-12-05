// routes/secrets.js — Etapa 46
const express = require('express'); const router = express.Router(); const { requireAuth } = require('../middleware/auth'); const { getKingdomIdForUser } = require('../controllers/buildingsController'); const S = require('../game/secrets');
router.use(requireAuth);
router.get('/', (req, res) => { try { return res.json(S.list(getKingdomIdForUser(req.userId))); } catch (e) { return res.status(400).json({ error: e.message }); } });
router.post('/claim', (req, res) => { try { return res.json(S.claim(getKingdomIdForUser(req.userId), String(req.body && req.body.id || ''))); } catch (e) { return res.status(400).json({ error: e.message }); } });
module.exports = router;
