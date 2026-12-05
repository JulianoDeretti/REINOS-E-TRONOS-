require('../database/dev');
// game/govEngine.js — Etapa 35: o GOVERNO como estilo de jogo.
// Pilares de apoio, legitimidade, capital politico, decretos exclusivos, aprovacao pelas instituicoes do regime,
// partidos e parlamento, regioes, crises politicas, mudanca de regime e o "ideal" de cada governo.

const db = require('../database/db');
const Cat = require('./govCatalog');
const Dec = require('./govDecrees');
const GovList = require('./governmentsCatalog');
const PolCat = require('./politicsCatalog');

const E = () => require('./gameEngine');
const Pol = () => require('./politicsEngine');
const Camp = () => require('./campaignEngine');
const Budget = () => require('./govBudget');
const Politics = () => require('./govPolitics');
const Factions = () => require('./govFactions');
const World = () => require('./govWorld');
const rnd = Math.random;
const YEAR_DAYS = 80; // 1 ano do jogo = 80 dias
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const govName = (key) => { const g = GovList.getGovernment(key); return g ? g.name : key; };
const profileOf = (key) => Cat.PROFILES[key] || Cat.PROFILES.monarquia_absoluta;
const hist = (kid, day, icon, title) => { db.prepare('INSERT INTO gov_history (kingdom_id, day, icon, title) VALUES (?,?,?,?)').run(kid, day, icon, title); db.prepare('DELETE FROM gov_history WHERE kingdom_id = ? AND id NOT IN (SELECT id FROM gov_history WHERE kingdom_id = ? ORDER BY id DESC LIMIT 150)').run(kid, kid); };

// ------------------------------------------------------------------
// Estado
// ------------------------------------------------------------------
const modCache = new Map();
function ensureState(kid) {
  const k = db.prepare('SELECT government FROM kingdoms WHERE id = ?').get(kid); if (!k) return null;
  try { Pol().ensurePolitics(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  let st = db.prepare('SELECT * FROM gov_state WHERE kingdom_id = ?').get(kid);
  const P = profileOf(k.government);
  if (!st) {
    db.prepare('INSERT INTO gov_state (kingdom_id, gov_key, capital, legitimacy, centralization, liberty, participation, regime_since_day) VALUES (?,?,?,?,?,?,?,?)').run(kid, k.government, 50, 55, P.base.c, P.base.l, P.base.p, kDay(kid));
    st = db.prepare('SELECT * FROM gov_state WHERE kingdom_id = ?').get(kid);
  } else if (st.gov_key !== k.government) {
    db.prepare('UPDATE gov_state SET gov_key = ?, centralization = ?, liberty = ?, participation = ? WHERE kingdom_id = ?').run(k.government, P.base.c, P.base.l, P.base.p, kid);
    st = db.prepare('SELECT * FROM gov_state WHERE kingdom_id = ?').get(kid);
  }
  if (Cat.PARTY_GOVS.has(k.government)) ensureParties(kid);
  ensureRegions(kid, k.government);
  if (k.government === 'teocracia') { const ex = extraOf(st); if (!ex.relInit) { if (!stateReligion(kid)) autoStateReligion(kid); ex.relInit = 1; saveExtra(kid, ex); } } // só na instalação do regime
  return st;
}
const stateOf = (kid) => ensureState(kid);
const extraOf = (st) => jget(st.extra_json, {});
const saveExtra = (kid, ex) => db.prepare('UPDATE gov_state SET extra_json = ? WHERE kingdom_id = ?').run(JSON.stringify(ex), kid);
const setInd = (kid, col, delta) => db.prepare(`UPDATE gov_state SET ${col} = MAX(0, MIN(100, ${col} + ?)) WHERE kingdom_id = ?`).run(delta, kid);

// ------------------------------------------------------------------
// Pilares de apoio (derivados dos 12 grupos politicos + lealdade regional)
// ------------------------------------------------------------------
function regionAvg(kid) {
  const rows = db.prepare('SELECT loyalty FROM gov_regions WHERE kingdom_id = ?').all(kid);
  if (rows.length) return rows.reduce((a, r) => a + r.loyalty, 0) / rows.length;
  const k = db.prepare('SELECT stability, happiness FROM kingdoms WHERE id = ?').get(kid); return (k.stability + k.happiness) / 2;
}
function pillars(kid) {
  const sat = Object.fromEntries(db.prepare('SELECT group_key, satisfaction FROM political_groups WHERE kingdom_id = ?').all(kid).map(r => [r.group_key, r.satisfaction]));
  const out = {};
  for (const p of Cat.PILLARS) {
    if (p.key === 'regioes') { out.regioes = regionAvg(kid); continue; }
    let num = 0, den = 0; for (const g of p.groups) { const w = (PolCat.GROUP_BY_KEY[g] || { power: 5 }).power; if (sat[g] !== undefined) { num += sat[g] * w; den += w; } }
    out[p.key] = den ? num / den : 50;
  }
  try { const fs = Factions().pillarSupport(kid); for (const [pk, v] of Object.entries(fs)) if (out[pk] !== undefined) out[pk] = out[pk] * 0.7 + v * 0.3; } catch (e) { console.error('factions.pillarSupport', e.message); }
  return out;
}
const avgSat = (kid) => { const r = db.prepare('SELECT AVG(satisfaction) a FROM political_groups WHERE kingdom_id = ?').get(kid); return r && r.a !== null ? r.a : 50; };

// ------------------------------------------------------------------
// Temporarios e modificadores
// ------------------------------------------------------------------
function activeTemps(st, day) { return jget(st.temps_json, []).filter(t => t.until > day); }
function computeModifiers(kid) {
  const st = ensureState(kid); const day = kDay(kid); const P = profileOf(st.gov_key); const ex = extraOf(st);
  const m = { goldPct: 0, foodPct: 0, happiness: 0, stability: 0, researchPct: 0, armyPct: 0, shield: 0, appr: 0 };
  for (const t of activeTemps(st, day)) { m.goldPct += t.goldPct || 0; m.foodPct += t.foodPct || 0; m.happiness += t.hap || 0; m.stability += t.stab || 0; m.researchPct += t.res || 0; m.armyPct += t.army || 0; m.shield += t.shield || 0; m.appr += t.appr || 0; }
  m.stability += (st.legitimacy - 50) * 0.06;
  if (st.opposition) { m.stability -= 2; m.happiness -= 1; }
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kid); const corr = pol ? pol.corruption : 15;
  if (corr > 35) m.goldPct -= (corr - 35) * 0.1;
  if (st.gov_key === 'cleptocracia') m.goldPct -= corr * 0.08;
  if (st.gov_key === 'anarquia') m.goldPct += (regionAvg(kid) - 60) * 0.15;
  if (st.gov_key === 'teocracia' && !stateReligion(kid)) { m.stability -= 3; m.happiness -= 1; }
  try { const be = Budget().effects(kid); m.goldPct += be.goldPct; m.foodPct += be.foodPct; m.happiness += be.happiness; m.stability += be.stability; m.researchPct += be.researchPct; m.armyPct += be.armyPct; } catch (err) { console.error('budget.effects', err.message); }
  try { const le = require('./worldCity').landmarkEffects(kid); m.goldPct += le.goldPct; m.foodPct += le.foodPct; m.happiness += le.happiness; m.stability += le.stability; m.researchPct += le.researchPct; m.armyPct += le.armyPct; } catch (err) { console.error('landmarkEffects', err.message); }
  m.stability = clamp(m.stability, -20, 20); m.happiness = clamp(m.happiness, -15, 15);
  modCache.set(kid, m); return m;
}
const getModifiers = (kid) => modCache.get(kid) || computeModifiers(kid);
const invalidate = (kid) => modCache.delete(kid);
const invalidateMods = invalidate;
// uma teocracia nasce com a fe mais seguida como religiao de Estado (o jogador pode trocar depois na aba Fe)
function autoStateReligion(kid) {
  try { try { require('./religionEngine').ensureState(kid); } catch (_e) { __kotDev(_e); /* noop */ } const r = db.prepare("SELECT id FROM religions WHERE kingdom_id = ? ORDER BY share DESC LIMIT 1").get(kid); if (!r) return; db.prepare('UPDATE religions SET is_state = 0 WHERE kingdom_id = ?').run(kid); db.prepare('UPDATE religions SET is_state = 1 WHERE id = ?').run(r.id); } catch (_e) { __kotDev(_e); /* noop */ }
}
function stateReligion(kid) { try { return !!db.prepare('SELECT 1 FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid); } catch (_e) { __kotDev(_e); return false; } }

// ------------------------------------------------------------------
// Limitacoes aplicadas aos sistemas reais
// ------------------------------------------------------------------
function limits(kid) {
  const st = ensureState(kid); const P = profileOf(st.gov_key); const m = getModifiers(kid);
  const pop = (db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid) || { total: 1000 }).total;
  let ce = { armyMult: 1, apprBonus: 0 }; try { ce = Politics().constEffects(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  return { armyMult: ce.armyMult, taxCap: P.caps.tax, armyPct: P.caps.army, armyCap: Math.max(40, Math.round(pop * (P.caps.army * ce.armyMult + m.armyPct / 100 * P.caps.army) / 100)), researchMult: P.caps.research * (1 + m.researchPct / 100), approvalBody: P.approval ? P.approval.body : null, approvalCats: P.approval ? P.approval.cats : [] };
}
const researchMult = (kid) => { try { return limits(kid).researchMult; } catch (_e) { __kotDev(_e); return 1; } };
function approvalPct(kid, category) {
  const st = ensureState(kid); const P = profileOf(st.gov_key); const A = P.approval;
  if (!A || !A.cats.includes(category)) return null;
  const pil = pillars(kid); const m = getModifiers(kid); const lines = [];
  let base = 0, wsum = 0; for (const [pk, w] of Object.entries(A.pillars)) { base += (pil[pk] || 50) * w; wsum += w; } base = wsum ? base / wsum : 50; lines.push(`apoio ponderado de ${A.body}: ${Math.round(base)}%`);
  if (st.gov_key === 'democracia_direta') { const adj = (st.participation - 50) * 0.2; base += adj; lines.push(`participação popular ${adj >= 0 ? '+' : ''}${Math.round(adj)}`); }
  if (A.parliament && Cat.PARTY_GOVS.has(st.gov_key)) { const seats = coalitionSeats(kid); base = 0.55 * seats + 0.45 * base; lines.push(`cadeiras da coalizão ${seats}% (peso 55%)`); }
  if (m.appr) { base += m.appr; lines.push(`bônus de articulação ${m.appr >= 0 ? '+' : ''}${Math.round(m.appr)}`); }
  const lg = (st.legitimacy - 50) * 0.25; base += lg; lines.push(`legitimidade ${lg >= 0 ? '+' : ''}${Math.round(lg)}`);
  try { const ab = Politics().constEffects(kid).apprBonus; if (ab) { base += ab; lines.push(`Constituição (veto) ${ab > 0 ? '+' : ''}${ab}`); } } catch (_e) { __kotDev(_e); /* noop */ }
  if (st.opposition) { base -= 30; lines.push('você está na oposição −30'); }
  return { pct: clamp(Math.round(base), 5, 95), lines, body: A.body };
}
// aprovacao com sorteio; sem orgao para a categoria => aprovado direto
function approve(kid, category, label) {
  const a = approvalPct(kid, category); if (!a) return { ok: true, none: true, pct: 100 };
  const roll = ri(1, 100); const ok = roll <= a.pct;
  const day = kDay(kid);
  if (!ok) { setLegitBonus(kid, -2); hist(kid, day, '🚫', `${a.body} rejeitou: ${label || category} (sorteio ${roll} > ${a.pct}%).`); }
  return { ok, pct: a.pct, roll, lines: a.lines, body: a.body, message: `${a.body} ${ok ? 'aprovou' : 'rejeitou'} ${label || 'a proposta'} (sorteio ${roll} ${ok ? '≤' : '>'} ${a.pct}%).` };
}
function requireApproval(kid, category, label) { const r = approve(kid, category, label); if (!r.ok) { const e = new Error(`🚫 ${r.message} Fortaleça o apoio (decretos de articulação) e tente de novo.`); e.status = 403; throw e; } return r; }
function checkTax(kid, newRate, oldRate) {
  const L = limits(kid); const st = ensureState(kid);
  if (newRate > L.taxCap) { const e = new Error(`Neste governo (${govName(st.gov_key)}) o imposto máximo é ${L.taxCap}%.`); e.status = 400; throw e; }
  if (newRate > oldRate) return requireApproval(kid, 'imposto', `o aumento de impostos para ${newRate}%`);
  return { ok: true, none: true };
}
const checkWar = (kid, targetName) => requireApproval(kid, 'guerra', `a guerra${targetName ? ' contra ' + targetName : ''}`);
function checkRecruit(kid, qty) {
  const L = limits(kid); const total = (db.prepare('SELECT COALESCE(SUM(quantity),0) c FROM army_units WHERE kingdom_id = ?').get(kid) || { c: 0 }).c;
  if (total + qty > L.armyCap) { const e = new Error(`⚖️ Seu governo limita o exército a ${L.armyCap} soldados (${L.armyPct}% da população). Você tem ${total}.`); e.status = 403; throw e; }
}

// ------------------------------------------------------------------
// Legitimidade e indicadores
// ------------------------------------------------------------------
function setLegitBonus(kid, delta) { const st = ensureState(kid); const ex = extraOf(st); ex.lb = clamp((ex.lb || 0) + delta * 0.7, -40, 40); saveExtra(kid, ex); setInd(kid, 'legitimacy', delta * 0.3); }
function legitTarget(kid, st) {
  const P = profileOf(st.gov_key); const pil = pillars(kid); const ex = extraOf(st);
  let t = 0; Cat.PK.forEach((k, i) => { t += pil[k] * P.w[i]; });
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kid); const corr = pol ? pol.corruption : 15;
  t += (ex.lb || 0) - Math.max(0, corr - 20) * 0.15 - (st.opposition ? 10 : 0);
  if (st.gov_key === 'teocracia' && !stateReligion(kid)) t -= 15;
  try { const dr = Budget().debtRatio(kid); if (dr > 1) t -= Math.min(12, (dr - 1) * 8); } catch (_e) { __kotDev(_e); /* noop */ }
  const k = db.prepare('SELECT stability FROM kingdoms WHERE id = ?').get(kid); t += (k.stability - 50) * 0.1;
  return { target: clamp(t, 5, 98), pil };
}
function updateIndicators(kid, day) {
  const st = ensureState(kid); const P = profileOf(st.gov_key); const { target } = legitTarget(kid, st);
  const leg = clamp(st.legitimacy + (target - st.legitimacy) * 0.25, 0, 100);
  const drift = (cur, base) => clamp(cur + (base - cur) * 0.03, 0, 100);
  const ex = extraOf(st); ex.lb = (ex.lb || 0) * 0.97; saveExtra(kid, ex);
  db.prepare('UPDATE gov_state SET legitimacy = ?, centralization = ?, liberty = ?, participation = ? WHERE kingdom_id = ?').run(leg, drift(st.centralization, P.base.c), drift(st.liberty, P.base.l), drift(st.participation, P.base.p), kid);
}
function risks(kid, st, pil) {
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kid); const corr = pol ? pol.corruption : 15; const k = db.prepare('SELECT happiness FROM kingdoms WHERE id = ?').get(kid);
  return {
    coup: Math.round(clamp((50 - pil.militares) * 1.1 + (50 - st.legitimacy) * 0.5 + corr * 0.2 + (st.liberty < 30 ? 6 : 0), 0, 100)),
    revolt: Math.round(clamp((50 - pil.povo) * 1.1 + (50 - k.happiness) * 0.6 + (st.liberty < 25 ? 8 : 0), 0, 100)),
    constitutional: Math.round(clamp((55 - st.legitimacy) * 1.5 + Math.max(0, (st.opposition ? 25 : 0)), 0, 100)),
  };
}

// ------------------------------------------------------------------
// Partidos e parlamento
// ------------------------------------------------------------------
const ARCH = [
  { arch: 'conservador', icon: '🦅', name: 'Partido Conservador', groups: ['nobres', 'religiosos', 'militares'] },
  { arch: 'liberal', icon: '🕊️', name: 'Partido Liberal', groups: ['comerciantes', 'intelectuais', 'funcionarios'] },
  { arch: 'popular', icon: '🌾', name: 'Partido Popular', groups: ['camponeses', 'trabalhadores', 'artesaos'] },
  { arch: 'reformista', icon: '🔔', name: 'Partido Reformista', groups: ['reformistas', 'pacifistas', 'intelectuais'] },
  { arch: 'nacionalista', icon: '🛡️', name: 'Partido Nacionalista', groups: ['nacionalistas', 'militares'] },
];
function ensureParties(kid) {
  if (db.prepare('SELECT 1 FROM gov_parties WHERE kingdom_id = ?').get(kid)) return;
  const ins = db.prepare('INSERT INTO gov_parties (kingdom_id, arch, name, icon, leader, popularity, seats, is_player, in_coalition) VALUES (?,?,?,?,?,?,?,?,?)');
  const pick = PolCat.randomPerson ? () => PolCat.randomPerson().name : () => 'Líder';
  db.transaction(() => {
    ins.run(kid, 'governo', 'Partido do Governo', '🏛️', pick(), 30, 0, 1, 1);
    for (const a of ARCH.slice(0, 4)) ins.run(kid, a.arch, a.name, a.icon, pick(), 17.5, 0, 0, 0);
  })();
  allocateSeats(kid);
  try { Politics().fillParties(kid); } catch (e) { console.error('fillParties', e.message); }
}
function allocateSeats(kid, noise = 0) {
  const ps = db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ?').all(kid); if (!ps.length) return;
  const w = ps.map(p => Math.max(1, p.popularity + (noise ? ri(-noise, noise) : 0))); const tot = w.reduce((a, b) => a + b, 0);
  const raw = w.map(x => x / tot * 100); const seats = raw.map(Math.floor); let left = 100 - seats.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { seats[i]++; left--; } });
  ps.forEach((p, i) => db.prepare('UPDATE gov_parties SET seats = ? WHERE id = ?').run(seats[i], p.id));
}
const coalitionSeats = (kid) => { const r = db.prepare('SELECT COALESCE(SUM(seats),0) s FROM gov_parties WHERE kingdom_id = ? AND (is_player = 1 OR in_coalition = 1)').get(kid); return r ? r.s : 0; };
function updateParties(kid) {
  const ps = db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ?').all(kid); if (!ps.length) return;
  const sat = Object.fromEntries(db.prepare('SELECT group_key, satisfaction FROM political_groups WHERE kingdom_id = ?').all(kid).map(r => [r.group_key, r.satisfaction]));
  const st = ensureState(kid); const overall = avgSat(kid);
  for (const p of ps) {
    let target;
    if (p.is_player) target = overall * 0.55 + 12 + (st.legitimacy - 50) * 0.15;
    else { const a = ARCH.find(x => x.arch === p.arch); const gs = a ? a.groups.map(g => sat[g] !== undefined ? sat[g] : 50) : [50]; const m = gs.reduce((x, y) => x + y, 0) / gs.length; target = (100 - m) * 0.45 + 8 + ri(-2, 2); }
    db.prepare('UPDATE gov_parties SET popularity = ? WHERE id = ?').run(clamp(p.popularity + (target - p.popularity) * 0.06, 3, 80), p.id);
  }
}
// transfere cadeiras entre o partido do governo e a oposicao (soma zero)
function moveSeats(kid, delta) {
  const me = db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ? AND is_player = 1').get(kid); if (!me) return;
  const others = db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ? AND is_player = 0 ORDER BY seats DESC').all(kid);
  let left = Math.abs(delta);
  if (delta > 0) { for (const o of others) { if (left <= 0) break; const take = Math.min(o.seats, Math.ceil(left / 2)); db.prepare('UPDATE gov_parties SET seats = seats - ? WHERE id = ?').run(take, o.id); db.prepare('UPDATE gov_parties SET seats = seats + ? WHERE id = ?').run(take, me.id); left -= take; } }
  else { const give = Math.min(me.seats, left); db.prepare('UPDATE gov_parties SET seats = seats - ? WHERE id = ?').run(give, me.id); const top = others[0]; if (top) db.prepare('UPDATE gov_parties SET seats = seats + ? WHERE id = ?').run(give, top.id); }
}
// chamado pelo politicsEngine apos cada eleicao
function electionDue(kid, govKey, day, lastDay) {
  const P = profileOf(govKey); if (!P.election) return false; let term = P.election.term; try { term = Politics().constEffects(kid).term || term; } catch (_e) { __kotDev(_e); /* noop */ } return day - lastDay >= term * YEAR_DAYS;
}
function onElection(kid, day, incumbentWon, notifications) {
  const st = ensureState(kid); const P = profileOf(st.gov_key); db.prepare('UPDATE gov_state SET last_election_day = ? WHERE kingdom_id = ?').run(day, kid);
  if (!Cat.PARTY_GOVS.has(st.gov_key)) { setLegitBonus(kid, incumbentWon ? 3 : -2); return; }
  return; // regimes com partidos: partyElection (govPolitics) ja cuidou de cadeiras, oposicao e promessas
  updateParties(kid); allocateSeats(kid, 6);
  if (!incumbentWon) { // quem ganhou nao e o seu partido: perde cadeiras e passa para a oposicao pelo mandato
    moveSeats(kid, -ri(14, 24)); db.prepare('UPDATE gov_parties SET in_coalition = 0 WHERE kingdom_id = ? AND is_player = 0').run(kid);
    db.prepare('UPDATE gov_state SET opposition = 1, opposition_until = ? WHERE kingdom_id = ?').run(day + P.election.term * YEAR_DAYS, kid); setLegitBonus(kid, -8);
    hist(kid, day, '🗳️', 'Derrota eleitoral: o governo passa à oposição neste mandato.'); notifications.push({ icon: '🗳️', category: 'alert', message: 'Você perdeu o controle do executivo nas eleições. Negocie, articule e prepare a volta (aba Governo).' });
  } else { db.prepare('UPDATE gov_state SET opposition = 0, opposition_until = 0 WHERE kingdom_id = ?').run(kid); setLegitBonus(kid, 4); }
  if (st.gov_key === 'parlamentarismo' && coalitionSeats(kid) < 50) { db.prepare('UPDATE gov_state SET opposition = 1, opposition_until = ? WHERE kingdom_id = ?').run(day + YEAR_DAYS, kid); notifications.push({ icon: '🏛️', category: 'warning', message: 'Sem maioria parlamentar: forme uma coalizão (decreto) para governar.' }); }
}
function maybeClearOpposition(kid) {
  const st = ensureState(kid); if (!st.opposition) return;
  if (st.gov_key === 'parlamentarismo' || st.gov_key === 'semipresidencialismo') { if (coalitionSeats(kid) >= 50) db.prepare('UPDATE gov_state SET opposition = 0, opposition_until = 0 WHERE kingdom_id = ?').run(kid); }
}

// ------------------------------------------------------------------
// Regioes (cidades) — autonomia, lealdade e integracao
// ------------------------------------------------------------------
function ensureRegions(kid, govKey) {
  const rows = db.prepare('SELECT s.id FROM settlements s LEFT JOIN gov_regions r ON r.settlement_id = s.id WHERE s.kingdom_id = ? AND r.settlement_id IS NULL').all(kid);
  if (!rows.length) return; const aut = { federacao: 70, anarquia: 90, imperio: 30, aristocracia: 55, democracia_direta: 55 }[govKey] || 40;
  for (const r of rows) db.prepare('INSERT OR IGNORE INTO gov_regions (settlement_id, kingdom_id, autonomy, loyalty, integration) VALUES (?,?,?,?,?)').run(r.id, kid, aut, 62, 50);
}
function updateRegions(kid) {
  const st = ensureState(kid); const k = db.prepare('SELECT stability, happiness FROM kingdoms WHERE id = ?').get(kid);
  const baseAut = { federacao: 70, anarquia: 90, imperio: 30, aristocracia: 55, democracia_direta: 55 }[st.gov_key] || 40;
  for (const r of db.prepare('SELECT * FROM gov_regions WHERE kingdom_id = ?').all(kid)) {
    let cityHap = k.happiness; try { const c = db.prepare('SELECT happiness FROM city_state WHERE settlement_id = ?').get(r.settlement_id); if (c) cityHap = c.happiness; } catch (_e) { __kotDev(_e); /* noop */ }
    const target = 55 + (cityHap - 50) * 0.25 + (k.stability - 50) * 0.15 + (r.autonomy - baseAut) * 0.1 * (st.gov_key === 'imperio' ? -1 : 1) + (r.integration - 50) * 0.1;
    db.prepare('UPDATE gov_regions SET loyalty = ?, autonomy = ?, integration = ? WHERE settlement_id = ?').run(clamp(r.loyalty + (target - r.loyalty) * 0.1, 0, 100), clamp(r.autonomy + (baseAut - r.autonomy) * 0.02, 0, 100), clamp(r.integration + (50 - r.integration) * 0.01, 0, 100), r.settlement_id);
  }
}
const regionHapBonus = (sid) => { try { const r = db.prepare('SELECT r.loyalty, k.government FROM gov_regions r JOIN kingdoms k ON k.id = r.kingdom_id WHERE r.settlement_id = ?').get(sid); return r && Cat.REGION_GOVS.has(r.government) ? (r.loyalty - 55) * 0.12 : 0; } catch (_e) { __kotDev(_e); return 0; } };

// ------------------------------------------------------------------
// Aplicacao de efeitos (decretos, crises, transicoes)
// ------------------------------------------------------------------
function shiftGroups(kid, deltas) { for (const [g, d] of Object.entries(deltas || {})) db.prepare('UPDATE political_groups SET satisfaction = MAX(0, MIN(100, satisfaction + ?)) WHERE kingdom_id = ? AND group_key = ?').run(d, kid, g); }
function applyFx(kid, fx, day, notifications) {
  if (!fx) return;
  if (fx.g) shiftGroups(kid, fx.g);
  if (fx.gold) db.prepare('UPDATE resources SET gold = MAX(0, gold + ?) WHERE kingdom_id = ?').run(fx.gold, kid);
  if (fx.food) db.prepare('UPDATE resources SET food = MAX(0, food + ?) WHERE kingdom_id = ?').run(fx.food, kid);
  if (fx.know) { try { db.prepare('UPDATE tech_state SET knowledge = MAX(0, knowledge + ?) WHERE kingdom_id = ?').run(fx.know, kid); } catch (_e) { __kotDev(_e); /* noop */ } }
  if (fx.stab) db.prepare('UPDATE kingdoms SET stability = MAX(0, MIN(100, stability + ?)) WHERE id = ?').run(fx.stab, kid);
  if (fx.hap) db.prepare('UPDATE kingdoms SET happiness = MAX(0, MIN(100, happiness + ?)) WHERE id = ?').run(fx.hap, kid);
  if (fx.legit) setLegitBonus(kid, fx.legit);
  if (fx.centr) setInd(kid, 'centralization', fx.centr); if (fx.lib) setInd(kid, 'liberty', fx.lib); if (fx.part) setInd(kid, 'participation', fx.part);
  if (fx.corr) db.prepare('UPDATE politics SET corruption = MAX(0, MIN(100, corruption + ?)) WHERE kingdom_id = ?').run(fx.corr, kid);
  if (fx.pop) db.prepare('UPDATE population SET total = MAX(50, CAST(total * (1 + ? / 100.0) AS INTEGER)) WHERE kingdom_id = ?').run(fx.pop, kid);
  if (fx.army) { // LEVAS TEMPORARIAS: voltam para casa depois de N dias (tropas permanentes cobram 2 de ouro e 1 de comida por dia cada)
    const exr = db.prepare("SELECT id FROM army_units WHERE kingdom_id = ? AND unit_key = 'soldado'").get(kid); if (exr) db.prepare('UPDATE army_units SET quantity = quantity + ? WHERE id = ?').run(fx.army, exr.id); else db.prepare("INSERT INTO army_units (kingdom_id, unit_key, quantity) VALUES (?, 'soldado', ?)").run(kid, fx.army);
    const st2 = ensureState(kid); const ex2 = extraOf(st2); ex2.levies = [...(ex2.levies || []), { n: fx.army, until: day + (fx.armyDays || 120) }]; saveExtra(kid, ex2); }
  if (fx.trust) { try { db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, MIN(100, trust + ?)) WHERE kingdom_id = ?').run(fx.trust, kid); } catch (_e) { __kotDev(_e); /* noop */ } }
  if (fx.party) {
    if (fx.party.seats > 0) { const c = db.prepare('SELECT id FROM gov_parties WHERE kingdom_id = ? AND is_player = 0 AND in_coalition = 0 ORDER BY relation DESC, seats DESC LIMIT 1').get(kid); if (c) db.prepare('UPDATE gov_parties SET in_coalition = 1, relation = MIN(100, relation + 8) WHERE id = ?').run(c.id); }
    else if (fx.party.seats < 0) { const c = db.prepare('SELECT id FROM gov_parties WHERE kingdom_id = ? AND is_player = 0 AND in_coalition = 1 ORDER BY relation ASC LIMIT 1').get(kid); if (c) { db.prepare('UPDATE gov_parties SET in_coalition = 0, relation = MAX(0, relation - 10) WHERE id = ?').run(c.id); try { Politics().vacateParty(kid, c.id, null); } catch (_e) { __kotDev(_e); /* noop */ } } }
    if (fx.party.pop) db.prepare('UPDATE gov_parties SET popularity = MAX(3, MIN(80, popularity + ?)) WHERE kingdom_id = ? AND is_player = 1').run(fx.party.pop, kid);
    maybeClearOpposition(kid);
  }
  if (fx.region) { const r = fx.region; db.prepare('UPDATE gov_regions SET autonomy = MAX(0, MIN(100, autonomy + ?)), loyalty = MAX(0, MIN(100, loyalty + ?)), integration = MAX(0, MIN(100, integration + ?)) WHERE kingdom_id = ?').run(r.aut || 0, r.loy || 0, r.int || 0, kid); }
  if (fx.rel) { try { db.prepare('UPDATE religion_state SET tension = MAX(0, MIN(100, tension + ?)) WHERE kingdom_id = ?').run(fx.rel, kid); } catch (_e) { __kotDev(_e); /* noop */ } }
  if (fx.temp) { const st = ensureState(kid); const t = { ...fx.temp, until: day + fx.temp.d, id: `${fx.temp.label || 't'}:${day}` }; const list = activeTemps(st, day).filter(x => x.label !== t.label); list.push(t); db.prepare('UPDATE gov_state SET temps_json = ? WHERE kingdom_id = ?').run(JSON.stringify(list), kid); }
  if (fx.heir) { const stH = ensureState(kid); const exH = extraOf(stH); exH.heirSupport = clamp((exH.heirSupport || 0) + fx.heir, 0, 30); saveExtra(kid, exH); }
  if (fx.early && Cat.PARTY_GOVS.has(ensureState(kid).gov_key)) { try { Pol().forceElection(kid, day, notifications || []); } catch (e) { /* noop */ } }
  invalidate(kid);
}

// ------------------------------------------------------------------
// Decretos exclusivos
// ------------------------------------------------------------------
const REQ_TEXT = { religiaoEstado: 'exige uma religião de Estado' };
function decreeAvailability(kid, d, st, day) {
  const cdLeft = Math.max(0, (jget(st.cooldowns_json, {})[d.key] || 0) - day);
  if (cdLeft > 0) return { ok: false, reason: `disponível em ${cdLeft} dia(s)`, cdLeft };
  if (d.req === 'religiaoEstado' && !stateReligion(kid)) return { ok: false, reason: REQ_TEXT.religiaoEstado, cdLeft: 0 };
  return { ok: true, cdLeft: 0 };
}
function decreeChance(kid, d, opt, st) {
  let c = (opt && opt.chance) || d.chance; const pil = pillars(kid);
  c += (st.legitimacy - 50) * 0.25;
  if (d.chanceFrom === 'seats') c = coalitionSeats(kid) * 0.9 + (st.legitimacy - 50) * 0.2;
  if (d.key === 'referendo') c += (pil.povo - 50) * 0.3 + (st.participation - 50) * 0.1;
  if (d.cost && d.cost.cap === 0 && !d.bad) return 100;
  return clamp(Math.round(c), 5, 95);
}
function doDecree(kid, key, optionKey) {
  const st = ensureState(kid); const day = kDay(kid); const d = Dec.DECREE_BY_KEY[key];
  if (!d || !d.govs.includes(st.gov_key) || d.hidden) throw new Error('Este decreto não existe no seu governo atual.');
  const av = decreeAvailability(kid, d, st, day); if (!av.ok) throw new Error(`Decreto indisponível: ${av.reason}.`);
  let opt = null; if (d.options) { opt = d.options.find(o => o.key === optionKey); if (!opt) throw new Error('Escolha uma das opções do decreto.'); }
  const cost = d.cost || {}; const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  if (st.capital < (cost.cap || 0)) throw new Error(`Capital político insuficiente (${Math.floor(st.capital)}/${cost.cap}).`);
  if (gold < (cost.gold || 0)) throw new Error(`Faltam 💰 ${Math.ceil((cost.gold || 0) - gold)} para este decreto.`);
  const cds = jget(st.cooldowns_json, {}); const notifications = [];
  // aprovacao do orgao do regime (decretos "maiores")
  let ap = null; const cat = d.major ? 'decreto_maior' : null;
  if (cat) { ap = approve(kid, cat, `o decreto "${d.name}"`); }
  db.prepare('UPDATE gov_state SET capital = capital - ? WHERE kingdom_id = ?').run(cost.cap || 0, kid);
  if (ap && !ap.ok) { cds[key] = day + 15; db.prepare('UPDATE gov_state SET cooldowns_json = ? WHERE kingdom_id = ?').run(JSON.stringify(cds), kid); return { ok: false, rejected: true, message: `🚫 ${ap.message}`, lines: ap.lines, chance: null }; }
  if (cost.gold) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost.gold, kid);
  const good = opt ? opt.good : d.good, bad = opt ? opt.bad : d.bad; const chance = decreeChance(kid, d, opt, st);
  const roll = ri(1, 100); const ok = !bad || roll <= chance; const fx = ok ? good : bad;
  cds[key] = day + d.cd; db.prepare('UPDATE gov_state SET cooldowns_json = ? WHERE kingdom_id = ?').run(JSON.stringify(cds), kid);
  if (fx) applyFx(kid, fx, day, notifications);
  const msg = `${d.icon} ${d.name}${opt ? ' — ' + opt.label : ''}: ${fx ? fx.t : ''}${bad ? ` (sorteio ${roll} ${ok ? '≤' : '>'} ${chance}%)` : ''}`;
  hist(kid, day, ok ? d.icon : '⚠️', msg); invalidate(kid);
  return { ok, rejected: false, message: `${ok ? '✅' : '❌'} ${msg}`, chance, roll, lines: ap ? ap.lines : [], notifications };
}

// ------------------------------------------------------------------
// Crises politicas
// ------------------------------------------------------------------
function crisisCtx(kid) {
  const st = ensureState(kid); const pil = pillars(kid); const k = db.prepare('SELECT stability, happiness FROM kingdoms WHERE id = ?').get(kid);
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kid); const r = risks(kid, st, pil); const m = getModifiers(kid); const day = kDay(kid);
  let debtRatio = 0; try { debtRatio = Budget().debtRatio(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  return { debtRatio, legit: st.legitimacy, pillars: pil, hap: k.happiness, stab: k.stability, corr: pol ? pol.corruption : 15, lib: st.liberty, part: st.participation, centr: st.centralization, opposition: !!st.opposition, seats: coalitionSeats(kid), coupRisk: r.coup, regionLoyAvg: regionAvg(kid), religiaoEstado: stateReligion(kid), shield: m.shield > 0, sinceElectionDays: day - st.last_election_day };
}
function spawnCrisis(kid, day, notifications) {
  const st = ensureState(kid); const P = profileOf(st.gov_key);
  const pend = db.prepare("SELECT COUNT(*) c FROM gov_crises WHERE kingdom_id = ? AND status = 'pendente'").get(kid).c;
  if (pend >= 2 || day - st.last_crisis_day < 45) return;
  const c = crisisCtx(kid); const kinds = [...new Set([...P.crises, 'crise_legitimidade', 'crise_divida'])]; if (c.debtRatio > 1.2) { kinds.splice(kinds.indexOf('crise_divida'), 1); kinds.unshift('crise_divida'); } // dívida alta tem prioridade
  for (const kind of (c.debtRatio > 1.2 ? kinds : kinds.sort(() => rnd() - 0.5))) {
    const def = Dec.CRISES[kind]; if (!def || !def.cond(c)) continue;
    if (db.prepare("SELECT 1 FROM gov_crises WHERE kingdom_id = ? AND kind = ? AND status = 'pendente'").get(kid, kind)) continue;
    const p = def.p * 0.35 * (getModifiers(kid).shield > 0 ? 0.5 : 1); if (rnd() >= p) continue;
    db.prepare('INSERT INTO gov_crises (kingdom_id, kind, day, deadline_day, factors_json) VALUES (?,?,?,?,?)').run(kid, kind, day, day + 25, JSON.stringify(def.why(c)));
    db.prepare('UPDATE gov_state SET last_crisis_day = ? WHERE kingdom_id = ?').run(day, kid);
    hist(kid, day, def.icon, `${def.name}: ${def.why(c).join('; ')}.`);
    notifications.push({ icon: def.icon, category: 'alert', message: `${def.icon} ${def.name}! (${def.why(c).join('; ')}). Decida em 25 dias — aba Governo.` }); return;
  }
}
function resolveCrisis(kid, id, optKey) {
  const row = db.prepare("SELECT * FROM gov_crises WHERE id = ? AND kingdom_id = ? AND status = 'pendente'").get(id, kid); if (!row) throw new Error('Crise não encontrada ou já resolvida.');
  const def = Dec.CRISES[row.kind]; const opt = def.options.find(o => o.key === optKey); if (!opt) throw new Error('Opção inválida.');
  const day = kDay(kid); const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  if ((opt.cost.gold || 0) > gold) throw new Error(`Esta opção custa 💰 ${opt.cost.gold} (faltam ${Math.ceil(opt.cost.gold - gold)}).`);
  if (opt.cost.gold) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(opt.cost.gold, kid);
  const st = ensureState(kid); const chance = clamp(Math.round(opt.chance + (opt.chance < 100 ? (st.legitimacy - 50) * 0.2 : 0)), 5, 95); const roll = ri(1, 100); const ok = opt.chance >= 100 || roll <= chance;
  const fx = ok ? opt.good : (opt.bad || opt.good); const notes = []; applyFx(kid, fx, day, notes);
  if (fx.debtCut) db.prepare('UPDATE gov_budget SET debt = debt * (1 - ?) WHERE kingdom_id = ?').run(fx.debtCut, kid);
  const msg = `${def.name} — ${opt.label}: ${fx.t}${opt.chance < 100 ? ` (sorteio ${roll} ${ok ? '≤' : '>'} ${chance}%)` : ''}`;
  db.prepare("UPDATE gov_crises SET status = 'resolvida', outcome = ? WHERE id = ?").run(msg, id); hist(kid, day, ok ? '✅' : '❌', msg); invalidate(kid);
  return { ok, message: `${ok ? '✅' : '❌'} ${msg}` };
}
function expireCrises(kid, day, notifications) {
  for (const c of db.prepare("SELECT * FROM gov_crises WHERE kingdom_id = ? AND status = 'pendente' AND deadline_day <= ?").all(kid, day)) {
    const def = Dec.CRISES[c.kind]; applyFx(kid, def.fail, day, notifications);
    db.prepare("UPDATE gov_crises SET status = 'expirada', outcome = ? WHERE id = ?").run(`Sem decisão: ${def.fail.t}`, c.id); hist(kid, day, def.icon, `${def.name}: sem decisão. ${def.fail.t}`);
    notifications.push({ icon: def.icon, category: 'warning', message: `${def.icon} ${def.name}: sem decisão, a crise se resolveu sozinha. ${def.fail.t}` });
  }
}

// ------------------------------------------------------------------
// Ideal do governo
// ------------------------------------------------------------------
function idealMetrics(kid) {
  const st = ensureState(kid); const pil = pillars(kid); const day = kDay(kid); const m = { ...Camp().metrics(kid, day) };
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kid);
  Object.assign(m, { legit: st.legitimacy, part: st.participation, lib: st.liberty, centr: st.centralization, corr: pol ? pol.corruption : 15, stab: m.stability, hap: m.happiness, seats: coalitionSeats(kid), regionLoyalty: regionAvg(kid) });
  for (const [k, v] of Object.entries(pil)) m['p_' + k] = v; return m;
}
function checkIdeal(kid, day, notifications) {
  const st = ensureState(kid); if (st.ideal_claimed) return; const P = profileOf(st.gov_key); const r = Camp().evalReqs(P.ideal.reqs, idealMetrics(kid));
  if (!r.met) return; db.prepare('UPDATE gov_state SET ideal_claimed = 1 WHERE kingdom_id = ?').run(kid);
  db.prepare('UPDATE campaign_state SET prestige = prestige + ? WHERE kingdom_id = ?').run(P.ideal.reward.prestige, kid); db.prepare('UPDATE resources SET gold = gold + ? WHERE kingdom_id = ?').run(P.ideal.reward.gold, kid);
  hist(kid, day, '🏅', `Ideal do governo alcançado: ${P.ideal.name}.`); notifications.push({ icon: '🏅', category: 'success', message: `🏅 IDEAL DO GOVERNO alcançado: ${P.ideal.name}! +${P.ideal.reward.prestige} prestígio e 💰 ${P.ideal.reward.gold}.` });
}

// ------------------------------------------------------------------
// Mudanca de regime
// ------------------------------------------------------------------
function regimeOptions(kid) {
  const st = ensureState(kid); const day = kDay(kid); const pil = pillars(kid); const all = GovList.GOVERNMENTS.map(g => g.key);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; const sinceDays = day - st.regime_since_day;
  return Object.entries(Dec.TRANSITIONS).map(([key, t]) => {
    let targets = (t.to || all).filter(x => x !== st.gov_key); if (t.anyTarget) targets = all.filter(x => x !== st.gov_key);
    const reasons = [];
    if (t.from && !t.from.includes(st.gov_key)) reasons.push('indisponível a partir do seu regime atual');
    if (t.minLegit && st.legitimacy < t.minLegit) reasons.push(`exige legitimidade ${t.minLegit}+ (você: ${Math.round(st.legitimacy)})`);
    if (t.maxLegit !== undefined && st.legitimacy > t.maxLegit) reasons.push(`só ocorre com legitimidade até ${t.maxLegit} (você: ${Math.round(st.legitimacy)})`);
    if (t.minPillar && pil[t.minPillar[0]] < t.minPillar[1]) reasons.push(`exige apoio de ${t.minPillar[0]} ${t.minPillar[1]}+ (você: ${Math.round(pil[t.minPillar[0]])})`);
    if (st.capital < (t.cost.cap || 0)) reasons.push(`capital político ${Math.floor(st.capital)}/${t.cost.cap}`);
    if (gold < (t.cost.gold || 0)) reasons.push(`faltam 💰 ${Math.ceil(t.cost.gold - gold)}`);
    if (sinceDays < 3 * YEAR_DAYS) reasons.push(`o regime atual tem só ${sinceDays} dias (mínimo ${3 * YEAR_DAYS}, 3 anos)`);
    return { key, name: t.name, icon: t.icon, desc: t.desc, cost: t.cost, chance: clamp(Math.round(t.chance + (key === 'revolucao' ? (40 - st.legitimacy) * 0.5 : (st.legitimacy - 50) * 0.3)), 5, 95), targets: targets.map(k => ({ key: k, name: govName(k) })), available: reasons.length === 0, reasons };
  });
}
function changeRegime(kid, pathKey, target) {
  const opts = regimeOptions(kid); const o = opts.find(x => x.key === pathKey); if (!o) throw new Error('Caminho inválido.');
  if (!o.available) throw new Error('Indisponível: ' + o.reasons.join('; ') + '.'); if (!o.targets.some(t => t.key === target)) throw new Error('Regime de destino inválido para este caminho.');
  const T = Dec.TRANSITIONS[pathKey]; const day = kDay(kid); const st = ensureState(kid);
  db.prepare('UPDATE gov_state SET capital = capital - ? WHERE kingdom_id = ?').run(T.cost.cap || 0, kid); if (T.cost.gold) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(T.cost.gold, kid);
  const roll = ri(1, 100); const ok = roll <= o.chance; const notes = [];
  if (!ok) { applyFx(kid, T.onFail, day, notes); hist(kid, day, '❌', `${T.name} fracassou: ${T.onFail.t}`); return { ok: false, message: `❌ ${T.name} fracassou (sorteio ${roll} > ${o.chance}%): ${T.onFail.t}` }; }
  const from = st.gov_key; const P = profileOf(target); applyFx(kid, T.onOk, day, notes);
  db.prepare('UPDATE kingdoms SET government = ? WHERE id = ?').run(target, kid);
  db.prepare('UPDATE gov_state SET gov_key = ?, legitimacy = 40, centralization = ?, liberty = ?, participation = ?, capital = 30, opposition = 0, opposition_until = 0, temps_json = ?, cooldowns_json = ?, ideal_claimed = 0, regime_since_day = ?, last_election_day = ?, extra_json = ? WHERE kingdom_id = ?')
    .run(target, (st.centralization + P.base.c) / 2, (st.liberty + P.base.l) / 2, (st.participation + P.base.p) / 2, '[]', '{}', day, day, '{}', kid);
  const tax = db.prepare('SELECT tax_rate FROM kingdoms WHERE id = ?').get(kid).tax_rate; if (tax > P.caps.tax) db.prepare('UPDATE kingdoms SET tax_rate = ? WHERE id = ?').run(P.caps.tax, kid);
  if (!Cat.PARTY_GOVS.has(target)) db.prepare('DELETE FROM gov_parties WHERE kingdom_id = ?').run(kid);
  invalidate(kid); ensureState(kid);
  try { World().recognize(kid, from, target, []); } catch (err) { console.error('recognize', err.message); }
  hist(kid, day, T.icon, `MUDANÇA DE REGIME: ${govName(from)} → ${govName(target)} (${T.name}).`);
  try { db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, E().getYear(day), T.icon, `O reino mudou de regime: ${govName(from)} → ${govName(target)}.`, 'politica'); } catch (_e) { __kotDev(_e); /* noop */ }
  return { ok: true, message: `${T.icon} ${T.name} bem-sucedida (sorteio ${roll} ≤ ${o.chance}%): o reino agora é ${govName(target)}. A legitimidade começa baixa (40) e as instituições foram refeitas.` };
}

// ------------------------------------------------------------------
// Tick diario
// ------------------------------------------------------------------
function advanceDay(kid, day) {
  const notifications = []; const st = ensureState(kid); if (!st) return notifications; const P = profileOf(st.gov_key);
  // capital politico
  const regen = P.caps.regen * (1 + (st.legitimacy - 50) / 250);
  const temps = jget(st.temps_json, []); const alive = temps.filter(t => t.until > day);
  db.prepare('UPDATE gov_state SET capital = MIN(100, capital + ?), temps_json = ? WHERE kingdom_id = ?').run(regen, alive.length === temps.length ? st.temps_json : JSON.stringify(alive), kid);
  if (alive.length !== temps.length) invalidate(kid);
  if (st.opposition && st.opposition_until && day >= st.opposition_until) db.prepare('UPDATE gov_state SET opposition = 0, opposition_until = 0 WHERE kingdom_id = ?').run(kid);
  if (day % 5 === 0) { const ex = extraOf(st); if (ex.levies && ex.levies.some(l => l.until <= day)) { let back = 0; ex.levies = ex.levies.filter(l => { if (l.until <= day) { back += l.n; return false; } return true; }); const cur = db.prepare("SELECT id, quantity FROM army_units WHERE kingdom_id = ? AND unit_key = 'soldado'").get(kid); if (cur) db.prepare('UPDATE army_units SET quantity = MAX(0, quantity - ?) WHERE id = ?').run(Math.min(back, cur.quantity), cur.id); saveExtra(kid, ex); if (back) notifications.push({ icon: '🛡️', category: 'info', message: `As levas (${back} soldados) terminaram o serviço e voltaram para casa.` }); } }
  try { Budget().tick(kid, day, notifications); } catch (err) { console.error('budget.tick', err.message); }
  if (day % 10 === 0) { try { Factions().tick(kid, day, notifications); } catch (err) { console.error('factions.tick', err.message); } }
  try { World().worldTick(kid, day, notifications); } catch (err) { console.error('world.tick', err.message); }
  if (day % 5 === 0) { updateIndicators(kid, day); invalidate(kid); }
  if (day % 10 === 0) {
    ensureRegions(kid, st.gov_key); updateRegions(kid); if (Cat.PARTY_GOVS.has(st.gov_key)) { updateParties(kid); try { Politics().tickParties(kid, day, notifications); } catch (e) { console.error('tickParties', e.message); } maybeClearOpposition(kid); }
    expireCrises(kid, day, notifications); spawnCrisis(kid, day, notifications); checkIdeal(kid, day, notifications);
    // teto de imposto do regime
    const k = db.prepare('SELECT tax_rate FROM kingdoms WHERE id = ?').get(kid); if (k.tax_rate > P.caps.tax) { db.prepare('UPDATE kingdoms SET tax_rate = ? WHERE id = ?').run(P.caps.tax, kid); notifications.push({ icon: '⚖️', category: 'warning', message: `O imposto foi reduzido para ${P.caps.tax}% (teto do regime: ${govName(st.gov_key)}).` }); }
  }
  // voto de confianca anual (parlamentarismo)
  if (st.gov_key === 'parlamentarismo' && day - st.last_confidence_day >= YEAR_DAYS && day > YEAR_DAYS) {
    db.prepare('UPDATE gov_state SET last_confidence_day = ? WHERE kingdom_id = ?').run(day, kid);
    if (coalitionSeats(kid) < 50) { db.prepare("INSERT INTO gov_crises (kingdom_id, kind, day, deadline_day, factors_json) VALUES (?,?,?,?,?)").run(kid, 'crise_gabinete', day, day + 25, JSON.stringify([`cadeiras da coalizão ${coalitionSeats(kid)}`])); notifications.push({ icon: '🗂️', category: 'alert', message: '🗂️ Voto de confiança: sua coalizão não tem maioria! O gabinete está em risco (aba Governo).' }); }
  }
  return notifications;
}

// ------------------------------------------------------------------
// Visao para o jogador
// ------------------------------------------------------------------
const EXPLAIN = {
  legit: { title: 'Legitimidade', what: 'Quanto o regime é reconhecido como legítimo pelos grupos que o sustentam.', how: 'Média dos pilares de apoio ponderada pelo que importa em CADA governo (ex.: militares na ditadura, povo na democracia direta), mais bônus de decretos, menos corrupção e oposição.', up: 'Satisfazer os pilares que pesam no seu regime; decretos de legitimidade.', down: 'Corrupção, derrota eleitoral, repressão do povo, escândalos.', affects: 'Estabilidade, chance dos decretos, aprovações, crises e golpes.' },
  capital: { title: 'Capital político', what: 'A capacidade de agir politicamente: cada decreto consome capital.', how: 'Regenera por dia conforme o regime (autocracias mais rápido, democracias mais lento) e cresce com a legitimidade.', up: 'Esperar; legitimidade alta.', down: 'Decretos e mudanças de regime.', affects: 'Quantos decretos você pode fazer.' },
  centr: { title: 'Centralização', what: 'Quanto o poder está concentrado no centro.', how: 'Muda com decretos e tende ao padrão do regime.', up: 'Decretos de centralização.', down: 'Autonomia regional, privilégios.', affects: 'Velocidade das decisões e lealdade das regiões.' },
  lib: { title: 'Liberdade política', what: 'Espaço para oposição, imprensa e debate.', how: 'Censura, vigilância e repressão a derrubam.', up: 'Reformas, debates.', down: 'Censura, vigilância.', affects: 'Crises (protestos), fuga de talentos, dados falsos.' },
  part: { title: 'Participação popular', what: 'Quanto o povo participa das decisões.', how: 'Referendos, assembleias e organizações aumentam.', up: 'Assembleias, referendos.', down: 'Censura, decretos autoritários.', affects: 'Aprovações populares e legitimidade nas democracias.' },
  coup: { title: 'Risco de golpe', what: 'Chance relativa de militares ou elites derrubarem o governo.', how: 'Cresce com baixo apoio militar, baixa legitimidade e corrupção.', up: '—', down: 'Donativos aos generais, expurgos, mais legitimidade.', affects: 'Crises de golpe e conspiração.' },
  revolt: { title: 'Risco de revolta', what: 'Chance de o povo se levantar.', how: 'Baixo apoio do povo e felicidade baixa.', up: '—', down: 'Atender o povo; festivais; reformas.', affects: 'Protestos, greves, revoltas.' },
  constitutional: { title: 'Risco de crise constitucional', what: 'Chance de choque entre instituições.', how: 'Baixa legitimidade e oposição no poder.', up: '—', down: 'Negociação e reformas.', affects: 'Impasses e crises institucionais.' },
};
function getView(kid) {
  const st = ensureState(kid); const day = kDay(kid); const P = profileOf(st.gov_key); const g = GovList.getGovernment(st.gov_key) || { name: st.gov_key, icon: '🏛️' };
  const pil = pillars(kid); const m = getModifiers(kid); const L = limits(kid); const cds = jget(st.cooldowns_json, {});
  const decrees = Dec.DECREES.filter(d => d.govs.includes(st.gov_key) && !d.hidden).map(d => {
    const av = decreeAvailability(kid, d, st, day); const cat = d.major ? 'decreto_maior' : null; const apr = cat ? approvalPct(kid, cat) : null;
    return { key: d.key, name: d.name, icon: d.icon, desc: d.desc, cost: d.cost, cd: d.cd, cdLeft: av.cdLeft, available: av.ok && st.capital >= (d.cost.cap || 0), reason: av.ok ? (st.capital < (d.cost.cap || 0) ? `capital político ${Math.floor(st.capital)}/${d.cost.cap}` : null) : av.reason, chance: d.bad || d.options ? decreeChance(kid, d, d.options ? d.options[0] : null, st) : 100, risky: !!(d.bad || (d.options && d.options[0].bad)), options: d.options ? d.options.map(o => ({ key: o.key, label: o.label })) : null, approval: apr ? { body: apr.body, pct: apr.pct } : null, major: !!d.major };
  });
  const parties = Cat.PARTY_GOVS.has(st.gov_key) ? db.prepare('SELECT id, name, icon, leader, candidate, charisma, relation, scandal, campaign_bonus, planks_json, popularity, seats, is_player, in_coalition FROM gov_parties WHERE kingdom_id = ? ORDER BY seats DESC').all(kid).map(p => ({ ...p, popularity: Math.round(p.popularity * 10) / 10, relation: Math.round(p.relation), charisma: Math.round(p.charisma), planks: JSON.parse(p.planks_json || '[]'), isPlayer: !!p.is_player, inCoalition: !!p.in_coalition || !!p.is_player })) : null;
  const regions = db.prepare('SELECT r.*, s.name, s.is_capital FROM gov_regions r JOIN settlements s ON s.id = r.settlement_id WHERE r.kingdom_id = ? ORDER BY s.is_capital DESC, s.id').all(kid).map(r => ({ id: r.settlement_id, name: r.name, isCapital: !!r.is_capital, autonomy: Math.round(r.autonomy), loyalty: Math.round(r.loyalty), integration: Math.round(r.integration) }));
  const crises = db.prepare("SELECT * FROM gov_crises WHERE kingdom_id = ? ORDER BY (status = 'pendente') DESC, id DESC LIMIT 12").all(kid).map(c => { const def = Dec.CRISES[c.kind]; return { id: c.id, kind: c.kind, name: def.name, icon: def.icon, desc: def.desc, status: c.status, factors: jget(c.factors_json, []), daysLeft: Math.max(0, c.deadline_day - day), outcome: c.outcome, options: c.status === 'pendente' ? def.options.map(o => ({ key: o.key, label: o.label, cost: o.cost.gold || 0, chance: o.chance })) : [] }; });
  const ideal = Camp().evalReqs(P.ideal.reqs, idealMetrics(kid));
  const pop = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kid);
  return { key: st.gov_key, name: g.name, icon: g.icon, day, profile: { tag: P.tag, summary: P.summary, powers: P.powers, limits: P.limits, institutions: P.institutions, succession: P.succession, style: P.style, hard: P.hard, win: P.win },
    warnings: [...(st.gov_key === 'teocracia' && !stateReligion(kid) ? ['Sem religião de Estado: legitimidade −15 e estabilidade −3 (defina uma na aba Fé e Religiões).'] : []), ...(st.opposition ? ['Você está na oposição: aprovações −30 pontos.'] : []), ...(db.prepare('SELECT corruption c FROM politics WHERE kingdom_id = ?').get(kid) || { c: 0 }).c > 35 ? ['Corrupção alta drena a renda do reino.'] : []],
    state: { capital: Math.floor(st.capital), regen: Math.round(P.caps.regen * (1 + (st.legitimacy - 50) / 250) * 100) / 100, legitimacy: Math.round(st.legitimacy), centralization: Math.round(st.centralization), liberty: Math.round(st.liberty), participation: Math.round(st.participation), corruption: Math.round(pop ? pop.corruption : 15), opposition: !!st.opposition, oppositionLeft: st.opposition ? Math.max(0, st.opposition_until - day) : 0, sinceDays: day - st.regime_since_day },
    pillars: Cat.PILLARS.map((p, i) => ({ key: p.key, name: p.name, icon: p.icon, value: Math.round(pil[p.key]), weight: Math.round(P.w[i] * 100) })),
    risks: risks(kid, st, pil), limits: { taxCap: L.taxCap, armyCap: L.armyCap, armyPct: L.armyPct, armyMult: L.armyMult, researchMult: Math.round(L.researchMult * 100) / 100, approvalBody: L.approvalBody, approvalCats: L.approvalCats, election: P.election },
    modifiers: { goldPct: Math.round(m.goldPct * 10) / 10, foodPct: Math.round(m.foodPct * 10) / 10, happiness: Math.round(m.happiness * 10) / 10, stability: Math.round(m.stability * 10) / 10, researchPct: m.researchPct }, temps: activeTemps(st, day).map(t => ({ label: t.label, daysLeft: t.until - day, goldPct: t.goldPct, foodPct: t.foodPct, hap: t.hap, stab: t.stab, res: t.res, appr: t.appr, army: t.army, shield: t.shield })),
    decrees, parties, coalitionSeats: parties ? coalitionSeats(kid) : null, regions, crises, ideal: { name: P.ideal.name, reqs: ideal.items, pct: ideal.pct, claimed: !!st.ideal_claimed, reward: P.ideal.reward }, regime: regimeOptions(kid),
    cabinet: Budget().view(kid),
    politics: Politics().view(kid),
    factions: Factions().view(kid), military: World().militaryView(kid), world: World().worldView(kid),
    regimeVictory: (() => { try { const vv = World().victoryFor(st.gov_key); const r = Camp().evalReqs(vv.reqs, idealMetrics(kid)); return { name: vv.name, icon: vv.icon, desc: vv.desc, holdDays: vv.holdDays, pct: r.pct, items: r.items }; } catch (_e) { __kotDev(_e); return null; } })(),
    history: db.prepare('SELECT day, icon, title FROM gov_history WHERE kingdom_id = ? ORDER BY id DESC LIMIT 40').all(kid), explain: EXPLAIN };
}
function catalogView() {
  return GovList.GOVERNMENTS.map(g => { const P = profileOf(g.key); const decs = Dec.DECREES.filter(d => d.govs.includes(g.key));
    return { key: g.key, name: g.name, icon: g.icon, category: g.category, tag: P.tag, summary: P.summary, powers: P.powers, limits: P.limits, institutions: P.institutions, succession: P.succession, style: P.style, hard: P.hard, win: P.win, ideal: P.ideal.name,
      caps: { tax: P.caps.tax, armyPct: P.caps.army, regen: P.caps.regen, research: P.caps.research }, approval: P.approval ? { body: P.approval.body, cats: P.approval.cats } : null, election: P.election, base: P.base,
      topPillars: P.w.map((w, i) => [Cat.PILLARS[i], w]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, w]) => ({ name: p.name, icon: p.icon, weight: Math.round(w * 100) })), decrees: decs.map(d => ({ name: d.name, icon: d.icon })), crises: P.crises.map(c => Dec.CRISES[c] ? Dec.CRISES[c].name : c) };
  });
}

function extraMetrics(kid) {
  const st = ensureState(kid); const pil = pillars(kid); const pol = db.prepare('SELECT corruption c FROM politics WHERE kingdom_id = ?').get(kid); const k = db.prepare('SELECT stability, happiness FROM kingdoms WHERE id = ?').get(kid);
  const m = { legit: st.legitimacy, part: st.participation, lib: st.liberty, centr: st.centralization, corr: pol ? pol.c : 15, stab: k.stability, hap: k.happiness, seats: coalitionSeats(kid), regionLoyalty: regionAvg(kid) };
  for (const [pk, v] of Object.entries(pil)) m['p_' + pk] = v; return m;
}
const milUpkeepMult = (kid) => { try { return World().milUpkeep(kid); } catch (_e) { __kotDev(_e); return 1; } };
const updatePartiesPublic = (kid) => updateParties(kid);
const maybeClearOppositionPublic = (kid) => maybeClearOpposition(kid);
module.exports = { extraMetrics, milUpkeepMult, updatePartiesPublic, maybeClearOppositionPublic, invalidateMods, ensureState, advanceDay, getModifiers, getView, catalogView, doDecree, resolveCrisis, changeRegime, regimeOptions, approve, requireApproval, approvalPct, checkTax, checkWar, checkRecruit, limits, researchMult, regionHapBonus, onElection, electionDue, coalitionSeats, pillars, legitTarget, setLegitBonus, applyFx, ensureRegions, ensureParties };
