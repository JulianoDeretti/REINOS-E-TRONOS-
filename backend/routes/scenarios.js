// routes/scenarios.js — Etapa 49
const express = require('express'); const router = express.Router(); const { requireAuth } = require('../middleware/auth'); const { getKingdomIdForUser } = require('../controllers/buildingsController'); const S = require('../game/scenarios');
router.use(requireAuth);
router.get('/', (req, res) => { try { return res.json(S.view(getKingdomIdForUser(req.userId))); } catch (e) { return res.status(400).json({ error: e.message }); } });
router.post('/start', (req, res) => { try { return res.json(S.start(getKingdomIdForUser(req.userId), String((req.body && req.body.key) || ''))); } catch (e) { return res.status(400).json({ error: e.message }); } });
module.exports = router;
