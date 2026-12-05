// game/edicts.js — Etapa 131: EDITOS PERMANENTES. Leis do reino com benefício contínuo E custo contínuo (ambos à vista), até 3 ativos.
// Os efeitos entram em campaignEngine.computeModifiers (ouro %, comida %, felicidade, estabilidade). Revogar é grátis, mas o taxa de edito não volta.
const db = require('../database/db');
db.exec(`CREATE TABLE IF NOT EXISTS kingdom_edicts (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, key TEXT NOT NULL, since_day INTEGER NOT NULL, PRIMARY KEY (kingdom_id, key))`);
const MAX = 3; const FEE = 1500;
const maxOf = (kid) => { try { const t = require('./prosperity').tier(kid); return MAX + (t >= 2 ? 1 : 0) + (t >= 3 ? 1 : 0); } catch (_e) { __kotDev(_e); return MAX; } };
const CAT = {
  imposto_justo: { icon: '⚖️', name: 'Imposto Justo', gain: { happiness: 4 }, cost: { goldPct: -6 }, vs: 'mercantilismo', desc: 'Cobra menos de quem tem menos: o povo agradece, o tesouro sente.' },
  mercantilismo: { icon: '🪙', name: 'Mercantilismo', gain: { goldPct: 8 }, cost: { happiness: -3 }, vs: 'imposto_justo', desc: 'Monopólios e taxas de comércio enchem o cofre, mas pesam no bolso do povo.' },
  guarda_permanente: { icon: '🛡️', name: 'Guarda Permanente', gain: { stability: 5 }, cost: { goldPct: -4 }, desc: 'Soldados em todas as praças: ordem garantida, folha de pagamento maior.' },
  celeiros_publicos: { icon: '🌾', name: 'Celeiros Públicos', gain: { foodPct: 6 }, cost: { goldPct: -3 }, desc: 'Reservas organizadas diminuem o desperdício, mas custam manutenção.' },
  servico_militar: { icon: '🪖', name: 'Serviço Militar', gain: { stability: 6 }, cost: { foodPct: -5 }, desc: 'Jovens na caserna: disciplina em alta, menos braços no campo.' },
  festas_do_reino: { icon: '🎉', name: 'Calendário de Festas', gain: { happiness: 5 }, cost: { goldPct: -5 }, desc: 'Feriados e banquetes públicos alegram o povo e esvaziam a tesouraria.' },
};
const LBL = { goldPct: '% de ouro', foodPct: '% de comida', happiness: ' de felicidade', stability: ' de estabilidade' };
const fmt = (o) => Object.entries(o).map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)}${LBL[k]}`).join(', ');
const active = (kid) => db.prepare('SELECT key FROM kingdom_edicts WHERE kingdom_id = ?').all(kid).map((r) => r.key);
const day = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
function effects(kid) { const m = { goldPct: 0, foodPct: 0, happiness: 0, stability: 0 }; try { for (const k of active(kid)) { const e = CAT[k]; if (!e) continue; for (const part of [e.gain, e.cost]) for (const [a, v] of Object.entries(part)) m[a] += v; } } catch (_e) { __kotDev(_e); } return m; }
function view(kid, message) { const on = active(kid); const gold = db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid).g; return { message: message || null, max: maxOf(kid), fee: FEE, active: on.length, edicts: Object.entries(CAT).map(([k, e]) => ({ key: k, icon: e.icon, name: e.name, desc: e.desc, gain: fmt(e.gain), cost: fmt(e.cost), on: on.includes(k), blockedBy: e.vs && on.includes(e.vs) ? CAT[e.vs].name : null })), canPay: gold >= FEE, why: `Cada edito é uma lei permanente: dá um benefício e cobra um custo TODO dia. Taxa única de ${FEE} de ouro para promulgar; revogar é grátis, mas a taxa não volta. Máximo de ${maxOf(kid)} ao mesmo tempo (a prosperidade do reino libera mais vagas).` }; }
function enact(kid, key) {
  const e = CAT[key]; if (!e) throw new Error('Edito desconhecido.'); const on = active(kid); if (on.includes(key)) throw new Error('Este edito já está em vigor.'); if (on.length >= maxOf(kid)) throw new Error(`Você já tem ${maxOf(kid)} editos ativos. Revogue um antes.`);
  if (e.vs && on.includes(e.vs)) throw new Error(`Incompatível com ${CAT[e.vs].name}, que está em vigor. Revogue-o primeiro.`);
  const g = db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid).g; if (g < FEE) throw new Error(`Ouro insuficiente: a taxa do edito é ${FEE}.`);
  db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(FEE, kid); db.prepare('INSERT INTO kingdom_edicts (kingdom_id, key, since_day) VALUES (?,?,?)').run(kid, key, day(kid)); try { require('./campaignEngine').clearModCache(kid); } catch (_e) { __kotDev(_e); }
  return view(kid, `${e.icon} ${e.name} promulgado: ${fmt(e.gain)} e, em troca, ${fmt(e.cost)} por dia.`);
}
function revoke(kid, key) { if (!active(kid).includes(key)) throw new Error('Este edito não está em vigor.'); db.prepare('DELETE FROM kingdom_edicts WHERE kingdom_id = ? AND key = ?').run(kid, key); try { require('./campaignEngine').clearModCache(kid); } catch (_e) { __kotDev(_e); } return view(kid, `${CAT[key].icon} ${CAT[key].name} revogado.`); }
module.exports = { view, enact, revoke, effects, CAT, MAX, FEE };
