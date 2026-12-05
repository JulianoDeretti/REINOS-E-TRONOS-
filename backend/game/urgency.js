// game/urgency.js — Etapa 131: URGÊNCIAS. O que está pegando fogo AGORA no reino, em ordem de gravidade, para a tela reagir
// (vinheta vermelha, tremor, aviso com botões). Só LÊ o estado; nada aqui altera o jogo. Cada item explica o PORQUÊ e o que fazer.
const db = require('../database/db');
const dayOf = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
const LEVEL = { critico: 3, alto: 2, medio: 1 };
const R = (n) => Math.round(n * 10) / 10;

function compute(kid) {
  let got = []; try { got = require('./custom').check(kid); } catch (_e) { __kotDev(_e); }
  const E = require('./gameEngine'); const day = dayOf(kid); const out = [];
  const k = db.prepare('SELECT stability, happiness FROM kingdoms WHERE id = ?').get(kid) || { stability: 50, happiness: 50 };
  const res = db.prepare('SELECT gold, food FROM resources WHERE kingdom_id = ?').get(kid) || { gold: 0, food: 0 };
  const pop = db.prepare('SELECT total, last_food_net n FROM population WHERE kingdom_id = ?').get(kid) || { total: 0, n: 0 };
  const consumo = Math.round(pop.total * E.FOOD_PER_CAPITA);
  const net = pop.n === null || pop.n === undefined ? 0 : pop.n; const foodDays = net < -0.5 ? res.food / -net : 99;

  if (foodDays <= 20) {
    const lv = foodDays <= 5 ? 'critico' : foodDays <= 12 ? 'alto' : 'medio';
    out.push({ key: 'fome', level: lv, icon: '🌾', title: foodDays <= 0.5 ? 'O povo está passando fome!' : `A comida acaba em ~${Math.max(1, Math.ceil(foodDays))} dia(s)`,
      why: `O reino tem ${Math.round(res.food)} de comida e perde ${Math.round(-net)} por dia (o povo consome ~${consumo}). Quando zerar, a população morre de fome, foge e a felicidade desaba.`,
      todo: ['Construa fazendas na aba Construções (o jogo calcula quantas faltam).', foodDays <= 3 ? 'Em último caso, o decreto de Racionamento Militar, na Sala do Trono, compra 12 dias, com um custo político.' : 'Você também pode comprar comida no Mercado com o ouro que sobrar.'],
      meter: { value: R(Math.max(0, foodDays)), max: 20, label: 'dias de comida', invert: true },
      actions: [{ label: 'Construir fazendas', panel: 'construcoes' }, foodDays <= 3 ? { label: 'Sala do Trono', panel: 'hoje', throne: 'emergencia' } : { label: 'Mercado', panel: 'mercado' }] });
  }
  if (res.gold < 300) {
    out.push({ key: 'falencia', level: res.gold < 100 ? 'critico' : 'alto', icon: '💰', title: res.gold < 100 ? 'O tesouro está quase vazio!' : 'Seu ouro está acabando',
      why: `Restam ${Math.round(res.gold)} de ouro. Sem ouro, obras e salários param e o povo perde a confiança.`,
      todo: ['Confira o imposto na aba Economia e corte gastos que não são essenciais.', 'Venda excedentes no Mercado (o preço cai se você vender demais de uma vez).', 'Em último caso, a Sala do Trono tem o Empréstimo do Submundo e a Venda de Relíquias.'],
      meter: { value: Math.round(res.gold), max: 300, label: 'ouro', invert: true }, actions: [{ label: 'Economia', panel: 'economia' }, { label: 'Mercado', panel: 'mercado' }] });
  }
  if (k.stability <= 35 || k.happiness <= 25) {
    const worst = Math.min(k.stability, k.happiness + 10); const lv = (k.stability <= 22 || k.happiness <= 15) ? 'critico' : 'alto';
    out.push({ key: 'revolta', level: lv, icon: '🔥', title: k.stability <= 35 && k.happiness <= 25 ? 'O reino está à beira da revolta' : (k.stability <= 35 ? 'O reino está instável' : 'O povo está infeliz'),
      why: `Estabilidade ${Math.round(k.stability)} e felicidade ${Math.round(k.happiness)}. Em níveis baixos surgem protestos, golpes e cidades que se declaram independentes.`,
      todo: ['Veja "Por que a felicidade está assim?" no painel Reino para achar a causa.', 'Reduza o imposto, faça uma festa ou construa serviços (taverna, templo, hospital).', 'Resolva o que causa a queda (fome, desemprego, leis impopulares) antes de gastar com outras coisas.'],
      meter: { value: Math.round(Math.max(0, worst)), max: 50, label: 'estabilidade', invert: true }, actions: [{ label: 'Governo', panel: 'governo' }, { label: 'Festas', panel: 'festas' }] });
  }
  const inv = db.prepare("SELECT MAX(day) d FROM battles WHERE kingdom_id = ? AND mode = 'defesa' AND day >= ?").get(kid, day - 20);
  if (inv && inv.d !== null && inv.d !== undefined) {
    const ago = day - inv.d;
    out.push({ key: 'invasao', level: ago <= 5 ? 'critico' : 'alto', icon: '⚔️', title: ago <= 1 ? 'Inimigos atacaram suas terras!' : `Você foi atacado há ${ago} dias`,
      why: 'Uma incursão inimiga atingiu o reino. Sem tropas em casa, regiões de fronteira podem ser perdidas.', todo: ['Recrute tropas na aba Exército.', 'Procure aliados ou negocie a paz na Diplomacia.'],
      actions: [{ label: 'Exército', panel: 'exercito' }, { label: 'Diplomacia', panel: 'diplomacia' }] });
  }
  try {
    const debt = db.prepare("SELECT amount, due_day FROM emergency_debts WHERE kingdom_id = ? AND status = 'aberta' ORDER BY due_day LIMIT 1").get(kid);
    if (debt) { const left = debt.due_day - day; if (left <= 15) out.push({ key: 'divida', level: left <= 5 ? 'critico' : 'alto', icon: '🕶️', title: left <= 0 ? 'O submundo veio cobrar!' : `A dívida do submundo vence em ${left} dia(s)`, why: `Você deve ${Math.round(debt.amount)} de ouro. Se não pagar, eles cobram um favor político (estabilidade −12, felicidade −8).`, todo: ['Junte o ouro e pague na Sala do Trono, aba Emergência.'], actions: [{ label: 'Sala do Trono', panel: 'hoje', throne: 'emergencia' }] }); }
  } catch (_e) { __kotDev(_e); }
  try {
    const au = db.prepare("SELECT deadline_day FROM audiences WHERE kingdom_id = ? AND status = 'pendente' ORDER BY id LIMIT 1").get(kid);
    if (au) { const left = au.deadline_day - day; out.push({ key: 'audiencia', level: left <= 5 ? 'alto' : 'medio', icon: '🪑', title: left <= 5 ? `Uma audiência expira em ${Math.max(0, left)} dia(s)` : 'Alguém pede audiência no trono', why: 'Quem espera sem resposta perde a paciência. Decidir é sempre melhor que deixar vencer.', todo: ['Abra a Sala do Trono e escolha uma das respostas.'], actions: [{ label: 'Atender', panel: 'hoje', throne: 'audiencia' }] }); }
  } catch (_e) { __kotDev(_e); }
  out.sort((a, b) => LEVEL[b.level] - LEVEL[a.level]);
  return { aspirationsDone: got.map((k) => ({ key: k, ...(() => { const a = require('./custom').ASP[k]; return { name: a.name, icon: a.icon, reward: a.reward }; })() })), day, items: out, top: out.length ? out[0].level : null, critical: out.filter((x) => x.level === 'critico').length };
}
module.exports = { compute, LEVEL };
