require('../database/dev');
// game/govBudget.js — Etapa 36: gabinete (ministérios com ministros reais), orçamento anual, dívida pública e auditoria.
// O MODO de escolher ministros e de aprovar o orçamento muda com o governo.

const db = require('../database/db');
const Gov = () => require('./govEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const rnd = Math.random; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const YEAR_DAYS = 80;
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;

const MINISTRIES = {
  economia: { name: 'Ministério da Economia', icon: '💰', attrs: ['administracao', 'comercio'], text: 'renda do reino' },
  guerra: { name: 'Ministério da Guerra', icon: '⚔️', attrs: ['combate', 'estrategia'], text: 'teto do exército' },
  justica: { name: 'Ministério da Justiça', icon: '⚖️', attrs: ['administracao', 'lideranca'], text: 'combate à corrupção e estabilidade' },
  ciencia: { name: 'Ministério da Ciência', icon: '🔬', attrs: ['conhecimento', 'engenharia'], text: 'velocidade de pesquisa' },
  exteriores: { name: 'Ministério das Relações Exteriores', icon: '🕊️', attrs: ['diplomacia'], text: 'confiança dos outros reinos' },
  infraestrutura: { name: 'Ministério da Infraestrutura', icon: '🛤️', attrs: ['construcao', 'engenharia'], text: 'comida e renda' },
  saude: { name: 'Ministério da Saúde', icon: '🏥', attrs: ['medicina'], text: 'felicidade' },
  religiao: { name: 'Ministério da Religião', icon: '⛪', attrs: ['religiao'], text: 'estabilidade espiritual' },
  regioes: { name: 'Ministério das Regiões', icon: '🗺️', attrs: ['lideranca', 'diplomacia'], text: 'lealdade regional' },
};
const SEVEN = ['economia', 'guerra', 'justica', 'ciencia', 'exteriores', 'infraestrutura', 'saude'];
// method: livre (o governante escolhe) | coalizao (cada cargo vai para um partido da coalizão) | conselho (o órgão aprova) | comissao (sem ministros)
const CABINET = {
  democracia_direta: { method: 'conselho', ministries: ['economia', 'justica', 'saude', 'infraestrutura', 'ciencia'] },
  democracia_representativa: { method: 'coalizao', ministries: SEVEN },
  presidencialismo: { method: 'livre', ministries: SEVEN },
  parlamentarismo: { method: 'coalizao', ministries: SEVEN },
  semipresidencialismo: { method: 'coalizao', ministries: SEVEN },
  ditadura: { method: 'livre', ministries: ['economia', 'guerra', 'justica', 'exteriores', 'infraestrutura'], mult: { guerra: 1.2 } },
  totalitarismo: { method: 'livre', ministries: ['economia', 'guerra', 'justica', 'ciencia', 'infraestrutura', 'saude'], mult: { guerra: 1.2 } },
  monarquia_absoluta: { method: 'livre', ministries: ['economia', 'guerra', 'justica', 'exteriores', 'religiao', 'infraestrutura'] },
  monarquia_constitucional: { method: 'coalizao', ministries: SEVEN },
  monarquia_eletiva: { method: 'livre', ministries: ['economia', 'guerra', 'justica', 'exteriores', 'religiao'] },
  aristocracia: { method: 'conselho', ministries: ['economia', 'guerra', 'justica', 'exteriores', 'infraestrutura'] },
  plutocracia: { method: 'conselho', ministries: ['economia', 'justica', 'exteriores', 'infraestrutura', 'ciencia'], mult: { economia: 1.25 } },
  teocracia: { method: 'conselho', ministries: ['economia', 'justica', 'religiao', 'saude', 'ciencia'], mult: { religiao: 1.4, ciencia: 0.8 } },
  tecnocracia: { method: 'conselho', ministries: ['economia', 'ciencia', 'infraestrutura', 'saude', 'justica', 'exteriores'], mult: { ciencia: 1.3, infraestrutura: 1.15 } },
  cleptocracia: { method: 'livre', ministries: ['economia', 'guerra', 'justica', 'exteriores', 'infraestrutura'] },
  republica: { method: 'coalizao', ministries: SEVEN },
  federacao: { method: 'coalizao', ministries: ['economia', 'guerra', 'justica', 'exteriores', 'infraestrutura', 'saude', 'regioes'] },
  anarquia: { method: 'comissao', ministries: ['economia', 'saude', 'infraestrutura', 'regioes'] },
  imperio: { method: 'livre', ministries: ['economia', 'guerra', 'justica', 'exteriores', 'infraestrutura', 'regioes'], mult: { guerra: 1.2, infraestrutura: 1.2 } },
};
const METHOD_TEXT = { livre: 'O governante nomeia livremente quem quiser.', coalizao: 'Cada ministério vai para um partido da coalizão; sem cargos, aliados abandonam o governo.', conselho: 'O órgão do regime precisa aprovar cada nomeação (com sorteio).', comissao: 'Sem ministros: comissões comunitárias tocam cada área (qualidade fixa).' };
const BASE = { economia: { goldPct: 4 }, guerra: { armyPct: 8 }, justica: { stability: 1.0 }, ciencia: { researchPct: 10 }, exteriores: {}, infraestrutura: { foodPct: 3, goldPct: 1 }, saude: { happiness: 2 }, religiao: { stability: 1.5 }, regioes: {} };
const cfgOf = (gov) => CABINET[gov] || CABINET.monarquia_absoluta;
const govOf = (kid) => db.prepare('SELECT government g FROM kingdoms WHERE id = ?').get(kid).g;

function ensureBudget(kid) {
  let b = db.prepare('SELECT * FROM gov_budget WHERE kingdom_id = ?').get(kid);
  const cfg = cfgOf(govOf(kid));
  if (!b) { const eq = {}; cfg.ministries.forEach(m => { eq[m] = Math.round(100 / cfg.ministries.length) / 100; }); db.prepare('INSERT INTO gov_budget (kingdom_id, alloc_json) VALUES (?, ?)').run(kid, JSON.stringify(eq)); b = db.prepare('SELECT * FROM gov_budget WHERE kingdom_id = ?').get(kid); }
  let alloc = jget(b.alloc_json, {}); let changed = false;
  for (const m of Object.keys(alloc)) if (!cfg.ministries.includes(m)) { delete alloc[m]; changed = true; }
  for (const m of cfg.ministries) if (alloc[m] === undefined) { alloc[m] = 0; changed = true; }
  if (changed) { const sum = Object.values(alloc).reduce((a, c) => a + c, 0) || 1; for (const m of Object.keys(alloc)) alloc[m] = Math.round(alloc[m] / sum * 100) / 100; db.prepare('UPDATE gov_budget SET alloc_json = ? WHERE kingdom_id = ?').run(JSON.stringify(alloc), kid); b = db.prepare('SELECT * FROM gov_budget WHERE kingdom_id = ?').get(kid); }
  return b;
}
const annualIncome = (b) => b.income_ema * YEAR_DAYS;
const debtLimit = (kid, b) => { const st = db.prepare('SELECT legitimacy l FROM gov_state WHERE kingdom_id = ?').get(kid); return Math.round(annualIncome(b) * 0.6 * clamp((st ? st.l : 55) / 60, 0.4, 1.4)); };
const debtRatio = (kid) => { const b = ensureBudget(kid); return b.debt / Math.max(1, annualIncome(b)); };

// ---------------- ministros ----------------
function competenceOfCharacter(ch, ministry) {
  const a = jget(ch.attributes_json, {}); const keys = MINISTRIES[ministry].attrs; const vals = keys.map(k => Number(a[k])).filter(Number.isFinite);
  return vals.length ? Math.round(vals.reduce((x, y) => x + y, 0) / vals.length) : 40;
}
function candidates(kid, ministry) {
  const taken = new Set(db.prepare('SELECT character_id FROM gov_ministers WHERE kingdom_id = ? AND character_id IS NOT NULL').all(kid).map(r => r.character_id));
  return db.prepare("SELECT id, name, role, icon, age, loyalty, attributes_json FROM characters WHERE kingdom_id = ? AND COALESCE(status,'vivo') NOT IN ('falecido','emigrou','desaparecido') AND COALESCE(age,30) >= 16 AND role NOT LIKE 'Governante%' ORDER BY id").all(kid)
    .filter(c => !taken.has(c.id)).map(c => ({ id: c.id, name: c.name, role: c.role, icon: c.icon, age: c.age, loyalty: c.loyalty, competence: competenceOfCharacter(c, ministry) })).sort((a, b) => b.competence - a.competence).slice(0, 8);
}
function qOf(competence) { return clamp(competence / 70, 0.4, 1.5); }
function appoint(kid, ministry, { characterId, partyId } = {}) {
  const gov = govOf(kid); const cfg = cfgOf(gov); const G = Gov(); const st = G.ensureState(kid);
  if (!MINISTRIES[ministry] || !cfg.ministries.includes(ministry)) throw new Error('Este ministério não existe no seu governo.');
  if (cfg.method === 'comissao') throw new Error('Neste regime não há ministros: comissões comunitárias tocam as áreas.');
  if (st.capital < 6) throw new Error(`Capital político insuficiente (${Math.floor(st.capital)}/6).`);
  const day = kDay(kid); let name, competence, cid = null, pid = null;
  if (cfg.method === 'coalizao') {
    const p = db.prepare('SELECT * FROM gov_parties WHERE id = ? AND kingdom_id = ?').get(partyId, kid); if (!p) throw new Error('Escolha o partido que ficará com o ministério.');
    if (!p.is_player && !p.in_coalition) throw new Error('Só partidos da coalizão podem receber ministérios.');
    name = `${p.leader} (${p.name.replace('Partido ', '')})`; competence = clamp(Math.round(35 + p.charisma * 0.4 + ri(0, 25)), 20, 95); pid = p.id;
    db.prepare('UPDATE gov_parties SET relation = MIN(100, relation + 6) WHERE id = ?').run(p.id);
  } else {
    const ch = db.prepare('SELECT * FROM characters WHERE id = ? AND kingdom_id = ?').get(characterId, kid); if (!ch) throw new Error('Escolha um personagem da corte para o cargo.');
    if (db.prepare('SELECT 1 FROM gov_ministers WHERE kingdom_id = ? AND character_id = ?').get(kid, ch.id)) throw new Error('Esta pessoa já é ministra de outra pasta.');
    if (cfg.method === 'conselho') { const ap = G.requireApproval(kid, 'cargo', `a nomeação de ${ch.name}`); }
    name = ch.name; competence = competenceOfCharacter(ch, ministry); cid = ch.id;
  }
  db.prepare('UPDATE gov_state SET capital = capital - 6 WHERE kingdom_id = ?').run(kid);
  db.prepare('INSERT OR REPLACE INTO gov_ministers (kingdom_id, ministry_key, character_id, party_id, name, competence, appointed_day) VALUES (?,?,?,?,?,?,?)').run(kid, ministry, cid, pid, name, competence, day);
  G.invalidateMods(kid);
  return { message: `${MINISTRIES[ministry].icon} ${name} assumiu o ${MINISTRIES[ministry].name} (competência ${competence}).` };
}
function dismiss(kid, ministry) {
  const m = db.prepare('SELECT * FROM gov_ministers WHERE kingdom_id = ? AND ministry_key = ?').get(kid, ministry); if (!m) throw new Error('Este ministério já está vago.');
  db.prepare('DELETE FROM gov_ministers WHERE kingdom_id = ? AND ministry_key = ?').run(kid, ministry);
  if (m.party_id) db.prepare('UPDATE gov_parties SET relation = MAX(0, relation - 10) WHERE id = ?').run(m.party_id);
  Gov().invalidateMods(kid); return { message: `${m.name} foi exonerado(a) do ${MINISTRIES[ministry].name}.` };
}

// ---------------- efeitos do orçamento ----------------
function strengths(kid) {
  const gov = govOf(kid); const cfg = cfgOf(gov); const b = ensureBudget(kid); const alloc = jget(b.alloc_json, {}); const n = cfg.ministries.length || 1;
  const pol = db.prepare('SELECT corruption c FROM politics WHERE kingdom_id = ?').get(kid); const corrLoss = 1 - Math.max(0, (pol ? pol.c : 15) - 20) / 200;
  const rateF = Math.min(1.5, b.rate / 0.12); const out = {};
  const mins = Object.fromEntries(db.prepare('SELECT * FROM gov_ministers WHERE kingdom_id = ?').all(kid).map(m => [m.ministry_key, m]));
  for (const m of cfg.ministries) {
    const staffed = cfg.method === 'comissao' ? { competence: 56 } : mins[m]; if (!staffed) { out[m] = { s: 0, q: 0, vacant: true }; continue; }
    const q = cfg.method === 'comissao' ? 0.8 : qOf(staffed.competence); const f = Math.min(1.6, (alloc[m] || 0) * n);
    out[m] = { s: f * b.exec_ema * rateF * corrLoss * ((cfg.mult && cfg.mult[m]) || 1), q, vacant: false, f };
  }
  return out;
}
function effects(kid) {
  const e = { goldPct: 0, foodPct: 0, happiness: 0, stability: 0, researchPct: 0, armyPct: 0 }; const S = strengths(kid);
  for (const [m, x] of Object.entries(S)) { if (x.vacant) continue; const k = x.s * x.q; for (const [key, v] of Object.entries(BASE[m] || {})) e[key] += v * k; }
  const dr = debtRatio(kid); if (dr > 0.8) e.stability -= Math.min(6, (dr - 0.8) * 4);
  return e;
}

// ---------------- orçamento ----------------
const yearOf = (day) => Math.floor((day - 1) / YEAR_DAYS) + 1;
function setBudget(kid, rate, allocIn) {
  const G = Gov(); const gov = govOf(kid); const cfg = cfgOf(gov); const b = ensureBudget(kid); const day = kDay(kid);
  if (b.approved_year === yearOf(day)) throw new Error('O orçamento deste ano já foi aprovado. Use o orçamento emergencial ou espere o próximo ano.');
  if (b.last_rejected_year && day - b.last_rejected_year < 20) throw new Error(`O orçamento foi rejeitado há pouco. Tente de novo em ${20 - (day - b.last_rejected_year)} dia(s).`);
  rate = clamp(Number(rate), 0, 0.3); const alloc = {}; let sum = 0;
  for (const m of cfg.ministries) { alloc[m] = Math.max(0, Number((allocIn || {})[m]) || 0); sum += alloc[m]; }
  if (sum <= 0) throw new Error('Distribua o orçamento entre os ministérios.'); for (const m of cfg.ministries) alloc[m] = Math.round(alloc[m] / sum * 100) / 100;
  const ap = G.approve(kid, 'orcamento', 'o orçamento do ciclo');
  if (!ap.ok) { db.prepare('UPDATE gov_budget SET last_rejected_year = ? WHERE kingdom_id = ?').run(day, kid); return { ok: false, message: `🚫 ${ap.message} O orçamento anterior continua em vigor (duodécimos).`, lines: ap.lines }; }
  db.prepare('UPDATE gov_budget SET rate = ?, alloc_json = ?, approved_year = ? WHERE kingdom_id = ?').run(rate, JSON.stringify(alloc), yearOf(day), kid); G.invalidateMods(kid);
  return { ok: true, message: `📊 Orçamento do ciclo aprovado: ${Math.round(rate * 100)}% da renda para os ministérios.${ap.none ? '' : ' ' + ap.message}` };
}
function emergency(kid, ministry, amount) {
  const G = Gov(); const cfg = cfgOf(govOf(kid)); const b = ensureBudget(kid); amount = Math.floor(Number(amount));
  if (!cfg.ministries.includes(ministry)) throw new Error('Ministério inválido.'); if (!(amount >= 100)) throw new Error('Valor mínimo: 💰 100.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (gold < amount) throw new Error(`Faltam 💰 ${Math.ceil(amount - gold)}.`);
  const ap = G.approve(kid, 'orcamento', 'o orçamento emergencial'); if (!ap.ok) return { ok: false, message: `🚫 ${ap.message}`, lines: ap.lines };
  const m = db.prepare('SELECT * FROM gov_ministers WHERE kingdom_id = ? AND ministry_key = ?').get(kid, ministry); if (!m && cfg.method !== 'comissao') throw new Error('Não adianta financiar um ministério vago: nomeie um ministro.');
  db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(amount, kid);
  const q = cfg.method === 'comissao' ? 0.8 : qOf(m.competence); const s = Math.min(1.5, amount / Math.max(100, b.income_ema * 20)) * q * ((cfg.mult && cfg.mult[ministry]) || 1);
  const t = { d: 60, label: `Emergência: ${MINISTRIES[ministry].name}` }; for (const [k, v] of Object.entries(BASE[ministry] || {})) { const map = { goldPct: 'goldPct', foodPct: 'foodPct', happiness: 'hap', stability: 'stab', researchPct: 'res', armyPct: 'army' }; t[map[k]] = Math.round(v * s * 2 * 10) / 10; }
  G.applyFx(kid, { temp: t }, kDay(kid)); return { ok: true, message: `🚨 Orçamento emergencial de 💰 ${amount} para o ${MINISTRIES[ministry].name}: efeitos por 60 dias.` };
}

// ---------------- dívida e auditoria ----------------
function issueDebt(kid, amount) {
  const G = Gov(); const b = ensureBudget(kid); amount = Math.floor(Number(amount)); if (!(amount >= 200)) throw new Error('Valor mínimo: 💰 200.');
  const lim = debtLimit(kid, b); if (b.debt + amount > lim) throw new Error(`Limite de endividamento: 💰 ${lim} (você deve ${Math.round(b.debt)}). O limite cresce com a renda e a legitimidade.`);
  const ap = G.approve(kid, 'orcamento', 'a emissão de dívida'); if (!ap.ok) return { ok: false, message: `🚫 ${ap.message}` };
  db.prepare('UPDATE gov_budget SET debt = debt + ? WHERE kingdom_id = ?').run(amount, kid); db.prepare('UPDATE resources SET gold = gold + ? WHERE kingdom_id = ?').run(amount, kid);
  return { ok: true, message: `🏦 Títulos emitidos: +💰 ${amount}. Juros: 4,8% por ciclo de 80 dias, cobrados todo dia.` };
}
function repayDebt(kid, amount) {
  const b = ensureBudget(kid); amount = Math.min(Math.floor(Number(amount)), Math.ceil(b.debt)); if (!(amount >= 1)) throw new Error('Nada a pagar.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (gold < amount) throw new Error(`Faltam 💰 ${Math.ceil(amount - gold)}.`);
  db.prepare('UPDATE gov_budget SET debt = MAX(0, debt - ?) WHERE kingdom_id = ?').run(amount, kid); db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(amount, kid);
  return { ok: true, message: `✅ Dívida amortizada em 💰 ${amount}.` };
}
function audit(kid) {
  const G = Gov(); const st = G.ensureState(kid); const b = ensureBudget(kid); const day = kDay(kid); const gov = govOf(kid);
  if (day - b.last_audit_day < 40 && b.last_audit_day) throw new Error(`Nova auditoria só em ${40 - (day - b.last_audit_day)} dia(s).`);
  const costGold = gov === 'republica' ? 200 : 400; const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  if (st.capital < 10) throw new Error(`Capital político insuficiente (${Math.floor(st.capital)}/10).`); if (gold < costGold) throw new Error(`Faltam 💰 ${Math.ceil(costGold - gold)}.`);
  db.prepare('UPDATE gov_state SET capital = capital - 10 WHERE kingdom_id = ?').run(kid); db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(costGold, kid); db.prepare('UPDATE gov_budget SET last_audit_day = ? WHERE kingdom_id = ?').run(day, kid);
  const corr = (db.prepare('SELECT corruption c FROM politics WHERE kingdom_id = ?').get(kid) || { c: 15 }).c; const jm = db.prepare("SELECT competence c FROM gov_ministers WHERE kingdom_id = ? AND ministry_key = 'justica'").get(kid);
  const compromised = gov === 'cleptocracia' && rnd() < 0.35; const chance = clamp(Math.round(50 + (jm ? qOf(jm.c) * 15 : 0) - corr * 0.3), 15, 90); const roll = ri(1, 100);
  if (compromised) { G.applyFx(kid, { legit: -2 }, day); return { ok: false, message: `🕵️ Auditoria: os próprios investigadores estavam comprometidos e abafaram tudo (legitimidade −2).` }; }
  if (roll > chance) { G.applyFx(kid, { legit: -1 }, day); return { ok: false, message: `🔎 Auditoria sem resultados: os desvios foram bem escondidos (sorteio ${roll} > ${chance}%).` }; }
  const cut = Math.round(Math.min(corr, 6 + corr * 0.15)); const recovered = Math.round(annualIncome(b) * corr / 100 * 0.12);
  G.applyFx(kid, { corr: -cut, gold: recovered, legit: gov === 'republica' ? 5 : 3, g: corr > 40 ? { nobres: -3, funcionarios: -3 } : null }, day);
  return { ok: true, message: `🔎 Auditoria encontrou irregularidades (sorteio ${roll} ≤ ${chance}%): corrupção −${cut}, 💰 ${recovered} recuperados.` };
}

// ---------------- ciclo diário ----------------
function recordIncome(kid, income) { if (!(income > 0)) return; db.prepare('UPDATE gov_budget SET income_ema = income_ema * 0.97 + ? * 0.03 WHERE kingdom_id = ?').run(income, kid); }
function tick(kid, day, notifications) {
  const b = ensureBudget(kid); const cfg = cfgOf(govOf(kid));
  // gasto diário dos ministérios (só pasta ocupada recebe)
  const staffedShare = (() => { const alloc = jget(b.alloc_json, {}); const mins = new Set(db.prepare('SELECT ministry_key k FROM gov_ministers WHERE kingdom_id = ?').all(kid).map(r => r.k)); return cfg.method === 'comissao' ? 1 : cfg.ministries.reduce((a, m) => a + (mins.has(m) ? (alloc[m] || 0) : 0), 0); })();
  const planned = b.income_ema * b.rate * staffedShare; const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; const reserve = b.income_ema * 10; const paid = Math.max(0, Math.min(planned, gold - reserve)); // ministerios so recebem o que excede 10 dias de renda (sem caixa, nada de verba)
  if (paid > 0) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(paid, kid);
  const execDay = planned > 0 ? paid / planned : 1;
  // juros da dívida
  let debt = b.debt;
  if (debt > 0) { const interest = debt * 0.0006; if (Math.max(0, gold - paid) >= interest) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(interest, kid); else debt += interest; } // sem caixa, os juros capitalizam
  db.prepare('UPDATE gov_budget SET exec_ema = exec_ema * 0.95 + ? * 0.05, spent_total = spent_total + ?, debt = ? WHERE kingdom_id = ?').run(execDay, paid, debt, kid);
  if (day % 10 === 0) {
    const S = strengths(kid); const G = Gov();
    // ministro que morreu, emigrou ou desapareceu deixa a pasta vaga
    for (const m of db.prepare('SELECT m.ministry_key k, m.name n FROM gov_ministers m JOIN characters c ON c.id = m.character_id WHERE m.kingdom_id = ? AND c.status IN (\'falecido\',\'emigrou\',\'desaparecido\')').all(kid)) { db.prepare('DELETE FROM gov_ministers WHERE kingdom_id = ? AND ministry_key = ?').run(kid, m.k); notifications.push({ icon: '🗂️', category: 'warning', message: `${m.n} não pode mais exercer o ${MINISTRIES[m.k].name}: a pasta ficou vaga.` }); }
    const j = S.justica; if (j && !j.vacant) db.prepare('UPDATE politics SET corruption = MAX(0, corruption - ?) WHERE kingdom_id = ?').run(0.8 * j.s * j.q, kid);
    const ex = S.exteriores; if (ex && !ex.vacant) { try { db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, trust + ?) WHERE kingdom_id = ?').run(0.3 * ex.s * ex.q, kid); } catch (_e) { __kotDev(_e); /* noop */ } }
    const rg = S.regioes; if (rg && !rg.vacant) db.prepare('UPDATE gov_regions SET loyalty = MIN(100, loyalty + ?) WHERE kingdom_id = ?').run(1.5 * rg.s * rg.q, kid);
    if (cfg.method === 'coalizao') {
      // ministro de partido que saiu da coalizão perde o cargo; aliado sem cargo pode sair
      for (const m of db.prepare('SELECT * FROM gov_ministers WHERE kingdom_id = ? AND party_id IS NOT NULL').all(kid)) { const p = db.prepare('SELECT * FROM gov_parties WHERE id = ?').get(m.party_id); if (p && !p.is_player && !p.in_coalition) { db.prepare('DELETE FROM gov_ministers WHERE kingdom_id = ? AND ministry_key = ?').run(kid, m.ministry_key); notifications.push({ icon: '🗂️', category: 'warning', message: `O ${MINISTRIES[m.ministry_key].name} ficou vago: ${p.name} deixou a coalizão.` }); } }
      for (const p of db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ? AND in_coalition = 1 AND is_player = 0').all(kid)) {
        const has = db.prepare('SELECT 1 FROM gov_ministers WHERE kingdom_id = ? AND party_id = ?').get(kid, p.id); if (!has) { db.prepare('UPDATE gov_parties SET relation = MAX(0, relation - 3) WHERE id = ?').run(p.id); if (p.relation < 40 && rnd() < 0.2) { db.prepare('UPDATE gov_parties SET in_coalition = 0 WHERE id = ?').run(p.id); notifications.push({ icon: '🏛️', category: 'alert', message: `${p.name} abandonou a coalizão por falta de cargos e de consideração.` }); G.invalidateMods(kid); } }
      }
    }
    G.invalidateMods(kid);
  }
}

function view(kid) {
  const gov = govOf(kid); const cfg = cfgOf(gov); const b = ensureBudget(kid); const S = strengths(kid); const alloc = jget(b.alloc_json, {}); const day = kDay(kid);
  const mins = Object.fromEntries(db.prepare('SELECT * FROM gov_ministers WHERE kingdom_id = ?').all(kid).map(m => [m.ministry_key, m]));
  const parties = cfg.method === 'coalizao' ? db.prepare('SELECT id, name, leader, is_player, in_coalition FROM gov_parties WHERE kingdom_id = ? AND (is_player = 1 OR in_coalition = 1)').all(kid) : [];
  const BTXT = { goldPct: ['💰 renda', '%'], foodPct: ['🌾 comida', '%'], happiness: ['😊 felicidade', ''], stability: ['🛡️ estabilidade', ''], researchPct: ['🔬 pesquisa', '%'], armyPct: ['⚔️ teto do exército', '%'] };
  return {
    method: cfg.method, methodText: METHOD_TEXT[cfg.method], parties, debtRatio: Math.round(debtRatio(kid) * 100) / 100,
    ministries: cfg.ministries.map(m => { const x = S[m]; const mi = mins[m]; const k = (x && !x.vacant) ? x.s * x.q : 0; return { key: m, ...{ name: MINISTRIES[m].name, icon: MINISTRIES[m].icon, text: MINISTRIES[m].text }, vacant: !mi && cfg.method !== 'comissao', minister: mi ? { name: mi.name, competence: Math.round(mi.competence), partyId: mi.party_id } : (cfg.method === 'comissao' ? { name: 'Comissão comunitária', competence: 56 } : null), share: Math.round((alloc[m] || 0) * 100), effects: Object.entries(BASE[m] || {}).map(([key, v]) => `${BTXT[key][0]} ${v * k >= 0 ? '+' : ''}${(v * k).toFixed(1)}${BTXT[key][1]}`), canAppoint: cfg.method !== 'comissao', candidates: cfg.method === 'livre' || cfg.method === 'conselho' ? candidates(kid, m).slice(0, 5) : [] }; }),
    budget: { rate: Math.round(b.rate * 100), income: Math.round(b.income_ema), annualIncome: Math.round(annualIncome(b)), daily: Math.round(b.income_ema * b.rate * 10) / 10, execution: Math.round(b.exec_ema * 100), approvedThisYear: b.approved_year === yearOf(day), rejectedWait: b.last_rejected_year && day - b.last_rejected_year < 20 ? 20 - (day - b.last_rejected_year) : 0, spentTotal: Math.round(b.spent_total), body: (Gov().limits(kid).approvalBody), needsApproval: (Gov().limits(kid).approvalCats || []).includes('orcamento'), debt: Math.round(b.debt), debtLimit: debtLimit(kid, b), auditWait: b.last_audit_day && day - b.last_audit_day < 40 ? 40 - (day - b.last_audit_day) : 0 },
  };
}
module.exports = { MINISTRIES, CABINET, cfgOf, ensureBudget, appoint, dismiss, candidates, setBudget, emergency, issueDebt, repayDebt, audit, recordIncome, tick, effects, debtRatio, view };
