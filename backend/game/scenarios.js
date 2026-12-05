require('../database/dev');
// game/scenarios.js — Etapa 49: CENÁRIOS COM HISTÓRIA e DESAFIOS CURTOS. Um começo com meta clara desde o minuto 1.
// A meta tem prazo (em dias). Cumprir paga um prêmio; não cumprir NÃO é derrota: o reino continua (o objetivo é dar propósito, não punir).
const db = require('../database/db');
const RES = { gold: ['ouro', '💰'], food: ['de comida', '🌾'], wood: ['de madeira', '🌳'], stone: ['de pedra', '🧱'], iron: ['de ferro', '⛏️'], crystals: ['de cristais', '💎'], mana: ['de mana', '🔮'] };
const label = (r) => Object.entries(r).filter(([k, v]) => RES[k] && v).map(([k, v]) => `+${v} ${RES[k][0]} ${RES[k][1]}`).join(' ');
const SCENARIOS = {
  ruinas: { kind: 'cenario', name: 'Reino em Ruínas', icon: '🏚️', story: 'A guerra acabou, mas deixou celeiros vazios, cofres rasos e um povo cansado. Reerga o reino antes que o segundo inverno chegue.', setup: { resources: { gold: 700, food: 500, wood: 300, stone: 300, iron: 50 }, happiness: 38, stability: 42, taxRate: 8 }, goal: { metric: 'pop', target: 2500, text: 'Chegar a 2.500 habitantes', byDay: 300 }, reward: { gold: 4000, food: 2000 } },
  regencia: { kind: 'cenario', name: 'A Herdeira e o Regente', icon: '👑', story: 'A rainha tem 12 anos e o regente já se sente dono do trono. Mantenha o reino firme até ela poder governar sozinha.', setup: { resources: { gold: 1800, food: 2200, wood: 800, stone: 600, iron: 150 }, stability: 45, happiness: 55, rulerAge: 12, popularity: 40 }, goal: { metric: 'stability', target: 75, text: 'Levar a estabilidade a 75%', byDay: 250 }, reward: { gold: 3000, crystals: 80 } },
  ilha: { kind: 'cenario', name: 'A Ilha dos Primeiros Magos', icon: '🏝️', story: 'Isolada do mundo, a ilha acaba de descobrir que a magia brota da terra. O que fazer com um poder que ninguém entende?', setup: { resources: { gold: 1500, food: 2500, wood: 600, stone: 400, mana: 200, crystals: 120 } }, goal: { metric: 'mana', target: 1500, text: 'Acumular 1.500 de mana', byDay: 300 }, reward: { mana: 600, crystals: 150 } },
  cobicado: { kind: 'cenario', name: 'O Reino Cobiçado', icon: '💎', story: 'Seu reino é rico, e todos os vizinhos sabem. Crises mais duras vêm aí: prove que riqueza também é preparo.', setup: { resources: { gold: 15000, food: 5000, wood: 3000, stone: 2500, iron: 800 }, difficulty: 'dificil' }, goal: { metric: 'gold', target: 35000, text: 'Chegar a 35.000 de ouro (o cofre base guarda 15.000: construa depósitos)', byDay: 400 }, reward: { crystals: 200, gold: 5000 } },
  inverno: { kind: 'desafio', name: 'Um Inverno de Ferro', icon: '❄️', story: 'Partida curta: chegue ao fim do primeiro ano com o povo vivo e de barriga cheia.', setup: {}, goal: { metric: 'pop', target: 1600, text: 'Chegar a 1.600 habitantes', byDay: 400 }, reward: { food: 2500, gold: 2000 } },
  // Etapa 129: três desafios novos (a auditoria pediu); cada um com um gancho de regra próprio (mods / fail)
  inverno_eterno: { kind: 'desafio', name: 'O Inverno Interminável', icon: '🌨️', story: 'A terra rende a metade. Sobreviva dois anos inteiros sem deixar o povo se dissipar: cada fazenda vale ouro.', setup: {}, mods: { foodProdMult: 0.5 }, fail: { popBelow: 300, text: 'o povo caiu abaixo de 300 habitantes' }, goal: { metric: 'alive', target: 800, text: 'Sobreviver 2 anos (800 dias) com a produção de comida pela metade', byDay: 820 }, reward: { food: 5000, gold: 6000 } },
  trono_chamas: { kind: 'cenario', name: 'Trono em Chamas', icon: '🔥', story: 'Você herda um reino falido: cofre raso, povo furioso, parlamento rebelde e vizinhos que só esperam a queda. Estabilize-o antes que tudo arda.', setup: { resources: { gold: 600, food: 1800, wood: 300, stone: 200 }, happiness: 35, stability: 30, popularity: 20, hostileRivals: true }, goal: { metric: 'stability', target: 70, text: 'Levar a estabilidade a 70%', byDay: 400 }, reward: { gold: 8000, crystals: 80 } },
  imperio_mercante: { kind: 'desafio', name: 'O Império Mercante', icon: '⚖️', story: 'Enriqueça sem erguer uma única espada: nenhum ataque seu pode manchar o seu nome.', setup: {}, fail: { war: true, text: 'você atacou alguém (a paz era a regra)' }, goal: { metric: 'gold', target: 100000, text: 'Chegar a 100.000 de ouro sem atacar ninguém (o cofre base guarda 15.000: construa bancos e depósitos)', byDay: 1200 }, reward: { crystals: 300, gold: 20000 } },
  ouro_rapido: { kind: 'desafio', name: 'Cofres Cheios', icon: '🪙', story: 'Partida curta: encha o tesouro. Em quanto tempo você chega a 20.000 de ouro?', setup: {}, goal: { metric: 'gold', target: 20000, text: 'Chegar a 20.000 de ouro (o cofre base guarda 15.000: construa depósitos)', byDay: 200 }, reward: { crystals: 100, wood: 2000 } },
};
const CHOOSE_UNTIL_DAY = 15;
function value(kid, metric, day, st) {
  if (metric === 'alive') return Math.max(0, day - ((st && st.start_day) || day));
  if (metric === 'pop') return Math.round(require('./campaignEngine').metrics(kid, day).pop || 0);
  if (metric === 'stability') return Math.round(db.prepare('SELECT stability v FROM kingdoms WHERE id = ?').get(kid).v);
  return Math.round(db.prepare(`SELECT ${metric} v FROM resources WHERE kingdom_id = ?`).get(kid).v);
}
const state = (kid) => db.prepare('SELECT * FROM scenario_state WHERE kingdom_id = ?').get(kid);
function view(kid) {
  const day = db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d; const st = state(kid); let current = null;
  if (st) { const d = SCENARIOS[st.key]; const v = value(kid, d.goal.metric, day, st); current = { key: st.key, name: d.name, icon: d.icon, kind: d.kind, story: d.story, goal: d.goal.text, status: st.status, value: v, target: d.goal.target, pct: Math.min(100, Math.round(v / d.goal.target * 100)), deadlineDay: d.goal.byDay, daysLeft: Math.max(0, d.goal.byDay - day), reward: label(d.reward), endDay: st.end_day }; }
  const CEi = require('./campaignEngine'); const iron = CEi.ironmanInfo(kid).on; const curDiff = CEi.ensureState(kid).difficulty;
  return { ironman: iron, day, canChoose: !st && day <= CHOOSE_UNTIL_DAY, chooseUntilDay: CHOOSE_UNTIL_DAY, current, scenarios: Object.entries(SCENARIOS).map(([key, d]) => ({ blockedByIronman: !!(iron && d.setup.difficulty && d.setup.difficulty !== curDiff), key, name: d.name, icon: d.icon, kind: d.kind, story: d.story, goal: d.goal.text, deadlineDay: d.goal.byDay, reward: label(d.reward) })) };
}
function start(kid, key) {
  const d = SCENARIOS[key]; if (!d) throw new Error('Cenário desconhecido.'); const v = view(kid); if (v.current) throw new Error('Você já escolheu um cenário neste reino.'); if (!v.canChoose) throw new Error(`Os cenários só podem ser escolhidos até o dia ${CHOOSE_UNTIL_DAY}.`);
  const CE = require('./campaignEngine'); const ii = CE.ironmanInfo(kid); const cur = CE.ensureState(kid).difficulty; if (ii.on && d.setup.difficulty && d.setup.difficulty !== cur) throw new Error(`Ironman: este cenário exige a dificuldade "${d.setup.difficulty}", e a dificuldade está travada em "${cur}".`); // Etapa 65
  const E = require('./gameEngine'); const day = v.day;
  db.transaction(() => { const s = d.setup; if (s.resources) for (const [k, val] of Object.entries(s.resources)) if (RES[k]) db.prepare(`UPDATE resources SET ${k} = ? WHERE kingdom_id = ?`).run(val, kid);
    if (s.happiness !== undefined) db.prepare('UPDATE kingdoms SET happiness = ? WHERE id = ?').run(s.happiness, kid); if (s.stability !== undefined) db.prepare('UPDATE kingdoms SET stability = ? WHERE id = ?').run(s.stability, kid); if (s.taxRate !== undefined) db.prepare('UPDATE kingdoms SET tax_rate = ? WHERE id = ?').run(s.taxRate, kid);
    if (s.rulerAge !== undefined || s.popularity !== undefined) db.prepare('INSERT OR IGNORE INTO politics (kingdom_id) VALUES (?)').run(kid); if (s.rulerAge !== undefined) db.prepare('UPDATE politics SET ruler_age = ? WHERE kingdom_id = ?').run(s.rulerAge, kid); if (s.popularity !== undefined) db.prepare('UPDATE politics SET popularity = ? WHERE kingdom_id = ?').run(s.popularity, kid);
    if (s.hostileRivals) { try { db.prepare('UPDATE diplomacy_relations SET trust = 5 WHERE kingdom_id = ?').run(kid); } catch (_e) { __kotDev(_e); /* sem relações ainda */ } }
    if (s.difficulty) require('./campaignEngine').setDifficulty(kid, s.difficulty);
    db.prepare('INSERT INTO scenario_state (kingdom_id, key, start_day, status) VALUES (?, ?, ?, ?)').run(kid, key, day, 'ativo');
    E.addNotification(kid, day, d.icon, 'info', `${d.name}: ${d.story} Meta: ${d.goal.text} até o dia ${d.goal.byDay}.`); E.addHistory(kid, require('./calendar').yearOf(day), d.icon, `Começa o cenário "${d.name}"`); })();
  return view(kid);
}
// Etapa 129: condições de derrota do desafio (opcionais)
function failReason(kid, d, st) {
  const f = d.fail; if (!f) return null;
  if (f.popBelow) { const pop = db.prepare('SELECT total t FROM population WHERE kingdom_id = ?').get(kid); if (pop && pop.t < f.popBelow) return f.text; }
  if (f.war) { const b = db.prepare("SELECT COUNT(*) c FROM battles WHERE kingdom_id = ? AND day >= ? AND mode != 'defesa'").get(kid, st.start_day); if (b.c > 0) return f.text; }
  return null;
}
// Etapa 129: multiplicadores de regra do desafio ativo (hoje só a produção de comida)
function mods(kid) { try { const st = state(kid); if (!st || st.status !== 'ativo') return {}; return (SCENARIOS[st.key] || {}).mods || {}; } catch (_e) { __kotDev(_e); return {}; } }
function tick(kid, day, notes) {
  const st = state(kid); if (!st || st.status !== 'ativo' || day % 5 !== 0) return; const d = SCENARIOS[st.key]; const v = value(kid, d.goal.metric, day, st); const E = require('./gameEngine');
  const why = failReason(kid, d, st); if (why) { db.prepare("UPDATE scenario_state SET status = 'perdido', end_day = ? WHERE kingdom_id = ?").run(day, kid); if (notes) notes.push({ icon: '💔', category: 'warning', message: `"${d.name}" terminou: ${why}. O reino continua; a lição fica.` }); return; }
  if (v >= d.goal.target) { db.prepare("UPDATE scenario_state SET status = 'vencido', end_day = ? WHERE kingdom_id = ?").run(day, kid); for (const [k, val] of Object.entries(d.reward)) if (RES[k]) db.prepare(`UPDATE resources SET ${k} = ${k} + ? WHERE kingdom_id = ?`).run(val, kid); if (notes) notes.push({ icon: '🏆', category: 'success', message: `${d.kind === 'desafio' ? 'Desafio' : 'Cenário'} cumprido: ${d.name}! ${label(d.reward)}.` }); E.addHistory(kid, require('./calendar').yearOf(day), '🏆', `Cumprido: "${d.name}" no dia ${day}`); }
  else if (day > d.goal.byDay) { db.prepare("UPDATE scenario_state SET status = 'perdido', end_day = ? WHERE kingdom_id = ?").run(day, kid); if (notes) notes.push({ icon: '⌛', category: 'info', message: `O prazo de "${d.name}" acabou sem cumprir a meta (${d.goal.text}). O reino continua: nada de derrota, só uma lição.` }); E.addHistory(kid, require('./calendar').yearOf(day), '⌛', `Prazo de "${d.name}" encerrado sem cumprir a meta`); }
}
module.exports = { SCENARIOS, view, start, tick, mods, failReason, CHOOSE_UNTIL_DAY };
