require('../database/dev');
// routes/testShortcuts.js — Etapa 110: /api/test-shortcuts (só existe quando KOT_TEST_SHORTCUTS=1; o pacote de teste liga)
const express = require('express'); const { requireAuth } = require('../middleware/auth'); const TS = require('../game/testShortcuts'); const router = express.Router(); router.use(requireAuth);
const kid = (req) => { try { return require('../controllers/buildingsController').getKingdomIdForUser(req.userId) || null; } catch (_e) { __kotDev(_e); return null; } }; // quem ainda não tem reino: nulo (a função original lança 404)
router.get('/', (req, res) => { if (!TS.enabled()) return res.status(404).json({ error: 'Não encontrado.' }); const k = kid(req); if (!k) return res.json({ enabled: true, shortcuts: [] }); return res.json({ enabled: true, shortcuts: TS.list(k) }); });
router.post('/:key', (req, res) => { try { if (!TS.enabled()) return res.status(404).json({ error: 'Não encontrado.' }); const k = kid(req); if (!k) return res.status(400).json({ error: 'Crie o seu reino primeiro.' }); return res.json(TS.run(k, req.params.key, req.body || {})); } catch (err) { return res.status(err.status || 400).json({ error: err.message }); } });
module.exports = router;
