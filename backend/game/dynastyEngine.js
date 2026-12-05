require('../database/dev');
// game/dynastyEngine.js
// Motor de dinastias: familias reais/nobres/comerciais/militares/etc,
// genealogia (pais, conjuges, filhos), nascimentos e mortes com sorteio,
// casamentos (inclusive diplomaticos, ligados a Fase 23), heranca e
// testamentos, sucessao conforme o governo, regencia, escandalos e
// filhos ilegitimos, adocao, educacao de herdeiros, nobreza e titulos,
// pretendentes e dinastias dos reinos de IA. Estende a tabela
// dynasty_members da Etapa 9 em vez de substitui-la.

const db = require('../database/db');
const D = require('./dynastyCatalog');

const E = () => require('./gameEngine');
const Pol = () => require('./politicsCatalog');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 2; // ~N(0, ~1)
const kingdomDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'dinastia');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const Xtra = () => require('./dynastyExtra');
const inc = (kid, col, n = 1) => db.prepare(`UPDATE dynasty_state SET ${col} = ${col} + ? WHERE kingdom_id = ?`).run(n, kid);

// ------------------------------------------------------------------
// Geracao de pessoas
// ------------------------------------------------------------------
function randName(sex, surname) { return `${pick(sex === 'F' ? D.FEMALE_NAMES : D.MALE_NAMES)} ${surname || pick(D.SURNAMES)}`; }
function surnameOf(name) { return name.split(' ').slice(1).join(' ') || pick(D.SURNAMES); }
function parseStats(row) { try { return row.stats_json ? JSON.parse(row.stats_json) : null; } catch (_e) { __kotDev(_e); return null; } }
function genStats(a, b) {
  const sa = a && parseStats(a), sb = b && parseStats(b);
  const out = {};
  for (const k of D.STAT_KEYS) {
    let base;
    if (sa && sb) base = (sa[k] + sb[k]) / 2 + gauss() * 8;
    else if (sa || sb) base = (sa || sb)[k] * 0.7 + 45 * 0.3 + gauss() * 10;
    else base = 45 + gauss() * 12;
    out[k] = Math.round(clamp(base, 5, 95));
  }
  if (rnd() < 0.06) { const k = pick(D.STAT_KEYS); out[k] = Math.round(clamp(out[k] + 20, 5, 95)); } // talento raro
  return out;
}
function genPersonality(a, b) {
  const keys = Object.keys(D.PERSONALITIES);
  const parent = pick([a, b].filter(x => x && x.personality));
  if (parent && rnd() < 0.4) return parent.personality;
  return pick(keys);
}
function genDisease(a, b) {
  for (const p of [a, b]) {
    if (p && p.disease && D.DISEASES[p.disease] && D.DISEASES[p.disease].hereditary && rnd() < 0.35) return p.disease;
  }
  if (rnd() < 0.01) return pick(Object.keys(D.DISEASES).filter(k => D.DISEASES[k].hereditary));
  return null;
}
function createMember(o) {
  const day = o.day;
  const father = o.fatherId ? db.prepare('SELECT * FROM dynasty_members WHERE id = ?').get(o.fatherId) : null;
  const mother = o.motherId ? db.prepare('SELECT * FROM dynasty_members WHERE id = ?').get(o.motherId) : null;
  const stats = o.stats || genStats(father, mother);
  const disease = o.disease !== undefined ? o.disease : genDisease(father, mother);
  const health = clamp(ri(65, 95) - (disease ? D.DISEASES[disease].healthPenalty : 0), 20, 100);
  const r = db.prepare(`INSERT INTO dynasty_members (kingdom_id, name, role, age, sex, status, family_id, father_id, mother_id, spouse_id, birth_day,
      personality, education, title, stats_json, health, disease, legit, adopted, foreign_ai_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(o.kingdomId, o.name, o.role || 'membro', o.age, o.sex, 'vivo', o.familyId || null, o.fatherId || null, o.motherId || null, o.spouseId || null,
      day - o.age * 365 - ri(0, 300), o.personality || genPersonality(father, mother), o.education || null, o.title || null,
      JSON.stringify(stats), health, disease, o.legit === undefined ? 1 : o.legit, o.adopted ? 1 : 0, o.foreignAiId || null);
  return r.lastInsertRowid;
}
const member = (id) => db.prepare('SELECT * FROM dynasty_members WHERE id = ?').get(id);
const famRow = (id) => db.prepare('SELECT * FROM families WHERE id = ?').get(id);

// ------------------------------------------------------------------
// Familias
// ------------------------------------------------------------------
function usedSurnames(kid) { return new Set(db.prepare('SELECT name FROM families WHERE kingdom_id = ?').all(kid).map(f => f.name)); }
function createFamily(kid, kind, day, opts = {}) {
  const used = usedSurnames(kid);
  const surname = opts.surname || (D.SURNAMES.filter(s => !used.has(s))[Math.floor(rnd() * Math.max(1, D.SURNAMES.filter(s => !used.has(s)).length))] || pick(D.SURNAMES) + ' II');
  const fam = db.prepare('INSERT INTO families (kingdom_id, name, kind, symbol, prestige, wealth, loyalty, founded_day, origin) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(kid, surname, kind, pick(D.FAMILY_SYMBOLS), opts.prestige || (kind === 'comum' ? ri(8, 25) : ri(25, 55)), opts.wealth || ri(60, 400), ri(45, 70), day, pick(D.FAMILY_ORIGINS)).lastInsertRowid;
  const headAge = ri(30, 55);
  const headId = createMember({ kingdomId: kid, familyId: fam, name: randName('M', surname), sex: 'M', age: headAge, role: 'membro', day,
    title: kind === 'nobre' ? pick(['barao', 'visconde', 'conde']) : null });
  const spouseId = createMember({ kingdomId: kid, familyId: fam, name: randName('F', surname), sex: 'F', age: headAge - ri(0, 6), role: 'membro', day, spouseId: headId });
  db.prepare('UPDATE dynasty_members SET spouse_id = ? WHERE id = ?').run(spouseId, headId);
  const kids = ri(0, 3);
  for (let i = 0; i < kids; i++) {
    const sex = rnd() < 0.5 ? 'M' : 'F';
    createMember({ kingdomId: kid, familyId: fam, name: randName(sex, surname), sex, age: Math.max(0, headAge - ri(20, 34)), fatherId: headId, motherId: spouseId, day });
  }
  const head = member(headId);
  const lvl = head.title ? D.titleByKey[head.title].rank : 0;
  db.prepare('UPDATE families SET head_id = ?, title_level = ? WHERE id = ?').run(headId, lvl, fam);
  return fam;
}


// Etapa 32: governante sem registro familiar (golpe/eleicao) ganha uma linhagem PERSISTENTE
// (pais, irmaos) nas tabelas da Dinastia, em vez de parentes sorteados a cada consulta.
function ensureRulerLineage(kid, rulerId, day) {
  const g = member(rulerId); if (!g || g.father_id || g.mother_id) return false;
  const surname = surnameOf(g.name);
  const fAge = g.age + ri(22, 34), mAge = g.age + ri(20, 32);
  const fAlive = fAge < 80 && rnd() < 0.5, mAlive = mAge < 82 && rnd() < 0.6;
  const fam = g.family_id || null;
  const f = createMember({ kingdomId: kid, familyId: fam, name: randName('M', surname), sex: 'M', age: fAge, role: 'parente', day });
  const m = createMember({ kingdomId: kid, familyId: fam, name: randName('F', surname), sex: 'F', age: mAge, role: 'parente', day, spouseId: f });
  db.prepare('UPDATE dynasty_members SET spouse_id = ? WHERE id = ?').run(m, f);
  if (!fAlive) db.prepare("UPDATE dynasty_members SET status = 'falecido', death_day = ? WHERE id = ?").run(day - ri(30, 3000), f);
  if (!mAlive) db.prepare("UPDATE dynasty_members SET status = 'falecido', death_day = ? WHERE id = ?").run(day - ri(30, 3000), m);
  db.prepare('UPDATE dynasty_members SET father_id = ?, mother_id = ? WHERE id = ?').run(f, m, g.id);
  const usedN = new Set(db.prepare('SELECT name FROM dynasty_members WHERE kingdom_id = ?').all(kid).map(r => r.name));
  for (let i = 0; i < ri(0, 3); i++) { const sex = rnd() < 0.5 ? 'M' : 'F'; let nn = randName(sex, surname); for (let t = 0; t < 8 && usedN.has(nn); t++) nn = randName(sex, surname); usedN.add(nn); createMember({ kingdomId: kid, familyId: fam, name: nn, sex, age: Math.max(2, g.age + ri(-9, 9)), fatherId: f, motherId: m, role: 'parente', day }); }
  return true;
}

function ensureState(kingdomId) {
  if (!db.prepare('SELECT 1 FROM dynasty_state WHERE kingdom_id = ?').get(kingdomId)) {
    db.prepare('INSERT INTO dynasty_state (kingdom_id) VALUES (?)').run(kingdomId);
  }
  try { require('./politicsEngine').ensurePolitics(kingdomId); } catch (_e) { __kotDev(_e); /* politica ainda indisponivel */ }
  const day = kingdomDay(kingdomId);
  syncRoyal(kingdomId, day);
  const nonRoyal = db.prepare('SELECT COUNT(*) c FROM families WHERE kingdom_id = ? AND is_royal = 0').get(kingdomId).c;
  if (nonRoyal === 0) for (const kind of ['nobre', 'nobre', 'comercial', 'militar', 'religiosa', 'comum', 'comum']) createFamily(kingdomId, kind, day);
}

// Vincula as linhas da Etapa 9 (governante/consorte/herdeiros) a uma familia real
function syncRoyal(kingdomId, day) {
  const gov = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo' ORDER BY id DESC").get(kingdomId);
  if (!gov) return;
  let royalId;
  if (gov.family_id) {
    royalId = gov.family_id; // herdeiro assumiu: continua na mesma familia
  } else {
    const old = db.prepare('SELECT id FROM families WHERE kingdom_id = ? AND is_royal = 1').all(kingdomId);
    for (const o of old) {
      db.prepare("UPDATE families SET is_royal = 0, kind = 'nobre', title_level = MAX(title_level, 2), origin = 'a antiga casa real, deposta' WHERE id = ?").run(o.id);
      db.prepare("UPDATE dynasty_members SET role = 'membro' WHERE family_id = ? AND status = 'vivo' AND role IN ('consorte','herdeiro','parente','bastardo')").run(o.id);
    }
    royalId = db.prepare('INSERT INTO families (kingdom_id, name, kind, symbol, prestige, wealth, loyalty, is_royal, founded_day, origin, head_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(kingdomId, surnameOf(gov.name), 'real', pick(D.FAMILY_SYMBOLS), 60, 1500, 80, 1, day, 'a casa que ocupa o trono', gov.id).lastInsertRowid;
  }
  db.prepare('UPDATE families SET is_royal = 1, kind = ?, head_id = ?, status = ? WHERE id = ?').run('real', gov.id, 'ativa', royalId);
  // preencher linhas ainda sem dados
  const unlinked = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND (family_id IS NULL OR stats_json IS NULL) AND role IN ('governante','consorte','herdeiro','parente')").all(kingdomId);
  for (const m of unlinked) {
    const stats = m.stats_json || JSON.stringify(genStats(null, null));
    db.prepare('UPDATE dynasty_members SET family_id = COALESCE(family_id, ?), birth_day = COALESCE(birth_day, ?), personality = COALESCE(personality, ?), stats_json = ?, health = COALESCE(health, 80) WHERE id = ?')
      .run(royalId, day - m.age * 365 - ri(0, 300), pick(Object.keys(D.PERSONALITIES)), stats, m.id);
  }
  const g = member(gov.id);
  const consort = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'consorte' AND status = 'vivo' ORDER BY id DESC").get(kingdomId);
  // consorte "velha" (de um governante anterior) vira parente
  for (const c of db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'consorte' AND status = 'vivo'").all(kingdomId)) {
    if (c.spouse_id && c.spouse_id !== gov.id) db.prepare("UPDATE dynasty_members SET role = 'parente' WHERE id = ?").run(c.id);
  }
  const spouseOfGov = g.spouse_id ? member(g.spouse_id) : null;
  if (spouseOfGov && spouseOfGov.status === 'vivo') db.prepare("UPDATE dynasty_members SET role = 'consorte' WHERE id = ?").run(spouseOfGov.id);
  const c2 = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'consorte' AND status = 'vivo' ORDER BY id DESC").get(kingdomId);
  if (c2 && !g.spouse_id) {
    db.prepare('UPDATE dynasty_members SET spouse_id = ? WHERE id = ?').run(c2.id, gov.id);
    db.prepare('UPDATE dynasty_members SET spouse_id = ? WHERE id = ?').run(gov.id, c2.id);
  }
  // herdeiros sem pais: filhos do casal governante
  const gg = member(gov.id);
  for (const h of db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'herdeiro' AND status = 'vivo' AND father_id IS NULL AND mother_id IS NULL").all(kingdomId)) {
    db.prepare('UPDATE dynasty_members SET father_id = ?, mother_id = ? WHERE id = ?').run(gov.id, gg.spouse_id || null, h.id);
  }
  db.prepare("UPDATE dynasty_members SET death_day = COALESCE(death_day, ?), death_cause = COALESCE(death_cause, 'causas naturais') WHERE kingdom_id = ? AND status = 'falecido'").run(day, kingdomId);
}

// ------------------------------------------------------------------
// Sucessao (lei depende do governo) e reivindicacoes
// ------------------------------------------------------------------
function governmentOf(kid) { return db.prepare('SELECT government FROM kingdoms WHERE id = ?').get(kid).government; }
function royalFamilyId(kid) { const f = db.prepare('SELECT id FROM families WHERE kingdom_id = ? AND is_royal = 1').get(kid); return f ? f.id : null; }
function avgStats(m) { const s = parseStats(m); return s ? D.STAT_KEYS.reduce((a, k) => a + s[k], 0) / D.STAT_KEYS.length : 45; }
function claimOf(m, gov, law) {
  const parts = [];
  const isChild = gov && (m.father_id === gov.id || m.mother_id === gov.id);
  const isSibling = gov && !isChild && ((m.father_id && m.father_id === gov.father_id) || (m.mother_id && m.mother_id === gov.mother_id));
  const line = isChild ? 1 : isSibling ? 2 : 3;
  parts.push({ label: line === 1 ? 'Descendência direta' : line === 2 ? 'Irmão/irmã do governante' : 'Parentesco distante', value: line === 1 ? 50 : line === 2 ? 30 : 15 });
  if (m.designated) parts.push({ label: 'Designado pelo governante', value: 25 });
  const cap = Math.round(Math.min(20, avgStats(m) * 0.25));
  parts.push({ label: 'Capacidade', value: cap });
  if (m.age < 16) parts.push({ label: 'Menor de idade', value: -15 });
  if (m.adopted) parts.push({ label: 'Herdeiro adotado', value: -5 });
  const fam = db.prepare('SELECT AVG(loyalty) l FROM families WHERE kingdom_id = ? AND is_royal = 0 AND status = ?').get(m.kingdom_id, 'ativa');
  if (law === 'nobreza') parts.push({ label: 'Apoio da nobreza', value: Math.round(((fam && fam.l) || 50) / 10) });
  if (law === 'militar') parts.push({ label: 'Apoio militar', value: Math.round((parseStats(m) || {}).militar / 8 || 0) });
  if (law === 'religiosa') parts.push({ label: 'Devoção', value: Math.round((parseStats(m) || {}).religiao / 6 || 0) });
  if (m.personality === 'carismatico' || m.personality === 'popular') parts.push({ label: 'Popularidade', value: 6 });
  if (m.health < 40) parts.push({ label: 'Saúde frágil', value: -8 });
  const total = parts.reduce((s, p) => s + p.value, 0);
  return { line, total, parts };
}
function candidates(kid) {
  const royal = royalFamilyId(kid);
  const gov = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").get(kid);
  if (!royal || !gov) return { gov: null, rows: [] };
  const rows = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND family_id = ? AND status = 'vivo' AND role NOT IN ('governante','consorte') AND legit = 1 AND pretender = 0 AND foreign_ai_id IS NULL AND (father_id IS NOT NULL OR mother_id IS NOT NULL)").all(kid, royal);
  return { gov, rows };
}
function orderedHeirRows(kid) {
  const law = D.lawFor(governmentOf(kid));
  if (law === 'eleicao') return [];
  const { gov, rows } = candidates(kid);
  if (!gov) return [];
  const scored = rows.map(m => ({ m, claim: claimOf(m, gov, law) }));
  const designatedFirst = !['nobreza'].includes(law);
  scored.sort((a, b) => {
    if (designatedFirst && a.m.designated !== b.m.designated) return b.m.designated - a.m.designated;
    if (law === 'primogenitura' || law === 'primogenitura_masculina') {
      if (a.claim.line !== b.claim.line) return a.claim.line - b.claim.line;
      if (law === 'primogenitura_masculina' && a.m.sex !== b.m.sex) return a.m.sex === 'M' ? -1 : 1;
      return b.m.age - a.m.age;
    }
    if (law === 'merito') return avgStats(b.m) - avgStats(a.m);
    if (law === 'religiosa') return ((parseStats(b.m) || {}).religiao || 0) - ((parseStats(a.m) || {}).religiao || 0);
    return b.claim.total - a.claim.total;
  });
  return scored.map(s => s.m);
}

function getRegency(kid) {
  const gov = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").get(kid);
  if (!gov || gov.age >= 16) return { active: false, regent: null, ruler: gov };
  const adults = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND family_id = ? AND status = 'vivo' AND age >= 20 AND id != ? ORDER BY CASE role WHEN 'consorte' THEN 0 WHEN 'parente' THEN 1 ELSE 2 END, age DESC")
    .all(kid, gov.family_id, gov.id);
  return { active: true, regent: adults[0] || null, ruler: gov };
}

// Chamado pelo politicsEngine apos uma sucessao (morte/golpe/eleicao)
function onSuccession(kingdomId, day, notifications, reason) {
  try { require('./govWorld').onSuccession(kingdomId, day, reason, notifications); } catch (e) { console.error('gov.onSuccession', e.message); }
  ensureState(kingdomId);
  syncRoyal(kingdomId, day);
  try { require('./lifeExtra').syncRuler(kingdomId, day, notifications); } catch (e) { console.error('syncRuler', e.message); }
  db.prepare("UPDATE dynasty_members SET designated = 0 WHERE kingdom_id = ? AND role = 'governante'").run(kingdomId);
  inc(kingdomId, 'deaths', reason === 'morte' ? 1 : 0);
  const reg = getRegency(kingdomId);
  if (reg.active) {
    const t = reg.regent ? `O novo governante é menor de idade: ${reg.regent.name} governa como regente.` : 'O novo governante é menor de idade e não há regente adequado — o reino está instável.';
    hist(kingdomId, day, '🧒', t); notif(notifications, '🧒', 'alert', t);
    if (!reg.regent) E().applyEffectToKingdom(kingdomId, { stability: -3 });
  }
  const law = D.lawFor(governmentOf(kingdomId));
  if (law !== 'eleicao' && !orderedHeirRows(kingdomId).length) {
    const t = 'O novo governante não tem herdeiros: a linha de sucessão está vazia.';
    hist(kingdomId, day, '⚠️', t); notif(notifications, '⚠️', 'warning', t);
  }
  try { Xtra().onSuccession(kingdomId, day, reason, notifications); } catch (e) { console.error('dynastyExtra.onSuccession', e.message); } // Etapa 113: guerra de sucessão
}

// ------------------------------------------------------------------
// Nascimentos, mortes, casamentos (tick)
// ------------------------------------------------------------------
function childFamily(father, mother) {
  const fr = father && father.family_id ? famRow(father.family_id) : null;
  const mr = mother && mother.family_id ? famRow(mother.family_id) : null;
  if (fr && fr.is_royal) return fr.id;
  if (mr && mr.is_royal) return mr.id;
  return (fr && fr.id) || (mr && mr.id) || null;
}
function runBirths(kid, day, notifications) {
  const women = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND sex = 'F' AND status = 'vivo' AND age BETWEEN 18 AND 42 AND spouse_id IS NOT NULL").all(kid);
  for (const w of women) {
    const hus = member(w.spouse_id);
    if (!hus || hus.status !== 'vivo') continue;
    const kids = db.prepare("SELECT COUNT(*) c FROM dynasty_members WHERE (mother_id = ? OR father_id = ?) AND status != 'falecido'").get(w.id, hus.id).c;
    if (kids >= 6) continue;
    if (rnd() >= 0.0034 * (w.health < 40 ? 0.5 : 1)) continue;
    const n = rnd() < 0.03 ? 2 : 1;
    const fam = childFamily(hus, w);
    const surname = surnameOf(hus.name);
    for (let i = 0; i < n; i++) {
      const sex = rnd() < 0.5 ? 'M' : 'F';
      const id = createMember({ kingdomId: kid, familyId: fam, name: randName(sex, surname), sex, age: 0, role: fam && famRow(fam).is_royal ? 'herdeiro' : 'membro', fatherId: hus.id, motherId: w.id, day, foreignAiId: hus.foreign_ai_id || w.foreign_ai_id || null });
      inc(kid, 'births');
      const c = member(id);
      const royal = fam && famRow(fam).is_royal;
      if (royal || (fam && famRow(fam).title_level >= 1)) {
        const t = `${royal ? '👑 Nasceu na família real' : 'Nasceu na Casa ' + famRow(fam).name}: ${c.name}${n === 2 ? ' (gêmeos!)' : ''}, ${sex === 'F' ? 'filha' : 'filho'} de ${hus.name} e ${w.name}.`;
        hist(kid, day, '👶', t); notif(notifications, '👶', 'info', t);
      }
    }
  }
}
function annualDeathRisk(m) {
  let q = 0.003 + Math.max(0, m.age - 55) * 0.0045;
  if (m.age < 3) q += 0.02;
  if (m.health < 40) q += 0.03;
  if (m.disease && D.DISEASES[m.disease]) q += 0.012;
  return q;
}
function runDeaths(kid, day, notifications) {
  for (const m of db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND role != 'governante'").all(kid)) {
    if (!(process.env.KOT_DYN_MORTE === 'saude1' && m.health <= 1) && rnd() >= annualDeathRisk(m) * 5 / 365) continue; // KOT_DYN_MORTE=saude1: só para testes
    const cause = m.disease && D.DISEASES[m.disease] ? D.DISEASES[m.disease].name : (m.age >= 65 ? 'velhice' : m.age < 3 ? 'doença infantil' : 'doença súbita');
    killMember(kid, m, day, cause, notifications);
  }
}
function killMember(kid, m, day, cause, notifications) {
  db.prepare("UPDATE dynasty_members SET status = 'falecido', death_day = ?, death_cause = ?, designated = 0 WHERE id = ?").run(day, cause, m.id);
  inc(kid, 'deaths');
  const fam = m.family_id ? famRow(m.family_id) : null;
  const notable = fam && (fam.is_royal || fam.title_level >= 1);
  if (notable && (m.age >= 16 || fam.is_royal)) {
    const t = `Morreu ${m.title ? D.titleName(m.title, m.sex) + ' ' : ''}${m.name}, aos ${m.age} anos (${cause}).`;
    hist(kid, day, '🕯️', t); notif(notifications, '🕯️', fam.is_royal ? 'alert' : 'info', t);
  }
  if (m.designated && m.role === 'herdeiro') { const t = `O herdeiro designado ${m.name} morreu: é preciso escolher outro.`; hist(kid, day, '⚠️', t); notif(notifications, '⚠️', 'warning', t); }
  try { Xtra().onDeath(kid, m, day, notifications); } catch (e) { console.error('dynastyExtra.onDeath', e.message); } // Etapa 113: herança concreta
  if (fam && fam.head_id === m.id) handleHeadDeath(kid, fam, m, day, notifications);
  if (fam) checkExtinct(kid, fam.id, day, notifications);
}
function handleHeadDeath(kid, fam, deadHead, day, notifications) {
  const will = db.prepare('SELECT * FROM wills WHERE member_id = ?').get(deadHead.id);
  const alive = db.prepare("SELECT * FROM dynasty_members WHERE family_id = ? AND status = 'vivo' AND age >= 16 ORDER BY age DESC").all(fam.id);
  const sons = alive.filter(a => (a.father_id === deadHead.id || a.mother_id === deadHead.id) && a.legit === 1).sort((a, b) => b.age - a.age);
  const eldest = sons[0] || alive.find(a => a.id !== deadHead.id && a.sex === 'M') || alive[0] || null;
  let heir = eldest;
  let contested = false;
  if (will && will.heir_id) {
    const wh = member(will.heir_id);
    if (wh && wh.status === 'vivo') { heir = wh; if (eldest && wh.id !== eldest.id && rnd() < 0.4) contested = true; }
  }
  if (!heir) return;
  db.prepare('UPDATE families SET head_id = ? WHERE id = ?').run(heir.id, fam.id);
  if (deadHead.title && !heir.title && fam.title_level > 0) db.prepare('UPDATE dynasty_members SET title = ? WHERE id = ?').run(deadHead.title, heir.id);
  if (!fam.is_royal) {
    if (contested) {
      db.prepare('UPDATE families SET prestige = MAX(0, prestige - 6), loyalty = MAX(0, loyalty - 10) WHERE id = ?').run(fam.id);
      const t = `A herança da Casa ${fam.name} foi CONTESTADA: o testamento de ${deadHead.name} favoreceu ${heir.name} e gerou disputa familiar.`;
      hist(kid, day, '📜', t); notif(notifications, '📜', 'warning', t);
    } else if (fam.title_level >= 1) {
      const t = `${heir.name} herdou a chefia da Casa ${fam.name}${deadHead.title ? ' e o título de ' + D.titleName(deadHead.title, heir.sex) : ''}.`;
      hist(kid, day, '📜', t); notif(notifications, '📜', 'info', t);
    }
  }
}
function checkExtinct(kid, familyId, day, notifications) {
  const fam = famRow(familyId);
  if (!fam || fam.status !== 'ativa' || fam.is_royal) return;
  const alive = db.prepare("SELECT COUNT(*) c FROM dynasty_members WHERE family_id = ? AND status = 'vivo'").get(familyId).c;
  if (alive === 0) {
    db.prepare("UPDATE families SET status = 'extinta' WHERE id = ?").run(familyId);
    inc(kid, 'extinctions');
    const t = `A ${D.FAMILY_KINDS[fam.kind].name} ${fam.name} se EXTINGUIU: não restam membros vivos.`;
    hist(kid, day, '🥀', t); notif(notifications, '🥀', 'warning', t);
  }
}
function related(a, b) {
  return (a.father_id && a.father_id === b.father_id) || (a.mother_id && a.mother_id === b.mother_id) || a.father_id === b.id || a.mother_id === b.id || b.father_id === a.id || b.mother_id === a.id;
}
function marry(kid, a, b, day, kind) {
  db.prepare('UPDATE dynasty_members SET spouse_id = ? WHERE id = ?').run(b.id, a.id);
  db.prepare('UPDATE dynasty_members SET spouse_id = ? WHERE id = ?').run(a.id, b.id);
  inc(kid, 'marriages');
  const fa = a.family_id ? famRow(a.family_id) : null, fb = b.family_id ? famRow(b.family_id) : null;
  for (const f of [fa, fb]) if (f && !f.is_royal) db.prepare('UPDATE families SET prestige = prestige + 3, wealth = wealth + 40, loyalty = MIN(100, loyalty + 4) WHERE id = ?').run(f.id);
  const t = `Casamento ${kind || ''}: ${a.name} e ${b.name}.`.replace('  ', ' ');
  hist(kid, day, '💍', t);
  return t;
}
function runMarriages(kid, day, notifications) {
  const single = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND age BETWEEN 18 AND 38 AND family_id IS NOT NULL AND foreign_ai_id IS NULL AND role NOT IN ('governante','consorte') AND (spouse_id IS NULL OR spouse_id IN (SELECT id FROM dynasty_members WHERE status = 'falecido'))").all(kid);
  for (const a of single) {
    if (rnd() >= 0.012) continue;
    const fa = famRow(a.family_id);
    const cand = single.filter(b => b.id !== a.id && b.sex !== a.sex && b.family_id !== a.family_id && Math.abs(b.age - a.age) <= 9 && !related(a, b) && (b.spouse_id === null || !member(b.spouse_id) || member(b.spouse_id).status === 'falecido'));
    if (!cand.length) continue;
    const royalSide = fa && fa.is_royal;
    const b = pick(cand);
    // cuidado: herdeiros reais tambem se casam por conta propria, com nobres
    const t = marry(kid, a, b, day, royalSide || (famRow(b.family_id) && famRow(b.family_id).is_royal) ? 'real' : 'entre casas');
    if (royalSide || (famRow(b.family_id) && famRow(b.family_id).is_royal) || (fa && fa.title_level >= 2)) notif(notifications, '💍', 'info', t);
    // marcar para nao casar duas vezes no mesmo ciclo
    single.splice(single.findIndex(x => x.id === b.id), 1);
  }
}

// ------------------------------------------------------------------
// Familias: lealdade, tributo, prestigio, declinio, ascensao, revoltas
// ------------------------------------------------------------------
function runFamilies(kid, day, notifications) {
  let tribute = 0;
  for (const f of db.prepare("SELECT * FROM families WHERE kingdom_id = ? AND status = 'ativa' AND is_royal = 0").all(kid)) {
    const alive = db.prepare("SELECT COUNT(*) c FROM dynasty_members WHERE family_id = ? AND status = 'vivo'").get(f.id).c;
    if (!alive) { checkExtinct(kid, f.id, day, notifications); continue; }
    const curHead = f.head_id ? member(f.head_id) : null;
    if (!curHead || curHead.status !== 'vivo') {
      const nh = db.prepare("SELECT id FROM dynasty_members WHERE family_id = ? AND status = 'vivo' AND age >= 16 ORDER BY (sex = 'M') DESC, age DESC").get(f.id)
        || db.prepare("SELECT id FROM dynasty_members WHERE family_id = ? AND status = 'vivo' ORDER BY age DESC").get(f.id);
      if (nh) db.prepare('UPDATE families SET head_id = ? WHERE id = ?').run(nh.id, f.id);
    }
    const target = 50 + f.title_level * 3 + (f.prestige - 30) * 0.1;
    const loyalty = clamp(f.loyalty + (target - f.loyalty) * 0.05 + gauss() * 1.5);
    const wealthGrowth = Math.round(ri(-14, 24) * (f.kind === 'comercial' ? 1.6 : 1));
    const wealth = Math.max(0, f.wealth + wealthGrowth);
    let prestige = clamp(f.prestige + gauss() * 1.1 + (wealthGrowth > 15 ? 0.4 : 0) - (wealth < 25 ? 0.6 : 0));
    db.prepare('UPDATE families SET loyalty = ?, wealth = ?, prestige = ? WHERE id = ?').run(loyalty, wealth, prestige, f.id);
    if (f.title_level > 0 && loyalty >= 55) tribute += (D.NOBLE_TITLES.find(t => t.rank === f.title_level) || { tribute: 0 }).tribute * (loyalty / 100);
    if (f.title_level > 0 && wealth < 20 && prestige < 12) {
      db.prepare('UPDATE families SET title_level = 0 WHERE id = ?').run(f.id);
      if (f.head_id) db.prepare('UPDATE dynasty_members SET title = NULL WHERE family_id = ?').run(f.id);
      const t = `A Casa ${f.name} FALIU e perdeu seu título de nobreza.`;
      hist(kid, day, '📉', t); notif(notifications, '📉', 'warning', t);
      continue;
    }
    if (f.title_level >= 2 && loyalty < 28 && rnd() < 0.05) {
      const loss = Math.min(150, Math.round(wealth * 0.2) + 40);
      E().applyEffectToKingdom(kid, { stability: -5, gold: -loss });
      db.prepare('UPDATE families SET loyalty = 45, prestige = MAX(0, prestige - 4) WHERE id = ?').run(f.id);
      inc(kid, 'noble_revolts');
      const t = `REVOLTA NOBRE: a Casa ${f.name} se rebelou! Estabilidade −5 e 💰 −${loss} em saques. A casa se acalmou por ora.`;
      hist(kid, day, '🔥', t); notif(notifications, '🔥', 'alert', t);
    }
    if (f.kind === 'comum' && prestige >= 58 && wealth >= 250) {
      const newKind = pick(['comercial', 'militar', 'cientifica', 'religiosa']);
      db.prepare('UPDATE families SET kind = ?, prestige = prestige + 5 WHERE id = ?').run(newKind, f.id);
      inc(kid, 'ascensions');
      const t = `ASCENSÃO SOCIAL: a família comum ${f.name} se tornou uma ${D.FAMILY_KINDS[newKind].name}!`;
      hist(kid, day, '📈', t); notif(notifications, '📈', 'success', t);
    }
  }
  if (tribute >= 1) E().applyEffectToKingdom(kid, { gold: Math.round(tribute) });
}

// ------------------------------------------------------------------
// Educacao, saude, escandalos, pretendentes
// ------------------------------------------------------------------
function runEducationAndHealth(kid, day, notifications) {
  for (const m of db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo'").all(kid)) {
    if (m.education && m.age >= 6 && m.age <= 24 && D.EDUCATION_AREAS[m.education]) {
      if (rnd() < 0.08) {
        const s = parseStats(m) || genStats(null, null);
        const k = D.EDUCATION_AREAS[m.education].stat;
        s[k] = Math.min(95, s[k] + 1);
        db.prepare('UPDATE dynasty_members SET stats_json = ? WHERE id = ?').run(JSON.stringify(s), m.id);
      }
    }
    // doencas
    if (!m.disease && rnd() < 0.004) {
      const dk = pick(Object.keys(D.DISEASES).filter(k => !D.DISEASES[k].hereditary));
      db.prepare('UPDATE dynasty_members SET disease = ?, health = MAX(10, health - ?) WHERE id = ?').run(dk, D.DISEASES[dk].healthPenalty, m.id);
      if (m.role === 'governante' || m.designated) {
        const t = `${m.name} adoeceu (${D.DISEASES[dk].name}).`;
        hist(kid, day, '🤒', t); notif(notifications, '🤒', 'warning', t);
      }
    } else if (m.disease && D.DISEASES[m.disease] && !D.DISEASES[m.disease].hereditary && rnd() < 0.1) {
      db.prepare('UPDATE dynasty_members SET disease = NULL, health = MIN(95, health + ?) WHERE id = ?').run(D.DISEASES[m.disease].healthPenalty, m.id);
      if (m.role === 'governante') { const t = `${m.name} se recuperou da doença.`; hist(kid, day, '💚', t); notif(notifications, '💚', 'success', t); }
    } else if (m.age > 60 && rnd() < 0.2 && m.health > 15) {
      db.prepare('UPDATE dynasty_members SET health = health - 1 WHERE id = ?').run(m.id);
    }
  }
}
const SCANDALS = [
  { key: 'adulterio', icon: '💔', text: 'Rumores de adultério na corte abalaram a imagem da família real.', eff: { stability: -1, happiness: -0.6 } },
  { key: 'divida', icon: '💸', text: 'Um parente do governante acumulou dívidas e o tesouro precisou cobri-las.', eff: { gold: -90 } },
  { key: 'romance_proibido', icon: '🌹', text: 'Um romance proibido na corte virou assunto de todos.', eff: { happiness: -0.3 } },
  { key: 'segredo', icon: '🤫', text: 'Um segredo antigo da família real vazou entre os nobres.', eff: { stability: -1.5 } },
  { key: 'rivalidade', icon: '⚔️', text: 'Uma briga pública entre irmãos da família real dividiu a corte.', eff: { stability: -1 } },
];
function runScandals(kid, day, notifications) {
  if (rnd() >= 0.006) return;
  const gov = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").get(kid);
  if (!gov) return;
  inc(kid, 'scandals');
  const pendingBastard = db.prepare("SELECT COUNT(*) c FROM dynasty_decisions WHERE kingdom_id = ? AND status = 'pendente'").get(kid).c;
  if (rnd() < 0.4 && gov.age >= 22 && gov.age <= 62 && pendingBastard < 2) {
    const sex = rnd() < 0.5 ? 'M' : 'F';
    const id = createMember({ kingdomId: kid, familyId: gov.family_id, name: randName(sex, surnameOf(gov.name)), sex, age: ri(1, 14), role: 'bastardo', fatherId: gov.id, day, legit: 0 });
    db.prepare('INSERT INTO dynasty_decisions (kingdom_id, kind, member_id, day, deadline_day) VALUES (?,?,?,?,?)').run(kid, 'bastardo', id, day, day + 20);
    const t = `ESCÂNDALO: ${member(id).name}, filho(a) ilegítimo(a) de ${gov.name}, foi revelado(a)! É preciso decidir o que fazer.`;
    hist(kid, day, '😱', t); notif(notifications, '😱', 'alert', t);
    return;
  }
  const s = pick(SCANDALS);
  E().applyEffectToKingdom(kid, s.eff);
  hist(kid, day, s.icon, s.text); notif(notifications, s.icon, 'warning', s.text);
}
function runPretenders(kid, day, notifications) {
  const pend = db.prepare("SELECT COUNT(*) c FROM dynasty_decisions WHERE kingdom_id = ? AND status = 'pendente'").get(kid).c;
  if (pend >= 3) return;
  for (const m of db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND age >= 18 AND pretender = 0 AND role NOT IN ('governante','consorte') AND ((legit != 1) OR foreign_ai_id IS NOT NULL)").all(kid)) {
    const p = m.foreign_ai_id ? 0.004 : (m.legit === 0 ? 0.012 : 0.003);
    if (rnd() >= p) continue;
    db.prepare('UPDATE dynasty_members SET pretender = 1 WHERE id = ?').run(m.id);
    db.prepare('INSERT INTO dynasty_decisions (kingdom_id, kind, member_id, day, deadline_day) VALUES (?,?,?,?,?)').run(kid, 'pretendente', m.id, day, day + 25);
    const origin = m.foreign_ai_id ? 'apoiado(a) por um reino estrangeiro' : 'reivindicando seus direitos de sangue';
    const t = `PRETENDENTE: ${m.name} surgiu ${origin} e questiona a sucessão do trono!`;
    hist(kid, day, '👑', t); notif(notifications, '👑', 'alert', t);
    break;
  }
}
function expireDecisions(kid, day, notifications) {
  for (const d of db.prepare("SELECT * FROM dynasty_decisions WHERE kingdom_id = ? AND status = 'pendente' AND deadline_day <= ?").all(kid, day)) {
    const m = d.member_id ? member(d.member_id) : null;
    db.prepare("UPDATE dynasty_decisions SET status = 'expirada', outcome = ? WHERE id = ?").run('Sem decisão, o assunto foi deixado de lado.', d.id);
    if (d.kind === 'pretendente' && m) {
      E().applyEffectToKingdom(kid, { stability: -3 });
      const t = `Sem resposta, ${m.name} ganhou apoio para sua reivindicação ao trono. A estabilidade caiu.`;
      hist(kid, day, '⌛', t); notif(notifications, '⌛', 'alert', t);
      try { Xtra().onPretenderExpired(kid, m, day, notifications); } catch (e) { console.error('dynastyExtra.pretender', e.message); } // Etapa 113
    }
  }
}

// ------------------------------------------------------------------
// Reinos de IA: governantes e dinastias
// ------------------------------------------------------------------
function ensureAiRulers(day) {
  for (const ai of db.prepare('SELECT id FROM ai_kingdoms').all()) {
    if (db.prepare('SELECT 1 FROM ai_rulers WHERE ai_kingdom_id = ?').get(ai.id)) continue;
    const surname = pick(D.SURNAMES);
    db.prepare('INSERT INTO ai_rulers (ai_kingdom_id, name, dynasty, base_age, since_day, personality) VALUES (?,?,?,?,?,?)')
      .run(ai.id, randName(rnd() < 0.7 ? 'M' : 'F', surname), surname, ri(28, 62), day, pick(Object.keys(D.PERSONALITIES)));
  }
}
const aiAge = (r, day) => r.base_age + Math.floor((day - r.since_day) / 365);
function runAiRulers(kid, day, notifications) {
  ensureAiRulers(day);
  for (const r of db.prepare('SELECT r.*, a.name AS ai_name FROM ai_rulers r JOIN ai_kingdoms a ON a.id = r.ai_kingdom_id').all()) {
    const age = aiAge(r, day);
    const q = 0.004 + Math.max(0, age - 55) * 0.006;
    if (rnd() >= q * 5 / 365) continue;
    const rel = db.prepare('SELECT embassy_level, trust FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, r.ai_kingdom_id);
    const known = rel && rel.embassy_level > 0;
    const tie = db.prepare('SELECT 1 FROM diplomacy_marriages WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, r.ai_kingdom_id);
    const roll = rnd();
    let text;
    let succ = null; try { succ = (roll < 0.7 || roll >= 0.9) ? Xtra().aiSuccessor(r.ai_kingdom_id, day) : null; } catch (e) { console.error('aiSuccessor', e.message); }
    if (succ) { // Etapa 113: o herdeiro vem da família da corte (filhos e netos que nasceram e cresceram)
      const minor = succ.age < 16;
      db.prepare('UPDATE ai_rulers SET name = ?, base_age = ?, since_day = ?, personality = ?, generation = generation + 1 WHERE ai_kingdom_id = ?').run(succ.name, succ.age, day, minor ? 'reservado' : pick(Object.keys(D.PERSONALITIES)), r.ai_kingdom_id);
      text = minor ? `${r.ai_name}: ${r.name} morreu e o herdeiro menor ${succ.name} assumiu sob uma regência.` : `${r.ai_name}: ${r.name} morreu e o herdeiro ${succ.name} assumiu o trono.`;
      if (!minor && tie && rel) db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, trust + 3) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, r.ai_kingdom_id);
    } else if (roll < 0.7) {
      try { Xtra().resetAiFamily(r.ai_kingdom_id); } catch (_e) { __kotDev(_e); /* noop */ }
      const sex = rnd() < 0.5 ? 'M' : 'F';
      const nr = randName(sex, r.dynasty);
      db.prepare('UPDATE ai_rulers SET name = ?, base_age = ?, since_day = ?, personality = ?, generation = generation + 1 WHERE ai_kingdom_id = ?').run(nr, ri(20, 40), day, pick(Object.keys(D.PERSONALITIES)), r.ai_kingdom_id);
      text = `${r.ai_name}: ${r.name} morreu e o herdeiro ${nr} assumiu o trono.`;
      if (tie && rel) db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, trust + 3) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, r.ai_kingdom_id);
    } else if (roll < 0.9) {
      try { Xtra().resetAiFamily(r.ai_kingdom_id); } catch (_e) { __kotDev(_e); /* noop */ }
      const surname = pick(D.SURNAMES.filter(s => s !== r.dynasty));
      const nr = randName(rnd() < 0.7 ? 'M' : 'F', surname);
      const personalities = ['militarista', 'mercantil', 'expansionista', 'diplomatico', 'isolacionista'];
      db.prepare('UPDATE ai_rulers SET name = ?, dynasty = ?, base_age = ?, since_day = ?, personality = ?, generation = 1 WHERE ai_kingdom_id = ?').run(nr, surname, ri(35, 55), day, pick(Object.keys(D.PERSONALITIES)), r.ai_kingdom_id);
      db.prepare('UPDATE ai_kingdoms SET personality = ? WHERE id = ?').run(pick(personalities), r.ai_kingdom_id);
      if (rel) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 6), respect = MAX(0, respect - 4) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, r.ai_kingdom_id);
      text = `${r.ai_name}: GOLPE! ${nr} tomou o poder depois da morte de ${r.name}, e a política do reino mudou.`;
    } else {
      try { Xtra().resetAiFamily(r.ai_kingdom_id); } catch (_e) { __kotDev(_e); /* noop */ }
      const nr = randName('M', r.dynasty);
      db.prepare('UPDATE ai_rulers SET name = ?, base_age = ?, since_day = ?, personality = ?, generation = generation + 1 WHERE ai_kingdom_id = ?').run(nr, ri(5, 12), day, 'reservado', r.ai_kingdom_id);
      text = `${r.ai_name}: ${r.name} morreu e o herdeiro menor ${nr} assumiu sob uma regência.`;
    }
    if (known) { hist(kid, day, '👑', text); notif(notifications, '👑', 'info', text); }
  }
}

// ------------------------------------------------------------------
// Modificadores agregados
// ------------------------------------------------------------------
function getModifiers(kid) {
  const m = { stability: 0, happiness: 0, goldPct: 0, knowledgePct: 0, manaPct: 0 };
  const gov = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").get(kid);
  if (gov) {
    const reg = getRegency(kid);
    const src = reg.active && reg.regent ? reg.regent : gov;
    const scale = reg.active ? (reg.regent ? 0.7 : 0.3) : 1;
    const s = parseStats(src);
    if (s) {
      m.stability += ((s.administracao - 50) * 0.02 + (s.carisma - 50) * 0.01) * scale;
      m.goldPct += (s.economia - 50) * 0.025 * scale;
      m.knowledgePct += (s.ciencia - 50) * 0.03 * scale;
      m.happiness += (s.carisma - 50) * 0.012 * scale;
    }
    const pers = D.PERSONALITIES[src.personality];
    if (pers) for (const [k, v] of Object.entries(pers.mod)) m[k] = (m[k] || 0) + v * scale;
    if (gov.health < 35) m.stability -= 0.5;
  }
  for (const f of db.prepare("SELECT kind, prestige, loyalty FROM families WHERE kingdom_id = ? AND status = 'ativa' AND is_royal = 0").all(kid)) {
    if (f.loyalty < 50) continue;
    const eff = (D.FAMILY_KINDS[f.kind] || { effect: {} }).effect;
    const sc = clamp(f.prestige / 50, 0, 1.6);
    for (const [k, v] of Object.entries(eff)) m[k] = (m[k] || 0) + v * sc;
  }
  for (const k of Object.keys(m)) m[k] = Math.round(m[k] * 100) / 100;
  return m;
}

// ------------------------------------------------------------------
// Tick
// ------------------------------------------------------------------
function advanceDay(kingdomId, day) {
  const notifications = [];
  ensureState(kingdomId);
  if (day % 5 !== 0) return notifications;
  syncRoyal(kingdomId, day);
  runBirths(kingdomId, day, notifications);
  runDeaths(kingdomId, day, notifications);
  runMarriages(kingdomId, day, notifications);
  runFamilies(kingdomId, day, notifications);
  runEducationAndHealth(kingdomId, day, notifications);
  runScandals(kingdomId, day, notifications);
  runPretenders(kingdomId, day, notifications);
  expireDecisions(kingdomId, day, notifications);
  try { Xtra().advanceDay(kingdomId, day, notifications); } catch (e) { console.error('dynastyExtra.advanceDay', e.message); } // Etapa 113
  runAiRulers(kingdomId, day, notifications);
  const mod = getModifiers(kingdomId);
  if (mod.manaPct > 0) db.prepare('UPDATE resources SET mana = mana + ? WHERE kingdom_id = ?').run(Math.round(mod.manaPct * 3), kingdomId);
  syncRoyal(kingdomId, day);
  return notifications;
}

// ------------------------------------------------------------------
// Acoes do jogador
// ------------------------------------------------------------------
function spend(kid, cost) {
  if (!cost) return;
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  if (gold < cost) throw new Error(`Esta ação custa 💰 ${cost} (você tem ${Math.floor(gold)}).`);
  E().applyEffectToKingdom(kid, { gold: -cost });
}
function ownMember(kid, id) {
  const m = member(id);
  if (!m || m.kingdom_id !== kid) throw new Error('Pessoa não encontrada.');
  return m;
}
function designateHeir(kid, memberId) {
  ensureState(kid);
  const m = ownMember(kid, memberId);
  if (D.lawFor(governmentOf(kid)) === 'eleicao') throw new Error('Neste governo o líder é eleito: não existe herdeiro designado.');
  if (!orderedHeirRows(kid).some(h => h.id === m.id)) throw new Error('Esta pessoa não está na linha de sucessão (precisa ser parente legítimo vivo).');
  db.prepare("UPDATE dynasty_members SET designated = 0 WHERE kingdom_id = ?").run(kid);
  db.prepare('UPDATE dynasty_members SET designated = 1 WHERE id = ?').run(m.id);
  if (D.lawFor(governmentOf(kid)) === 'nobreza') db.prepare('UPDATE families SET loyalty = MAX(0, loyalty - 3) WHERE kingdom_id = ? AND is_royal = 0').run(kid);
  const day = kingdomDay(kid);
  hist(kid, day, '👑', `${m.name} foi designado(a) herdeiro(a) do trono.`);
  return { message: `👑 ${m.name} foi designado(a) herdeiro(a) principal.` };
}
function educateMember(kid, memberId, area) {
  const m = ownMember(kid, memberId);
  if (!D.EDUCATION_AREAS[area]) throw new Error('Área de educação inválida.');
  if (m.status !== 'vivo') throw new Error('Esta pessoa já morreu.');
  if (m.age < 5 || m.age > 24) throw new Error('A educação formal só vale entre 5 e 24 anos.');
  spend(kid, D.EDUCATION_COST);
  db.prepare('UPDATE dynasty_members SET education = ? WHERE id = ?').run(area, m.id);
  return { message: `${D.EDUCATION_AREAS[area].icon} ${m.name} começou a estudar ${D.EDUCATION_AREAS[area].name}. As habilidades crescem aos poucos com os anos.` };
}
function arrangeMarriage(kid, memberId, partnerType, ref) {
  ensureState(kid);
  const m = ownMember(kid, memberId);
  const day = kingdomDay(kid);
  if (m.status !== 'vivo' || m.age < 16) throw new Error('É preciso estar vivo e ter ao menos 16 anos para casar.');
  if (m.spouse_id && member(m.spouse_id) && member(m.spouse_id).status === 'vivo') throw new Error(`${m.name} já é casado(a).`);
  if (partnerType === 'noble') {
    const p = ownMember(kid, ref);
    if (p.status !== 'vivo' || p.age < 16) throw new Error('A pessoa escolhida não está em idade de casar.');
    if (p.sex === m.sex) throw new Error('O casamento exige pessoas de sexos diferentes (regra simplificada do jogo).');
    if (p.family_id === m.family_id || related(m, p)) throw new Error('Não é permitido casar parentes próximos.');
    if (p.spouse_id && member(p.spouse_id) && member(p.spouse_id).status === 'vivo') throw new Error(`${p.name} já é casado(a).`);
    spend(kid, 100);
    const t = marry(kid, m, p, day, 'arranjado');
    return { message: `💍 ${t} As duas famílias saem fortalecidas.` };
  }
  if (partnerType === 'foreign') {
    const ai = db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(ref);
    if (!ai) throw new Error('Reino não encontrado.');
    const rel = db.prepare('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, ai.id);
    const trust = rel ? rel.trust : 50;
    if (trust < 45) throw new Error(`É preciso ao menos 45 de confiança com ${ai.name} (atual: ${Math.round(trust)}).`);
    spend(kid, 400);
    const chance = clamp(40 + (trust - 45), 15, 90);
    const roll = ri(1, 100);
    if (roll > chance) { hist(kid, day, '💔', `A corte de ${ai.name} recusou o casamento de ${m.name}.`); return { message: `💔 ${ai.name} recusou a proposta (sorteio ${roll} > ${Math.round(chance)}%).` }; }
    const sex = m.sex === 'M' ? 'F' : 'M';
    const sid = createMember({ kingdomId: kid, familyId: m.family_id, name: randName(sex, pick(D.SURNAMES)), sex, age: clamp(m.age + ri(-4, 4), 16, 60), role: 'membro', day, foreignAiId: ai.id, spouseId: m.id });
    db.prepare('UPDATE dynasty_members SET spouse_id = ? WHERE id = ?').run(sid, m.id);
    if (m.role === 'governante') db.prepare("UPDATE dynasty_members SET role = 'consorte' WHERE id = ?").run(sid);
    inc(kid, 'marriages'); inc(kid, 'foreign_marriages');
    if (rel) db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, trust + 12), respect = MIN(100, respect + 6) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, ai.id);
    try {
      db.prepare('INSERT INTO diplomacy_marriages (kingdom_id, ai_kingdom_id, day) VALUES (?,?,?)').run(kid, ai.id, day);
      db.prepare('UPDATE diplomacy_state SET marriages_made = marriages_made + 1 WHERE kingdom_id = ?').run(kid);
    } catch (_e) { __kotDev(_e); /* diplomacia ainda nao inicializada */ }
    const t = `Casamento diplomático: ${m.name} se uniu a ${member(sid).name}, da corte de ${ai.name}.`;
    hist(kid, day, '💍', t);
    return { message: `💍 ${t} (sorteio ${roll} ≤ ${Math.round(chance)}%). Os filhos terão sangue de dois reinos — e reivindicações.` };
  }
  throw new Error('Tipo de casamento inválido.');
}
function grantTitle(kid, memberId, titleKey) {
  ensureState(kid);
  const m = ownMember(kid, memberId);
  const t = D.titleByKey[titleKey];
  if (!t || t.royalOnly) throw new Error('Título inválido.');
  if (m.status !== 'vivo' || m.age < 18) throw new Error('Só adultos vivos podem receber títulos.');
  if (m.role === 'governante') throw new Error('O governante já está acima da nobreza.');
  const cur = m.title ? D.titleByKey[m.title].rank : 0;
  if (t.rank <= cur) throw new Error('A pessoa já possui um título igual ou superior.');
  spend(kid, t.cost);
  db.prepare('UPDATE dynasty_members SET title = ? WHERE id = ?').run(titleKey, m.id);
  inc(kid, 'titles_granted');
  const day = kingdomDay(kid);
  if (m.family_id) {
    const f = famRow(m.family_id);
    const becameHouse = f.kind === 'comum' && f.title_level === 0;
    db.prepare('UPDATE families SET title_level = MAX(title_level, ?), loyalty = MIN(100, loyalty + 15), prestige = prestige + ?, kind = CASE WHEN kind = ? THEN ? ELSE kind END WHERE id = ?')
      .run(t.rank, t.rank * 3, 'comum', 'nobre', f.id);
    if (becameHouse) { inc(kid, 'houses_created'); hist(kid, day, '🏰', `Nasceu uma nova casa nobre: Casa ${f.name}!`); }
  }
  hist(kid, day, t.icon, `${m.name} recebeu o título de ${D.titleName(titleKey, m.sex)}.`);
  return { message: `${t.icon} ${m.name} agora é ${D.titleName(titleKey, m.sex)}! A casa fica mais leal e passa a pagar tributo.` };
}
function foundFamily(kid, kind) {
  ensureState(kid);
  if (!['nobre', 'comercial', 'militar', 'religiosa', 'magica', 'cientifica'].includes(kind)) throw new Error('Tipo de família inválido.');
  if (kind === 'magica' && db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c < 1) throw new Error('Uma linhagem mágica exige ao menos um mago ativo no reino.');
  if (db.prepare("SELECT COUNT(*) c FROM families WHERE kingdom_id = ? AND status = 'ativa'").get(kid).c >= 24) throw new Error('O reino já tem famílias demais para acompanhar (limite 24).');
  spend(kid, D.FOUND_FAMILY_COST);
  const day = kingdomDay(kid);
  const id = createFamily(kid, kind, day, { prestige: ri(25, 40) });
  inc(kid, 'houses_created');
  const f = famRow(id);
  hist(kid, day, D.FAMILY_KINDS[kind].icon, `Uma nova ${D.FAMILY_KINDS[kind].name} foi fundada: ${f.name}.`);
  return { message: `${D.FAMILY_KINDS[kind].icon} A ${D.FAMILY_KINDS[kind].name} ${f.name} foi fundada!` };
}
function adoptChild(kid) {
  ensureState(kid);
  const gov = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").get(kid);
  if (!gov) throw new Error('Sem governante.');
  spend(kid, 200);
  const sex = rnd() < 0.5 ? 'M' : 'F';
  const day = kingdomDay(kid);
  const id = createMember({ kingdomId: kid, familyId: gov.family_id, name: randName(sex, surnameOf(gov.name)), sex, age: ri(0, 7), role: 'herdeiro', fatherId: gov.id, motherId: gov.spouse_id || null, day, adopted: true });
  inc(kid, 'adoptions');
  hist(kid, day, '🧒', `${member(id).name} foi adotado(a) pela família real.`);
  return { message: `🧒 ${member(id).name} foi adotado(a) pela família real e entra na linha de sucessão (com um pequeno desconto de legitimidade).` };
}
function setWill(kid, memberId, heirId) {
  const m = ownMember(kid, memberId), h = ownMember(kid, heirId);
  if (m.status !== 'vivo' || h.status !== 'vivo') throw new Error('Ambos precisam estar vivos.');
  const fam = m.family_id ? famRow(m.family_id) : null;
  if (!fam || (fam.head_id !== m.id)) throw new Error('Só o chefe de uma família pode fazer testamento.');
  if (h.family_id !== m.family_id) throw new Error('O herdeiro precisa ser da mesma família.');
  db.prepare('INSERT OR REPLACE INTO wills (member_id, kingdom_id, heir_id) VALUES (?,?,?)').run(m.id, kid, h.id);
  return { message: `📜 Testamento registrado: ${h.name} herdará a chefia da casa de ${m.name}. (Se não for o primogênito, pode ser contestado.)` };
}
function banishMember(kid, memberId, action) {
  const m = ownMember(kid, memberId);
  if (m.role === 'governante') throw new Error('O governante não pode ser banido por esta tela.');
  if (m.status !== 'vivo') throw new Error('Esta pessoa já não está entre os vivos.');
  const day = kingdomDay(kid);
  if (action === 'exilar') {
    const ai = db.prepare('SELECT id, name FROM ai_kingdoms ORDER BY RANDOM() LIMIT 1').get();
    db.prepare("UPDATE dynasty_members SET status = 'exilado', title = NULL, designated = 0, foreign_ai_id = ? WHERE id = ?").run(ai ? ai.id : null, m.id);
    E().applyEffectToKingdom(kid, { stability: -0.5 });
    hist(kid, day, '🚪', `${m.name} foi exilado(a) e fugiu para ${ai ? ai.name : 'terras distantes'}.`);
    return { message: `🚪 ${m.name} foi exilado(a) e se refugiou em ${ai ? ai.name : 'terras distantes'}.` };
  }
  if (action === 'deserdar') {
    db.prepare("UPDATE dynasty_members SET legit = 0, designated = 0, title = NULL WHERE id = ?").run(m.id);
    hist(kid, day, '📜', `${m.name} foi deserdado(a) e perdeu os direitos de sucessão.`);
    return { message: `📜 ${m.name} foi deserdado(a): perde título e direitos de sucessão.` };
  }
  throw new Error('Ação inválida.');
}
function resolveDecision(kid, decisionId, choice) {
  const d = db.prepare("SELECT * FROM dynasty_decisions WHERE id = ? AND kingdom_id = ? AND status = 'pendente'").get(decisionId, kid);
  if (!d) throw new Error('Decisão não encontrada ou já resolvida.');
  const m = d.member_id ? member(d.member_id) : null;
  const day = kingdomDay(kid);
  let message;
  if (d.kind === 'bastardo') {
    if (choice === 'reconhecer') { db.prepare('UPDATE dynasty_members SET legit = 2 WHERE id = ?').run(m.id); E().applyEffectToKingdom(kid, { happiness: 0.3 }); message = `${m.name} foi reconhecido(a) como filho(a) do governante, sem direitos de sucessão.`; }
    else if (choice === 'legitimar') {
      spend(kid, 100);
      const chance = 70, roll = ri(1, 100);
      if (roll <= chance) { db.prepare('UPDATE dynasty_members SET legit = 1, role = ? WHERE id = ?').run('herdeiro', m.id); message = `${m.name} foi LEGITIMADO(A) e entrou na linha de sucessão (sorteio ${roll} ≤ ${chance}%).`; }
      else { db.prepare('UPDATE dynasty_members SET legit = 2 WHERE id = ?').run(m.id); db.prepare('UPDATE families SET loyalty = MAX(0, loyalty - 5) WHERE kingdom_id = ? AND is_royal = 0').run(kid); E().applyEffectToKingdom(kid, { stability: -2 }); message = `A nobreza rejeitou a legitimação (sorteio ${roll} > ${chance}%): ${m.name} só foi reconhecido(a), e a corte ficou irritada.`; }
    } else if (choice === 'ignorar') { message = `${m.name} foi ignorado(a). Crianças ignoradas podem guardar ressentimento...`; }
    else throw new Error('Escolha inválida.');
  } else if (d.kind === 'pretendente') {
    if (choice === 'negociar') {
      spend(kid, 150);
      const chance = 60, roll = ri(1, 100);
      if (roll <= chance) { db.prepare('UPDATE dynasty_members SET pretender = 0, legit = 2 WHERE id = ?').run(m.id); E().applyEffectToKingdom(kid, { stability: 1 }); message = `Acordo fechado com ${m.name} (sorteio ${roll} ≤ ${chance}%): a reivindicação foi abandonada em troca de uma pensão.`; }
      else { E().applyEffectToKingdom(kid, { stability: -2 }); message = `A negociação com ${m.name} FALHOU (sorteio ${roll} > ${chance}%). A reivindicação continua viva.`; db.prepare("UPDATE dynasty_decisions SET status = 'resolvida', outcome = ? WHERE id = ?").run(message, d.id); return { message }; }
    } else if (choice === 'exilar') { banishMember(kid, m.id, 'exilar'); db.prepare('UPDATE dynasty_members SET pretender = 0 WHERE id = ?').run(m.id); message = `${m.name} foi exilado(a).`; }
    else if (choice === 'prender') {
      const roll = ri(1, 100);
      if (roll <= 65) { db.prepare("UPDATE dynasty_members SET status = 'banido', pretender = 0 WHERE id = ?").run(m.id); E().applyEffectToKingdom(kid, { stability: 0.5, happiness: -0.4 }); message = `${m.name} foi preso(a) e afastado(a) da linha de sucessão (sorteio ${roll} ≤ 65%).`; }
      else { E().applyEffectToKingdom(kid, { stability: -3 }); db.prepare('UPDATE families SET loyalty = MAX(0, loyalty - 6) WHERE kingdom_id = ? AND is_royal = 0').run(kid); message = `A tentativa de prender ${m.name} FALHOU (sorteio ${roll} > 65%) e a nobreza se escandalizou.`; }
    } else throw new Error('Escolha inválida.');
    inc(kid, 'disputes_resolved');
  } else throw new Error('Decisão desconhecida.');
  db.prepare("UPDATE dynasty_decisions SET status = 'resolvida', outcome = ? WHERE id = ?").run(message, d.id);
  hist(kid, day, '📜', message);
  return { message };
}

// ------------------------------------------------------------------
// Visoes
// ------------------------------------------------------------------
function memberView(m, extra = {}) {
  if (!m) return null;
  const pers = D.PERSONALITIES[m.personality];
  const fam = m.family_id ? famRow(m.family_id) : null;
  const st = D.stageOf(m.age);
  return {
    id: m.id, name: m.name, sex: m.sex, age: m.age, stage: st.name, stageIcon: st.icon, status: m.status, role: m.role,
    title: m.title ? D.titleName(m.title, m.sex) : null, titleKey: m.title, familyId: m.family_id, familyName: fam ? fam.name : null,
    fatherId: m.father_id, motherId: m.mother_id, spouseId: m.spouse_id, legit: m.legit, adopted: !!m.adopted, pretender: !!m.pretender,
    designated: !!m.designated, foreignAiId: m.foreign_ai_id, health: m.health, disease: m.disease ? D.DISEASES[m.disease].name : null,
    personality: pers ? { key: m.personality, name: pers.name, icon: pers.icon } : null, education: m.education ? D.EDUCATION_AREAS[m.education] : null,
    stats: parseStats(m), birthDay: m.birth_day, deathDay: m.death_day, deathCause: m.death_cause, ...extra,
  };
}
function generations(rows) {
  const byId = new Map(rows.map(r => [r.id, r]));
  const memo = new Map();
  const gen = (r, depth = 0) => {
    if (memo.has(r.id)) return memo.get(r.id);
    if (depth > 30) return 0;
    const ps = [r.father_id, r.mother_id].map(id => byId.get(id)).filter(Boolean);
    const g = ps.length ? 1 + Math.max(...ps.map(p => gen(p, depth + 1))) : 0;
    memo.set(r.id, g); return g;
  };
  rows.forEach(r => gen(r));
  return memo;
}
function getGenealogy(kid, familyId) {
  ensureState(kid);
  const fam = famRow(familyId);
  if (!fam || fam.kingdom_id !== kid) throw new Error('Família não encontrada.');
  const rows = db.prepare('SELECT * FROM dynasty_members WHERE kingdom_id = ? AND (family_id = ? OR id IN (SELECT spouse_id FROM dynasty_members WHERE family_id = ? AND spouse_id IS NOT NULL)) ORDER BY birth_day').all(kid, familyId, familyId);
  const g = generations(rows);
  // cônjuges de fora ficam na mesma geração do parceiro
  for (const r of rows) if (r.spouse_id && g.has(r.spouse_id) && !r.father_id && !r.mother_id) g.set(r.id, g.get(r.spouse_id));
  return { family: { id: fam.id, name: fam.name, kind: fam.kind, symbol: fam.symbol, isRoyal: !!fam.is_royal }, members: rows.map(r => memberView(r, { generation: g.get(r.id) || 0 })) };
}
function getMemberDetail(kid, id) {
  const m = ownMember(kid, id);
  const kids = db.prepare('SELECT * FROM dynasty_members WHERE father_id = ? OR mother_id = ? ORDER BY birth_day').all(m.id, m.id);
  const sibs = db.prepare('SELECT * FROM dynasty_members WHERE id != ? AND ((father_id IS NOT NULL AND father_id = ?) OR (mother_id IS NOT NULL AND mother_id = ?))').all(m.id, m.father_id || -1, m.mother_id || -1);
  const will = db.prepare('SELECT * FROM wills WHERE member_id = ?').get(m.id);
  const ai = m.foreign_ai_id ? db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(m.foreign_ai_id) : null;
  return {
    member: memberView(m), father: memberView(m.father_id ? member(m.father_id) : null), mother: memberView(m.mother_id ? member(m.mother_id) : null),
    spouse: memberView(m.spouse_id ? member(m.spouse_id) : null), children: kids.map(k => memberView(k)), siblings: sibs.map(s => memberView(s)),
    will: will ? { heirId: will.heir_id, heirName: (member(will.heir_id) || {}).name } : null, foreignKingdom: ai ? ai.name : null,
    isFamilyHead: !!(m.family_id && famRow(m.family_id) && famRow(m.family_id).head_id === m.id),
  };
}
function familySummary(f) {
  const alive = db.prepare("SELECT COUNT(*) c FROM dynasty_members WHERE family_id = ? AND status = 'vivo'").get(f.id).c;
  const total = db.prepare('SELECT COUNT(*) c FROM dynasty_members WHERE family_id = ?').get(f.id).c;
  const head = f.head_id ? member(f.head_id) : null;
  const k = D.FAMILY_KINDS[f.kind] || D.FAMILY_KINDS.comum;
  const tl = D.NOBLE_TITLES.find(t => t.rank === f.title_level);
  return { id: f.id, name: f.name, kind: f.kind, kindName: k.name, kindIcon: k.icon, symbol: f.symbol, prestige: Math.round(f.prestige), wealth: f.wealth, loyalty: Math.round(f.loyalty),
    titleLevel: f.title_level, titleName: tl ? tl.m : null, isRoyal: !!f.is_royal, status: f.status, origin: f.origin, aliveCount: alive, totalCount: total,
    head: head ? { id: head.id, name: head.name, title: head.title ? D.titleName(head.title, head.sex) : null } : null,
    declining: f.status === 'ativa' && !f.is_royal && f.wealth < 40 && f.prestige < 20 };
}
function getSuccession(kid) {
  ensureState(kid);
  const law = D.lawFor(governmentOf(kid));
  const { gov } = candidates(kid);
  const rows = orderedHeirRows(kid);
  const order = rows.map((m, i) => ({ position: i + 1, ...memberView(m), claim: claimOf(m, gov, law) }));
  const pretenders = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND pretender = 1").all(kid).map(m => memberView(m));
  const reg = getRegency(kid);
  return { law: { key: law, ...D.SUCCESSION_LAWS[law] }, order, pretenders, regency: { active: reg.active, regent: reg.regent ? memberView(reg.regent) : null } };
}
function getOverview(kid) {
  ensureState(kid);
  const day = kingdomDay(kid);
  ensureAiRulers(day);
  const st = db.prepare('SELECT * FROM dynasty_state WHERE kingdom_id = ?').get(kid);
  const gov = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").get(kid);
  const consort = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'consorte' AND status = 'vivo'").get(kid);
  const families = db.prepare("SELECT * FROM families WHERE kingdom_id = ? ORDER BY is_royal DESC, (status = 'ativa') DESC, prestige DESC").all(kid).map(familySummary);
  const royal = families.find(f => f.isRoyal);
  const succ = getSuccession(kid);
  const adults = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND age >= 16 AND family_id IS NOT NULL AND role != 'bastardo' AND (spouse_id IS NULL OR spouse_id IN (SELECT id FROM dynasty_members WHERE status != 'vivo')) ORDER BY age").all(kid).map(m => memberView(m));
  const minors = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND age BETWEEN 5 AND 24 AND family_id IS NOT NULL ORDER BY age DESC").all(kid).map(m => memberView(m));
  const titleable = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND age >= 18 AND role != 'governante' AND family_id IS NOT NULL").all(kid).map(m => memberView(m));
  const decisions = db.prepare("SELECT * FROM dynasty_decisions WHERE kingdom_id = ? ORDER BY (status = 'pendente') DESC, id DESC LIMIT 15").all(kid).map(d => ({
    id: d.id, kind: d.kind, status: d.status, outcome: d.outcome, daysLeft: Math.max(0, d.deadline_day - day), member: memberView(d.member_id ? member(d.member_id) : null) }));
  const rels = db.prepare('SELECT r.ai_kingdom_id id, r.trust, r.embassy_level, a.name, a.banner_symbol symbol FROM diplomacy_relations r JOIN ai_kingdoms a ON a.id = r.ai_kingdom_id WHERE r.kingdom_id = ?').all(kid);
  const foreign = db.prepare('SELECT r.*, a.name AS ai_name, a.banner_symbol symbol FROM ai_rulers r JOIN ai_kingdoms a ON a.id = r.ai_kingdom_id').all().map(r => {
    const rel = rels.find(x => x.id === r.ai_kingdom_id);
    const known = !!(rel && rel.embassy_level > 0);
    const tie = !!db.prepare('SELECT 1 FROM diplomacy_marriages WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, r.ai_kingdom_id);
    return { aiId: r.ai_kingdom_id, aiName: r.ai_name, symbol: r.symbol, known, ruler: known ? r.name : null, dynasty: known ? r.dynasty : null, age: known ? aiAge(r, day) : null,
      personality: known ? (D.PERSONALITIES[r.personality] || {}).name : null, generation: known ? r.generation : null, marriageTie: tie };
  });
  const gens = royal ? getGenealogy(kid, royal.id).members.filter(m => m.status === 'vivo') : [];
  return {
    law: succ.law, ruler: memberView(gov), consort: memberView(consort), regency: succ.regency, royalFamily: royal || null,
    counters: { births: st.births, deaths: st.deaths, marriages: st.marriages, foreignMarriages: st.foreign_marriages, titlesGranted: st.titles_granted, housesCreated: st.houses_created,
      scandals: st.scandals, adoptions: st.adoptions, disputesResolved: st.disputes_resolved, nobleRevolts: st.noble_revolts, extinctions: st.extinctions, ascensions: st.ascensions },
    livingGenerations: new Set(gens.map(m => m.generation)).size,
    families, succession: succ.order, pretenders: succ.pretenders, decisions, foreignRulers: foreign, modifiers: getModifiers(kid),
    marriageCandidates: adults, educationCandidates: minors, titleCandidates: titleable,
    ai: rels.map(r => ({ id: r.id, name: r.name, symbol: r.symbol, trust: Math.round(r.trust) })),
    titleCatalog: D.NOBLE_TITLES.filter(t => !t.royalOnly).map(t => ({ key: t.key, name: t.m, nameF: t.f, icon: t.icon, cost: t.cost, tribute: t.tribute, rank: t.rank })),
    educationAreas: Object.entries(D.EDUCATION_AREAS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, stat: v.stat })), educationCost: D.EDUCATION_COST,
    familyKinds: Object.entries(D.FAMILY_KINDS).filter(([k]) => k !== 'real' && k !== 'comum').map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })), foundFamilyCost: D.FOUND_FAMILY_COST,
    statLabels: D.STAT_LABELS,
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'dinastia' ORDER BY id DESC LIMIT 60").all(kid),
  };
}
function getSnapshotFields(kid) {
  const st = db.prepare('SELECT * FROM dynasty_state WHERE kingdom_id = ?').get(kid);
  if (!st) return { dynFamilies: 0, dynNobleHouses: 0, dynLivingGens: 0, dynHeirs: 0, dynMarriages: 0, dynForeignMarriages: 0, dynTitles: 0, dynDisputes: 0,
    dynMagicFam: 0, dynSciFam: 0, dynTradeFam: 0, dynWarFam: 0, dynRelFam: 0, dynBestHeir: 0, dynBirths: 0, dynAscensions: 0 };
  const fams = db.prepare("SELECT kind FROM families WHERE kingdom_id = ? AND status = 'ativa'").all(kid);
  const has = (k) => fams.some(f => f.kind === k) ? 1 : 0;
  const gov = db.prepare("SELECT id, family_id FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo'").get(kid);
  const heirs = gov ? db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND (father_id = ? OR mother_id = ?)").all(kid, gov.id, gov.id) : [];
  const gens = gov && gov.family_id ? new Set(getGenealogy(kid, gov.family_id).members.filter(m => m.status === 'vivo').map(m => m.generation)).size : 0;
  return {
    dynFamilies: fams.length, dynNobleHouses: fams.filter(f => ['nobre', 'real'].includes(f.kind)).length, dynLivingGens: gens, dynHeirs: heirs.length,
    dynMarriages: st.marriages, dynForeignMarriages: st.foreign_marriages, dynTitles: st.titles_granted, dynDisputes: st.disputes_resolved,
    dynMagicFam: has('magica'), dynSciFam: has('cientifica'), dynTradeFam: has('comercial'), dynWarFam: has('militar'), dynRelFam: has('religiosa'),
    dynBestHeir: heirs.length ? Math.round(Math.max(...heirs.map(avgStats))) : 0, dynBirths: st.births, dynAscensions: st.ascensions,
  };
}

module.exports = {
  ensureState, advanceDay, getModifiers, getOverview, getSnapshotFields, getGenealogy, getMemberDetail, getSuccession,
  orderedHeirRows, onSuccession, syncRoyal, ensureRulerLineage,
  designateHeir, educateMember, arrangeMarriage, grantTitle, foundFamily, adoptChild, setWill, banishMember, resolveDecision,
};
