require('../database/dev');
// game/adminFlags.js — Etapa 97: "MODOS DEUS" do administrador (por reino). São aplicados DEPOIS de cada dia simulado (advanceDay) e, no caso das ameaças às cidades, consultados pelo motor.
const db = require('../database/db'); const RES = ['gold', 'food', 'wood', 'stone', 'iron', 'crystals', 'coal', 'copper', 'silver', 'marble', 'mana'];
const FLAGS = { infinite_resources: 'Recursos infinitos (todos os 11 sempre em 1 bilhão)', instant_build: 'Obras instantâneas (tudo termina no dia seguinte)', max_stats: 'Felicidade e estabilidade sempre em 100', no_random_events: 'Sem eventos aleatórios novos (descarta os que surgirem)', no_city_threats: 'Sem ataques às cidades' };
function flag(kid, name) { try { const r = db.prepare('SELECT value FROM admin_flags WHERE kingdom_id = ? AND flag = ?').get(kid, name); return !!(r && r.value); } catch (_e) { __kotDev(_e); return false; } }
function flagsOf(kid) { const on = new Set(db.prepare('SELECT flag FROM admin_flags WHERE kingdom_id = ? AND value = 1').all(kid).map((r) => r.flag)); return Object.entries(FLAGS).map(([key, label]) => ({ key, label, on: on.has(key) })); }
function afterDay(kid) {
  const rows = db.prepare('SELECT flag FROM admin_flags WHERE kingdom_id = ? AND value = 1').all(kid); if (!rows.length) return; const on = new Set(rows.map((r) => r.flag)); const day = db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
  if (on.has('infinite_resources')) db.prepare(`UPDATE resources SET ${RES.map((r) => `${r} = MAX(${r}, 1000000000)`).join(', ')} WHERE kingdom_id = ?`).run(kid);
  if (on.has('instant_build')) db.prepare("UPDATE buildings SET status = 'active', days_remaining = 0, level = MAX(level, target_level) WHERE kingdom_id = ? AND status IN ('building', 'queued')").run(kid);
  if (on.has('max_stats')) db.prepare('UPDATE kingdoms SET happiness = 100, stability = 100 WHERE id = ?').run(kid);
  if (on.has('no_random_events')) db.prepare("UPDATE kingdom_events SET status = 'resolved', chosen_option = 'admin', outcome_text = 'Descartado pelo modo \"sem eventos aleatórios\".', resolved_at = datetime('now') WHERE kingdom_id = ? AND status = 'pending' AND day >= ?").run(kid, day - 1);
}
module.exports = { FLAGS, flag, flagsOf, afterDay };
