require('../database/dev');
// game/worldChains.js — Etapa 37: (1) cadeias de causa e efeito que cruzam religião × ciência × magia × política × economia × guerra,
// (2) mercado com oferta e demanda (os reinos de IA e as suas próprias vendas movem os preços) e crises econômicas.

const db = require('../database/db');
const Market = require('./marketCatalog');
const Gov = () => require('./govEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const q1 = (sql, ...a) => { try { return db.prepare(sql).get(...a); } catch (_e) { __kotDev(_e); return null; } };
const qa = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (_e) { __kotDev(_e); return []; } };
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };

// ---------------------------------------------------------------- flags (decisões da capital, estado das cadeias)
function getFlags(kid) { const r = q1('SELECT flags_json f FROM world_flags WHERE kingdom_id = ?', kid); return r ? jget(r.f, {}) : {}; }
function setFlags(kid, flags) { db.prepare('INSERT INTO world_flags (kingdom_id, flags_json) VALUES (?, ?) ON CONFLICT(kingdom_id) DO UPDATE SET flags_json = excluded.flags_json').run(kid, JSON.stringify(flags)); }

// ---------------------------------------------------------------- métricas de todos os sistemas
function metrics(kid, day) {
  const k = q1('SELECT stability, happiness, tax_rate FROM kingdoms WHERE id = ?', kid) || { stability: 50, happiness: 50, tax_rate: 10 };
  const res = q1('SELECT * FROM resources WHERE kingdom_id = ?', kid) || { food: 0, gold: 0 }; const pop = q1('SELECT * FROM population WHERE kingdom_id = ?', kid) || { total: 1, unemployed: 0 };
  const flags = getFlags(kid); const gs = q1('SELECT legitimacy l FROM gov_state WHERE kingdom_id = ?', kid) || { l: 55 }; const pol = q1('SELECT corruption c FROM politics WHERE kingdom_id = ?', kid) || { c: 15 };
  const rel = q1('SELECT AVG(fervor) f, COUNT(*) n FROM religions WHERE kingdom_id = ? AND is_state = 1', kid); const rst = q1('SELECT tension t FROM religion_state WHERE kingdom_id = ?', kid); const ts = q1('SELECT knowledge, discoveries_count d FROM tech_state WHERE kingdom_id = ?', kid);
  const mg = q1('SELECT arcane_development a FROM magic_state WHERE kingdom_id = ?', kid); const sec = q1('SELECT crime_rate c FROM security_state WHERE kingdom_id = ?', kid); const wars = qa('SELECT war_started_day d FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1', kid);
  const bud = q1('SELECT income_ema i, debt FROM gov_budget WHERE kingdom_id = ?', kid) || { i: 60, debt: 0 }; const peste = q1("SELECT 1 x FROM campaign_crises WHERE kingdom_id = ? AND kind = 'peste' AND status IN ('ativa','aviso','active')", kid);
  const mcrisis = q1("SELECT COUNT(*) c FROM market_crises WHERE kingdom_id = ? AND status = 'ativa'", kid);
  return { day, stab: k.stability, hap: k.happiness, tax: k.tax_rate, food: res.food, foodDelta: flags.food_prev !== undefined ? res.food - flags.food_prev : 0, gold: res.gold, unemp: pop.total > 0 ? pop.unemployed / pop.total : 0, popTotal: pop.total, legit: gs.l, corr: pol.c,
    stateRel: !!(rel && rel.n), fervor: rel && rel.f !== null ? rel.f : 45, tension: rst ? rst.t : 0, know: ts ? ts.knowledge : 0, disc: ts ? ts.d : 0, arcane: mg ? mg.a : 0, crime: sec ? sec.c : 0,
    wars: wars.length, warDays: wars.length ? day - Math.min(...wars.map(w => w.d || day)) : 0, income: bud.i, debt: bud.debt, peste: !!peste, marketCrisis: mcrisis ? mcrisis.c : 0, flags };
}

// ---------------------------------------------------------------- cadeias
// when(m) -> null | { s: força 0..1, causes: [texto com números reais] }
const CHAINS = [
  { key: 'dogma_ciencia', name: 'O dogma sufoca a ciência', icon: '📿', systems: ['Religião', 'Ciência'], when: m => (m.stateRel && m.fervor >= 70 && m.disc < 45) ? { s: clamp((m.fervor - 65) / 35, 0.3, 1, 0.3), causes: [`fervor da fé de Estado ${Math.round(m.fervor)}`, `só ${m.disc} descobertas`] } : null, fx: s => ({ temp: { d: 15, res: -Math.round(14 * s), label: 'Cadeia: dogma × ciência' } }), text: 'Pesquisa mais lenta enquanto o fervor domina e a ciência é pouca.' },
  { key: 'iluminismo_clero', name: 'A ciência desafia o clero', icon: '🔭', systems: ['Ciência', 'Religião', 'Política'], when: m => (m.stateRel && m.disc >= 55 && m.fervor < 45) ? { s: clamp((m.disc - 50) / 60, 0.3, 1), causes: [`${m.disc} descobertas`, `fervor em queda (${Math.round(m.fervor)})`] } : null, fx: s => ({ g: { religiosos: -Math.round(3 * s) }, rel: Math.round(2 * s), temp: { d: 15, res: Math.round(6 * s), label: 'Cadeia: ciência × clero' } }), text: 'A pesquisa avança, mas o clero perde espaço e a tensão religiosa sobe.' },
  { key: 'magia_vs_fe', name: 'A magia incomoda os fiéis', icon: '🔮', systems: ['Magia', 'Religião', 'Política'], when: m => (m.stateRel && m.arcane >= 35 && m.fervor >= 55) ? { s: clamp((m.arcane - 30) / 50, 0.3, 1), causes: [`desenvolvimento arcano ${Math.round(m.arcane)}`, `fervor ${Math.round(m.fervor)}`] } : null, fx: s => ({ rel: Math.round(3 * s), g: { religiosos: -Math.round(2 * s) }, legit: -Math.round(s) }), text: 'A tensão religiosa cresce enquanto a magia se espalha entre fiéis fervorosos.' },
  { key: 'sinergia_arcano_erudita', name: 'Sinergia arcano-erudita', icon: '✨', systems: ['Magia', 'Ciência', 'Economia'], when: m => (m.arcane >= 30 && m.disc >= 45) ? { s: clamp((Math.min(m.arcane, m.disc) - 25) / 50, 0.3, 1), causes: [`arcano ${Math.round(m.arcane)}`, `${m.disc} descobertas`] } : null, fx: s => ({ temp: { d: 15, res: Math.round(10 * s), goldPct: Math.round(2 * s * 10) / 10, label: 'Cadeia: arcano × erudição' } }), text: 'Magos e eruditos cooperam: pesquisa e renda sobem.' },
  { key: 'fome_revolta', name: 'Fome acende a revolta', icon: '🌾', systems: ['Economia', 'População', 'Política'], when: m => (m.food < 300 && m.hap < 55) ? { s: clamp((300 - m.food) / 300 + (55 - m.hap) / 100, 0.3, 1), causes: [`comida ${Math.round(m.food)}`, `felicidade ${Math.round(m.hap)}`] } : null, fx: s => ({ g: { camponeses: -Math.round(4 * s), trabalhadores: -Math.round(4 * s) }, temp: { d: 15, stab: -Math.round(4 * s), hap: -Math.round(2 * s), label: 'Cadeia: fome × revolta' } }), text: 'O povo faminto perde a paciência com o governo.' },
  { key: 'guerra_economia', name: 'A guerra drena a economia', icon: '⚔️', systems: ['Guerra', 'Economia', 'Política'], when: m => m.wars > 0 ? { s: clamp(0.3 + m.warDays / 400, 0.3, 1), causes: [`${m.wars} guerra(s) ativa(s)`, `há ${m.warDays} dias`] } : null, fx: s => ({ g: { militares: Math.round(2 * s) }, legit: -(s > 0.7 ? 1 : 0), temp: { d: 15, goldPct: -Math.round(4 * s * 10) / 10, hap: -Math.round(s), label: 'Cadeia: guerra × economia' } }), text: 'Comércio emperra e o povo cansa; os militares ganham voz.' },
  { key: 'corrupcao_comercio', name: 'A corrupção afasta os mercadores', icon: '💸', systems: ['Política', 'Economia'], when: m => m.corr >= 35 ? { s: clamp((m.corr - 30) / 50, 0.3, 1), causes: [`corrupção ${Math.round(m.corr)}`] } : null, fx: s => ({ g: { comerciantes: -Math.round(4 * s) }, temp: { d: 15, goldPct: -Math.round(3 * s * 10) / 10, label: 'Cadeia: corrupção × comércio' } }), text: 'Comerciantes evitam o reino e a renda cai.' },
  { key: 'crime_comercio', name: 'O crime espanta o comércio', icon: '🗡️', systems: ['Segurança', 'Economia', 'População'], when: m => m.crime >= 40 ? { s: clamp((m.crime - 35) / 50, 0.3, 1), causes: [`criminalidade ${Math.round(m.crime)}`] } : null, fx: s => ({ temp: { d: 15, goldPct: -Math.round(2 * s * 10) / 10, hap: -Math.round(s), label: 'Cadeia: crime × comércio' } }), text: 'Rotas inseguras e medo nas ruas.' },
  { key: 'peste_fe', name: 'A peste e a fé', icon: '☣️', systems: ['Saúde', 'Religião', 'Política'], when: m => m.peste ? { s: 0.8, causes: ['peste ativa no reino'] } : null, fx: s => ({ g: { religiosos: 3 }, hap: -2, legit: -1, temp: { d: 15, hap: -2, label: 'Cadeia: peste × fé' } }), text: 'O medo aproxima o povo da fé — e afasta do governo.' },
  { key: 'prosperidade_cultura', name: 'Prosperidade alimenta a cultura', icon: '🎭', systems: ['Economia', 'Cultura', 'Ciência'], when: m => (m.income >= 150 && m.hap >= 70) ? { s: clamp((m.income - 120) / 400, 0.3, 1), causes: [`renda ≈ ${Math.round(m.income)}/dia`, `felicidade ${Math.round(m.hap)}`] } : null, fx: s => ({ legit: 1, temp: { d: 15, res: Math.round(6 * s), label: 'Cadeia: prosperidade × cultura' } }), text: 'Mecenato e festas: mais ideias e prestígio.' },
  { key: 'desemprego_instabilidade', name: 'Desemprego e instabilidade', icon: '🧑‍🔧', systems: ['População', 'Política'], when: m => (m.popTotal > 1500 && m.unemp >= 0.7 && m.hap < 55) ? { s: clamp((m.unemp - 0.6) * 2.5, 0.3, 1), causes: [`${Math.round(m.unemp * 100)}% sem emprego`, `felicidade ${Math.round(m.hap)}`] } : null, fx: s => ({ g: { trabalhadores: -Math.round(3 * s) }, temp: { d: 15, stab: -Math.round(2 * s), label: 'Cadeia: desemprego × estabilidade' } }), text: 'Muita gente sem trabalho pressiona a ordem pública.' },
  { key: 'crise_global_comercio', name: 'A crise global chega ao reino', icon: '📉', systems: ['Mercado', 'Economia', 'Política'], when: m => m.marketCrisis > 0 ? { s: 0.7, causes: [`${m.marketCrisis} crise(s) econômica(s) mundiais`] } : null, fx: s => ({ g: { comerciantes: -2 }, temp: { d: 15, goldPct: -2, label: 'Cadeia: crise global' } }), text: 'Choques de preço e crédito se espalham pelo comércio.' },
  { key: 'universidade_ciencia', name: 'A Universidade Real irradia saber', icon: '🎓', systems: ['Capital', 'Ciência', 'Magia'], when: m => m.flags.universidade ? { s: 0.8, causes: ['Universidade Real fundada na capital'] } : null, fx: s => ({ temp: { d: 15, res: 8, label: 'Cadeia: universidade' } }), text: 'Pesquisa permanentemente mais rápida.' },
  { key: 'coalizao_externa', name: 'Coalizão estrangeira', icon: '🤝', systems: ['Diplomacia', 'Guerra'], when: m => m.flags.coalizao_contra ? { s: 0.9, causes: ['reinos formaram uma coalizão contra você'] } : null, fx: s => ({ temp: { d: 15, stab: -2, goldPct: -1, label: 'Cadeia: coalizão externa' } }), text: 'A pressão externa cansa a economia e a estabilidade.' },
];
const CHAIN_BY_KEY = Object.fromEntries(CHAINS.map(c => [c.key, c]));
// cadeias negativas se acumulam a cada ciclo: suavizamos os efeitos ruins (x0,6) e limitamos o TOTAL, para nao virarem espiral de pobreza
const NEG_SCALE = 0.6; const CAP = { goldPct: -4, stab: -4, hap: -3, res: -15 };
const softenFx = (x) => { if (Array.isArray(x)) return x; if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, softenFx(v)])); return typeof x === 'number' && x < 0 && x > -50 ? Math.round(x * NEG_SCALE * 10) / 10 : x; };
function capChainTemps(kid, day) {
  const r = q1('SELECT temps_json t FROM gov_state WHERE kingdom_id = ?', kid); if (!r) return; const temps = jget(r.t, []); const chain = temps.filter(t => /^Cadeia:/.test(t.label || '') && t.until > day); let changed = false;
  for (const [k, cap] of Object.entries(CAP)) { const sum = chain.reduce((a, t) => a + Math.min(0, t[k] || 0), 0); if (sum < cap) { const f = cap / sum; for (const t of chain) if ((t[k] || 0) < 0) { t[k] = Math.round(t[k] * f * 10) / 10; changed = true; } } }
  if (changed) { db.prepare('UPDATE gov_state SET temps_json = ? WHERE kingdom_id = ?').run(JSON.stringify(temps), kid); Gov().invalidateMods(kid); }
}
const POSITIVE = new Set(['sinergia_arcano_erudita', 'prosperidade_cultura', 'universidade_ciencia']); const GRACE_DAYS = 160; // 2 anos do jogo: o comeco (desemprego e fome iniciais) e normal, nao e consequencia de mau governo
function chainsTick(kid, day, notifications) {
  const m = metrics(kid, day); const G = Gov(); const flags = m.flags;
  for (const c of CHAINS) {
    if (day < GRACE_DAYS && !POSITIVE.has(c.key)) continue;
    let r = null; try { r = c.when(m); } catch (_e) { __kotDev(_e); r = null; } if (!r) continue;
    const cur = q1('SELECT * FROM world_chains WHERE kingdom_id = ? AND chain_key = ? AND until_day >= ? ORDER BY id DESC LIMIT 1', kid, c.key, day);
    if (cur) db.prepare('UPDATE world_chains SET until_day = ?, strength = ?, causes_json = ? WHERE id = ?').run(day + 15, r.s, JSON.stringify(r.causes), cur.id);
    else { db.prepare('INSERT INTO world_chains (kingdom_id, chain_key, since_day, until_day, strength, causes_json) VALUES (?,?,?,?,?,?)').run(kid, c.key, day, day + 15, r.s, JSON.stringify(r.causes)); notifications.push({ icon: c.icon, category: 'info', message: `🔗 Cadeia ativada — ${c.name}: ${r.causes.join('; ')}. ${c.text}` }); }
    try { G.applyFx(kid, softenFx(c.fx(r.s)), day, notifications); } catch (e) { console.error('chain.fx', c.key, e.message); }
  }
  try { capChainTemps(kid, day); } catch (e) { console.error('capChainTemps', e.message); }
  flags.food_prev = m.food; flags.coalizao_contra = flags.coalizao_contra || false; setFlags(kid, flags);
}
function chainsView(kid) {
  const day = kDay(kid); const rows = qa('SELECT * FROM world_chains WHERE kingdom_id = ? ORDER BY id DESC LIMIT 60', kid); const seen = new Set(); const active = [], past = [];
  for (const r of rows) { const c = CHAIN_BY_KEY[r.chain_key]; if (!c) continue; const item = { key: c.key, name: c.name, icon: c.icon, systems: c.systems, effect: c.text, causes: jget(r.causes_json, []), strength: Math.round(r.strength * 100), since: r.since_day, daysLeft: Math.max(0, r.until_day - day) }; if (r.until_day >= day && !seen.has(c.key)) { seen.add(c.key); active.push(item); } else if (past.length < 8 && !seen.has('p' + c.key + r.since_day)) { seen.add('p' + c.key + r.since_day); past.push(item); } }
  return { active, past, catalog: CHAINS.map(c => ({ key: c.key, name: c.name, icon: c.icon, systems: c.systems, text: c.text })) };
}

// ---------------------------------------------------------------- mercado: oferta e demanda
const RES = Object.keys(Market.BASE_PRICES);
const AI_WANTS = { militarista: ['iron', 'stone'], expansionista: ['wood', 'food'], mercantil: RES.filter(r => !['food'].includes(r)).slice(0, 3), diplomatico: ['food'], isolacionista: [] };
const CRISIS_KINDS = {
  quebra_safra: { name: 'Quebra de safra mundial', icon: '🌾', resource: 'food', phases: [['alta', 4, 1.8]], text: 'Colheitas fracassam no mundo todo: a comida fica caríssima.' },
  bolha_especulativa: { name: 'Bolha especulativa', icon: '🫧', random: true, phases: [['alta', 3, 1.9], ['estouro', 4, 0.55]], text: 'Especuladores inflam o preço... até estourar.' },
  estouro_bancario: { name: 'Estouro bancário', icon: '🏦', effect: { goldPct: -6 }, phases: [['crise', 6, 1]], text: 'Bancos quebram e o crédito seca: renda em queda.' },
  embargo: { name: 'Embargo comercial', icon: '🚫', effect: { goldPct: -4, trust: -3 }, phases: [['embargo', 5, 1]], text: 'Reinos fecham os portos para o seu comércio.' },
  inflacao: { name: 'Inflação generalizada', icon: '📈', global: 1.25, phases: [['inflacao', 6, 1.25]], text: 'Todos os preços sobem.' },
};
function ensureIdx(kid) { for (const r of RES) db.prepare('INSERT OR IGNORE INTO market_idx (kingdom_id, resource) VALUES (?, ?)').run(kid, r); }
function crisisMult(kid, resource, day) {
  let m = 1; for (const c of qa("SELECT * FROM market_crises WHERE kingdom_id = ? AND status = 'ativa'", kid)) { const k = CRISIS_KINDS[c.kind]; if (!k) continue; if (k.global) m *= k.global; else if (c.resource === resource) { const ph = k.phases.find(p => p[0] === c.phase) || k.phases[0]; m *= 1 + (ph[2] - 1) * c.strength; } }
  return m;
}
function applyIdx(kid, entries) {
  ensureIdx(kid); const day = kDay(kid); const rows = Object.fromEntries(qa('SELECT * FROM market_idx WHERE kingdom_id = ?', kid).map(r => [r.resource, r]));
  for (const e of entries) { const r = rows[e.key]; if (!r) continue; const mult = r.idx * crisisMult(kid, e.key, day); e.unitPrice = Math.round(e.unitPrice * mult * 100) / 100; e.buyPrice = Math.round(e.buyPrice * mult * 100) / 100; e.sellPrice = Math.round(e.sellPrice * mult * 100) / 100; e.worldIdx = Math.round(mult * 100) / 100; if (mult > 1.2) e.trend = 'alta'; else if (mult < 0.85) e.trend = 'baixa'; }
  return entries;
}
function marketTick(kid, day, notifications) {
  ensureIdx(kid); const flags = getFlags(kid); const lastId = flags.mkt_last_trade || 0;
  const trades = qa('SELECT id, resource_key r, action a, quantity q FROM market_trades WHERE kingdom_id = ? AND id > ?', kid, lastId); const net = {}; let maxId = lastId;
  for (const t of trades) { maxId = Math.max(maxId, t.id); net[t.r] = (net[t.r] || 0) + (t.a === 'buy' ? t.q : -t.q); }
  const ais = qa('SELECT personality p FROM ai_kingdoms'); const season = require('./calendar').seasonIndex(day);
  for (const row of qa('SELECT * FROM market_idx WHERE kingdom_id = ?', kid)) {
    let idx = row.idx; idx += (1 - idx) * 0.1; idx += clamp((net[row.resource] || 0) / 900, -0.18, 0.18); // vender em massa derruba o preço; comprar em massa sobe
    const wants = ais.filter(a => (AI_WANTS[a.p] || []).includes(row.resource)).length; idx += (wants / Math.max(1, ais.length) - 0.15) * 0.08 + (rnd() - 0.5) * 0.05;
    if (row.resource === 'food' && season === 3) idx += 0.015;
    idx = clamp(idx, 0.45, 2.4); db.prepare('UPDATE market_idx SET prev = idx, idx = ? WHERE kingdom_id = ? AND resource = ?').run(idx, kid, row.resource);
  }
  flags.mkt_last_trade = maxId; setFlags(kid, flags);
  // crises econômicas: andam por fases e terminam
  for (const c of qa("SELECT * FROM market_crises WHERE kingdom_id = ? AND status = 'ativa'", kid)) {
    const k = CRISIS_KINDS[c.kind]; if (!k) { db.prepare("UPDATE market_crises SET status = 'encerrada' WHERE id = ?").run(c.id); continue; }
    if (k.effect) try { Gov().applyFx(kid, { temp: { d: 12, goldPct: k.effect.goldPct, label: `Crise: ${k.name}` } }, day, notifications); if (k.effect.trust) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust + ?) WHERE kingdom_id = ?').run(k.effect.trust, kid); } catch (_e) { __kotDev(_e); /* noop */ }
    if (day >= c.phase_day) { const i = k.phases.findIndex(p => p[0] === c.phase); const next = k.phases[i + 1]; if (next) { db.prepare('UPDATE market_crises SET phase = ?, phase_day = ? WHERE id = ?').run(next[0], day + next[1] * 10, c.id); notifications.push({ icon: k.icon, category: 'alert', message: `${k.icon} ${k.name}: a bolha ESTOUROU — ${c.resource} despenca. Quem estava com estoque perde.` }); } else { db.prepare("UPDATE market_crises SET status = 'encerrada' WHERE id = ?").run(c.id); notifications.push({ icon: k.icon, category: 'info', message: `${k.icon} ${k.name} terminou: os preços voltam ao normal.` }); } }
  }
  const active = (q1("SELECT COUNT(*) c FROM market_crises WHERE kingdom_id = ? AND status = 'ativa'", kid) || { c: 0 }).c;
  if (!active && day > 160 && rnd() < 0.045) { const kinds = Object.keys(CRISIS_KINDS); const kind = kinds[ri(0, kinds.length - 1)]; const k = CRISIS_KINDS[kind]; const resource = k.resource || (k.random ? RES.filter(r => r !== 'gold')[ri(0, RES.length - 2)] : null); const first = k.phases[0];
    db.prepare('INSERT INTO market_crises (kingdom_id, kind, resource, start_day, phase_day, end_day, phase, strength) VALUES (?,?,?,?,?,?,?,?)').run(kid, kind, resource, day, day + first[1] * 10, day + k.phases.reduce((a, p) => a + p[1] * 10, 0), first[0], 0.6 + rnd() * 0.5);
    notifications.push({ icon: k.icon, category: 'alert', message: `${k.icon} ${k.name}${resource ? ' (' + (Market.RESOURCE_LABELS[resource] || resource) + ')' : ''}! ${k.text}` }); }
}
function marketView(kid) {
  ensureIdx(kid); const day = kDay(kid); const ais = qa('SELECT name, personality p FROM ai_kingdoms');
  const resources = qa('SELECT * FROM market_idx WHERE kingdom_id = ? ORDER BY resource', kid).map(r => { const cm = crisisMult(kid, r.resource, day); const eff = r.idx * cm; const wants = ais.filter(a => (AI_WANTS[a.p] || []).includes(r.resource)).map(a => a.name); return { key: r.resource, label: Market.RESOURCE_LABELS[r.resource] || r.resource, idx: Math.round(r.idx * 100) / 100, crisis: Math.round(cm * 100) / 100, effective: Math.round(eff * 100) / 100, trend: eff > r.prev * 1.03 ? 'sobe' : eff < r.prev * 0.97 ? 'cai' : 'estável', demand: wants.slice(0, 3), why: [r.idx > 1.15 ? 'demanda dos reinos acima da oferta' : r.idx < 0.9 ? 'excesso de oferta (inclusive as suas vendas)' : 'equilibrado', cm > 1.15 ? 'choque de crise ativo' : cm < 0.9 ? 'estouro de bolha' : null].filter(Boolean).join(' · ') }; });
  const crises = qa("SELECT * FROM market_crises WHERE kingdom_id = ? ORDER BY id DESC LIMIT 6", kid).map(c => { const k = CRISIS_KINDS[c.kind] || {}; return { id: c.id, kind: c.kind, name: k.name || c.kind, icon: k.icon || '📉', resource: c.resource, phase: c.phase, status: c.status, text: k.text, daysLeft: Math.max(0, c.end_day - day), canIntervene: c.status === 'ativa' }; });
  return { resources, crises };
}
function respondMarketCrisis(kid, id, option) {
  const c = q1("SELECT * FROM market_crises WHERE id = ? AND kingdom_id = ? AND status = 'ativa'", id, kid); if (!c) throw new Error('Crise não encontrada ou encerrada.'); const k = CRISIS_KINDS[c.kind]; const day = kDay(kid); const gold = q1('SELECT gold g FROM resources WHERE kingdom_id = ?', kid).g;
  if (option === 'intervir') { if (gold < 600) throw new Error(`Intervir custa 💰 600 (faltam ${Math.ceil(600 - gold)}).`); db.prepare('UPDATE resources SET gold = gold - 600 WHERE kingdom_id = ?').run(kid); const ok = rnd() < 0.65; if (ok) { db.prepare('UPDATE market_crises SET strength = strength * 0.55, end_day = ? WHERE id = ?').run(day + Math.ceil((c.end_day - day) / 2), c.id); return { ok: true, message: `🏦 A intervenção contra "${k.name}" funcionou: o choque foi reduzido pela metade.` }; } return { ok: false, message: `🏦 A intervenção contra "${k.name}" fracassou e o dinheiro foi queimado.` }; }
  if (option === 'subsidiar') { if (gold < 500) throw new Error(`Subsidiar custa 💰 500 (faltam ${Math.ceil(500 - gold)}).`); db.prepare('UPDATE resources SET gold = gold - 500 WHERE kingdom_id = ?').run(kid); Gov().applyFx(kid, { hap: 2, temp: { d: 40, hap: 3, stab: 2, label: 'Subsídios na crise' } }, day); return { ok: true, message: '🍞 Subsídios seguram o povo durante a crise (+felicidade e estabilidade por 40 dias).' }; }
  throw new Error('Opção inválida.');
}
module.exports = { getFlags, setFlags, metrics, CHAINS, chainsTick, chainsView, applyIdx, marketTick, marketView, respondMarketCrisis, CRISIS_KINDS };
