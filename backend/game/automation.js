require('../database/dev');
// game/automation.js — Etapa 47: AUTOMAÇÃO OPCIONAL por sistema ("deixe a Tesoureira cuidar dos impostos", "deixe o Capelão cuidar das festas").
// Quem gosta de economia ou de festas pode delegar; quem gosta de decidir tudo desliga. Cada conselheiro age sozinho, com regras simples e AVISA o que fez.
const db = require('../database/db');
const DEFS = {
  tesoureira: { name: 'Lady Odete, a Tesoureira', icon: '💰', what: 'Ajusta os impostos para manter o povo contente sem esvaziar o cofre (a cada 10 dias, de 1 em 1 ponto, entre 5% e 25%).' },
  capelao: { name: 'Frei Anselmo, o Capelão', icon: '🎪', what: 'Celebra as festas por você: banquete se o cofre aguentar, celebração simples se não. A tradição cresce sem você precisar clicar.' },
};
const get = (kid) => { const rows = db.prepare('SELECT key, on_flag FROM automation WHERE kingdom_id = ?').all(kid); const m = {}; rows.forEach((r) => { m[r.key] = !!r.on_flag; }); return m; };
function list(kid) { const on = get(kid); return Object.entries(DEFS).map(([key, d]) => ({ key, ...d, on: !!on[key] })); }
function set(kid, key, on) { if (!DEFS[key]) throw new Error('Automação desconhecida.'); db.prepare('INSERT INTO automation (kingdom_id, key, on_flag) VALUES (?, ?, ?) ON CONFLICT(kingdom_id, key) DO UPDATE SET on_flag = excluded.on_flag').run(kid, key, on ? 1 : 0); return list(kid); }
function tick(kid, day, notes) {
  const on = get(kid); if (!on.tesoureira && !on.capelao) return;
  const k = db.prepare('SELECT happiness, stability, tax_rate FROM kingdoms WHERE id = ?').get(kid); if (!k) return;
  if (on.tesoureira && day % 10 === 0) { let nt = k.tax_rate; if (k.happiness < 45 && nt > 5) nt -= 1; else if (k.happiness > 72 && k.stability > 55 && nt < 25) nt += 1; if (nt !== k.tax_rate) { db.prepare('UPDATE kingdoms SET tax_rate = ? WHERE id = ?').run(nt, kid); if (notes) notes.push({ icon: '💰', category: 'info', message: `A Tesoureira ajustou os impostos de ${k.tax_rate}% para ${nt}% (${nt > k.tax_rate ? 'o povo está contente' : 'o povo anda descontente'}).` }); } }
  if (on.capelao) { const E = require('./gameEngine'); const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; for (const ev of db.prepare("SELECT id, event_key FROM kingdom_events WHERE kingdom_id = ? AND status = 'pending' AND event_key LIKE 'fest_%'").all(kid)) { const opt = gold >= 600 ? 'banquete' : 'modesto'; try { E.resolveEvent(kid, ev.id, opt); if (notes) notes.push({ icon: '🎪', category: 'success', message: `O Capelão celebrou a festa por você (${opt === 'banquete' ? 'banquete para todos' : 'celebração simples'}).` }); } catch (_e) { __kotDev(_e); /* sem ouro ou já resolvida: tenta de novo outro dia */ } } }
}
module.exports = { DEFS, list, set, tick };
