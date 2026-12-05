require('../database/dev');
// game/religionEngine.js
// Sociedade religiosa (Fase 25): varias religioes disputando seguidores
// (conversao dinamica), doutrinas com consequencias, divindades, ordens,
// cismas, cultos secretos, milagres e reliquias com sorteio, textos
// sagrados, tesouro religioso, tensao/conflitos, religioes antigas
// esquecidas e a fe dos reinos de IA. Estende o sistema de religiao
// unica de culture_state (Etapas 16/17) sem substitui-lo.

const db = require('../database/db');
const R = require('./religionCatalog');
const Cult = require('./cultureCatalog');

const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 2;
const kingdomDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const PALETTE = ['#d9a441', '#4f8fd9', '#7fbf5a', '#c0504d', '#9b6bd1', '#e08a3c', '#3fb5a8', '#d96fa8', '#8c8c8c', '#b5a642'];
const colorFor = (i) => PALETTE[i % PALETTE.length];

function hist(kid, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, E().getYear(day), icon, title, 'religiao');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const inc = (kid, col, n = 1) => db.prepare(`UPDATE religion_state SET ${col} = ${col} + ? WHERE kingdom_id = ?`).run(n, kid);
const pop = (kid) => (db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid) || { total: 500 }).total;
const religion = (id) => db.prepare('SELECT * FROM religions WHERE id = ?').get(id);
function own(kid, id) { const r = religion(id); if (!r || r.kingdom_id !== kid) throw new Error('Religião não encontrada.'); return r; }
function spend(kid, cost) {
  if (!cost) return;
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  if (gold < cost) throw new Error(`Esta ação custa 💰 ${cost} (você tem ${Math.floor(gold)}). Faltam ${Math.ceil(cost - gold)}.`);
  E().applyEffectToKingdom(kid, { gold: -cost });
}
const docs = (r) => { try { return { ...R.DEFAULT_DOCTRINES, ...JSON.parse(r.doctrines_json || '{}') }; } catch (_e) { __kotDev(_e); return { ...R.DEFAULT_DOCTRINES }; } };
const activeStatuses = ['ativa', 'proibida', 'oculta'];
const activeReligions = (kid) => db.prepare(`SELECT * FROM religions WHERE kingdom_id = ? AND status IN ('ativa','proibida','oculta') ORDER BY share DESC`).all(kid);

function randomDeity(domain) {
  const dom = domain && R.DEITY_DOMAINS[domain] ? domain : pick(Object.keys(R.DEITY_DOMAINS));
  return { name: pick(R.DEITY_SYL_A) + pick(R.DEITY_SYL_B), title: pick(R.DEITY_TITLES), domain: dom };
}
function randomDoctrines() {
  const out = {};
  for (const [axis, def] of Object.entries(R.DOCTRINES)) out[axis] = pick(Object.keys(def.options));
  return out;
}

// ------------------------------------------------------------------
// Inicializacao
// ------------------------------------------------------------------
function createReligionRow(kid, o) {
  const dm = o.domain || pick(Object.keys(R.DEITY_DOMAINS));
  const r = db.prepare(`INSERT INTO religions (kingdom_id, catalog_key, name, symbol, color, type, deity_name, deity_title, deity_domain, doctrines_json, hierarchy, origin, founder, parent_id,
      founded_day, share, fervor, prestige, wealth, status, is_state, custom) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(kid, o.catalogKey || null, o.name, o.symbol || '⛪', o.color || colorFor(ri(0, 9)), o.type || pick(Object.keys(R.RELIGION_TYPES)), o.deityName, o.deityTitle || pick(R.DEITY_TITLES), dm,
      JSON.stringify(o.doctrines || randomDoctrines()), o.hierarchy || pick(Object.keys(R.HIERARCHIES)), o.origin || 'tradições antigas do povo', o.founder || null, o.parentId || null,
      o.day || 0, o.share || 0, o.fervor === undefined ? ri(40, 65) : o.fervor, o.prestige === undefined ? ri(8, 25) : o.prestige, o.wealth || 0, o.status || 'ativa', o.isState ? 1 : 0, o.custom ? 1 : 0);
  return r.lastInsertRowid;
}
function ensureState(kid) {
  if (!db.prepare('SELECT 1 FROM religion_state WHERE kingdom_id = ?').get(kid)) db.prepare('INSERT INTO religion_state (kingdom_id) VALUES (?)').run(kid);
  try { require('./cultureEngine').ensureState(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  const day = kingdomDay(kid);
  if (!db.prepare('SELECT 1 FROM religions WHERE kingdom_id = ?').get(kid)) {
    const picks = [...Cult.RELIGIONS].sort(() => rnd() - 0.5).slice(0, 3);
    const shares = [ri(52, 66), ri(10, 18), ri(5, 11)];
    picks.forEach((c, i) => createReligionRow(kid, { catalogKey: c.key, name: c.name, symbol: c.icon, color: colorFor(Cult.RELIGIONS.findIndex(x => x.key === c.key)), deityName: c.deity,
      domain: c.domains[0] in R.DEITY_DOMAINS ? c.domains[0] : null, share: shares[i], day, origin: i === 0 ? 'a fé tradicional do povo' : 'uma tradição trazida por viajantes' }));
  }
  for (const ai of db.prepare('SELECT id FROM ai_kingdoms WHERE faith_key IS NULL').all()) {
    db.prepare('UPDATE ai_kingdoms SET faith_key = ?, faith_fervor = ? WHERE id = ?').run(pick(Cult.RELIGIONS).key, ri(30, 80), ai.id);
  }
  syncCultureReligion(kid, day);
}
// Se o jogador fundou uma religiao pelo sistema da Etapa 16, ela vira a religiao de Estado aqui
function syncCultureReligion(kid, day) {
  const st = db.prepare('SELECT religion_key, deity_name FROM culture_state WHERE kingdom_id = ?').get(kid);
  if (!st || !st.religion_key) return;
  let r = db.prepare('SELECT * FROM religions WHERE kingdom_id = ? AND catalog_key = ? AND status != ?').get(kid, st.religion_key, 'extinta');
  if (r && r.is_state) return;
  const others = db.prepare('SELECT * FROM religions WHERE kingdom_id = ? AND is_state = 1').all(kid);
  const cat = Cult.RELIGIONS.find(c => c.key === st.religion_key);
  if (!r) {
    const take = 12;
    const id = createReligionRow(kid, { catalogKey: cat.key, name: cat.name, symbol: cat.icon, color: colorFor(Cult.RELIGIONS.findIndex(x => x.key === cat.key)), deityName: st.deity_name || cat.deity,
      domain: cat.domains[0] in R.DEITY_DOMAINS ? cat.domains[0] : null, share: take, day, isState: true, prestige: 22, origin: 'fundada pelo governante', founder: db.prepare('SELECT ruler_name FROM kingdoms WHERE id = ?').get(kid).ruler_name });
    shrinkOthers(kid, id, take);
    hist(kid, day, cat.icon, `${cat.name} foi fundada e se tornou a religião de Estado.`);
    r = religion(id);
  }
  for (const o of others) db.prepare('UPDATE religions SET is_state = 0 WHERE id = ?').run(o.id);
  db.prepare('UPDATE religions SET is_state = 1 WHERE id = ?').run(r.id);
}
function shrinkOthers(kid, exceptId, amount) {
  const list = db.prepare("SELECT * FROM religions WHERE kingdom_id = ? AND id != ? AND status IN ('ativa','proibida','oculta') AND share > 0").all(kid, exceptId);
  const total = list.reduce((s, x) => s + x.share, 0);
  if (!total) return;
  for (const x of list) db.prepare('UPDATE religions SET share = MAX(0, share - ?) WHERE id = ?').run(amount * (x.share / total), x.id);
}
const atheistShare = (kid) => Math.max(0, Math.round((100 - activeReligions(kid).reduce((s, r) => s + r.share, 0)) * 10) / 10);

// ------------------------------------------------------------------
// Doutrinas -> modificadores; tensao entre religioes
// ------------------------------------------------------------------
function doctrineMods(r) {
  const out = {}; const d = docs(r);
  for (const [axis, opt] of Object.entries(d)) {
    const def = R.DOCTRINES[axis] && R.DOCTRINES[axis].options[opt];
    if (def) for (const [k, v] of Object.entries(def.mod)) out[k] = (out[k] || 0) + v;
  }
  return out;
}
function hostilityOf(r) {
  const d = docs(r); let h = 0;
  for (const [axis, opt] of Object.entries(d)) { const def = R.DOCTRINES[axis] && R.DOCTRINES[axis].options[opt]; if (def) h += def.hostility; }
  return Math.max(0, h);
}
function toleranceFactor(kid) {
  const st = db.prepare('SELECT tolerance FROM culture_state WHERE kingdom_id = ?').get(kid);
  return R.TOLERANCE_FACTOR[st ? st.tolerance : 'parcial'] || 0.7;
}
function computeTension(kid) {
  const list = activeReligions(kid).filter(r => r.share >= 3);
  let t = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    t += (list[i].share * list[j].share / 100) * (0.5 + hostilityOf(list[i]) + hostilityOf(list[j]));
  }
  return Math.round(t * toleranceFactor(kid) * 10) / 10;
}
const religiousBuildings = (kid) => { try { return E().getActiveWithStats(kid).filter(b => b.def.category === 'religiao').length; } catch (_e) { __kotDev(_e); return 0; } };

// ------------------------------------------------------------------
// Modificadores agregados
// ------------------------------------------------------------------
function getModifiers(kid) {
  const m = { stability: 0, happiness: 0, goldPct: 0, knowledgePct: 0, manaPct: 0, crime: 0, combatPower: 0 };
  const st = db.prepare('SELECT * FROM religion_state WHERE kingdom_id = ?').get(kid);
  if (!st) return m;
  const list = activeReligions(kid);
  for (const r of list) {
    if (r.status !== 'ativa') continue;
    const w = (r.share / 100) * (r.is_state ? 1.5 : 1);
    for (const [k, v] of Object.entries(doctrineMods(r))) m[k] = (m[k] || 0) + v * w * 1.2;
    const dm = R.DEITY_DOMAINS[r.deity_domain];
    if (dm) m[dm[2]] += dm[3] * w * 0.5;
  }
  const tol = db.prepare('SELECT tolerance FROM culture_state WHERE kingdom_id = ?').get(kid);
  const diverse = list.filter(r => r.status === 'ativa' && r.share >= 5).length;
  if (diverse >= 3 && tol && ['liberdade', 'parcial'].includes(tol.tolerance)) { m.goldPct += 0.4; m.knowledgePct += 0.3; }
  m.stability -= Math.min(2, Math.max(0, st.tension - 8) * 0.05);
  m.happiness -= st.tithe_pct * 0.03;
  for (const o of db.prepare("SELECT * FROM religion_orders WHERE kingdom_id = ? AND status = 'ativa'").all(kid)) {
    const def = R.ORDERS[o.order_key]; if (!def) continue;
    const sc = Math.min(1.5, o.members / 30);
    for (const [k, v] of Object.entries(def.mod)) m[k] = (m[k] || 0) + v * sc;
  }
  const exhibited = db.prepare("SELECT power FROM holy_relics WHERE kingdom_id = ? AND status = 'exibida' AND authentic = 1").all(kid);
  m.goldPct += Math.min(1, exhibited.reduce((s, r) => s + r.power * 0.04, 0));
  const cults = db.prepare("SELECT members FROM secret_cults WHERE kingdom_id = ? AND status = 'oculto'").all(kid);
  m.crime += Math.min(4, cults.reduce((s, c) => s + c.members / 60, 0));
  m.stability -= Math.min(1.5, cults.length * 0.3);
  for (const k of Object.keys(m)) m[k] = Math.round(m[k] * 100) / 100;
  return m;
}

// ------------------------------------------------------------------
// Tick (a cada 5 dias)
// ------------------------------------------------------------------
function priestCount(kid) { return db.prepare("SELECT COUNT(*) c FROM priests WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c; }
function runConversion(kid, day, notifications) {
  const list = activeReligions(kid);
  if (!list.length) return;
  const tolF = toleranceFactor(kid), persecution = tolF >= 1.7, restr = tolF >= 1.3;
  const temples = religiousBuildings(kid), priests = priestCount(kid);
  const orders = db.prepare("SELECT religion_id, order_key, members FROM religion_orders WHERE kingdom_id = ? AND status = 'ativa'").all(kid);
  const appeals = list.map(r => {
    const conv = orders.filter(o => o.religion_id === r.id).reduce((s, o) => s + ((R.ORDERS[o.order_key] || {}).conversion || 0) * Math.min(1.5, o.members / 30) * 40, 0);
    let a = 10 + r.prestige * 0.5 + r.fervor * 0.25 + (r.is_state ? 18 + temples * 2.5 + priests * 1.5 : temples * 0.4) + conv + gauss() * 4;
    if (r.status === 'proibida') a -= 45;
    if (!r.is_state && persecution) a -= 20; else if (!r.is_state && restr) a -= 8;
    return { r, a };
  });
  const S = list.reduce((s, r) => s + r.share, 0);
  const weights = appeals.map(x => Math.exp(x.a / 25));
  const W = weights.reduce((a, b) => a + b, 0);
  let moved = 0;
  appeals.forEach((x, i) => {
    const target = S * weights[i] / W;
    let ns = x.r.share + (target - x.r.share) * 0.02;
    if (x.r.status === 'proibida') ns -= 0.3;
    ns = Math.max(0, ns);
    if (ns > x.r.share) moved += (ns - x.r.share);
    db.prepare('UPDATE religions SET share = ?, converts = converts + ? WHERE id = ?').run(ns, Math.round((ns - x.r.share > 0 ? ns - x.r.share : 0) * pop(kid) / 100), x.r.id);
  });
  const conv = Math.round(moved * pop(kid) / 100);
  if (conv > 0) inc(kid, 'conversions', conv);
  // religioes banidas viram clandestinas; religiosas minusculas se extinguem
  for (const r of db.prepare("SELECT * FROM religions WHERE kingdom_id = ? AND status IN ('ativa','proibida','oculta')").all(kid)) {
    if (r.share < 0.15 && !r.is_state && r.status !== 'ativa') {
      db.prepare("UPDATE religions SET status = 'extinta', share = 0 WHERE id = ?").run(r.id);
      const t = `${r.name} desapareceu: restam poucos seguidores.`; hist(kid, day, '🥀', t); notif(notifications, '🥀', 'info', t);
    }
  }
}
function runTreasury(kid, day, notifications) {
  const st = db.prepare('SELECT * FROM religion_state WHERE kingdom_id = ?').get(kid);
  const P = pop(kid), temples = religiousBuildings(kid);
  let totalDon = 0, spent = 0;
  for (const r of activeReligions(kid)) {
    const don = P * (r.share / 100) * (r.fervor / 100) * 0.04 * (1 + (r.is_state ? temples * 0.03 : 0));
    totalDon += don;
    let exp = 0;
    if (r.is_state) exp += priestCount(kid) * 3;
    exp += db.prepare("SELECT COUNT(*) c FROM religion_orders WHERE religion_id = ? AND status = 'ativa'").get(r.id).c * 2;
    let wealth = r.wealth + don - exp;
    let prestige = r.prestige;
    if (wealth < 0) { prestige = Math.max(0, prestige - 0.6); wealth = 0; }
    spent += exp;
    db.prepare('UPDATE religions SET wealth = ?, prestige = ? WHERE id = ?').run(wealth, prestige, r.id);
  }
  inc(kid, 'treasury_in', totalDon); inc(kid, 'treasury_out', spent);
  if (st.tithe_pct > 0) {
    const tithe = totalDon * st.tithe_pct / 100;
    const state = db.prepare('SELECT id FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid);
    if (state) db.prepare('UPDATE religions SET wealth = MAX(0, wealth - ?) WHERE id = ?').run(tithe, state.id);
    E().applyEffectToKingdom(kid, { gold: Math.round(tithe) }); inc(kid, 'tithe_collected', tithe);
  }
  if (st.subsidy > 0) {
    const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
    const state = db.prepare('SELECT id FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid);
    if (state && gold >= st.subsidy) {
      E().applyEffectToKingdom(kid, { gold: -st.subsidy });
      db.prepare('UPDATE religions SET wealth = wealth + ?, prestige = MIN(100, prestige + ?) WHERE id = ?').run(st.subsidy, st.subsidy * 0.01, state.id);
      inc(kid, 'treasury_in', st.subsidy);
    } else if (state && gold < st.subsidy) { db.prepare('UPDATE religion_state SET subsidy = 0 WHERE kingdom_id = ?').run(kid); notif(notifications, '⚠️', 'warning', 'O subsídio religioso foi suspenso: faltou ouro no tesouro.'); }
  }
}
function runFervorAndPrestige(kid) {
  const tolF = toleranceFactor(kid);
  for (const r of activeReligions(kid)) {
    const persecuted = !r.is_state && (r.status === 'proibida' || tolF >= 1.7);
    const target = 50 + (persecuted ? 28 : 0) + (r.is_state ? -6 : 0);
    const fervor = clamp(r.fervor + (target - r.fervor) * 0.05 + gauss() * 1.2);
    const prestige = clamp(r.prestige + (r.share - 15) * 0.01 + gauss() * 0.5 + (r.is_state ? 0.1 : 0));
    db.prepare('UPDATE religions SET fervor = ?, prestige = ? WHERE id = ?').run(fervor, prestige, r.id);
  }
}
function pendingDecisions(kid) { return db.prepare("SELECT COUNT(*) c FROM religion_decisions WHERE kingdom_id = ? AND status = 'pendente'").get(kid).c; }
function addDecision(kid, kind, refId, day, days) {
  db.prepare('INSERT INTO religion_decisions (kingdom_id, kind, ref_id, day, deadline_day) VALUES (?,?,?,?,?)').run(kid, kind, refId || null, day, day + days);
}
function runTensionAndConflicts(kid, day, notifications) {
  const t = computeTension(kid);
  db.prepare('UPDATE religion_state SET tension = ? WHERE kingdom_id = ?').run(t, kid);
  const plural = activeReligions(kid).filter(r => r.share >= 3).length >= 2;
  if (pendingDecisions(kid) >= 3 || !plural) return;
  if (rnd() >= (t >= 12 ? t / 350 : 0.0025)) return;
  const list = activeReligions(kid);
  const mages = db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c;
  let kind = pick(['heresia', 'disputa_sacerdotes', 'disputa_templos', 'intolerancia']);
  if (list.some(r => docs(r).magia === 'profana' && r.share > 8) && mages > 0 && rnd() < 0.6) kind = 'religiao_magia';
  else if (list.some(r => docs(r).ciencia === 'rejeita' && r.share > 8) && rnd() < 0.5) kind = 'religiao_ciencia';
  else if (toleranceFactor(kid) >= 1.3 && rnd() < 0.7) kind = 'revolta_religiosa';
  addDecision(kid, 'conflito:' + kind, null, day, 15);
  const def = R.CONFLICT_KINDS[kind];
  const text = `CONFLITO RELIGIOSO: ${def.name}! É preciso decidir como responder (prazo de 15 dias).`;
  hist(kid, day, def.icon, text); notif(notifications, def.icon, 'alert', text);
}
function schismName(parent) {
  const token = pick(['o Amanhecer', 'a Reforma', 'o Remanescente', 'a Chama Nova', 'as Cinzas', 'o Verbo', 'a Aurora']);
  return pick(R.SCHISM_NAMES).replace('{n}', token.replace(/^(o|a|os|as) /, '')).replace(/\s+/g, ' ');
}
function doSchism(kid, parent, day, notifications, fraction) {
  const take = Math.min(parent.share * fraction, parent.share - 0.5);
  if (take <= 0.4) return null;
  const d = docs(parent); const axes = Object.keys(R.DOCTRINES);
  for (let i = 0; i < ri(1, 2); i++) { const ax = pick(axes); d[ax] = pick(Object.keys(R.DOCTRINES[ax].options)); }
  const id = createReligionRow(kid, { name: schismName(parent), symbol: parent.symbol, color: colorFor(ri(0, 9)), type: parent.type, deityName: parent.deity_name, deityTitle: parent.deity_title,
    domain: parent.deity_domain, doctrines: d, hierarchy: pick(Object.keys(R.HIERARCHIES)), origin: `um cisma de ${parent.name}`, parentId: parent.id, day, share: take, fervor: ri(55, 80), prestige: Math.max(5, parent.prestige * 0.4), custom: 1 });
  db.prepare('UPDATE religions SET share = share - ?, fervor = MAX(0, fervor - 8) WHERE id = ?').run(take, parent.id);
  inc(kid, 'schisms');
  const nr = religion(id);
  const text = `CISMA: ${parent.name} se dividiu! Nasceu "${nr.name}" levando ${take.toFixed(1)}% da população.`;
  hist(kid, day, '✂️', text); notif(notifications, '✂️', 'alert', text);
  return nr;
}
function runSchisms(kid, day, notifications) {
  const t = db.prepare('SELECT tension FROM religion_state WHERE kingdom_id = ?').get(kid).tension;
  for (const r of activeReligions(kid)) {
    if (r.share < 6 || r.fervor >= 45) continue;
    if (rnd() >= 0.004 * (t > 10 ? 2 : 1)) continue;
    if (r.is_state) { if (pendingDecisions(kid) < 3) { addDecision(kid, 'cisma', r.id, day, 15); const text = `Um movimento dissidente surgiu dentro de ${r.name}. Como reagir? (prazo de 15 dias)`; hist(kid, day, '✂️', text); notif(notifications, '✂️', 'alert', text); } }
    else doSchism(kid, r, day, notifications, 0.3 + rnd() * 0.15);
    break;
  }
}
function runCults(kid, day, notifications) {
  const hidden = db.prepare("SELECT * FROM secret_cults WHERE kingdom_id = ? AND status = 'oculto'").all(kid);
  const t = db.prepare('SELECT tension FROM religion_state WHERE kingdom_id = ?').get(kid).tension;
  if (hidden.length < 3) {
    const banned = activeReligions(kid).filter(r => r.status === 'proibida' && r.share > 0.5).length + (toleranceFactor(kid) >= 1.7 ? 1 : 0);
    const dark = activeReligions(kid).some(r => ['abissal', 'arcana', 'culto_mortos'].includes(r.type) && r.share > 1);
    const p = 0.004 + banned * 0.01 + (t > 18 ? 0.004 : 0) + (dark ? 0.004 : 0);
    if (rnd() < p) {
      const o = activeReligions(kid).filter(r => r.status === 'proibida')[0] || null;
      db.prepare('INSERT INTO secret_cults (kingdom_id, name, origin_religion_id, goal, members, secrecy, day) VALUES (?,?,?,?,?,?,?)').run(kid, pick(R.CULT_NAMES), o ? o.id : null, pick(R.CULT_GOALS), ri(6, 14), ri(70, 95), day);
    }
  }
  const guards = db.prepare("SELECT COUNT(*) c FROM security_personnel WHERE kingdom_id = ? AND status = 'ativo' AND role IN ('guarda','detetive','investigador_magico')").get(kid).c;
  const inquis = db.prepare("SELECT COUNT(*) c FROM religion_orders WHERE kingdom_id = ? AND order_key = 'inquisidores' AND status = 'ativa'").get(kid).c;
  for (const c of hidden) {
    const members = Math.min(300, c.members + (rnd() < 0.5 ? ri(0, 3) : 0));
    const secrecy = clamp(c.secrecy - guards * 0.15 - inquis * 1.2 + gauss() * 0.6);
    db.prepare('UPDATE secret_cults SET members = ?, secrecy = ? WHERE id = ?').run(members, secrecy, c.id);
    if (day - c.day > 150 && rnd() < (100 - secrecy) / 700 + (inquis ? 0.01 : 0)) {
      db.prepare("UPDATE secret_cults SET status = 'descoberto', day = ? WHERE id = ?").run(day, c.id);
      addDecision(kid, 'culto', c.id, day, 15); inc(kid, 'cults_found');
      const text = `CULTO SECRETO DESCOBERTO: "${c.name}" (${members} membros, objetivo: ${c.goal}).`;
      hist(kid, day, '🕯️', text); notif(notifications, '🕯️', 'alert', text);
      continue;
    }
    if (rnd() < members / 900) {
      try { require('./securityEngine').openCase(kid, day, notifications, rnd() < 0.5 ? 'culto_criminoso' : 'sacrificio_ilegal'); } catch (_e) { __kotDev(_e); /* seguranca indisponivel */ }
    }
  }
}
function runRelicsAndTexts(kid, day, notifications) {
  const guard = db.prepare("SELECT COUNT(*) c FROM religion_orders WHERE kingdom_id = ? AND order_key = 'relicarios' AND status = 'ativa'").get(kid).c;
  for (const rel of db.prepare("SELECT * FROM holy_relics WHERE kingdom_id = ? AND status = 'exibida'").all(kid)) {
    if (rnd() < 0.004 / (1 + guard * 2)) {
      db.prepare("UPDATE holy_relics SET status = 'roubada' WHERE id = ?").run(rel.id);
      try { require('./securityEngine').openCase(kid, day, notifications, 'roubo_reliquia'); } catch (_e) { __kotDev(_e); /* noop */ }
      const t = `A relíquia "${rel.name}" foi ROUBADA!`; hist(kid, day, '🏴', t); notif(notifications, '🏴', 'alert', t);
    }
  }
  const scribes = db.prepare("SELECT COUNT(*) c FROM religion_orders WHERE kingdom_id = ? AND order_key = 'escribas' AND status = 'ativa'").get(kid).c;
  for (const tx of db.prepare("SELECT * FROM sacred_texts WHERE kingdom_id = ? AND status = 'preservado'").all(kid)) {
    if (rnd() < 0.004 / (1 + scribes * 3)) { db.prepare("UPDATE sacred_texts SET status = 'perdido' WHERE id = ?").run(tx.id); const t = `O texto sagrado "${tx.title}" se perdeu num incêndio.`; hist(kid, day, '🔥', t); notif(notifications, '🔥', 'warning', t); }
  }
  for (const tx of db.prepare("SELECT * FROM sacred_texts WHERE kingdom_id = ? AND status = 'perdido'").all(kid)) {
    if (rnd() < 0.003) { db.prepare("UPDATE sacred_texts SET status = 'preservado' WHERE id = ?").run(tx.id); const t = `O texto "${tx.title}" foi REDESCOBERTO!`; hist(kid, day, '📜', t); notif(notifications, '📜', 'success', t); }
  }
}
function runAncient(kid, day, notifications) {
  const ruins = db.prepare("SELECT COUNT(*) c FROM kingdom_sites ks JOIN world_sites s ON s.id = ks.site_id WHERE ks.kingdom_id = ? AND s.type IN ('ruina','cidade_abandonada','templo','inscricao','civilizacao')").get(kid).c;
  if (!ruins || rnd() >= 0.006) return;
  const found = db.prepare("SELECT name FROM religions WHERE kingdom_id = ? AND status = 'esquecida'").all(kid).map(x => x.name);
  const all = db.prepare('SELECT name FROM religions WHERE kingdom_id = ?').all(kid).map(x => x.name);
  const cand = R.ANCIENT_RELIGIONS.filter(a => !all.includes(a.name));
  if (!cand.length || found.length >= 3) return;
  const a = pick(cand); const dty = randomDeity(a.domain);
  createReligionRow(kid, { name: a.name, symbol: '🗿', type: a.type, deityName: dty.name, deityTitle: dty.title, domain: a.domain, share: 0, day, status: 'esquecida', origin: 'uma civilização esquecida', prestige: 5, fervor: 70 });
  inc(kid, 'ancients_found');
  const t = `ARQUEOLOGIA: escavações revelaram vestígios de uma religião esquecida — ${a.name}!`;
  hist(kid, day, '🗿', t); notif(notifications, '🗿', 'success', t);
  createRelic(kid, null, day, true);
}
function runAiFaiths(kid, day, notifications) {
  const state = db.prepare('SELECT * FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid);
  for (const ai of db.prepare('SELECT * FROM ai_kingdoms').all()) {
    const rel = db.prepare('SELECT trust, embassy_level FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, ai.id);
    if (rnd() < 0.003) {
      const old = Cult.RELIGIONS.find(c => c.key === ai.faith_key);
      const neo = pick(Cult.RELIGIONS.filter(c => c.key !== ai.faith_key));
      db.prepare('UPDATE ai_kingdoms SET faith_key = ?, faith_fervor = ? WHERE id = ?').run(neo.key, ri(35, 70), ai.id);
      if (rel && rel.embassy_level > 0) { const t = `${ai.name} abandonou ${old ? old.name : 'sua fé'} e adotou ${neo.name}.`; hist(kid, day, neo.icon, t); notif(notifications, neo.icon, 'info', t); }
    }
    if (rel && state && state.catalog_key) {
      const same = ai.faith_key === state.catalog_key;
      const sacred = docs(state).guerra === 'sagrada';
      const delta = same ? 0.12 : (sacred ? -0.1 : 0);
      if (delta) db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, MAX(0, trust + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(delta, kid, ai.id);
    }
  }
}
function expireDecisions(kid, day, notifications) {
  for (const d of db.prepare("SELECT * FROM religion_decisions WHERE kingdom_id = ? AND status = 'pendente' AND deadline_day <= ?").all(kid, day)) {
    let out = 'O prazo acabou sem decisão.';
    if (d.kind.startsWith('conflito:')) { E().applyEffectToKingdom(kid, { stability: -1.5 }); out += ' O conflito se agravou (estabilidade −1,5).'; }
    else if (d.kind === 'cisma') { const r = religion(d.ref_id); if (r && r.share > 1) doSchism(kid, r, day, notifications, 0.35); out += ' O cisma aconteceu por conta própria.'; }
    else if (d.kind === 'culto') { db.prepare("UPDATE secret_cults SET status = 'oculto', secrecy = 92, members = members + 5 WHERE id = ?").run(d.ref_id); out += ' O culto voltou à clandestinidade.'; }
    db.prepare("UPDATE religion_decisions SET status = 'expirada', outcome = ? WHERE id = ?").run(out, d.id);
    notif(notifications, '⌛', 'warning', out);
  }
}
function advanceDay(kid, day) {
  const notifications = [];
  ensureState(kid);
  if (day % 5 !== 0) return notifications;
  syncCultureReligion(kid, day);
  runConversion(kid, day, notifications);
  runTreasury(kid, day, notifications);
  runFervorAndPrestige(kid);
  runTensionAndConflicts(kid, day, notifications);
  runSchisms(kid, day, notifications);
  runCults(kid, day, notifications);
  runRelicsAndTexts(kid, day, notifications);
  runAncient(kid, day, notifications);
  runAiFaiths(kid, day, notifications);
  require('./religionExtra').advanceDay(kid, day, notifications);
  expireDecisions(kid, day, notifications);
  const mod = getModifiers(kid);
  if (mod.manaPct > 0) db.prepare('UPDATE resources SET mana = mana + ? WHERE kingdom_id = ?').run(Math.round(mod.manaPct * 2), kid);
  return notifications;
}

// ------------------------------------------------------------------
// Acoes
// ------------------------------------------------------------------
function setStateReligion(kid, religionId) {
  ensureState(kid);
  const day = kingdomDay(kid);
  if (!religionId) { db.prepare('UPDATE religions SET is_state = 0 WHERE kingdom_id = ?').run(kid); hist(kid, day, '⚖️', 'O Estado se declarou neutro em matéria de fé.'); return { message: '⚖️ O Estado agora é neutro: nenhuma religião é oficial.' }; }
  const r = own(kid, religionId);
  if (r.status !== 'ativa') throw new Error('Só uma religião ativa pode ser a religião de Estado.');
  db.prepare('UPDATE religions SET is_state = 0 WHERE kingdom_id = ?').run(kid);
  db.prepare('UPDATE religions SET is_state = 1, prestige = MIN(100, prestige + 6) WHERE id = ?').run(r.id);
  const loss = r.share < 20 ? 1 : 0;
  if (loss) E().applyEffectToKingdom(kid, { stability: -1 });
  hist(kid, day, r.symbol, `${r.name} foi declarada religião de Estado.`);
  return { message: `${r.symbol} ${r.name} é agora a religião de Estado.${loss ? ' Como tem poucos seguidores, a decisão custou legitimidade (estabilidade −1).' : ''}` };
}
function createReligion(kid, o) {
  ensureState(kid);
  const name = (o.name || '').trim();
  if (name.length < 3) throw new Error('Dê um nome com pelo menos 3 letras.');
  if (!R.RELIGION_TYPES[o.type]) throw new Error('Tipo de religião inválido.');
  if (!R.HIERARCHIES[o.hierarchy]) throw new Error('Hierarquia inválida.');
  if (o.domain && !R.DEITY_DOMAINS[o.domain]) throw new Error('Domínio inválido.');
  const d = { ...R.DEFAULT_DOCTRINES };
  for (const [axis, opt] of Object.entries(o.doctrines || {})) { if (R.DOCTRINES[axis] && R.DOCTRINES[axis].options[opt]) d[axis] = opt; }
  if (db.prepare("SELECT 1 FROM religions WHERE kingdom_id = ? AND lower(name) = lower(?) AND status != 'extinta'").get(kid, name)) throw new Error('Já existe uma religião com esse nome.');
  spend(kid, R.CUSTOM_RELIGION_COST);
  const day = kingdomDay(kid);
  const dty = randomDeity(o.domain);
  const id = createReligionRow(kid, { name, symbol: (o.symbol || '⛪').slice(0, 4), color: /^#[0-9a-f]{6}$/i.test(o.color || '') ? o.color : colorFor(ri(0, 9)), type: o.type, deityName: (o.deityName || '').trim() || dty.name,
    deityTitle: dty.title, domain: o.domain || dty.domain, doctrines: d, hierarchy: o.hierarchy, origin: 'fundada por você', founder: db.prepare('SELECT ruler_name FROM kingdoms WHERE id = ?').get(kid).ruler_name, day, share: 2, fervor: 75, prestige: 12, custom: 1 });
  shrinkOthers(kid, id, 2);
  const r = religion(id);
  hist(kid, day, r.symbol, `Uma nova religião foi fundada: ${r.name}, venerando ${r.deity_name}.`);
  return { message: `${r.symbol} ${r.name} foi fundada! Começa pequena (2% da população), mas com fervor alto.`, id };
}
function setDoctrine(kid, religionId, axis, option) {
  const r = own(kid, religionId);
  if (!r.custom && !r.is_state) throw new Error('Você só pode reformar doutrinas da religião de Estado ou de religiões que fundou.');
  if (!R.DOCTRINES[axis] || !R.DOCTRINES[axis].options[option]) throw new Error('Doutrina inválida.');
  const d = docs(r);
  if (d[axis] === option) throw new Error('Essa já é a doutrina atual.');
  spend(kid, 100);
  d[axis] = option;
  db.prepare('UPDATE religions SET doctrines_json = ?, fervor = MAX(0, fervor - 10) WHERE id = ?').run(JSON.stringify(d), r.id);
  hist(kid, kingdomDay(kid), '📜', `${r.name} reformou sua doutrina: ${R.DOCTRINES[axis].name} → ${R.DOCTRINES[axis].options[option].name}.`);
  return { message: `📜 Doutrina reformada: ${R.DOCTRINES[axis].options[option].name}. O fervor caiu um pouco (mudanças causam estranhamento).` };
}
function setPolicy(kid, tithePct, subsidy) {
  ensureState(kid);
  const t = clamp(Math.round(Number(tithePct) || 0), 0, 20), s = clamp(Math.round(Number(subsidy) || 0), 0, 200);
  if (!db.prepare('SELECT 1 FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid) && (t > 0 || s > 0)) throw new Error('Defina uma religião de Estado antes de cobrar dízimo ou subsidiar.');
  db.prepare('UPDATE religion_state SET tithe_pct = ?, subsidy = ? WHERE kingdom_id = ?').run(t, s, kid);
  return { message: `Política religiosa atualizada: dízimo ${t}% das doações, subsídio de 💰 ${s} a cada 5 dias.` };
}
function setStatus(kid, religionId, status) {
  const r = own(kid, religionId);
  if (!['ativa', 'proibida'].includes(status)) throw new Error('Status inválido.');
  if (r.is_state && status === 'proibida') throw new Error('Não é possível proibir a religião de Estado: troque-a antes.');
  if (!['ativa', 'proibida', 'oculta'].includes(r.status)) throw new Error('Esta religião não está ativa.');
  db.prepare('UPDATE religions SET status = ? WHERE id = ?').run(status, r.id);
  if (status === 'proibida') { E().applyEffectToKingdom(kid, { stability: -1, happiness: -0.5 }); db.prepare('UPDATE religions SET fervor = MIN(100, fervor + 10) WHERE id = ?').run(r.id); }
  hist(kid, kingdomDay(kid), status === 'proibida' ? '🚫' : '✅', `${r.name} foi ${status === 'proibida' ? 'PROIBIDA' : 'legalizada'}.`);
  return { message: status === 'proibida' ? `🚫 ${r.name} foi proibida. Seus seguidores sofrem, o fervor sobe e podem surgir cultos clandestinos.` : `✅ ${r.name} foi legalizada.` };
}
function foundOrder(kid, religionId, orderKey) {
  const r = own(kid, religionId); const def = R.ORDERS[orderKey];
  if (!def) throw new Error('Ordem inválida.');
  if (r.status !== 'ativa') throw new Error('A religião precisa estar ativa.');
  if (r.share < 3) throw new Error('A religião precisa de pelo menos 3% de seguidores para sustentar uma ordem.');
  if (db.prepare("SELECT 1 FROM religion_orders WHERE kingdom_id = ? AND religion_id = ? AND order_key = ? AND status = 'ativa'").get(kid, r.id, orderKey)) throw new Error('Esta religião já tem essa ordem.');
  if (db.prepare("SELECT COUNT(*) c FROM religion_orders WHERE kingdom_id = ? AND status = 'ativa'").get(kid).c >= 8) throw new Error('Limite de 8 ordens ativas.');
  spend(kid, def.cost);
  const day = kingdomDay(kid);
  db.prepare('INSERT INTO religion_orders (kingdom_id, religion_id, order_key, members, influence, leader, founded_day) VALUES (?,?,?,?,?,?,?)')
    .run(kid, r.id, orderKey, ri(10, 18), 5, require('./dynastyCatalog').MALE_NAMES[ri(0, 15)] + ' ' + require('./dynastyCatalog').SURNAMES[ri(0, 20)], day);
  hist(kid, day, def.icon, `${def.name} foi fundada dentro de ${r.name}.`);
  return { message: `${def.icon} ${def.name} fundada! ${def.desc}` };
}
function growOrder(kid, orderId, qty) {
  const o = db.prepare("SELECT * FROM religion_orders WHERE id = ? AND kingdom_id = ? AND status = 'ativa'").get(orderId, kid);
  if (!o) throw new Error('Ordem não encontrada.');
  const n = clamp(Math.round(Number(qty) || 1), 1, 100);
  spend(kid, n * 15);
  db.prepare('UPDATE religion_orders SET members = members + ?, influence = MIN(100, influence + ?) WHERE id = ?').run(n * 2, n * 0.3, o.id);
  return { message: `Recrutados ${n * 2} novos membros (💰 ${n * 15}).` };
}
function dissolveOrder(kid, orderId) {
  const o = db.prepare("SELECT * FROM religion_orders WHERE id = ? AND kingdom_id = ?").get(orderId, kid);
  if (!o) throw new Error('Ordem não encontrada.');
  db.prepare("UPDATE religion_orders SET status = 'dissolvida' WHERE id = ?").run(o.id);
  return { message: 'Ordem dissolvida.' };
}
function attemptMiracle(kid, priestId, key) {
  ensureState(kid);
  const mk = R.MIRACLES[key]; if (!mk) throw new Error('Milagre desconhecido.');
  const pr = db.prepare("SELECT * FROM priests WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(priestId, kid);
  if (!pr) throw new Error('Sacerdote indisponível. Contrate sacerdotes na aba Religião e Cultura.');
  const rel = db.prepare('SELECT * FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid) || activeReligions(kid)[0];
  if (!rel) throw new Error('Nenhuma religião disponível.');
  spend(kid, R.MIRACLE_COST);
  const match = rel.deity_domain === mk.domain ? 10 : 0;
  const chance = clamp(25 + pr.faith * 0.3 + pr.charisma * 0.2 + rel.fervor * 0.15 + match - mk.difficulty, 8, 85);
  const roll = ri(1, 100), day = kingdomDay(kid);
  db.prepare('UPDATE priests SET experience = experience + 4 WHERE id = ?').run(pr.id);
  let tier, scale, text;
  if (roll <= chance * 0.2) { tier = 'extraordinario'; scale = 2; }
  else if (roll <= chance) { tier = 'sucesso'; scale = 1; }
  else if (roll <= chance + (100 - chance) * 0.25) { tier = 'parcial'; scale = 0.4; }
  else if (roll <= chance + (100 - chance) * 0.55) { tier = 'nada'; scale = 0; }
  else if (roll <= chance + (100 - chance) * 0.8) { tier = 'inesperado'; scale = rnd() < 0.5 ? 0.6 : -0.6; }
  else { tier = 'negativo'; scale = -1; }
  const eff = {};
  for (const [k, v] of Object.entries(mk.eff)) eff[k] = Math.round(v * scale * 10) / 10;
  if (tier === 'negativo') { eff.stability = (eff.stability || 0) - 1; }
  if (Object.keys(eff).length) E().applyEffectToKingdom(kid, eff);
  const dPres = tier === 'extraordinario' ? mk.prestige * 2 : tier === 'sucesso' ? mk.prestige : tier === 'parcial' ? mk.prestige * 0.4 : tier === 'negativo' ? -mk.prestige : tier === 'inesperado' && scale < 0 ? -2 : 0;
  db.prepare('UPDATE religions SET prestige = MAX(0, MIN(100, prestige + ?)) WHERE id = ?').run(dPres, rel.id);
  const label = { extraordinario: '✨ MILAGRE EXTRAORDINÁRIO', sucesso: '🙏 Milagre realizado', parcial: '🌤️ Milagre parcial', nada: '💨 Nada aconteceu', inesperado: scale < 0 ? '⚠️ Efeito inesperado (negativo)' : '🎁 Efeito inesperado (positivo)', negativo: '💥 O milagre falhou, e de forma humilhante' }[tier];
  if (['sucesso', 'extraordinario', 'parcial'].includes(tier)) inc(kid, 'miracles_ok'); else inc(kid, 'miracles_fail');
  text = `${label}: ${mk.name} por ${pr.name} (sorteio ${roll} vs ${Math.round(chance)}%).`;
  if (mk.relic && ['sucesso', 'extraordinario'].includes(tier)) { const rl = createRelic(kid, rel.id, day, false); text += ` Uma relíquia foi revelada: ${rl.name}!`; }
  hist(kid, day, mk.icon, text);
  return { message: text };
}
function createRelic(kid, religionId, day, ancient) {
  let roll = rnd(), acc = 0, rar = R.RELIC_RARITIES[0];
  for (const r of R.RELIC_RARITIES) { acc += r.chance; if (roll < acc) { rar = r; break; } }
  const kind = pick(R.RELIC_KINDS), adj = pick(R.RELIC_ADJ), origin = pick(R.RELIC_ORIGINS);
  const name = `${kind} ${adj.replace('(o)', '').replace('(a)', '')} ${origin}`.replace('Sagrada ', 'Sagrada ').trim();
  const authentic = ancient ? 1 : (rnd() < R.FAKE_RELIC_CHANCE ? 0 : 1);
  const id = db.prepare('INSERT INTO holy_relics (kingdom_id, religion_id, name, kind, rarity, authentic, power, origin, day) VALUES (?,?,?,?,?,?,?,?,?)').run(kid, religionId, name, kind, rar.key, authentic, rar.power, origin, day).lastInsertRowid;
  inc(kid, 'relics_found');
  return { id, name, rarity: rar };
}
function searchRelic(kid, religionId) {
  ensureState(kid);
  const r = religionId ? own(kid, religionId) : (db.prepare('SELECT * FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid) || activeReligions(kid)[0]);
  if (!r) throw new Error('Nenhuma religião disponível.');
  spend(kid, R.RELIC_SEARCH_COST);
  const day = kingdomDay(kid);
  const chance = clamp(35 + r.fervor * 0.2 + priestCount(kid) * 2, 15, 80), roll = ri(1, 100);
  if (roll > chance) { hist(kid, day, '🔍', `A busca por relíquias de ${r.name} não encontrou nada.`); return { message: `🔍 A busca não encontrou nada (sorteio ${roll} > ${Math.round(chance)}%).` }; }
  const rl = createRelic(kid, r.id, day, false);
  hist(kid, day, rl.rarity.icon, `Uma relíquia ${rl.rarity.name.toLowerCase()} foi encontrada: ${rl.name}.`);
  return { message: `${rl.rarity.icon} Relíquia ${rl.rarity.name} encontrada (sorteio ${roll} ≤ ${Math.round(chance)}%): "${rl.name}". Ela pode ser falsa — verifique antes de exibir.` };
}
function relicAction(kid, relicId, action) {
  const rl = db.prepare('SELECT * FROM holy_relics WHERE id = ? AND kingdom_id = ?').get(relicId, kid);
  if (!rl) throw new Error('Relíquia não encontrada.');
  const day = kingdomDay(kid);
  if (action === 'verificar') {
    if (rl.verified) throw new Error('Esta relíquia já foi verificada.');
    spend(kid, 60);
    db.prepare('UPDATE holy_relics SET verified = 1 WHERE id = ?').run(rl.id);
    if (!rl.authentic) { db.prepare("UPDATE holy_relics SET status = 'falsa' WHERE id = ?").run(rl.id); return { message: `🔎 FALSA! "${rl.name}" era uma falsificação. Vendê-la como verdadeira seria fraude.` }; }
    return { message: `🔎 AUTÊNTICA! "${rl.name}" é uma relíquia verdadeira.` };
  }
  if (rl.status === 'roubada' || rl.status === 'vendida' || rl.status === 'perdida') throw new Error('Esta relíquia não está mais com você.');
  if (action === 'exibir') {
    if (rl.status === 'falsa' || (!rl.authentic && rl.verified)) throw new Error('Esta relíquia é falsa.');
    db.prepare("UPDATE holy_relics SET status = 'exibida' WHERE id = ?").run(rl.id);
    if (rl.religion_id) db.prepare('UPDATE religions SET prestige = MIN(100, prestige + ?) WHERE id = ?').run(rl.power, rl.religion_id);
    if (!rl.authentic) { E().applyEffectToKingdom(kid, { happiness: -0.3 }); }
    return { message: `🏺 "${rl.name}" está em exibição: atrai peregrinos e prestígio — e ladrões.` };
  }
  if (action === 'guardar') { db.prepare("UPDATE holy_relics SET status = 'guardada' WHERE id = ?").run(rl.id); return { message: 'Relíquia guardada no cofre do templo.' }; }
  if (action === 'vender') {
    const price = Math.round(100 * rl.power * (rl.authentic ? 1 : 0.2));
    db.prepare("UPDATE holy_relics SET status = 'vendida' WHERE id = ?").run(rl.id);
    E().applyEffectToKingdom(kid, { gold: price });
    if (!rl.authentic && !rl.verified) { try { require('./securityEngine').openCase(kid, day, [], 'fraude_religiosa'); } catch (_e) { __kotDev(_e); /* noop */ } return { message: `💰 Vendida por ${price} — mas era FALSA e o comprador logo vai reclamar (fraude religiosa registrada).` }; }
    return { message: `💰 Relíquia vendida por ${price}.` };
  }
  throw new Error('Ação inválida.');
}
function commissionText(kid, religionId, kind) {
  const r = own(kid, religionId); const def = R.TEXT_KINDS[kind];
  if (!def) throw new Error('Tipo de texto inválido.');
  const scribes = db.prepare("SELECT COUNT(*) c FROM religion_orders WHERE kingdom_id = ? AND order_key = 'escribas' AND status = 'ativa'").get(kid).c;
  spend(kid, Math.round(R.TEXT_COST * (scribes ? 0.7 : 1)));
  const title = `${pick(def.prefix)} ${pick(R.TEXT_SUBJECTS)}`;
  const status = kind === 'proibido' ? 'proibido' : kind === 'perdido' ? 'perdido' : 'preservado';
  db.prepare('INSERT INTO sacred_texts (kingdom_id, religion_id, title, kind, status, day) VALUES (?,?,?,?,?,?)').run(kid, r.id, title, kind, status, kingdomDay(kid));
  inc(kid, 'texts_written');
  db.prepare('UPDATE religions SET prestige = MIN(100, prestige + 2) WHERE id = ?').run(r.id);
  try { db.prepare('UPDATE tech_state SET knowledge = knowledge + 12 WHERE kingdom_id = ?').run(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  return { message: `${def.icon} "${title}" foi escrito para ${r.name}.${kind === 'proibido' ? ' É um texto proibido: guarde-o bem.' : ''} (+2 prestígio, +12 conhecimento)` };
}
function convertAction(kid, religionId, qty) {
  const r = own(kid, religionId);
  if (r.status === 'esquecida' || r.status === 'extinta') throw new Error('Esta religião não pode receber missões agora.');
  const n = clamp(Math.round(Number(qty) || 1), 1, 50);
  const cost = n * 50;
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  if (gold < cost) { const max = Math.floor(gold / 50); throw new Error(`Custo total: 💰 ${cost}. Você tem ${Math.floor(gold)} — faltam ${Math.ceil(cost - gold)}. Máximo possível agora: ${max}.`); }
  spend(kid, cost);
  const conv = db.prepare("SELECT order_key, members FROM religion_orders WHERE kingdom_id = ? AND religion_id = ? AND status = 'ativa'").all(kid, r.id).reduce((s, o) => s + ((R.ORDERS[o.order_key] || {}).conversion || 0), 0);
  let gained = 0, ok = 0;
  for (let i = 0; i < n; i++) { if (rnd() < 0.55 + conv + r.fervor / 400) { ok++; gained += 0.25 + rnd() * 0.3; } }
  gained = Math.round(gained * 100) / 100;
  if (gained > 0) { db.prepare('UPDATE religions SET share = share + ?, converts = converts + ? WHERE id = ?').run(gained, Math.round(gained * pop(kid) / 100), r.id); shrinkOthers(kid, r.id, gained); inc(kid, 'conversions', Math.round(gained * pop(kid) / 100)); }
  hist(kid, kingdomDay(kid), '📣', `${n} missão(ões) por ${r.name}: ${ok} bem-sucedida(s), +${gained}% de seguidores.`);
  return { message: `📣 ${ok} de ${n} missões deram certo: ${r.name} ganhou +${gained}% de seguidores (💰 ${cost}).` };
}
function reviveAncient(kid, religionId) {
  const r = own(kid, religionId);
  if (r.status !== 'esquecida') throw new Error('Esta religião não está esquecida.');
  spend(kid, 250);
  db.prepare("UPDATE religions SET status = 'ativa', share = 1.5, prestige = prestige + 10, custom = 1 WHERE id = ?").run(r.id);
  shrinkOthers(kid, r.id, 1.5);
  hist(kid, kingdomDay(kid), '🗿', `${r.name}, uma religião esquecida, foi revivida.`);
  return { message: `🗿 ${r.name} renasceu! Começa com 1,5% de seguidores e muito prestígio por sua antiguidade.` };
}
function resolveDecision(kid, decisionId, choice) {
  const d = db.prepare("SELECT * FROM religion_decisions WHERE id = ? AND kingdom_id = ? AND status = 'pendente'").get(decisionId, kid);
  if (!d) throw new Error('Decisão não encontrada ou já resolvida.');
  const day = kingdomDay(kid); let msg;
  if (d.kind.startsWith('conflito:')) {
    if (choice === 'mediar') {
      spend(kid, 80); const roll = ri(1, 100);
      if (roll <= 60) { E().applyEffectToKingdom(kid, { stability: 1 }); inc(kid, 'conflicts_resolved'); msg = `A mediação funcionou (sorteio ${roll} ≤ 60%): os ânimos se acalmaram.`; }
      else { E().applyEffectToKingdom(kid, { stability: -1 }); msg = `A mediação FALHOU (sorteio ${roll} > 60%): as partes saíram mais irritadas.`; }
    } else if (choice === 'reprimir') {
      const roll = ri(1, 100);
      if (roll <= 50) { E().applyEffectToKingdom(kid, { stability: 1, happiness: -0.8 }); msg = `A repressão funcionou (sorteio ${roll} ≤ 50%), mas o povo ficou ressentido.`; }
      else { E().applyEffectToKingdom(kid, { stability: -3, happiness: -1 }); msg = `A repressão saiu pela culatra (sorteio ${roll} > 50%): protestos e revolta (estabilidade −3).`; }
    } else if (choice === 'ignorar') { E().applyEffectToKingdom(kid, { stability: -1.5 }); msg = 'Você ignorou o conflito, que se agravou (estabilidade −1,5).'; }
    else throw new Error('Escolha inválida.');
  } else if (d.kind === 'cisma') {
    const r = religion(d.ref_id);
    if (!r) throw new Error('Religião não encontrada.');
    if (choice === 'reconhecer') { const nr = doSchism(kid, r, day, [], 0.3); msg = nr ? `Você reconheceu a nova corrente: "${nr.name}" nasceu em paz.` : 'O movimento era pequeno demais para se formalizar.'; if (nr) inc(kid, 'conflicts_resolved'); }
    else if (choice === 'reprimir') {
      const roll = ri(1, 100);
      if (roll <= 55) { db.prepare('UPDATE religions SET prestige = prestige + 2 WHERE id = ?').run(r.id); msg = `A dissidência foi sufocada (sorteio ${roll} ≤ 55%).`; }
      else { doSchism(kid, r, day, [], 0.45); E().applyEffectToKingdom(kid, { stability: -2 }); msg = `A repressão fracassou (sorteio ${roll} > 55%): o cisma foi maior e violento (estabilidade −2).`; }
    } else if (choice === 'reunificar') {
      spend(kid, 120); const roll = ri(1, 100);
      if (roll <= 45) { db.prepare('UPDATE religions SET fervor = MIN(100, fervor + 15) WHERE id = ?').run(r.id); inc(kid, 'conflicts_resolved'); msg = `Um concílio reconciliou os dissidentes (sorteio ${roll} ≤ 45%): o fervor renasceu.`; }
      else { doSchism(kid, r, day, [], 0.3); msg = `O concílio fracassou (sorteio ${roll} > 45%) e o cisma ocorreu.`; }
    } else throw new Error('Escolha inválida.');
  } else if (d.kind === 'culto') {
    const c = db.prepare('SELECT * FROM secret_cults WHERE id = ?').get(d.ref_id);
    if (!c) throw new Error('Culto não encontrado.');
    if (choice === 'dissolver') {
      const roll = ri(1, 100), chance = 55 + (db.prepare("SELECT COUNT(*) c FROM religion_orders WHERE kingdom_id = ? AND order_key = 'inquisidores' AND status = 'ativa'").get(kid).c ? 20 : 0);
      if (roll <= chance) { db.prepare("UPDATE secret_cults SET status = 'dissolvido' WHERE id = ?").run(c.id); E().applyEffectToKingdom(kid, { stability: 0.5 }); msg = `O culto "${c.name}" foi dissolvido e seus líderes presos (sorteio ${roll} ≤ ${chance}%).`; }
      else { db.prepare("UPDATE secret_cults SET status = 'oculto', secrecy = 90 WHERE id = ?").run(c.id); msg = `A operação falhou (sorteio ${roll} > ${chance}%): o culto fugiu para a clandestinidade mais cauteloso.`; }
    } else if (choice === 'infiltrar') {
      const roll = ri(1, 100);
      if (roll <= 45) { db.prepare("UPDATE secret_cults SET members = MAX(3, members - 4), secrecy = 95 WHERE id = ?").run(c.id); E().applyEffectToKingdom(kid, { gold: 80 }); db.prepare("UPDATE secret_cults SET status = 'oculto' WHERE id = ?").run(c.id); msg = `Um agente se infiltrou (sorteio ${roll} ≤ 45%): o culto enfraqueceu por dentro e você apreendeu 💰 80.`; }
      else { db.prepare("UPDATE secret_cults SET status = 'oculto' WHERE id = ?").run(c.id); E().applyEffectToKingdom(kid, { stability: -0.5 }); msg = `O agente foi descoberto e morto (sorteio ${roll} > 45%).`; }
    } else if (choice === 'tolerar') { db.prepare("UPDATE secret_cults SET status = 'oculto', members = members + 6 WHERE id = ?").run(c.id); msg = 'Você tolerou o culto, que cresceu em silêncio.'; }
    else throw new Error('Escolha inválida.');
  } else throw new Error('Decisão desconhecida.');
  db.prepare("UPDATE religion_decisions SET status = 'resolvida', outcome = ? WHERE id = ?").run(msg, d.id);
  hist(kid, day, '📜', msg);
  return { message: msg };
}
function setTolerance(kid, level) { return require('./cultureEngine').setTolerance(kid, level); }

// ------------------------------------------------------------------
// Visoes
// ------------------------------------------------------------------
function religionView(r, P) {
  const t = R.RELIGION_TYPES[r.type] || { name: r.type, icon: '⛪' };
  const dm = R.DEITY_DOMAINS[r.deity_domain];
  const h = R.HIERARCHIES[r.hierarchy] || R.HIERARCHIES.simples;
  const d = docs(r);
  const parent = r.parent_id ? religion(r.parent_id) : null;
  return {
    id: r.id, name: r.name, symbol: r.symbol, color: r.color, type: r.type, typeName: t.name, typeIcon: t.icon,
    deity: { name: r.deity_name, title: r.deity_title, domain: r.deity_domain, domainName: dm ? dm[0] : null, domainIcon: dm ? dm[1] : '' },
    doctrines: Object.entries(d).map(([axis, opt]) => ({ axis, axisName: (R.DOCTRINES[axis] || {}).name, icon: (R.DOCTRINES[axis] || {}).icon, option: opt, optionName: ((R.DOCTRINES[axis] || { options: {} }).options[opt] || {}).name })),
    hierarchy: { key: r.hierarchy, name: h.name, ranks: h.ranks }, origin: r.origin, founder: r.founder, parent: parent ? { id: parent.id, name: parent.name } : null,
    foundedDay: r.founded_day, share: Math.round(r.share * 10) / 10, followers: Math.round(P * r.share / 100), fervor: Math.round(r.fervor), prestige: Math.round(r.prestige),
    wealth: Math.round(r.wealth), status: r.status, isState: !!r.is_state, custom: !!r.custom, hostility: Math.round(hostilityOf(r) * 10) / 10,
  };
}
function getOverview(kid) {
  ensureState(kid);
  const day = kingdomDay(kid); const P = pop(kid);
  const st = db.prepare('SELECT * FROM religion_state WHERE kingdom_id = ?').get(kid);
  const cs = db.prepare('SELECT tolerance FROM culture_state WHERE kingdom_id = ?').get(kid);
  const all = db.prepare("SELECT * FROM religions WHERE kingdom_id = ? ORDER BY (status = 'extinta'), share DESC, id").all(kid);
  const views = all.map(r => religionView(r, P));
  const orders = db.prepare("SELECT * FROM religion_orders WHERE kingdom_id = ? AND status = 'ativa'").all(kid).map(o => {
    const def = R.ORDERS[o.order_key]; const r = religion(o.religion_id);
    return { id: o.id, key: o.order_key, name: def.name, icon: def.icon, desc: def.desc, religionName: r ? r.name : '?', members: o.members, influence: Math.round(o.influence), leader: o.leader, foundedDay: o.founded_day };
  });
  const relics = db.prepare('SELECT * FROM holy_relics WHERE kingdom_id = ? ORDER BY id DESC LIMIT 60').all(kid).map(x => {
    const rar = R.RELIC_RARITIES.find(q => q.key === x.rarity); const r = x.religion_id ? religion(x.religion_id) : null;
    return { id: x.id, name: x.name, rarity: rar.name, rarityIcon: rar.icon, power: x.power, status: x.status, verified: !!x.verified, authentic: x.verified ? !!x.authentic : null, religionName: r ? r.name : null, day: x.day };
  });
  const texts = db.prepare('SELECT * FROM sacred_texts WHERE kingdom_id = ? ORDER BY id DESC LIMIT 60').all(kid).map(x => {
    const r = x.religion_id ? religion(x.religion_id) : null; const def = R.TEXT_KINDS[x.kind];
    return { id: x.id, title: x.title, kind: x.kind, kindName: def.name, icon: def.icon, status: x.status, religionName: r ? r.name : null };
  });
  const cults = db.prepare("SELECT * FROM secret_cults WHERE kingdom_id = ? AND status != 'oculto' ORDER BY id DESC").all(kid).map(c => ({ id: c.id, name: c.name, goal: c.goal, members: c.members, status: c.status }));
  const hiddenCults = db.prepare("SELECT COUNT(*) c FROM secret_cults WHERE kingdom_id = ? AND status = 'oculto'").get(kid).c;
  const decisions = db.prepare('SELECT * FROM religion_decisions WHERE kingdom_id = ? ORDER BY (status = \'pendente\') DESC, id DESC LIMIT 15').all(kid).map(d => {
    let title = d.kind, ref = null;
    if (d.kind.startsWith('conflito:')) { const k = R.CONFLICT_KINDS[d.kind.split(':')[1]]; title = k.name; ref = k.icon; }
    else if (d.kind === 'cisma') { const r = religion(d.ref_id); title = `Cisma em ${r ? r.name : '?'}`; ref = '✂️'; }
    else if (d.kind === 'culto') { const c = db.prepare('SELECT name FROM secret_cults WHERE id = ?').get(d.ref_id); title = `Culto secreto: ${c ? c.name : '?'}`; ref = '🕯️'; }
    return { id: d.id, kind: d.kind.split(':')[0], title, icon: ref, status: d.status, outcome: d.outcome, daysLeft: Math.max(0, d.deadline_day - day) };
  });
  const priests = db.prepare("SELECT id, name, faith, charisma, experience FROM priests WHERE kingdom_id = ? AND status = 'ativo'").all(kid);
  const donations = Math.round(views.filter(v => ['ativa', 'proibida', 'oculta'].includes(v.status)).reduce((s, v) => s + P * (v.share / 100) * (v.fervor / 100) * 0.04, 0) * 10) / 10;
  const aiFaith = db.prepare('SELECT a.id, a.name, a.banner_symbol symbol, a.faith_key, a.faith_fervor, COALESCE(r.embassy_level, 0) emb FROM ai_kingdoms a LEFT JOIN diplomacy_relations r ON r.ai_kingdom_id = a.id AND r.kingdom_id = ?').all(kid).map(a => {
    const c = Cult.RELIGIONS.find(x => x.key === a.faith_key);
    return { aiId: a.id, aiName: a.name, symbol: a.symbol, known: a.emb > 0, key: a.faith_key, name: a.emb > 0 && c ? c.name : null, icon: c ? c.icon : '❔', color: colorFor(Cult.RELIGIONS.findIndex(x => x.key === a.faith_key)), fervor: a.emb > 0 ? a.faith_fervor : null,
      sameFaith: !!views.find(v => v.isState && v.name === (c && c.name)) };
  });
  const state = views.find(v => v.isState) || null;
  return {
    population: P, atheistShare: atheistShare(kid), stateReligionId: state ? state.id : null, tolerance: cs ? cs.tolerance : 'parcial', toleranceFactor: toleranceFactor(kid),
    toleranceLevels: Object.entries(Cult.TOLERANCE_LEVELS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    tension: st.tension, religions: views, orders, relics, texts, cults, hiddenCultsHint: hiddenCults > 0 && st.tension > 10 ? 'Há rumores de atividade clandestina...' : null, decisions, priests,
    treasury: { wealthTotal: Math.round(views.reduce((s, v) => s + v.wealth, 0)), donationsPerCycle: donations, totalIn: Math.round(st.treasury_in), totalOut: Math.round(st.treasury_out), titheCollected: Math.round(st.tithe_collected), tithePct: st.tithe_pct, subsidy: st.subsidy },
    counters: { miraclesOk: st.miracles_ok, miraclesFail: st.miracles_fail, conversions: st.conversions, schisms: st.schisms, relicsFound: st.relics_found, textsWritten: st.texts_written, cultsFound: st.cults_found, conflictsResolved: st.conflicts_resolved, ancientsFound: st.ancients_found },
    religiousBuildings: religiousBuildings(kid), modifiers: getModifiers(kid), aiFaith,
    catalog: {
      types: Object.entries(R.RELIGION_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
      domains: Object.entries(R.DEITY_DOMAINS).map(([k, v]) => ({ key: k, name: v[0], icon: v[1] })),
      doctrines: Object.entries(R.DOCTRINES).map(([k, v]) => ({ axis: k, name: v.name, icon: v.icon, options: Object.entries(v.options).map(([ok, ov]) => ({ key: ok, name: ov.name, mod: ov.mod })) })),
      hierarchies: Object.entries(R.HIERARCHIES).map(([k, v]) => ({ key: k, name: v.name, ranks: v.ranks })),
      orders: Object.entries(R.ORDERS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, cost: v.cost, desc: v.desc })),
      miracles: Object.entries(R.MIRACLES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, difficulty: v.difficulty, domain: v.domain })),
      textKinds: Object.entries(R.TEXT_KINDS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
      costs: { custom: R.CUSTOM_RELIGION_COST, miracle: R.MIRACLE_COST, relicSearch: R.RELIC_SEARCH_COST, text: R.TEXT_COST },
    },
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'religiao' ORDER BY id DESC LIMIT 60").all(kid),
  };
}
function getSnapshotFields(kid) {
  const st = db.prepare('SELECT * FROM religion_state WHERE kingdom_id = ?').get(kid);
  if (!st) return { relReligions: 0, relMaxFollowers: 0, relOrders: 0, relMiracles: 0, relRelics: 0, relTexts: 0, relSchisms: 0, relCults: 0, relConflicts: 0, relConversions: 0, relAncients: 0, relCustom: 0, relPrestige: 0, relStateSet: 0, relTemples: 0 };
  const act = activeReligions(kid); const P = pop(kid);
  return {
    relReligions: act.filter(r => r.status === 'ativa' && r.share >= 1).length, relMaxFollowers: Math.round(Math.max(0, ...act.map(r => P * r.share / 100))),
    relOrders: db.prepare("SELECT COUNT(*) c FROM religion_orders WHERE kingdom_id = ? AND status = 'ativa'").get(kid).c, relMiracles: st.miracles_ok, relRelics: db.prepare("SELECT COUNT(*) c FROM holy_relics WHERE kingdom_id = ? AND authentic = 1").get(kid).c,
    relTexts: st.texts_written, relSchisms: st.schisms, relCults: st.cults_found, relConflicts: st.conflicts_resolved, relConversions: st.conversions, relAncients: st.ancients_found,
    relCustom: db.prepare("SELECT COUNT(*) c FROM religions WHERE kingdom_id = ? AND custom = 1 AND status != 'extinta'").get(kid).c, relPrestige: Math.round(Math.max(0, ...act.map(r => r.prestige))),
    relStateSet: act.some(r => r.is_state) ? 1 : 0, relTemples: religiousBuildings(kid),
  };
}

module.exports = {
  ensureState, advanceDay, getModifiers, getOverview, getSnapshotFields,
  setStateReligion, createReligion, setDoctrine, setPolicy, setStatus, foundOrder, growOrder, dissolveOrder, attemptMiracle, searchRelic, relicAction,
  commissionText, convertAction, reviveAncient, resolveDecision, setTolerance,
};
