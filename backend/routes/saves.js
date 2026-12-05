// routes/saves.js — Etapa 143: onde o progresso está salvo e cópia manual
const express = require('express'); const router = express.Router(); const { requireAuth } = require('../middleware/auth'); const { limiter } = require('../middleware/security'); const S = require('../game/saves');
router.use(requireAuth);
router.get('/', (req, res) => res.json(S.status()));
router.post('/now', limiter({ name: 'save_agora', windowMs: 600000, max: 5, key: (r) => String(r.userId), message: 'Muitas cópias seguidas. Aguarde alguns minutos.' }), async (req, res) => { try { const r = await S.copiar('pedida pelo jogador'); return res.json({ ok: !!r, ...S.status() }); } catch (e) { return res.status(500).json({ error: 'Não foi possível copiar agora: ' + e.message }); } });
module.exports = router;
