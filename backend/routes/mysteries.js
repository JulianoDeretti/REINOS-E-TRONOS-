// routes/mysteries.js — Etapa 140: Caderno do Detetive
const express = require('express'); const router = express.Router(); const { requireAuth } = require('../middleware/auth'); const { getKingdomIdForUser } = require('../controllers/buildingsController'); const M = require('../game/mysteries');
router.use(requireAuth);
const h = (fn) => (req, res) => { try { return res.json(fn(getKingdomIdForUser(req.userId), req.body || {})); } catch (e) { return res.status(400).json({ error: e.message }); } };
router.get('/', h((kid) => M.view(kid)));
router.post('/clue', h((kid, b) => M.addClue(kid, String(b.clue || ''))));
router.post('/landing', h((kid, b) => M.addLanding(kid, b.ids)));
router.post('/accuse', h((kid, b) => M.accuse(kid, String(b.caseId || ''), String(b.culprit || ''), String(b.motive || ''))));
// Fase 2: casos OCULTOS (descoberta). /find = clicar no dossiê escondido numa tela; /drop = evento do jogo entrega um caso.
router.post('/find', h((kid, b) => M.discover(kid, String(b.caseId || b.mid || ''))));
router.post('/drop', h((kid, b) => M.drop(kid, String(b.fonte || ''))));
module.exports = router;
