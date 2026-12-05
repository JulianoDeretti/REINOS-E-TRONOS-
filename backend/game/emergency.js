// game/emergency.js — Etapa 129: DECRETOS DE EMERGÊNCIA. Em crise grave (fome, falência, invasão) o trono tem um botão de pânico,
// mas TODO decreto cobra: felicidade, estabilidade, gente ou um favor devido ao submundo daqui a 100 dias. Evita a "morte frustrante" sem tirar o risco.
const db = require('../database/db');
const FOOD_DAYS_ALERT = 3, GOLD_ALERT = 300, INVASION_WINDOW = 20, GLOBAL_COOLDOWN = 30;
const LOAN_GET = 5000, LOAN_OWE = 7500, LOAN_DAYS = 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dayOf = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
const E = () => require('./gameEngine');

function crises(kid) {
  const day = dayOf(kid); const res = db.prepare('SELECT gold, food FROM resources WHERE kingdom_id = ?').get(kid) || { gold: 0, food: 0 };
  const pop = db.prepare('SELECT total, last_food_net n FROM population WHERE kingdom_id = ?').get(kid) || { total: 0, n: 0 };
  const net = pop.n === null || pop.n === undefined ? 0 : pop.n; const foodDays = net < -0.5 ? res.food / -net : 99;
  const inv = db.prepare("SELECT COUNT(*) c FROM battles WHERE kingdom_id = ? AND mode = 'defesa' AND day >= ?").get(kid, day - INVASION_WINDOW).c;
  return { fome: foodDays <= FOOD_DAYS_ALERT, falencia: res.gold < GOLD_ALERT, invasao: inv > 0, foodDays: Math.round(foodDays * 10) / 10, gold: Math.round(res.gold) };
}
const lastUse = (kid, key) => { const r = db.prepare('SELECT MAX(day) d FROM emergency_log WHERE kingdom_id = ?' + (key ? ' AND key = ?' : '')).get(...(key ? [kid, key] : [kid])); return r && r.d !== null ? r.d : null; };

const DECREES = {
  racionamento: { name: 'Racionamento Militar', icon: '🍞', needs: 'fome', cooldown: 100, desc: 'Os celeiros do exército alimentam o povo por 12 dias.', cost: 'Felicidade −6, estabilidade −3 (a tropa passa fome primeiro).',
    run(kid, day) { const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid).total; const ration = Math.round(pop * E().FOOD_PER_CAPITA * 12); const lost = E().grantResources(kid, { food: ration }); E().applyEffectToKingdom(kid, { happiness: -6, stability: -3 }); return `Racionamento decretado: +${ration - (lost.food || 0)} de comida. A tropa e o povo pagam em ânimo.`; } },
  emprestimo: { name: 'Empréstimo com o Submundo', icon: '🕶️', needs: 'falencia', cooldown: 150, desc: `Entra ${LOAN_GET} de ouro hoje, sem perguntas.`, cost: `Em ${LOAN_DAYS} dias eles cobram ${LOAN_OWE} de ouro — ou um favor que custa estabilidade e felicidade.`,
    run(kid, day) { E().grantResources(kid, { gold: LOAN_GET }); db.prepare("INSERT INTO emergency_debts (kingdom_id, amount, due_day, status) VALUES (?,?,?, 'aberta')").run(kid, LOAN_OWE, day + LOAN_DAYS); return `O submundo emprestou ${LOAN_GET} de ouro. Cobrança: ${LOAN_OWE} no dia ${day + LOAN_DAYS}.`; } },
  recrutamento: { name: 'Recrutamento Forçado', icon: '⚔️', needs: 'invasao', cooldown: 120, desc: 'Camponeses viram soldados da noite para o dia.', cost: 'Felicidade −8, estabilidade −4 e a população perde os recrutados.',
    run(kid, day) { const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid).total; const n = clamp(Math.round(pop * 0.08), 20, 400); const ex = db.prepare("SELECT id FROM army_units WHERE kingdom_id = ? AND unit_key = 'recruta'").get(kid); if (ex) db.prepare('UPDATE army_units SET quantity = quantity + ? WHERE id = ?').run(n, ex.id); else db.prepare("INSERT INTO army_units (kingdom_id, unit_key, quantity) VALUES (?, 'recruta', ?)").run(kid, n); E().applyEffectToKingdom(kid, { happiness: -8, stability: -4, population: -n }); return `${n} camponeses foram recrutados à força. O reino respira, e resmunga.`; } },
  reliquias: { name: 'Venda de Relíquias', icon: '🏺', needs: 'qualquer', cooldown: 200, desc: 'Os tesouros da coroa vão a leilão: +4000 de ouro.', cost: 'Felicidade −3, estabilidade −3: o povo sente a perda dos símbolos.',
    run(kid, day) { const lost = E().grantResources(kid, { gold: 4000 }); E().applyEffectToKingdom(kid, { happiness: -3, stability: -3 }); return `As relíquias foram vendidas: +${4000 - (lost.gold || 0)} de ouro.`; } },
};
function view(kid) {
  const day = dayOf(kid); const c = crises(kid); const any = c.fome || c.falencia || c.invasao; const gl = lastUse(kid); const glLeft = gl === null ? 0 : Math.max(0, GLOBAL_COOLDOWN - (day - gl));
  const debts = db.prepare("SELECT amount, due_day FROM emergency_debts WHERE kingdom_id = ? AND status = 'aberta' ORDER BY due_day").all(kid).map((d) => ({ amount: d.amount, dueDay: d.due_day, daysLeft: Math.max(0, d.due_day - day) }));
  const decrees = Object.entries(DECREES).map(([key, d]) => { const ok = d.needs === 'qualquer' ? any : c[d.needs]; const lu = lastUse(kid, key); const left = lu === null ? 0 : Math.max(0, d.cooldown - (day - lu)); let why = null;
    if (!ok) why = d.needs === 'qualquer' ? 'Só em crise grave.' : `Só ${({ fome: 'com fome iminente', falencia: 'em falência', invasao: 'sob invasão' })[d.needs]}.`; else if (glLeft > 0) why = `O reino precisa respirar: mais ${glLeft} dia(s) entre decretos.`; else if (left > 0) why = `Já usado: espere ${left} dia(s).`;
    return { key, name: d.name, icon: d.icon, desc: d.desc, cost: d.cost, available: !why, why }; });
  return { day, crisis: { ...c, any }, decrees, debts, globalCooldownLeft: glLeft };
}
function decree(kid, key) {
  const d = DECREES[key]; if (!d) throw new Error('Decreto desconhecido.'); const v = view(kid); const x = v.decrees.find((q) => q.key === key); if (!x.available) throw new Error(x.why);
  const day = v.day; let msg; db.transaction(() => { msg = d.run(kid, day); db.prepare('INSERT INTO emergency_log (kingdom_id, key, day) VALUES (?,?,?)').run(kid, key, day); E().addNotification(kid, day, d.icon, 'warning', `Decreto de emergência — ${d.name}. ${msg}`); E().addHistory(kid, require('./calendar').yearOf(day), d.icon, `Decreto de emergência: ${d.name}.`); })();
  return { message: msg, ...view(kid) };
}
// cobra as dívidas com o submundo
function tick(kid, day, notes) {
  const due = db.prepare("SELECT * FROM emergency_debts WHERE kingdom_id = ? AND status = 'aberta' AND due_day <= ?").all(kid, day);
  for (const d of due) {
    const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
    if (gold >= d.amount) { db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(d.amount, kid); db.prepare("UPDATE emergency_debts SET status = 'paga' WHERE id = ?").run(d.id); if (notes) notes.push({ icon: '🕶️', category: 'info', message: `O submundo cobrou ${d.amount} de ouro e deu a dívida por paga.` }); }
    else { db.prepare("UPDATE emergency_debts SET status = 'favor' WHERE id = ?").run(d.id); E().applyEffectToKingdom(kid, { stability: -12, happiness: -8 }); if (notes) notes.push({ icon: '🕶️', category: 'warning', message: `Sem ouro para pagar ${d.amount}, o submundo cobrou um FAVOR: homens seus agitam as ruas (estabilidade −12, felicidade −8).` }); }
  }
}
module.exports = { view, decree, tick, crises, DECREES, LOAN_GET, LOAN_OWE, LOAN_DAYS };
