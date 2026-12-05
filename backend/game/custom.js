// game/custom.js — Etapa 131: DIFICULDADE COM CONTROLES INDIVIDUAIS + ASPIRAÇÕES OPCIONAIS.
// Controles: 4 réguas que multiplicam a dificuldade escolhida (crises, renda, frequência de eventos, agressividade da IA).
// Aspirações: metas voluntárias (até 3). Não punem: quem as ignora joga igual; quem as cumpre ganha ouro uma única vez.
const db = require('../database/db');
db.exec(`CREATE TABLE IF NOT EXISTS kingdom_custom (kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE, crisis REAL NOT NULL DEFAULT 1, income REAL NOT NULL DEFAULT 1, events REAL NOT NULL DEFAULT 1, aggression REAL NOT NULL DEFAULT 1, aspirations TEXT NOT NULL DEFAULT '[]', done TEXT NOT NULL DEFAULT '[]')`);
const RANGE = { crisis: [0.3, 2], income: [0.8, 1.3], events: [0.3, 2], aggression: [0.3, 2] };
const CONTROLS = [
  { key: 'crisis', icon: '🌪️', label: 'Crises', low: 'raras', high: 'frequentes e fortes', help: 'Pragas, fomes e colapsos. Multiplica a força e a frequência das crises da campanha. 1× = o normal da dificuldade escolhida.' },
  { key: 'income', icon: '💰', label: 'Renda do reino', low: 'menor', high: 'maior', help: 'Multiplica o ouro que o reino rende por dia. Abaixo de 1× o jogo fica apertado; acima, folgado.' },
  { key: 'events', icon: '🎲', label: 'Eventos aleatórios', low: 'poucos', high: 'muitos', help: 'Quantas histórias e decisões surgem ao longo dos dias. Com poucos eventos o jogo fica previsível; com muitos, cheio de escolhas.' },
  { key: 'aggression', icon: '⚔️', label: 'Agressividade dos rivais', low: 'pacíficos', high: 'belicosos', help: 'A chance de os reinos de IA declararem guerra e atacarem você. 0,3× é quase paz; 2× é um mundo hostil.' },
];
const num = (d) => (kid) => d(kid);
const ASP = {
  grandeza: { icon: '👥', name: 'Grande povo', desc: 'Chegue a 3.000 habitantes.', target: 3000, reward: 1500, cur: (k) => (db.prepare('SELECT total t FROM population WHERE kingdom_id = ?').get(k) || { t: 0 }).t },
  tesouro: { icon: '🏦', name: 'Tesouro cheio', desc: 'Junte 30.000 de ouro.', target: 30000, reward: 2000, cur: (k) => (db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(k) || { g: 0 }).g },
  cidades: { icon: '🏘️', name: 'Rede de cidades', desc: 'Tenha 4 cidades ou vilas.', target: 4, reward: 1200, cur: (k) => db.prepare('SELECT COUNT(*) c FROM settlements WHERE kingdom_id = ?').get(k).c },
  construtor: { icon: '🏗️', name: 'Mestre construtor', desc: 'Tenha 60 construções prontas.', target: 60, reward: 1500, cur: (k) => db.prepare('SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND level > 0').get(k).c },
  povo_feliz: { icon: '😊', name: 'Povo feliz', desc: 'Alcance 80 de felicidade.', target: 80, reward: 1000, cur: (k) => (db.prepare('SELECT happiness h FROM kingdoms WHERE id = ?').get(k) || { h: 0 }).h },
  celeiro: { icon: '🌾', name: 'Celeiro farto', desc: 'Guarde 15.000 de comida.', target: 15000, reward: 1000, cur: (k) => (db.prepare('SELECT food f FROM resources WHERE kingdom_id = ?').get(k) || { f: 0 }).f },
};
const j = (s, d) => { try { return JSON.parse(s); } catch (_e) { return d; } };
const row = (kid) => { let r = db.prepare('SELECT * FROM kingdom_custom WHERE kingdom_id = ?').get(kid); if (!r) { db.prepare('INSERT INTO kingdom_custom (kingdom_id) VALUES (?)').run(kid); r = db.prepare('SELECT * FROM kingdom_custom WHERE kingdom_id = ?').get(kid); } return r; };
const mult = (kid, key) => { try { const r = db.prepare('SELECT ' + key + ' v FROM kingdom_custom WHERE kingdom_id = ?').get(kid); return r ? r.v : 1; } catch (_e) { __kotDev(_e); return 1; } };
function set(kid, b) {
  const r = row(kid); const out = {};
  for (const c of CONTROLS) { let v = b[c.key] === undefined ? r[c.key] : Number(b[c.key]); if (!Number.isFinite(v)) throw new Error('Valor inválido em ' + c.label + '.'); const [lo, hi] = RANGE[c.key]; out[c.key] = Math.round(Math.min(hi, Math.max(lo, v)) * 100) / 100; }
  let asp = b.aspirations === undefined ? j(r.aspirations, []) : b.aspirations; if (!Array.isArray(asp)) throw new Error('Aspirações inválidas.'); asp = [...new Set(asp.map(String))]; if (asp.some((k) => !ASP[k])) throw new Error('Aspiração desconhecida.'); if (asp.length > 3) throw new Error('Escolha no máximo 3 aspirações.');
  db.prepare('UPDATE kingdom_custom SET crisis=?, income=?, events=?, aggression=?, aspirations=? WHERE kingdom_id=?').run(out.crisis, out.income, out.events, out.aggression, JSON.stringify(asp), kid);
  try { require('./campaignEngine').clearModCache(kid); } catch (_e) { __kotDev(_e); }
  return view(kid, 'Configuração salva.');
}
// confere metas e paga a recompensa UMA vez; barato o bastante para rodar a cada atualização da tela
function check(kid) {
  const r = row(kid); const asp = j(r.aspirations, []); const done = j(r.done, []); const got = [];
  for (const k of asp) { if (done.includes(k) || !ASP[k]) continue; if (ASP[k].cur(kid) >= ASP[k].target) { done.push(k); got.push(k); db.prepare('UPDATE resources SET gold = gold + ? WHERE kingdom_id = ?').run(ASP[k].reward, kid); } }
  if (got.length) db.prepare('UPDATE kingdom_custom SET done = ? WHERE kingdom_id = ?').run(JSON.stringify(done), kid);
  return got;
}
function view(kid, message) {
  const r = row(kid); const asp = j(r.aspirations, []); const done = j(r.done, []);
  return { message: message || null, controls: CONTROLS.map((c) => ({ ...c, value: r[c.key], min: RANGE[c.key][0], max: RANGE[c.key][1] })),
    aspirations: Object.entries(ASP).map(([k, a]) => { const cur = Math.round(a.cur(kid)); return { key: k, icon: a.icon, name: a.name, desc: a.desc, reward: a.reward, target: a.target, current: cur, chosen: asp.includes(k), done: done.includes(k), pct: Math.min(100, Math.round((cur / a.target) * 100)) }; }),
    note: 'Os controles multiplicam a dificuldade escolhida. A pontuação final continua a da dificuldade; aspirações são opcionais e dão ouro uma única vez.' };
}
module.exports = { set, view, check, mult, ASP, CONTROLS, RANGE };
