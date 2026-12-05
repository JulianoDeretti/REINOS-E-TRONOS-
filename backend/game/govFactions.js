require('../database/dev');
// game/govFactions.js — Etapa 36: grupos de poder com interesses próprios (além dos 12 grupos políticos).
// Cada facção tem apoio, riqueza, mobilização, demandas e formas de pressão; o peso muda conforme o governo.

const db = require('../database/db');
const Gov = () => require('./govEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const rnd = Math.random; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const YEAR_DAYS = 80;
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const ALL_DEM = ['democracia_direta', 'democracia_representativa', 'presidencialismo', 'parlamentarismo', 'semipresidencialismo', 'republica', 'federacao'];
const MONARCH = ['monarquia_absoluta', 'monarquia_constitucional', 'monarquia_eletiva'];
const w = (list, v) => Object.fromEntries(list.map(g => [g, v]));

// target(c): para onde o apoio da facção caminha, conforme a situação REAL do reino
const FACTIONS = {
  sindicatos: { name: 'Sindicatos e Corporações de Ofício', icon: '🛠️', pillar: 'povo', weight: { teocracia: 1, tecnocracia: 1, cleptocracia: 1, ...w(ALL_DEM, 2), totalitarismo: 2, plutocracia: 1, anarquia: 2, ditadura: 1 }, target: c => 30 + c.hap * 0.5 + (22 - c.tax) * 0.8 + c.part * 0.1, press: 'greve' },
  guildas: { name: 'Guildas de Comerciantes', icon: '🔨', pillar: 'economicos', weight: { ...w(ALL_DEM, 1), anarquia: 1, teocracia: 1, tecnocracia: 1, plutocracia: 3, aristocracia: 2, ...w(MONARCH, 1), imperio: 2, cleptocracia: 1 }, target: c => 35 + Math.min(25, c.income / 6) + (28 - c.tax) * 0.8 + (100 - c.corr) * 0.1, press: 'fuga_capital' },
  bancos: { name: 'Casas Bancárias', icon: '🏦', pillar: 'economicos', weight: { plutocracia: 3, democracia_representativa: 2, republica: 2, imperio: 2, presidencialismo: 1, parlamentarismo: 1, monarquia_constitucional: 2, federacao: 1 }, target: c => 40 + c.stab * 0.35 - c.debtRatio * 22 + (30 - c.tax) * 0.3, press: 'fuga_capital' },
  industriais: { name: 'Industriais e Mineradores', icon: '🏭', pillar: 'economicos', weight: { ...w(ALL_DEM, 1), plutocracia: 2, tecnocracia: 2, imperio: 1, totalitarismo: 1, ditadura: 1 }, target: c => 35 + Math.min(20, c.income / 8) + (30 - c.tax) * 0.5 + c.stab * 0.15, press: 'fuga_capital' },
  ordens_magicas: { name: 'Ordens Arcanas e Colégios Mágicos', icon: '🔮', pillar: 'tecnicos', weight: { tecnocracia: 2, imperio: 2, aristocracia: 1, monarquia_absoluta: 1, teocracia: 1, plutocracia: 1 }, target: c => 35 + c.lib * 0.3 + (c.research - 0.9) * 30 + c.stab * 0.1, press: 'fuga_talentos' },
  universidades: { name: 'Universidades e Academias', icon: '🎓', pillar: 'tecnicos', weight: { ...w(ALL_DEM, 1), anarquia: 1, tecnocracia: 3, monarquia_constitucional: 1, plutocracia: 1 }, target: c => 30 + c.lib * 0.4 + (c.research - 0.9) * 40, press: 'fuga_talentos' },
  burocratas: { name: 'Burocratas e Funcionários', icon: '🗂️', pillar: 'tecnicos', weight: { ...w(Object.keys(require('./govCatalog').PROFILES).filter(g => g !== 'anarquia'), 1), totalitarismo: 3, ditadura: 2, republica: 2, imperio: 2, tecnocracia: 2 }, target: c => 35 + c.stab * 0.4 + c.centr * 0.2, press: 'greve' },
  familias_dinasticas: { name: 'Famílias Dinásticas', icon: '👑', pillar: 'elites', weight: { ...w(MONARCH, 3), imperio: 2, aristocracia: 1 }, target: c => 35 + c.legit * 0.35 + c.centr * 0.1 + c.stab * 0.15, press: 'conspiracao' },
  casas_nobres: { name: 'Casas Nobres', icon: '🏰', pillar: 'elites', weight: { teocracia: 1, aristocracia: 3, monarquia_absoluta: 2, monarquia_eletiva: 3, monarquia_constitucional: 1, imperio: 1, federacao: 1 }, target: c => 40 + (30 - c.tax) * 0.7 + (100 - c.part) * 0.12, press: 'conspiracao' },
  clero_alto: { name: 'Alto Clero', icon: '⛪', pillar: 'clero', weight: { cleptocracia: 1, teocracia: 3, monarquia_eletiva: 2, monarquia_absoluta: 2, aristocracia: 1, imperio: 1 }, target: c => 35 + (c.stateRel ? 25 : 0) + (100 - c.lib) * 0.1 + c.stab * 0.2, press: 'cisma' },
  ordens_religiosas: { name: 'Ordens Religiosas', icon: '🕯️', pillar: 'clero', weight: { anarquia: 1, teocracia: 2, monarquia_absoluta: 1, monarquia_eletiva: 1, aristocracia: 1, imperio: 1, ...w(ALL_DEM, 1) }, target: c => 40 + (c.stateRel ? 12 : 0) + c.hap * 0.15 + (100 - c.corr) * 0.1, press: 'cisma' },
  generais: { name: 'Alto Comando Militar', icon: '⭐', pillar: 'militares', weight: { tecnocracia: 1, teocracia: 1, ditadura: 3, totalitarismo: 2, imperio: 3, cleptocracia: 2, ...w(MONARCH, 1), aristocracia: 1, ...w(ALL_DEM, 1) }, target: c => 30 + c.armyRatio * 35 + c.stab * 0.2, press: 'golpe' },
  elites_regionais: { name: 'Elites Regionais', icon: '🗺️', pillar: 'regioes', weight: { anarquia: 1, federacao: 3, imperio: 3, aristocracia: 2, monarquia_constitucional: 1, republica: 1 }, target: c => 30 + c.regionAut * 0.5 + c.regionLoy * 0.2, press: 'separatismo' },
  comunas: { name: 'Comunas e Cooperativas', icon: '🌾', pillar: 'regioes', weight: { anarquia: 3, federacao: 1, democracia_direta: 1 }, target: c => 30 + c.regionAut * 0.3 + c.part * 0.3 + (15 - c.tax) * 0.6, press: 'separatismo' },
  movimentos_populares: { name: 'Movimentos Populares', icon: '✊', pillar: 'povo', weight: { ...w(ALL_DEM, 2), anarquia: 3, monarquia_constitucional: 1, totalitarismo: 1 }, target: c => 25 + c.hap * 0.45 + c.lib * 0.2 + c.part * 0.15, press: 'protesto' },
  aparato_partido: { name: 'Aparato do Partido', icon: '🚩', pillar: 'tecnicos', weight: { totalitarismo: 3, ditadura: 1 }, target: c => 30 + c.centr * 0.3 + c.part * 0.2 + c.stab * 0.2, press: 'purga' },
  redes_corrupcao: { name: 'Redes de Corrupção', icon: '🕸️', pillar: 'elites', weight: { cleptocracia: 3, plutocracia: 1, ditadura: 1 }, target: c => 20 + c.corr * 0.8, press: 'conspiracao' },
};
const PRESS_EFFECT = { greve: { d: 40, goldPct: -4, stab: -2, text: 'greve geral' }, fuga_capital: { d: 40, goldPct: -6, text: 'fuga de capitais' }, fuga_talentos: { d: 40, res: -12, text: 'fuga de talentos' }, conspiracao: { d: 40, stab: -4, text: 'conspiração' }, cisma: { d: 40, hap: -2, stab: -2, text: 'agitação religiosa' }, golpe: { d: 40, stab: -5, text: 'pressão por golpe' }, separatismo: { d: 40, stab: -3, goldPct: -2, text: 'separatismo' }, protesto: { d: 40, hap: -3, stab: -2, text: 'protestos' }, purga: { d: 40, stab: -3, res: -8, text: 'luta interna do partido' } };

function activeKeys(gov) { return Object.entries(FACTIONS).filter(([, f]) => (f.weight[gov] || 0) >= 1).map(([k]) => k); }
function ctxOf(kid) {
  const k = db.prepare('SELECT tax_rate, stability, happiness FROM kingdoms WHERE id = ?').get(kid); const st = db.prepare('SELECT * FROM gov_state WHERE kingdom_id = ?').get(kid); const pol = db.prepare('SELECT corruption c FROM politics WHERE kingdom_id = ?').get(kid);
  const reg = db.prepare('SELECT AVG(autonomy) a, AVG(loyalty) l FROM gov_regions WHERE kingdom_id = ?').get(kid); const B = require('./govBudget'); const bud = B.ensureBudget(kid); const L = Gov().limits(kid);
  const army = (db.prepare('SELECT COALESCE(SUM(quantity),0) c FROM army_units WHERE kingdom_id = ?').get(kid) || { c: 0 }).c; let stateRel = false; try { stateRel = !!db.prepare('SELECT 1 FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  return { tax: k.tax_rate, stab: k.stability, hap: k.happiness, lib: st.liberty, part: st.participation, centr: st.centralization, legit: st.legitimacy, corr: pol ? pol.c : 15, income: bud.income_ema, debtRatio: B.debtRatio(kid), research: L.researchMult, armyRatio: Math.min(1, army / Math.max(40, L.armyCap)), regionAut: reg && reg.a !== null ? reg.a : 50, regionLoy: reg && reg.l !== null ? reg.l : 60, stateRel };
}
function ensureFactions(kid) {
  const gov = db.prepare('SELECT government g FROM kingdoms WHERE id = ?').get(kid).g; const keys = activeKeys(gov);
  for (const k of keys) db.prepare('INSERT OR IGNORE INTO gov_factions (kingdom_id, faction_key, support, wealth, mobilization) VALUES (?,?,?,?,?)').run(kid, k, 50 + ri(-6, 6), 40 + ri(0, 40), 8 + ri(0, 8));
  return db.prepare('SELECT * FROM gov_factions WHERE kingdom_id = ?').all(kid).filter(r => keys.includes(r.faction_key));
}
// apoio das facções por pilar (peso = influência)
function pillarSupport(kid) {
  const gov = db.prepare('SELECT government g FROM kingdoms WHERE id = ?').get(kid).g; const rows = ensureFactions(kid); const out = {};
  for (const r of rows) { const f = FACTIONS[r.faction_key]; const infl = f.weight[gov] * (0.6 + r.wealth / 200); const o = out[f.pillar] || (out[f.pillar] = { n: 0, d: 0 }); o.n += r.support * infl; o.d += infl; }
  return Object.fromEntries(Object.entries(out).map(([p, o]) => [p, o.n / o.d]));
}
function demandFor(f, key, kid, income) {
  const gold = Math.round(clamp(income * 4, 200, 1000) / 50) * 50; const t = ri(0, 2);
  if (t === 0) return { kind: 'verba', text: `${f.name} exigem subsídios de 💰 ${gold}.`, gold };
  if (t === 1) return { kind: 'cargo', text: `${f.name} querem um assento no centro do poder (custa capital político).`, cap: 10 };
  return { kind: 'reforma', text: `${f.name} exigem condições melhores: ${{ povo: 'felicidade ≥ 55', economicos: 'imposto ≤ 15%', tecnicos: 'liberdade ≥ 45', elites: 'imposto ≤ 15%', clero: 'estabilidade ≥ 50', militares: 'estabilidade ≥ 50', regioes: 'lealdade regional ≥ 55' }[f.pillar]}.`, cond: f.pillar };
}
function condOk(kid, cond) { const c = ctxOf(kid); return { povo: c.hap >= 55, economicos: c.tax <= 15, tecnicos: c.lib >= 45, elites: c.tax <= 15, clero: c.stab >= 50, militares: c.stab >= 50, regioes: c.regionLoy >= 55 }[cond]; }
function tick(kid, day, notifications) {
  const rows = ensureFactions(kid); const c = ctxOf(kid); const G = Gov(); const gov = db.prepare('SELECT government g FROM kingdoms WHERE id = ?').get(kid).g;
  for (const r of rows) {
    const f = FACTIONS[r.faction_key]; const target = clamp(f.target(c), 5, 95); const support = clamp(r.support + (target - r.support) * 0.12, 0, 100);
    let mob = r.mobilization + (support < 40 ? 3.5 : support > 60 ? -2.5 : -0.5); mob = clamp(mob, 0, 100); const wealth = clamp(r.wealth + (c.income > 60 ? 0.6 : -0.3) + ri(-1, 1), 5, 100);
    let demand = jget(r.demand_json, null); let pressure = r.pressure_until; let last = r.last_demand_day;
    if (demand && day > demand.deadline) { // demanda ignorada
      db.prepare('UPDATE gov_factions SET support = ?, mobilization = ?, demand_json = NULL WHERE kingdom_id = ? AND faction_key = ?').run(clamp(support - 10, 0, 100), clamp(mob + 18, 0, 100), kid, r.faction_key);
      notifications.push({ icon: f.icon, category: 'warning', message: `${f.icon} ${f.name} se irritaram por terem sido ignorados (apoio −10, mobilização +18).` }); continue;
    }
    const pending = rows.filter(x => x.demand_json).length;
    if (!demand && pending < 2 && day - last >= 160 && (support < 50 || mob > 50) && rnd() < 0.3) { demand = { ...demandFor(f, r.faction_key, kid, c.income), deadline: day + 40 }; last = day; notifications.push({ icon: f.icon, category: 'alert', message: `${f.icon} ${demand.text} (prazo 40 dias — aba Governo › Facções)` }); }
    if (mob >= 60 && support < 35 && day >= pressure) { const pe = PRESS_EFFECT[f.press]; pressure = day + pe.d; G.applyFx(kid, { temp: { d: pe.d, goldPct: pe.goldPct, stab: pe.stab, hap: pe.hap, res: pe.res, label: `Pressão: ${f.name}` } }, day, notifications); notifications.push({ icon: f.icon, category: 'alert', message: `${f.icon} ${f.name} pressionam o governo: ${pe.text} (${pe.d} dias).` }); mob = clamp(mob - 20, 0, 100); }
    db.prepare('UPDATE gov_factions SET support = ?, mobilization = ?, wealth = ?, demand_json = ?, last_demand_day = ?, pressure_until = ? WHERE kingdom_id = ? AND faction_key = ?').run(support, mob, wealth, demand ? JSON.stringify(demand) : null, last, pressure, kid, r.faction_key);
  }
}
function act(kid, key, action) {
  const G = Gov(); const st = G.ensureState(kid); const gov = st.gov_key; const r = db.prepare('SELECT * FROM gov_factions WHERE kingdom_id = ? AND faction_key = ?').get(kid, key); const f = FACTIONS[key]; if (!r || !f || !activeKeys(gov).includes(key)) throw new Error('Esta facção não existe no seu regime.');
  const d = jget(r.demand_json, null); const day = kDay(kid); const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; const upd = (s, m, w) => db.prepare('UPDATE gov_factions SET support = MAX(0, MIN(100, support + ?)), mobilization = MAX(0, MIN(100, mobilization + ?)), wealth = MAX(5, MIN(100, wealth + ?)), demand_json = ? WHERE kingdom_id = ? AND faction_key = ?').run(s, m, w || 0, null, kid, key);
  const needCap = (n) => { if (st.capital < n) throw new Error(`Capital político insuficiente (${Math.floor(st.capital)}/${n}).`); db.prepare('UPDATE gov_state SET capital = capital - ? WHERE kingdom_id = ?').run(n, kid); };
  if (action === 'satisfazer') {
    if (!d) throw new Error('Esta facção não tem demanda pendente.');
    if (d.kind === 'verba') { if (gold < d.gold) throw new Error(`Faltam 💰 ${Math.ceil(d.gold - gold)}.`); db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(d.gold, kid); upd(14, -15, 5); return { ok: true, message: `${f.icon} ${f.name} receberam 💰 ${d.gold}: apoio +14.` }; }
    if (d.kind === 'cargo') { needCap(d.cap); upd(12, -12); return { ok: true, message: `${f.icon} ${f.name} ganharam voz no governo: apoio +12.` }; }
    if (!condOk(kid, d.cond)) throw new Error('A exigência ainda não foi atendida (veja a condição no texto da demanda).'); upd(15, -15); return { ok: true, message: `${f.icon} ${f.name} viram sua exigência atendida: apoio +15.` };
  }
  if (action === 'negociar') { needCap(8); const ch = clamp(Math.round(45 + (st.legitimacy - 50) * 0.3 + (100 - r.mobilization) * 0.15), 15, 85); const roll = ri(1, 100); if (roll <= ch) { db.prepare('UPDATE gov_factions SET support = MIN(100, support + 6), mobilization = MAX(0, mobilization - 8), demand_json = ? WHERE kingdom_id = ? AND faction_key = ?').run(d ? JSON.stringify({ ...d, deadline: d.deadline + 30 }) : null, kid, key); return { ok: true, message: `${f.icon} Negociação com ${f.name} deu certo (sorteio ${roll} ≤ ${ch}%): apoio +6${d ? ' e prazo +30 dias' : ''}.` }; } db.prepare('UPDATE gov_factions SET support = MAX(0, support - 4) WHERE kingdom_id = ? AND faction_key = ?').run(kid, key); return { ok: false, message: `${f.icon} ${f.name} rejeitaram a conversa (sorteio ${roll} > ${ch}%): apoio −4.` }; }
  if (action === 'reprimir') { needCap(10); const pil = G.pillars(kid); const ch = clamp(Math.round(30 + pil.militares * 0.5 - r.support * 0.15 + (st.centralization - 50) * 0.2), 10, 85); const roll = ri(1, 100); if (roll <= ch) { db.prepare('UPDATE gov_factions SET support = MAX(0, support - 10), mobilization = MAX(0, mobilization - 25), demand_json = NULL WHERE kingdom_id = ? AND faction_key = ?').run(kid, key); G.applyFx(kid, { lib: -3, legit: -1 }, day); return { ok: true, message: `${f.icon} ${f.name} foram contidos (sorteio ${roll} ≤ ${ch}%): mobilização −25, apoio −10, liberdade −3.` }; } db.prepare('UPDATE gov_factions SET mobilization = MIN(100, mobilization + 15), support = MAX(0, support - 6) WHERE kingdom_id = ? AND faction_key = ?').run(kid, key); G.applyFx(kid, { legit: -3 }, day); return { ok: false, message: `${f.icon} A repressão contra ${f.name} fracassou (sorteio ${roll} > ${ch}%): mobilização +15.` }; }
  if (action === 'cooptar') { const cost = Math.round(Math.max(400, ctxOf(kid).income * 8)); if (gold < cost) throw new Error(`Cooptar custa 💰 ${cost} (faltam ${Math.ceil(cost - gold)}).`); db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost, kid); upd(10, -10, 8); G.applyFx(kid, { corr: 2 }, day); return { ok: true, message: `${f.icon} ${f.name} foram cooptados com 💰 ${cost}: apoio +10 (corrupção +2).` }; }
  throw new Error('Ação inválida.');
}
function view(kid) {
  const gov = db.prepare('SELECT government g FROM kingdoms WHERE id = ?').get(kid).g; const rows = ensureFactions(kid); const day = kDay(kid);
  const tot = rows.reduce((a, r) => a + FACTIONS[r.faction_key].weight[gov] * (0.6 + r.wealth / 200), 0) || 1;
  return rows.map(r => { const f = FACTIONS[r.faction_key]; const infl = FACTIONS[r.faction_key].weight[gov] * (0.6 + r.wealth / 200); const d = jget(r.demand_json, null);
    return { key: r.faction_key, name: f.name, icon: f.icon, pillar: f.pillar, influence: Math.round(infl / tot * 100), support: Math.round(r.support), wealth: Math.round(r.wealth), mobilization: Math.round(r.mobilization), demand: d ? { ...d, daysLeft: Math.max(0, d.deadline - day) } : null, pressure: r.pressure_until > day ? r.pressure_until - day : 0 }; }).sort((a, b) => b.influence - a.influence);
}
module.exports = { FACTIONS, ensureFactions, pillarSupport, tick, act, view };
