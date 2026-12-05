// game/pace.js — Etapa 45: DIRETOR DE RITMO. O ouro parado no teto é o sintoma do "meio vazio" da campanha: sem destino, ele só acumula.
// Quando o reino fica rico por vários dias, o diretor oferece uma OPORTUNIDADE (evento de decisão) que transforma ouro em benefício duradouro.
// Faixa de riqueza (1–4) define custo e ganho. Há intervalo mínimo entre ofertas e rodízio das 14 histórias, para não cansar nem repetir.
const db = require('../database/db'); const Perks = require('./buildingPerks');
const RICH = 2500, VERY_RICH = 12000;
function state(kid) { let s = db.prepare('SELECT * FROM pace_state WHERE kingdom_id = ?').get(kid); if (!s) { db.prepare('INSERT INTO pace_state (kingdom_id, rich_days, last_spawn_day, recent) VALUES (?, 0, -99, ?)').run(kid, '[]'); s = db.prepare('SELECT * FROM pace_state WHERE kingdom_id = ?').get(kid); } return s; }
function tick(kid, day, notes, rng = Math.random) {
  const res = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid); if (!res) return null; const s = state(kid); const gold = res.gold;
  let rich = gold >= RICH ? s.rich_days + 1 : Math.max(0, s.rich_days - 2); const veryRich = gold >= VERY_RICH;
  const need = veryRich ? 4 : 8, cool = veryRich ? 8 : 14; let spawned = null;
  const open = db.prepare("SELECT COUNT(*) c FROM kingdom_events WHERE kingdom_id = ? AND status = 'pending' AND event_key LIKE 'op|%'").get(kid).c;
  if (rich >= need && day - s.last_spawn_day >= cool && open === 0) {
    const recent = JSON.parse(s.recent || '[]'); const pool = Perks.OPS.map((o) => o[0]).filter((id) => !recent.includes(id)); const id = pool[Math.floor(rng() * pool.length)]; const w = Perks.wealthTier(gold); const ev = Perks.opportunityEvent(id, w);
    db.prepare("INSERT INTO kingdom_events (kingdom_id, event_key, day, status, deadline_day) VALUES (?, ?, ?, 'pending', ?)").run(kid, ev.key, day, day + ev.deadlineDays);
    recent.push(id); while (recent.length > 6) recent.shift(); db.prepare('UPDATE pace_state SET rich_days = 0, last_spawn_day = ?, recent = ? WHERE kingdom_id = ?').run(day, JSON.stringify(recent), kid); spawned = ev.key;
    if (notes) notes.push({ icon: ev.icon, category: 'info', message: `💡 Oportunidade: ${ev.title}. O cofre está cheio: veja a aba Eventos.` });
  } else db.prepare('UPDATE pace_state SET rich_days = ? WHERE kingdom_id = ?').run(rich, kid);
  return spawned;
}
module.exports = { tick, RICH, VERY_RICH };
