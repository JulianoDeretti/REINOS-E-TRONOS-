// game/paths.js — Etapa 131: TRILHAS com custo de oportunidade e OBRA FINAL.
// Só UMA trilha fica ativa: ela dá um bônus enquanto ativa, mas cobra um preço (o custo de oportunidade). Cada trilha tem 3 etapas (requisito + ouro)
// e termina numa Obra Final PERMANENTE. Trocar de trilha custa ouro e tem espera; o progresso e as obras concluídas são mantidos.
const db = require('../database/db'); const B = require('./buildingsCatalog');
db.exec(`CREATE TABLE IF NOT EXISTS kingdom_paths (kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, active TEXT, since_day INTEGER NOT NULL DEFAULT 0, switch_day INTEGER NOT NULL DEFAULT -999);
CREATE TABLE IF NOT EXISTS path_progress (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, path TEXT NOT NULL, steps INTEGER NOT NULL DEFAULT 0, final_day INTEGER, PRIMARY KEY (kingdom_id, path))`);
const SWITCH_FEE = 1000, SWITCH_WAIT = 30;
const P = {
  comercio: { icon: '🪙', name: 'Rota do Ouro', bonus: { goldPct: 6 }, price: { stability: -2 }, why: 'O reino vira entreposto: o ouro rende mais, mas o povo se sente menos protegido.',
    steps: [{ t: 'Ter 5 prédios de Comércio', m: 'comercio', n: 5, gold: 600 }, { t: 'Ter 3 cidades ou vilas', m: 'cidades', n: 3, gold: 1000 }, { t: 'Entregar 3 encomendas de mercadores', m: 'entregas', n: 3, gold: 1500 }], final: { name: 'Grande Bazar', icon: '🏬', cost: 9000, effects: { goldPct: 8 }, desc: 'O maior mercado do mundo conhecido: +8% de ouro para sempre.' } },
  fe: { icon: '⛪', name: 'Caminho da Fé', bonus: { happiness: 4 }, price: { goldPct: -4 }, why: 'Rituais e templos unem o povo, mas as oferendas e obras sagradas pesam no tesouro.',
    steps: [{ t: 'Ter 5 prédios de Religião', m: 'religiao', n: 5, gold: 600 }, { t: 'Felicidade 70 ou mais', m: 'happiness', n: 70, gold: 1000 }, { t: 'Ter 10 prédios de Religião', m: 'religiao', n: 10, gold: 1500 }], final: { name: 'Catedral Eterna', icon: '⛪', cost: 9000, effects: { happiness: 5, stability: 3 }, desc: 'A fé do reino em pedra: +5 de felicidade e +3 de estabilidade para sempre.' } },
  saber: { icon: '📚', name: 'Senda do Saber', bonus: { stability: 3 }, price: { foodPct: -3 }, why: 'Estudiosos orientam o reino, mas há menos braços no campo.',
    steps: [{ t: 'Ter 5 prédios de Conhecimento', m: 'conhecimento', n: 5, gold: 600 }, { t: 'Ter 1.500 habitantes', m: 'pop', n: 1500, gold: 1000 }, { t: 'Ter 10 prédios de Conhecimento', m: 'conhecimento', n: 10, gold: 1500 }], final: { name: 'Biblioteca Infinita', icon: '📚', cost: 9000, effects: { stability: 4, goldPct: 3 }, desc: 'Todo o saber reunido: +4 de estabilidade e +3% de ouro para sempre.' } },
  guerra: { icon: '⚔️', name: 'Marcha da Guerra', bonus: { stability: 5 }, price: { happiness: -3 }, why: 'Disciplina e armas mantêm a ordem, mas o povo vive em tensão.',
    steps: [{ t: 'Ter 5 prédios Militares', m: 'militar', n: 5, gold: 600 }, { t: 'Ter 5 prédios de Polícia', m: 'policia', n: 5, gold: 1000 }, { t: 'Ter 10 prédios Militares', m: 'militar', n: 10, gold: 1500 }], final: { name: 'Cidadela Invicta', icon: '🏰', cost: 9000, effects: { stability: 6 }, desc: 'Muralhas que ninguém rompe: +6 de estabilidade para sempre.' } },
};
let CAT = null; const catOf = (k) => { if (!CAT) { CAT = {}; for (const d of Object.values(B.BUILDINGS)) CAT[d.key] = d.category; } return CAT[k]; };
const day = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
function metric(kid, m) {
  if (['comercio', 'religiao', 'conhecimento', 'militar', 'policia'].includes(m)) { let n = 0; for (const r of db.prepare('SELECT building_key, COUNT(*) c FROM buildings WHERE kingdom_id = ? AND level > 0 GROUP BY building_key').all(kid)) if (catOf(r.building_key) === m) n += r.c; return n; }
  if (m === 'cidades') return db.prepare('SELECT COUNT(*) c FROM settlements WHERE kingdom_id = ?').get(kid).c;
  if (m === 'entregas') { try { return db.prepare("SELECT COUNT(*) c FROM merchant_visits WHERE kingdom_id = ? AND status = 'entregue'").get(kid).c; } catch (_e) { __kotDev(_e); return 0; } }
  if (m === 'pop') return (db.prepare('SELECT total t FROM population WHERE kingdom_id = ?').get(kid) || { t: 0 }).t;
  if (m === 'happiness') return (db.prepare('SELECT happiness h FROM kingdoms WHERE id = ?').get(kid) || { h: 0 }).h;
  return 0;
}
const st = (kid) => db.prepare('SELECT * FROM kingdom_paths WHERE kingdom_id = ?').get(kid) || { active: null, since_day: 0, switch_day: -999 };
const prog = (kid, p) => db.prepare('SELECT * FROM path_progress WHERE kingdom_id = ? AND path = ?').get(kid, p) || { steps: 0, final_day: null };
const bust = (kid) => { try { require('./campaignEngine').clearModCache(kid); } catch (_e) { __kotDev(_e); } };
function effects(kid) { const m = { goldPct: 0, foodPct: 0, happiness: 0, stability: 0 }; try { const s = st(kid); if (s.active && P[s.active]) for (const part of [P[s.active].bonus, P[s.active].price]) for (const [a, v] of Object.entries(part)) m[a] += v; for (const r of db.prepare('SELECT path FROM path_progress WHERE kingdom_id = ? AND final_day IS NOT NULL').all(kid)) for (const [a, v] of Object.entries(P[r.path].final.effects)) m[a] += v; } catch (_e) { __kotDev(_e); } return m; }
const fmt = (o) => Object.entries(o).map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)}${{ goldPct: '% de ouro', foodPct: '% de comida', happiness: ' de felicidade', stability: ' de estabilidade' }[k]}`).join(', ');
function view(kid, message) {
  const s = st(kid); const d = day(kid); const gold = db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid).g; const wait = Math.max(0, s.switch_day + SWITCH_WAIT - d);
  return { message: message || null, active: s.active, switchFee: SWITCH_FEE, switchWait: SWITCH_WAIT, waitLeft: s.active ? wait : 0, gold,
    why: `Escolha UMA trilha por vez. Enquanto ativa, ela dá um bônus e cobra um preço (o custo de oportunidade). Cada trilha tem 3 etapas e termina numa Obra Final permanente. Trocar de trilha custa ${SWITCH_FEE} de ouro e exige ${SWITCH_WAIT} dias de espera; o progresso e as obras prontas não se perdem.`,
    paths: Object.entries(P).map(([k, p]) => { const pr = prog(kid, k); const on = s.active === k; return { key: k, icon: p.icon, name: p.name, why: p.why, bonus: fmt(p.bonus), price: fmt(p.price), active: on, steps: pr.steps, final: { ...p.final, effects: fmt(p.final.effects), built: pr.final_day !== null, ready: pr.steps >= 3 && pr.final_day === null },
      list: p.steps.map((x, i) => { const cur = Math.floor(metric(kid, x.m)); return { text: x.t, gold: x.gold, current: Math.min(cur, x.n), target: x.n, met: cur >= x.n, done: i < pr.steps, next: i === pr.steps }; }) }; }) };
}
function choose(kid, key) {
  const p = P[key]; if (!p) throw new Error('Trilha desconhecida.'); const s = st(kid); const d = day(kid); if (s.active === key) throw new Error('Esta trilha já está ativa.');
  if (s.active) { const w = s.switch_day + SWITCH_WAIT - d; if (w > 0) throw new Error(`Você trocou de trilha há pouco: espere mais ${w} dia(s).`); const g = db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid).g; if (g < SWITCH_FEE) throw new Error(`Trocar de trilha custa ${SWITCH_FEE} de ouro.`); db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(SWITCH_FEE, kid); }
  db.prepare('INSERT INTO kingdom_paths (kingdom_id, active, since_day, switch_day) VALUES (?,?,?,?) ON CONFLICT(kingdom_id) DO UPDATE SET active = excluded.active, since_day = excluded.since_day, switch_day = excluded.switch_day').run(kid, key, d, d); bust(kid);
  return view(kid, `${p.icon} Trilha escolhida: ${p.name}. Ganho: ${fmt(p.bonus)}. Preço: ${fmt(p.price)}.`);
}
function step(kid, key) {
  const p = P[key]; if (!p) throw new Error('Trilha desconhecida.'); if (st(kid).active !== key) throw new Error('Só dá para avançar a trilha ATIVA. Escolha-a primeiro.'); const pr = prog(kid, key); if (pr.steps >= 3) throw new Error('Todas as etapas já foram cumpridas: erga a Obra Final.');
  const x = p.steps[pr.steps]; if (metric(kid, x.m) < x.n) throw new Error(`Requisito ainda não cumprido: ${x.t}.`); const g = db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid).g; if (g < x.gold) throw new Error(`Ouro insuficiente: a etapa custa ${x.gold}.`);
  db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(x.gold, kid); db.prepare('INSERT INTO path_progress (kingdom_id, path, steps) VALUES (?,?,1) ON CONFLICT(kingdom_id, path) DO UPDATE SET steps = steps + 1').run(kid, key);
  return view(kid, `✔ Etapa ${pr.steps + 1}/3 da trilha ${p.name} concluída${pr.steps + 1 >= 3 ? '. Agora você pode erguer a Obra Final!' : '.'}`);
}
function finalWork(kid, key) {
  const p = P[key]; if (!p) throw new Error('Trilha desconhecida.'); if (st(kid).active !== key) throw new Error('Só dá para erguer a Obra Final da trilha ATIVA.'); const pr = prog(kid, key); if (pr.final_day !== null) throw new Error('Esta Obra Final já foi erguida.'); if (pr.steps < 3) throw new Error('Cumpra as 3 etapas antes da Obra Final.');
  const g = db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid).g; if (g < p.final.cost) throw new Error(`Ouro insuficiente: a obra custa ${p.final.cost}.`);
  db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(p.final.cost, kid); db.prepare('UPDATE path_progress SET final_day = ? WHERE kingdom_id = ? AND path = ?').run(day(kid), kid, key); bust(kid);
  return view(kid, `${p.final.icon} ${p.final.name} erguida! ${fmt(p.final.effects)} para sempre.`);
}
module.exports = { view, choose, step, finalWork, effects, P, SWITCH_FEE, SWITCH_WAIT };
