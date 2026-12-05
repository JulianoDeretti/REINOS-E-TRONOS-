// routes/guide.js — Etapa 128: GET /api/guide → { facts, progress, personal, passos, min }. facts funciona sem reino (tutorial); o resto exige reino.
const express = require('express'); const router = express.Router(); const { requireAuth } = require('../middleware/auth'); const db = require('../database/db'); const G = require('../game/guide');
router.use(requireAuth);
router.get('/', (req, res) => {
  try { const k = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(req.userId); return res.json({ ...G.all(k ? k.id : null), hasKingdom: !!k }); }
  catch (e) { console.error('guide:', e && e.message); return res.status(500).json({ error: 'Não foi possível montar o guia agora.' }); }
});
module.exports = router;
