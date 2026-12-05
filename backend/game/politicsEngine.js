require('../database/dev');
// game/politicsEngine.js
// Motor politico: satisfacao de grupos, leis, votacao no conselho, demandas,
// corrupcao, protestos/greves/golpes/revoltas (todos com sorteio e
// modificadores visiveis), dinastia, sucessao e eleicoes.
// Usa require "preguicoso" do gameEngine para evitar dependencia circular.

const db = require('../database/db');
const Cat = require('./politicsCatalog');
const Buildings = require('./buildingsCatalog');

const E = () => require('./gameEngine');
const G = () => require('./governmentsCatalog');
const Gov = () => require('./govEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random;

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'politica');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });

// ------------------------------------------------------------------
// Inicializacao (idempotente): reinos novos e saves antigos
// ------------------------------------------------------------------
function ensurePolitics(kingdomId) {
  const k = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  if (!k) return;
  if (!db.prepare('SELECT 1 FROM politics WHERE kingdom_id = ?').get(kingdomId)) {
    db.transaction(() => {
      db.prepare('INSERT INTO politics (kingdom_id, ruler_age) VALUES (?, ?)').run(kingdomId, Cat.randInt(32, 52));
      const insG = db.prepare('INSERT INTO political_groups (kingdom_id, group_key, leader_name, satisfaction) VALUES (?,?,?,?)');
      for (const g of Cat.GROUPS) insG.run(kingdomId, g.key, Cat.randomPerson().name, 50 + Cat.randInt(-6, 6));
      const insD = db.prepare('INSERT INTO dynasty_members (kingdom_id, name, role, age, sex) VALUES (?,?,?,?,?)');
      const age = db.prepare('SELECT ruler_age FROM politics WHERE kingdom_id = ?').get(kingdomId).ruler_age;
      insD.run(kingdomId, k.ruler_name, 'governante', age, 'M');
      const spouse = Cat.randomPerson('F');
      insD.run(kingdomId, spouse.name, 'consorte', Math.max(20, age - Cat.randInt(0, 6)), 'F');
      const surname = k.ruler_name.split(' ').slice(1).join(' ') || Cat.pick(['Voss', 'Hale']);
      for (let i = 0; i < 2; i++) {
        const sex = Math.random() < 0.5 ? 'M' : 'F';
        insD.run(kingdomId, `${Cat.pick(sex === 'F' ? ['Adela', 'Isolde', 'Lyra', 'Rowena'] : ['Aldren', 'Corwin', 'Edmund', 'Theron'])} ${surname}`, 'herdeiro', Cat.randInt(4, 24), sex);
      }
    })();
  }
  ensureCouncil(kingdomId, k);
}

function ensureCouncil(kingdomId, k) {
  k = k || db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  if (!Cat.COUNCIL_GOVS.has(k.government)) return;
  if (db.prepare("SELECT COUNT(*) c FROM council_members WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c > 0) return;
  const total = Cat.GROUPS.reduce((s, g) => s + g.power, 0);
  const ins = db.prepare('INSERT INTO council_members (kingdom_id, name, age, sex, group_key, loyalty, wealth, influence) VALUES (?,?,?,?,?,?,?,?)');
  for (let i = 0; i < 9; i++) {
    let r = rnd() * total, group = Cat.GROUPS[0];
    for (const g of Cat.GROUPS) { r -= g.power; if (r <= 0) { group = g; break; } }
    const p = Cat.randomPerson();
    ins.run(kingdomId, p.name, Cat.randInt(30, 70), p.sex, group.key, Cat.randInt(30, 80), Cat.randInt(100, 2500), Cat.randInt(1, 10));
  }
}

// ------------------------------------------------------------------
// Estado: leis e contexto
// ------------------------------------------------------------------
function getLawMap(kingdomId) {
  const map = {};
  for (const l of Cat.LAWS) map[l.key] = Cat.defaultOption(l);
  for (const r of db.prepare('SELECT law_key, option_key FROM laws WHERE kingdom_id = ?').all(kingdomId)) {
    if (Cat.LAW_BY_KEY[r.law_key]) map[r.law_key] = r.option_key;
  }
  return map;
}
function optionOf(lawKey, optionKey) {
  const law = Cat.LAW_BY_KEY[lawKey];
  return law && law.options.find(o => o.key === optionKey);
}
function doneReforms(kingdomId) {
  return db.prepare("SELECT reform_key FROM reforms WHERE kingdom_id = ? AND status = 'done'").all(kingdomId)
    .map(r => Cat.REFORM_BY_KEY[r.reform_key]).filter(Boolean);
}

function buildContext(kingdomId) {
  const k = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  const pop = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const res = db.prepare('SELECT food, gold FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const pol = db.prepare('SELECT * FROM politics WHERE kingdom_id = ?').get(kingdomId);
  const b = {};
  for (const c of Object.keys(Buildings.CATEGORY_LABELS)) b[c] = 0;
  let roads = 0;
  for (const row of E().getBuildingsRaw(kingdomId)) {
    if (row.status !== 'active') continue;
    try { const def = Buildings.getDef(row.building_key); b[def.category] = (b[def.category] || 0) + 1; if (def.key === 'estrada') roads++; } catch (_e) { __kotDev(_e); /* noop */ }
  }
  const army = db.prepare('SELECT COALESCE(SUM(quantity),0) s FROM army_units WHERE kingdom_id = ?').get(kingdomId).s;
  return {
    k, pop, pol, b, roads,
    taxRate: k.tax_rate, happiness: k.happiness, stability: k.stability,
    unemployment: pop.total ? require('./employment').perceivedUnemployment(pop.unemployed / pop.total) : 0,
    foodDeficit: res.food <= 0, foodLow: res.food < pop.total * 0.45 * 3,
    armyRatio: pop.total ? army / pop.total : 0, army,
    corruption: pol.corruption, popularity: pol.popularity,
    reformsDone: doneReforms(kingdomId).length,
    territories: db.prepare('SELECT COUNT(*) c FROM territories WHERE owner_kingdom_id = ?').get(kingdomId).c,
    settlements: db.prepare('SELECT COUNT(*) c FROM settlements WHERE kingdom_id = ?').get(kingdomId).c,
    laws: getLawMap(kingdomId),
  };
}

function securityScore(ctx) {
  return Math.min(60, 10 + ctx.b.policia * 6 + ctx.b.militar * 2 + (ctx.laws.guarda_local === 'reforcada' ? 8 : 0) + (ctx.laws.policia === 'vigilancia' ? 6 : 0));
}

/** Modificadores CONSTANTES das leis e reformas em vigor (usados pelo motor todo dia). */
function getModifiers(kingdomId) {
  const m = { happiness: 0, stability: 0, goldPct: 0, growth: 0, corruption: 0, popularity: 0 };
  const laws = getLawMap(kingdomId);
  for (const [lk, ok] of Object.entries(laws)) {
    const o = optionOf(lk, ok);
    if (o) for (const [k, v] of Object.entries(o.effects)) m[k] += v;
  }
  for (const r of doneReforms(kingdomId)) for (const [k, v] of Object.entries(r.mods)) m[k] = (m[k] || 0) + v;
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kingdomId);
  if (pol && pol.corruption > 40) m.goldPct -= (pol.corruption - 40) * 0.15;
  try { m.corruption += require('./techEngine').getModifiers(kingdomId).corruption || 0; } catch (_e) { __kotDev(_e); /* noop */ }
  return m;
}

function groupTargets(kingdomId, ctx) {
  const laws = ctx.laws; const reforms = doneReforms(kingdomId);
  const out = {};
  for (const g of Cat.GROUPS) {
    let t = 50 + g.score(ctx);
    for (const [lk, ok] of Object.entries(laws)) { const o = optionOf(lk, ok); if (o && o.groups[g.key]) t += o.groups[g.key]; }
    for (const r of reforms) if (r.groups[g.key]) t += r.groups[g.key];
    out[g.key] = clamp(t);
  }
  return out;
}

// ------------------------------------------------------------------
// Poder politico
// ------------------------------------------------------------------
function computePower(ctx) {
  const gov = G().getGovernment(ctx.k.government) || { category: 'estruturas' };
  const base = { ...(Cat.GOV_POWER[gov.category] || Cat.GOV_POWER.estruturas) };
  for (const [k, v] of Object.entries(Cat.GOV_POWER_OVERRIDES[ctx.k.government] || {})) base[k] = (base[k] || 0) + v;
  base.militares += Math.min(12, ctx.armyRatio * 250);
  base.religiao += Math.min(10, ctx.b.religiao * 1.5);
  base.populacao += (ctx.popularity - 50) / 5;
  if (ctx.laws.poder_governante === 'ampliado') base.governante += 8;
  if (ctx.laws.poder_governante === 'limitado') base.governante -= 8;
  if (ctx.laws.direito_voto === 'universal') base.populacao += 6;
  if (ctx.laws.direito_voto === 'restrito') base.populacao -= 4;
  const keys = Object.keys(base);
  for (const k of keys) base[k] = Math.max(1, base[k]);
  const sum = keys.reduce((s, k) => s + base[k], 0);
  const out = keys.map(k => ({ key: k, label: Cat.POWER_LABELS[k], percent: Math.round((base[k] / sum) * 100) }));
  const diff = 100 - out.reduce((s, o) => s + o.percent, 0);
  out.sort((a, b) => b.percent - a.percent); out[0].percent += diff;
  return out;
}

// ------------------------------------------------------------------
// Chance de golpe (mostrada ao jogador com todos os modificadores)
// ------------------------------------------------------------------
function computeCoupChance(ctx, groupSat) {
  const mods = [{ label: 'Chance base', value: 20 }];
  if (groupSat.militares < 35) mods.push({ label: 'Militares insatisfeitos', value: 20 });
  if (groupSat.militares > 65) mods.push({ label: 'Militares satisfeitos', value: -10 });
  if (ctx.popularity < 30) mods.push({ label: 'Governante impopular', value: 15 });
  if (ctx.popularity > 70) mods.push({ label: 'Governante popular', value: -15 });
  if (ctx.stability < 35) mods.push({ label: 'Reino instável', value: 10 });
  const sec = securityScore(ctx);
  mods.push({ label: 'Guarda e segurança do governante', value: -Math.round(sec / 4) });
  if (ctx.laws.poder_governante === 'ampliado') mods.push({ label: 'Poder ampliado do governante', value: -6 });
  const final = clamp(mods.reduce((s, m) => s + m.value, 0), 3, 85);
  return { mods, final };
}

// ------------------------------------------------------------------
// Aplicar efeito de demanda/evento no reino
// ------------------------------------------------------------------
function applyEffect(kingdomId, day, eff) {
  const engineEff = {};
  for (const k of ['gold', 'food', 'wood', 'stone', 'iron', 'happiness', 'stability', 'population', 'removeWorkers']) if (eff[k] !== undefined) engineEff[k] = eff[k];
  if (Object.keys(engineEff).length) E().applyEffectToKingdom(kingdomId, engineEff);
  if (eff.setTax !== undefined) db.prepare('UPDATE kingdoms SET tax_rate = ? WHERE id = ?').run(eff.setTax, kingdomId);
  if (eff.popularity || eff.corruption || eff.reputation) {
    db.prepare('UPDATE politics SET popularity = MIN(100, MAX(0, popularity + ?)), corruption = MIN(100, MAX(0, corruption + ?)), reputation = MIN(100, MAX(0, reputation + ?)) WHERE kingdom_id = ?')
      .run(eff.popularity || 0, eff.corruption || 0, eff.reputation || 0, kingdomId);
  }
  if (eff.groups) shiftGroups(kingdomId, eff.groups);
}
function shiftGroups(kingdomId, deltas, mult = 1) {
  const upd = db.prepare('UPDATE political_groups SET satisfaction = MIN(100, MAX(0, satisfaction + ?)) WHERE kingdom_id = ? AND group_key = ?');
  for (const [g, d] of Object.entries(deltas)) upd.run(d * mult, kingdomId, g);
}
function setLaw(kingdomId, day, lawKey, optionKey) {
  db.prepare(`INSERT INTO laws (kingdom_id, law_key, option_key, changed_day) VALUES (?,?,?,?)
              ON CONFLICT(kingdom_id, law_key) DO UPDATE SET option_key = excluded.option_key, changed_day = excluded.changed_day`)
    .run(kingdomId, lawKey, optionKey, day);
  db.prepare('UPDATE politics SET laws_changed = laws_changed + 1 WHERE kingdom_id = ?').run(kingdomId);
}

// ------------------------------------------------------------------
// LEIS + VOTACAO
// ------------------------------------------------------------------
const LAW_COST = 50;
const LAW_COOLDOWN = 10;

function enactLaw(kingdomId, lawKey, optionKey) {
  ensurePolitics(kingdomId);
  Gov().requireApproval(kingdomId, 'lei', 'a mudança de lei');
  const law = Cat.LAW_BY_KEY[lawKey]; const opt = optionOf(lawKey, optionKey);
  if (!law || !opt) throw new Error('Lei ou opção inválida.');
  const ctx = buildContext(kingdomId);
  const current = ctx.laws[lawKey];
  if (current === optionKey) throw new Error('Esta opção já está em vigor.');
  const row = db.prepare('SELECT changed_day FROM laws WHERE kingdom_id = ? AND law_key = ?').get(kingdomId, lawKey);
  if (row && ctx.k.current_day - row.changed_day < LAW_COOLDOWN) throw new Error(`Esta lei foi alterada há pouco; aguarde ${LAW_COOLDOWN - (ctx.k.current_day - row.changed_day)} dia(s).`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < LAW_COST) throw new Error(`Custo administrativo de ${LAW_COST} de ouro.`);

  const day = ctx.k.current_day;
  let vote = null;
  if (Cat.COUNCIL_GOVS.has(ctx.k.government)) {
    ensureCouncil(kingdomId, ctx.k);
    const cur = optionOf(lawKey, current);
    const members = db.prepare("SELECT * FROM council_members WHERE kingdom_id = ? AND status = 'ativo'").all(kingdomId);
    const details = []; let yes = 0, no = 0, abstain = 0;
    for (const m of members) {
      const delta = (opt.groups[m.group_key] || 0) - ((cur && cur.groups[m.group_key]) || 0);
      const support = 50 + delta * 1.6 + (m.loyalty - 50) * 0.4 + Cat.randInt(-20, 20);
      const v = support > 58 ? 'favor' : (support < 42 ? 'contra' : 'abstencao');
      if (v === 'favor') yes++; else if (v === 'contra') no++; else abstain++;
      details.push({ name: m.name, group: m.group_key, vote: v });
    }
    const passed = yes > no;
    db.prepare('INSERT INTO political_votes (kingdom_id, day, title, yes, no, abstain, passed, detail_json) VALUES (?,?,?,?,?,?,?,?)')
      .run(kingdomId, day, `${law.name}: ${opt.label}`, yes, no, abstain, passed ? 1 : 0, JSON.stringify(details));
    const upd = db.prepare('UPDATE council_members SET loyalty = MIN(100, MAX(0, loyalty + ?)) WHERE id = ?');
    for (const m of members) upd.run(passed ? 1 : -1, m.id);
    vote = { yes, no, abstain, passed, details, council: Cat.COUNCIL_NAMES[ctx.k.government] || 'Conselho' };
    if (!passed) {
      db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(LAW_COST, kingdomId);
      hist(kingdomId, day, '🗳️', `${vote.council} rejeitou a lei "${law.name}: ${opt.label}" (${yes} a favor, ${no} contra).`);
      return { passed: false, vote, message: `${vote.council} REJEITOU a proposta (${yes} a favor, ${no} contra, ${abstain} abstenções).` };
    }
  }
  db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(LAW_COST, kingdomId);
  setLaw(kingdomId, day, lawKey, optionKey);
  hist(kingdomId, day, law.icon, `${vote ? vote.council + ' aprovou' : 'O governante decretou'} a lei "${law.name}: ${opt.label}".`);
  return { passed: true, vote, message: vote ? `${vote.council} APROVOU a lei (${vote.yes} a favor, ${vote.no} contra).` : 'Lei decretada pelo governante.' };
}

// ------------------------------------------------------------------
// DEMANDAS
// ------------------------------------------------------------------
function resolveDemand(kingdomId, demandId, action) {
  ensurePolitics(kingdomId);
  const d = db.prepare("SELECT * FROM political_demands WHERE id = ? AND kingdom_id = ? AND status = 'pending'").get(demandId, kingdomId);
  if (!d) throw new Error('Demanda não encontrada ou já resolvida.');
  const t = Cat.DEMAND_BY_KEY[d.demand_key];
  const ctx = buildContext(kingdomId);
  const day = ctx.k.current_day;
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  const gShift = (delta) => shiftGroups(kingdomId, { [d.group_key]: delta });
  const finish = (text, status = 'resolved') => {
    db.prepare('UPDATE political_demands SET status = ?, outcome_text = ? WHERE id = ?').run(status, text, d.id);
    return { message: text };
  };
  const g = Cat.GROUP_BY_KEY[d.group_key];

  if (action === 'accept') {
    const acc = t.accept;
    if (acc.gold && acc.gold < 0 && gold < -acc.gold) throw new Error(`Ouro insuficiente (${-acc.gold}).`);
    const eff = { ...acc };
    if (acc.law) { setLaw(kingdomId, day, acc.law[0], acc.law[1]); delete eff.law; }
    applyEffect(kingdomId, day, eff);
    db.prepare('UPDATE politics SET reputation = MIN(100, reputation + 1) WHERE kingdom_id = ?').run(kingdomId);
    hist(kingdomId, day, g.icon, `O governante atendeu à demanda: ${t.title}.`);
    return finish(`Você atendeu ${g.name}. O grupo ficou satisfeito.`);
  }
  if (action === 'refuse') {
    gShift(-12);
    db.prepare('UPDATE politics SET popularity = MAX(0, popularity - 1) WHERE kingdom_id = ?').run(kingdomId);
    let extra = '';
    if (t.kind === 'protesto') {
      const mods = [{ label: 'Chance base de escalada', value: 35 }, { label: 'Popularidade baixa', value: Math.round((50 - ctx.popularity) * 0.4) },
        { label: 'Segurança do reino', value: -Math.round(securityScore(ctx) * 0.8) }];
      if (ctx.stability < 40) mods.push({ label: 'Reino instável', value: 15 });
      if (ctx.laws.punicoes === 'severas') mods.push({ label: 'Punições severas', value: -10 });
      const chance = clamp(mods.reduce((s, m) => s + m.value, 0), 5, 90);
      const roll = Math.round(rnd() * 100);
      if (roll < chance) {
        applyEffect(kingdomId, day, { stability: -6, happiness: -3, removeWorkers: 15 });
        extra = ` O protesto ESCALOU (sorteio ${roll} < chance ${chance}%): tumultos e trabalhadores afastados.`;
        hist(kingdomId, day, '🔥', `Protesto de ${g.name} virou tumulto após a recusa do governante.`);
      } else { applyEffect(kingdomId, day, { stability: -1 }); extra = ` O protesto se dispersou (sorteio ${roll} ≥ chance ${chance}%).`; }
    }
    return finish(`Você recusou o pedido de ${g.name}.${extra}`);
  }
  if (action === 'negotiate') {
    if (gold < 50) throw new Error('A negociação custa 50 de ouro (presentes e banquetes).');
    const sat = db.prepare('SELECT satisfaction FROM political_groups WHERE kingdom_id = ? AND group_key = ?').get(kingdomId, d.group_key).satisfaction;
    const chance = clamp(45 + (ctx.pol.reputation - 50) * 0.4 + (sat - 40) * 0.2, 15, 85);
    const roll = Math.round(rnd() * 100);
    db.prepare('UPDATE resources SET gold = gold - 50 WHERE kingdom_id = ?').run(kingdomId);
    if (roll < chance) {
      const delta = Object.values(t.accept.groups || {})[0] || 10;
      gShift(Math.round(delta * 0.6));
      return finish(`Negociação bem-sucedida com ${g.name} (sorteio ${roll} < ${Math.round(chance)}%): um acordo parcial acalmou o grupo.`);
    }
    gShift(-6); db.prepare('UPDATE politics SET reputation = MAX(0, reputation - 1) WHERE kingdom_id = ?').run(kingdomId);
    return finish(`A negociação FALHOU (sorteio ${roll} ≥ ${Math.round(chance)}%). ${g.name} se sentiu enganado.`);
  }
  if (action === 'compensate') {
    if (gold < 100) throw new Error('A compensação custa 100 de ouro.');
    db.prepare('UPDATE resources SET gold = gold - 100 WHERE kingdom_id = ?').run(kingdomId);
    gShift(6);
    return finish(`Você compensou ${g.name} com 100 de ouro; o pedido foi arquivado.`);
  }
  if (action === 'postpone') {
    gShift(-4);
    db.prepare("UPDATE political_demands SET status = 'postponed', day = ? WHERE id = ?").run(day, d.id);
    return { message: `Você adiou o pedido de ${g.name} por 10 dias (o grupo não gostou).` };
  }
  throw new Error('Ação inválida.');
}

// ------------------------------------------------------------------
// REFORMAS
// ------------------------------------------------------------------
function startReform(kingdomId, reformKey) {
  ensurePolitics(kingdomId);
  Gov().requireApproval(kingdomId, 'reforma', 'a reforma');
  const r = Cat.REFORM_BY_KEY[reformKey];
  if (!r) throw new Error('Reforma desconhecida.');
  if (db.prepare('SELECT 1 FROM reforms WHERE kingdom_id = ? AND reform_key = ?').get(kingdomId, reformKey)) throw new Error('Esta reforma já foi iniciada ou concluída.');
  if (db.prepare("SELECT COUNT(*) c FROM reforms WHERE kingdom_id = ? AND status = 'active'").get(kingdomId).c >= 2) throw new Error('Só é possível conduzir 2 reformas ao mesmo tempo.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < r.cost) throw new Error(`Custo da reforma: ${r.cost} de ouro.`);
  const ctx = buildContext(kingdomId);
  const sats = Object.fromEntries(db.prepare('SELECT group_key, satisfaction FROM political_groups WHERE kingdom_id = ?').all(kingdomId).map(x => [x.group_key, x.satisfaction]));
  const support = r.support.reduce((s, g) => s + sats[g], 0) / r.support.length;
  if (support < 40) throw new Error(`Apoio insuficiente (${Math.round(support)}%): é preciso ao menos 40% de satisfação de ${r.support.map(g => Cat.GROUP_BY_KEY[g].name).join(' e ')}.`);
  const day = ctx.k.current_day;
  db.transaction(() => {
    db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(r.cost, kingdomId);
    db.prepare('INSERT INTO reforms (kingdom_id, reform_key, days_remaining) VALUES (?,?,?)').run(kingdomId, reformKey, r.days);
    for (const g of r.opposition) shiftGroups(kingdomId, { [g]: -10 });
  })();
  hist(kingdomId, day, r.icon, `O reino iniciou a ${r.name}.`);
  return { message: `${r.name} iniciada (${r.days} dias). A oposição (${r.opposition.map(g => Cat.GROUP_BY_KEY[g].name).join(', ')}) reagiu mal.` };
}

// ------------------------------------------------------------------
// CORRUPCAO: investigacao (pode falhar ou acusar inocente)
// ------------------------------------------------------------------
function investigate(kingdomId) {
  ensurePolitics(kingdomId);
  const ctx = buildContext(kingdomId);
  const day = ctx.k.current_day;
  if (day - ctx.pol.last_investigation_day < 10) throw new Error('Uma investigação já foi feita recentemente (aguarde 10 dias).');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 150) throw new Error('A investigação custa 150 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 150 WHERE kingdom_id = ?').run(kingdomId);
  db.prepare('UPDATE politics SET last_investigation_day = ? WHERE kingdom_id = ?').run(day, kingdomId);
  const find = clamp(30 + ctx.corruption * 0.6 + ctx.b.policia * 5 + (ctx.laws.tribunais === 'independentes' ? 10 : 0) - (ctx.laws.tribunais === 'submissos' ? 15 : 0), 10, 85);
  const roll = Math.round(rnd() * 100);
  let msg;
  if (roll < find) {
    const network = rnd() < 0.25;
    applyEffect(kingdomId, day, { corruption: network ? -20 : -12, reputation: 3, popularity: 2, groups: { reformistas: 8, funcionarios: -4 } });
    msg = network ? `Uma REDE de corrupção foi desmantelada (sorteio ${roll} < ${Math.round(find)}%)! Corrupção caiu muito.` : `Corrupção descoberta e punida (sorteio ${roll} < ${Math.round(find)}%).`;
    hist(kingdomId, day, '🕵️', network ? 'Uma rede de corrupção foi descoberta e desmantelada.' : 'Uma investigação descobriu casos de corrupção.');
  } else if (rnd() < 0.3) {
    applyEffect(kingdomId, day, { reputation: -5, groups: { funcionarios: -10, reformistas: -4 } });
    msg = `A investigação ACUSOU UM INOCENTE (sorteio ${roll} ≥ ${Math.round(find)}%). Escândalo: sua reputação caiu.`;
    hist(kingdomId, day, '⚠️', 'Uma investigação acusou um inocente e causou escândalo.');
  } else {
    msg = `Nenhuma prova foi encontrada (sorteio ${roll} ≥ ${Math.round(find)}%). O ouro foi gasto em vão.`;
  }
  return { message: msg };
}

// ------------------------------------------------------------------
// DINASTIA / SUCESSAO / ELEICOES
// ------------------------------------------------------------------
function setNewRuler(kingdomId, day, person, age, fromHeirId) {
  db.prepare('UPDATE kingdoms SET ruler_name = ? WHERE id = ?').run(person.name, kingdomId);
  db.prepare('UPDATE politics SET ruler_age = ? WHERE kingdom_id = ?').run(age, kingdomId);
  const cur = db.prepare("SELECT id FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").get(kingdomId);
  if (cur) db.prepare("UPDATE dynasty_members SET status = 'afastado' WHERE id = ?").run(cur.id);
  if (fromHeirId) {
    db.prepare("UPDATE dynasty_members SET role = 'governante' WHERE id = ?").run(fromHeirId);
  } else {
    // Etapa 25: antes isto marcava TODOS os vivos como afastados (apagando a nobreza inteira a cada golpe).
    // Agora so a familia real deposta muda de papel: sem vinculo genealogico -> afastada; com vinculo -> vira casa nobre viva.
    db.prepare("UPDATE dynasty_members SET status = 'afastado' WHERE kingdom_id = ? AND status = 'vivo' AND family_id IS NULL").run(kingdomId);
    db.prepare("UPDATE dynasty_members SET role = 'membro' WHERE kingdom_id = ? AND status = 'vivo' AND family_id IS NOT NULL AND role IN ('consorte','herdeiro','parente','bastardo')").run(kingdomId);
    const ins = db.prepare('INSERT INTO dynasty_members (kingdom_id, name, role, age, sex) VALUES (?,?,?,?,?)');
    ins.run(kingdomId, person.name, 'governante', age, person.sex || 'M');
    const sp = Cat.randomPerson('F'); ins.run(kingdomId, sp.name, 'consorte', age - 2, 'F');
    const surname = person.name.split(' ').slice(1).join(' ');
    for (let i = 0; i < Cat.randInt(0, 2); i++) { const s = Math.random() < 0.5 ? 'M' : 'F'; ins.run(kingdomId, `${Cat.pick(s === 'F' ? ['Adela', 'Lyra'] : ['Corwin', 'Theron'])} ${surname}`, 'herdeiro', Cat.randInt(2, 20), s); }
  }
}

function handleSuccession(kingdomId, reason, day, notifications) {
  const k = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  const oldRuler = k.ruler_name;
  let heirs;
  try { heirs = require('./dynastyEngine').orderedHeirRows(kingdomId); } catch (_e) { __kotDev(_e); heirs = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'herdeiro' AND status = 'vivo' ORDER BY age DESC").all(kingdomId); }
  let text; let eff = {}; let person = Cat.randomPerson('M'); let age = Cat.randInt(38, 58); let heirId = null;
  if (reason === 'morte') {
    db.prepare("UPDATE dynasty_members SET status = 'falecido' WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").run(kingdomId);
    if (Cat.HEREDITARY_GOVS.has(k.government)) {
      if (heirs.length && heirs[0].age >= 16) { person = heirs[0]; age = heirs[0].age; heirId = heirs[0].id; eff = { stability: -2 }; text = `${oldRuler} morreu. Seu herdeiro ${person.name} assumiu o trono.`; }
      else if (heirs.length) { person = heirs[0]; age = heirs[0].age; heirId = heirs[0].id; eff = { stability: -4, popularity: -3 }; text = `${oldRuler} morreu deixando um herdeiro menor de idade (${person.name}). Uma regência governa o reino.`; }
      else {
        const r = rnd();
        if (r < 0.55) { eff = { stability: -8 }; text = `${oldRuler} morreu sem herdeiros. Após negociações entre as famílias, ${person.name} foi escolhido(a) governante.`; }
        else if (r < 0.8) { eff = { stability: -15, popularity: -5 }; text = `${oldRuler} morreu sem herdeiros. Os militares impuseram ${person.name} num GOLPE de sucessão.`; }
        else { eff = { stability: -25, popularity: -8, removeWorkers: 40 }; text = `CRISE DE SUCESSÃO: ${oldRuler} morreu sem herdeiros e o reino beirou a GUERRA CIVIL antes de ${person.name} se impor.`; }
      }
    } else if (Cat.ELECTIVE_GOVS.has(k.government)) { eff = { stability: -3 }; text = `${oldRuler} morreu. O ${Cat.COUNCIL_NAMES[k.government] || 'conselho'} escolheu ${person.name} como novo governante.`; }
    else { eff = { stability: -6 }; text = `${oldRuler} morreu. O general ${person.name} tomou o poder.`; }
  } else if (reason === 'golpe') {
    db.prepare("UPDATE dynasty_members SET status = 'deposto' WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").run(kingdomId);
    eff = { stability: -12, popularity: -4 }; text = `GOLPE DE ESTADO: ${oldRuler} foi deposto(a). ${person.name} assumiu o poder.`;
  }
  setNewRuler(kingdomId, day, person, age, heirId);
  applyEffect(kingdomId, day, eff);
  hist(kingdomId, day, reason === 'golpe' ? '⚔️' : '👑', text);
  notif(notifications, reason === 'golpe' ? '⚔️' : '👑', 'alert', text);
  try { require('./dynastyEngine').onSuccession(kingdomId, day, notifications, reason); } catch (_e) { __kotDev(_e); /* noop */ }
}

function holdElection(kingdomId, ctx, day, notifications) {
  const inc = ctx.k.ruler_name;
  const cands = [{ name: inc, incumbent: true, score: ctx.popularity * 0.6 + ctx.pol.reputation * 0.3 + Cat.randInt(-15, 15) },
    { ...Cat.randomPerson(), score: Cat.randInt(30, 60) + (100 - ctx.popularity) * 0.25 },
    { ...Cat.randomPerson(), score: Cat.randInt(30, 60) + (100 - ctx.popularity) * 0.25 }];
  const total = cands.reduce((s, c) => s + Math.max(1, c.score), 0);
  cands.forEach(c => { c.pct = Math.round((Math.max(1, c.score) / total) * 100); });
  let win = cands.reduce((a, b) => (b.score > a.score ? b : a));
  db.prepare('UPDATE politics SET last_election_day = ? WHERE kingdom_id = ?').run(day, kingdomId);
  let summary = cands.map(c => `${c.name} ${c.pct}%`).join(' · ');
  try { const pe = require('./govPolitics').partyElection(kingdomId, day, notifications); if (pe) { win = pe.incumbentWon ? { ...cands[0], incumbent: true } : { ...Cat.randomPerson(), name: pe.winnerName, incumbent: false }; summary = pe.summary; } } catch (e) { console.error('partyElection', e.message); }
  if (win.incumbent) {
    const t = `ELEIÇÃO: ${inc} foi reeleito(a). ${summary}.`;
    hist(kingdomId, day, '🗳️', t); notif(notifications, '🗳️', 'info', t);
    applyEffect(kingdomId, day, { popularity: 3 });
    try { Gov().onElection(kingdomId, day, true, notifications); } catch (e) { console.error('gov.onElection', e.message); }
  } else {
    setNewRuler(kingdomId, day, win, Cat.randInt(35, 60), null);
    const t = `ELEIÇÃO: ${win.name} venceu e assumiu o governo. ${summary}.`;
    hist(kingdomId, day, '🗳️', t); notif(notifications, '🗳️', 'alert', t);
    applyEffect(kingdomId, day, { stability: -2 });
    try { require('./dynastyEngine').onSuccession(kingdomId, day, notifications, 'eleicao'); } catch (_e) { __kotDev(_e); /* noop */ }
    try { Gov().onElection(kingdomId, day, false, notifications); } catch (e) { console.error('gov.onElection', e.message); }
  }
}
function forceElection(kingdomId, day, notifications) { const ctx = buildContext(kingdomId); holdElection(kingdomId, ctx, day, notifications); }

// Etapa 47: o ANO DE VIDA segue o calendário (400 dias): o governante e a dinastia fazem aniversário uma vez por ano do cabeçalho.
function ageOneYear(kingdomId, day, notifications) {
  db.prepare('UPDATE politics SET ruler_age = ruler_age + 1 WHERE kingdom_id = ?').run(kingdomId);
  db.prepare("UPDATE dynasty_members SET age = age + 1 WHERE kingdom_id = ? AND status = 'vivo'").run(kingdomId);
  // Etapa 25: nascimentos agora sao tratados pelo dynastyEngine (com pais, familia e genealogia)
  const age = db.prepare('SELECT ruler_age FROM politics WHERE kingdom_id = ?').get(kingdomId).ruler_age;
  const deathChance = age >= 55 ? (age - 52) * 0.012 : 0.002;
  if (rnd() < deathChance) { handleSuccession(kingdomId, 'morte', day, notifications); return true; }
  return false;
}
// o CICLO DE GOVERNO (80 dias) cuida das eleições; não se chama "ano" para não confundir com o calendário
function governmentCycle(kingdomId, ctx, day, notifications) {
  if (Gov().electionDue(kingdomId, ctx.k.government, day, ctx.pol.last_election_day)) holdElection(kingdomId, ctx, day, notifications);
}

// ------------------------------------------------------------------
// TICK DIARIO (chamado pelo gameEngine depois dos eventos)
// ------------------------------------------------------------------
function advanceDay(kingdomId, day) {
  const notifications = [];
  ensurePolitics(kingdomId);
  const ctx = buildContext(kingdomId);
  const gov = G().getGovernment(ctx.k.government) || { effects: {} };
  const mod = getModifiers(kingdomId);

  // 1) satisfacao dos grupos caminha para o alvo
  const targets = groupTargets(kingdomId, ctx);
  const groups = db.prepare('SELECT * FROM political_groups WHERE kingdom_id = ?').all(kingdomId);
  const updG = db.prepare('UPDATE political_groups SET satisfaction = ? WHERE id = ?');
  const sat = {};
  for (const g of groups) { const s = g.satisfaction + (targets[g.group_key] - g.satisfaction) * 0.1; sat[g.group_key] = s; updG.run(s, g.id); }

  // 2) popularidade, reputacao, corrupcao
  const popTarget = clamp(50 + (ctx.happiness - 50) * 0.6 + (ctx.foodDeficit ? -15 : 2) - ctx.unemployment * 25 - Math.max(0, ctx.taxRate - 15) * 0.5 - ctx.corruption * 0.15 + mod.popularity);
  const popularity = ctx.popularity + (popTarget - ctx.popularity) * 0.06;
  const repTarget = clamp(50 + (ctx.stability - 50) * 0.25 + (popularity - 50) * 0.15 - (ctx.corruption - 15) * 0.2);
  const reputation = ctx.pol.reputation + (repTarget - ctx.pol.reputation) * 0.02;
  const corrTarget = clamp(15 + (gov.effects.corruption || 0) * 0.8 + mod.corruption * 2 - ctx.reformsDone * 0);
  const corruption = ctx.corruption + (corrTarget - ctx.corruption) * 0.03;
  db.prepare('UPDATE politics SET popularity = ?, reputation = ?, corruption = ? WHERE kingdom_id = ?').run(popularity, reputation, corruption, kingdomId);
  ctx.popularity = popularity; ctx.corruption = corruption; ctx.pol.reputation = reputation;

  // 3) reformas em andamento
  for (const r of db.prepare("SELECT * FROM reforms WHERE kingdom_id = ? AND status = 'active'").all(kingdomId)) {
    const left = r.days_remaining - 1;
    if (left <= 0) {
      db.prepare("UPDATE reforms SET status = 'done', days_remaining = 0 WHERE id = ?").run(r.id);
      const def = Cat.REFORM_BY_KEY[r.reform_key];
      hist(kingdomId, day, def.icon, `A ${def.name} foi concluída.`);
      notif(notifications, def.icon, 'success', `${def.name} concluída! Seus efeitos já estão em vigor.`);
    } else db.prepare('UPDATE reforms SET days_remaining = ? WHERE id = ?').run(left, r.id);
  }

  // 4) demandas adiadas voltam
  db.prepare("UPDATE political_demands SET status = 'pending' WHERE kingdom_id = ? AND status = 'postponed' AND day <= ?").run(kingdomId, day - 10);

  // 5) novas demandas
  const pendingN = db.prepare("SELECT COUNT(*) c FROM political_demands WHERE kingdom_id = ? AND status = 'pending'").get(kingdomId).c;
  if (pendingN < 3 && rnd() < 0.14) {
    const busy = new Set(db.prepare("SELECT demand_key FROM political_demands WHERE kingdom_id = ? AND (status IN ('pending','postponed') OR day > ?)").all(kingdomId, day - 15).map(x => x.demand_key));
    const elig = Cat.DEMANDS.filter(d => !busy.has(d.key) && d.when(ctx));
    if (elig.length) {
      const weights = elig.map(d => Math.max(0.15, (70 - sat[d.group]) / 70 + 0.15));
      let r = rnd() * weights.reduce((a, b) => a + b, 0), chosen = elig[0];
      for (let i = 0; i < elig.length; i++) { r -= weights[i]; if (r <= 0) { chosen = elig[i]; break; } }
      db.prepare('INSERT INTO political_demands (kingdom_id, demand_key, group_key, day) VALUES (?,?,?,?)').run(kingdomId, chosen.key, chosen.group, day);
      notif(notifications, Cat.GROUP_BY_KEY[chosen.group].icon, 'alert', `Nova demanda política: ${chosen.title}.`);
    }
  }

  // 6) eventos politicos com sorteio
  // greve
  if (sat.trabalhadores < 35 && rnd() < 0.03) {
    const n = Cat.randInt(10, 25);
    applyEffect(kingdomId, day, { removeWorkers: n, happiness: -1, gold: -30 });
    const t = `GREVE: ${n} trabalhadores cruzaram os braços exigindo melhores condições.`;
    hist(kingdomId, day, '✊', t); notif(notifications, '✊', 'warning', t);
  }
  // escandalo de corrupcao
  if (corruption > 45 && rnd() < 0.03) {
    applyEffect(kingdomId, day, { reputation: -6, popularity: -4, groups: { reformistas: -6 } });
    const t = 'ESCÂNDALO: denúncias de corrupção abalaram a confiança no governo.';
    hist(kingdomId, day, '📰', t); notif(notifications, '📰', 'warning', t);
  }
  // golpe (com chance calculada e visivel)
  const coupTrigger = 0.004 + (ctx.stability < 35 ? 0.01 : 0) + (sat.militares < 35 ? 0.012 : 0) + (popularity < 25 ? 0.008 : 0);
  if (rnd() < coupTrigger) {
    const coup = computeCoupChance(ctx, sat);
    const roll = Math.round(rnd() * 100);
    const mods = coup.mods.map(m => `${m.label} ${m.value > 0 ? '+' : ''}${m.value}%`).join('; ');
    if (roll < coup.final * 0.35) {
      handleSuccession(kingdomId, 'golpe', day, notifications);
      hist(kingdomId, day, '⚔️', `Golpe bem-sucedido (sorteio ${roll} < ${Math.round(coup.final * 0.35)}; chance final ${coup.final}%: ${mods}).`);
    } else if (roll < coup.final * 0.6) {
      applyEffect(kingdomId, day, { stability: -8, gold: -60 });
      const t = `GOLPE PARCIAL: conspiradores tomaram o palácio por horas antes de serem contidos (chance final ${coup.final}%).`;
      hist(kingdomId, day, '⚔️', t); notif(notifications, '⚔️', 'alert', t);
    } else if (roll < coup.final) {
      applyEffect(kingdomId, day, { stability: 2 });
      db.prepare('UPDATE politics SET coups_survived = coups_survived + 1 WHERE kingdom_id = ?').run(kingdomId);
      const t = `CONSPIRAÇÃO DESCOBERTA: a guarda desmontou um plano de golpe (chance final ${coup.final}%).`;
      hist(kingdomId, day, '🕵️', t); notif(notifications, '🕵️', 'success', t);
    }
  }
  // revolta
  if (popularity < 20 && ctx.stability < 30 && rnd() < 0.03) {
    const r = rnd();
    if (r < 0.15) {
      applyEffect(kingdomId, day, { stability: -20, removeWorkers: 40, popularity: -5 });
      const t = 'REVOLTA GENERALIZADA: o reino está à beira de uma GUERRA CIVIL.';
      hist(kingdomId, day, '🔥', t); notif(notifications, '🔥', 'alert', t);
    } else if (r < 0.6) {
      applyEffect(kingdomId, day, { stability: -8, removeWorkers: 20, gold: -80 });
      const t = 'REVOLTA: rebeldes saquearam depósitos antes de serem dispersos.';
      hist(kingdomId, day, '🔥', t); notif(notifications, '🔥', 'alert', t);
    } else {
      applyEffect(kingdomId, day, { stability: 2, popularity: 2 });
      db.prepare('UPDATE politics SET revolts_survived = revolts_survived + 1 WHERE kingdom_id = ?').run(kingdomId);
      const t = 'Uma revolta foi negociada e terminou sem violência.';
      hist(kingdomId, day, '🕊️', t); notif(notifications, '🕊️', 'success', t);
    }
  }

  // 7) fim de ano: idade, nascimentos, morte, eleicoes
  let ruled = false; if (day % require('./calendar').YEAR_DAYS === 0) ruled = ageOneYear(kingdomId, day, notifications);
  if (!ruled && day % 80 === 0) governmentCycle(kingdomId, ctx, day, notifications); // ciclo de governo: 80 dias
  return notifications;
}

// ------------------------------------------------------------------
// Visao completa para a interface
// ------------------------------------------------------------------
function getOverview(kingdomId, classes) {
  ensurePolitics(kingdomId);
  const ctx = buildContext(kingdomId);
  const gov = G().getGovernment(ctx.k.government) || { name: ctx.k.government, icon: '🏛️', effects: {}, traits: [] };
  const rows = db.prepare('SELECT * FROM political_groups WHERE kingdom_id = ?').all(kingdomId);
  const targets = groupTargets(kingdomId, ctx);
  const satOf = Object.fromEntries(rows.map(r => [r.group_key, r.satisfaction]));
  const totalPower = Cat.GROUPS.reduce((s, g) => s + g.power, 0);
  const groups = Cat.GROUPS.map(g => {
    const r = rows.find(x => x.group_key === g.key);
    return { key: g.key, name: g.name, icon: g.icon, ideology: g.ideology, wants: g.wants, leader: r.leader_name,
      satisfaction: Math.round(r.satisfaction), target: Math.round(targets[g.key]),
      influence: Math.round((g.power / totalPower) * 100), supporters: Math.round(ctx.pop.total * (g.power / totalPower) * 1.2) };
  });
  const pending = db.prepare("SELECT * FROM political_demands WHERE kingdom_id = ? AND status IN ('pending','postponed') ORDER BY id DESC").all(kingdomId).map(d => {
    const t = Cat.DEMAND_BY_KEY[d.demand_key]; const g = Cat.GROUP_BY_KEY[d.group_key];
    return { id: d.id, status: d.status, day: d.day, title: t.title, text: t.text, kind: t.kind || 'demanda', group: { key: g.key, name: g.name, icon: g.icon },
      acceptCost: t.accept.gold && t.accept.gold < 0 ? -t.accept.gold : 0, lawChange: t.accept.law || null };
  });
  const recent = db.prepare("SELECT * FROM political_demands WHERE kingdom_id = ? AND status = 'resolved' ORDER BY id DESC LIMIT 6").all(kingdomId)
    .map(d => ({ title: Cat.DEMAND_BY_KEY[d.demand_key].title, outcome: d.outcome_text, day: d.day }));
  const laws = Cat.LAWS.map(l => ({ key: l.key, category: l.category, name: l.name, icon: l.icon, desc: l.desc, current: ctx.laws[l.key],
    options: l.options.map(o => ({ key: o.key, label: o.label, effects: o.effects, groups: o.groups })) }));
  const reformRows = Object.fromEntries(db.prepare('SELECT * FROM reforms WHERE kingdom_id = ?').all(kingdomId).map(r => [r.reform_key, r]));
  const reforms = Cat.REFORMS.map(r => ({ key: r.key, name: r.name, icon: r.icon, desc: r.desc, cost: r.cost, days: r.days,
    support: r.support.map(g => Cat.GROUP_BY_KEY[g].name), opposition: r.opposition.map(g => Cat.GROUP_BY_KEY[g].name), mods: r.mods,
    status: reformRows[r.key] ? reformRows[r.key].status : 'disponivel', daysRemaining: reformRows[r.key] ? reformRows[r.key].days_remaining : 0,
    supportPct: Math.round(r.support.reduce((s, g) => s + satOf[g], 0) / r.support.length) }));
  const hasCouncil = Cat.COUNCIL_GOVS.has(ctx.k.government);
  const council = hasCouncil ? db.prepare("SELECT * FROM council_members WHERE kingdom_id = ? AND status = 'ativo' ORDER BY influence DESC").all(kingdomId).map(m => ({
    id: m.id, name: m.name, age: m.age, sex: m.sex, group: Cat.GROUP_BY_KEY[m.group_key].name, groupIcon: Cat.GROUP_BY_KEY[m.group_key].icon,
    ideology: Cat.GROUP_BY_KEY[m.group_key].ideology, loyalty: m.loyalty, wealth: m.wealth, influence: m.influence })) : [];
  const lastVoteRow = db.prepare('SELECT * FROM political_votes WHERE kingdom_id = ? ORDER BY id DESC LIMIT 1').get(kingdomId);
  const lastVote = lastVoteRow ? { title: lastVoteRow.title, yes: lastVoteRow.yes, no: lastVoteRow.no, abstain: lastVoteRow.abstain, passed: !!lastVoteRow.passed, day: lastVoteRow.day, details: JSON.parse(lastVoteRow.detail_json) } : null;
  const dynasty = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? ORDER BY CASE role WHEN 'governante' THEN 0 WHEN 'consorte' THEN 1 ELSE 2 END, age DESC LIMIT 20").all(kingdomId);
  const history = db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'politica' ORDER BY id DESC LIMIT 40").all(kingdomId);
  const coup = computeCoupChance(ctx, satOf);
  // desigualdade: indice de Gini aproximado a partir das classes economicas
  let inequality = null;
  if (classes) {
    const w = [1, 2, 4, 8, 14, 30, 60, 150];
    const shares = classes.map((c, i) => ({ p: c.percent / 100, w: w[i] || 1 }));
    const totalW = shares.reduce((s, x) => s + x.p * x.w, 0);
    let cum = 0, area = 0, prevCumPop = 0;
    for (const s of shares) { const share = (s.p * s.w) / totalW; const newCum = cum + share; area += (newCum + cum) / 2 * s.p; cum = newCum; prevCumPop += s.p; }
    const gini = Math.max(0, Math.min(1, 1 - 2 * area));
    inequality = { gini: Math.round(gini * 100), topShare: Math.round(shares.slice(-2).reduce((s, x) => s + (x.p * x.w) / totalW, 0) * 100),
      poorPct: Math.round(classes.slice(0, 2).reduce((s, c) => s + c.percent, 0)) };
  }
  return {
    government: { key: ctx.k.government, name: gov.name, icon: gov.icon, traits: gov.traits || [], hasCouncil, councilName: Cat.COUNCIL_NAMES[ctx.k.government] || null,
      hereditary: Cat.HEREDITARY_GOVS.has(ctx.k.government), elective: Cat.ELECTIVE_GOVS.has(ctx.k.government) },
    ruler: { name: ctx.k.ruler_name, age: ctx.pol.ruler_age },
    popularity: Math.round(ctx.popularity), reputation: Math.round(ctx.pol.reputation), corruption: Math.round(ctx.corruption),
    stability: ctx.stability, happiness: ctx.happiness, security: securityScore(ctx),
    power: computePower(ctx), groups, demands: pending, recentDemands: recent, laws, lawCategories: Cat.LAW_CATEGORIES, reforms,
    council, lastVote, dynasty, history, coup, inequality,
    modifiers: getModifiers(kingdomId), lawCost: LAW_COST, lawCooldown: LAW_COOLDOWN,
    counters: { lawsChanged: ctx.pol.laws_changed, coupsSurvived: ctx.pol.coups_survived, revoltsSurvived: ctx.pol.revolts_survived },
  };
}

/** Campos para o snapshot de objetivos */
function getSnapshotFields(kingdomId) {
  const pol = db.prepare('SELECT * FROM politics WHERE kingdom_id = ?').get(kingdomId);
  if (!pol) return { popularity: 55, reputation: 50, corruption: 15, lawsChanged: 0, reformsDone: 0, coupsSurvived: 0, revoltsSurvived: 0, hasCouncil: false, groupsSatisfied: 0, activeReforms: 0 };
  const k = db.prepare('SELECT government FROM kingdoms WHERE id = ?').get(kingdomId);
  return {
    popularity: Math.round(pol.popularity), reputation: Math.round(pol.reputation), corruption: Math.round(pol.corruption),
    lawsChanged: pol.laws_changed, coupsSurvived: pol.coups_survived, revoltsSurvived: pol.revolts_survived,
    reformsDone: db.prepare("SELECT COUNT(*) c FROM reforms WHERE kingdom_id = ? AND status = 'done'").get(kingdomId).c,
    activeReforms: db.prepare("SELECT COUNT(*) c FROM reforms WHERE kingdom_id = ? AND status = 'active'").get(kingdomId).c,
    hasCouncil: Cat.COUNCIL_GOVS.has(k.government),
    groupsSatisfied: db.prepare('SELECT COUNT(*) c FROM political_groups WHERE kingdom_id = ? AND satisfaction >= 60').get(kingdomId).c,
  };
}

module.exports = { forceElection, ensurePolitics, advanceDay, getModifiers, getOverview, enactLaw, resolveDemand, startReform, investigate, getSnapshotFields, handleSuccession, holdElection };
