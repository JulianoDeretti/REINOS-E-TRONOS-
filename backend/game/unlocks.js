// game/unlocks.js — Etapa 138: quando um objetivo é CONCLUÍDO, o jogador recebe uma notificação dizendo o quê e onde resgatar.
// Antes o objetivo ficava concluído em silêncio (nenhum número, nenhum aviso). Cada objetivo é anunciado uma única vez.
const db = require('../database/db');
db.exec('CREATE TABLE IF NOT EXISTS objective_announced (kingdom_id INTEGER NOT NULL, objective_key TEXT NOT NULL, PRIMARY KEY (kingdom_id, objective_key))');

function announce(kingdomId) {
  try { require('./mysteries').announce(kingdomId); } catch (_e) { /* mistérios são extra */ }
  let list; try { list = require('./gameEngine').listObjectives(kingdomId); } catch (_e) { return []; }
  const done = list.filter((o) => o.completed && !o.claimed); if (!done.length) return [];
  const seen = new Set(db.prepare('SELECT objective_key k FROM objective_announced WHERE kingdom_id = ?').all(kingdomId).map((r) => r.k));
  const fresh = done.filter((o) => !seen.has(o.key)); if (!fresh.length) return [];
  const ins = db.prepare('INSERT OR IGNORE INTO objective_announced (kingdom_id, objective_key) VALUES (?, ?)');
  const day = (db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kingdomId) || {}).d || 1;
  const add = db.prepare('INSERT INTO notifications (kingdom_id, day, icon, category, message) VALUES (?, ?, ?, ?, ?)');
  db.transaction(() => {
    if (fresh.length <= 3) for (const o of fresh) add.run(kingdomId, day, '🏆', 'success', `OBJETIVO CONCLUÍDO: ${o.title}. Recompensa esperando em Objetivos — clique para resgatar.`);
    else add.run(kingdomId, day, '🏆', 'success', `${fresh.length} OBJETIVOS CONCLUÍDOS (${fresh.slice(0, 3).map((o) => o.title).join(', ')}…). As recompensas esperam em Objetivos — clique para resgatar.`);
    for (const o of fresh) ins.run(kingdomId, o.key);
  })();
  return fresh.map((o) => ({ key: o.key, title: o.title }));
}
module.exports = { announce };
