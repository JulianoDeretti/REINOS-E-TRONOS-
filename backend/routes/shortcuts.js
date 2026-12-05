// routes/shortcuts.js — Etapa 137: atalhos que o jogador personaliza (guardados por reino, valem em qualquer aparelho)
const express = require('express');
const db = require('../database/db');
const { requireAuth } = require('../middleware/auth');
const { getKingdomIdForUser } = require('../controllers/buildingsController');
const router = express.Router();
router.use(requireAuth);
db.exec('CREATE TABLE IF NOT EXISTS player_shortcuts (kingdom_id INTEGER PRIMARY KEY, items_json TEXT NOT NULL DEFAULT \'[]\', updated_at TEXT DEFAULT (datetime(\'now\')))');
const MAX = 12;
router.get('/', (req, res) => {
  const kid = getKingdomIdForUser(req.userId);
  const row = db.prepare('SELECT items_json FROM player_shortcuts WHERE kingdom_id = ?').get(kid);
  let items = null; try { items = row ? JSON.parse(row.items_json) : null; } catch (_e) { items = null; }
  return res.json({ items, max: MAX });
});
router.put('/', (req, res) => {
  const kid = getKingdomIdForUser(req.userId);
  const raw = Array.isArray(req.body && req.body.items) ? req.body.items : null;
  if (!raw) return res.status(400).json({ error: 'Envie a lista de atalhos.' });
  const seen = new Set(), items = [];
  for (const it of raw) {
    const t = it && it.type, k = it && String(it.key || '').slice(0, 40);
    if (!['panel', 'action'].includes(t) || !/^[a-z0-9_-]+$/i.test(k || '')) continue;
    const id = t + ':' + k; if (seen.has(id)) continue; seen.add(id); items.push({ type: t, key: k });
    if (items.length >= MAX) break;
  }
  db.prepare("INSERT INTO player_shortcuts (kingdom_id, items_json, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(kingdom_id) DO UPDATE SET items_json = excluded.items_json, updated_at = excluded.updated_at").run(kid, JSON.stringify(items));
  return res.json({ items, max: MAX });
});
module.exports = router;
