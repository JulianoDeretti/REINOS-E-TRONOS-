require('../database/dev');
const { perceivedUnemployment } = require('./employment');
// game/securityEngine.js
// Motor de crime, seguranca, policia e justica: gera crimes de acordo com
// pobreza/desemprego/corrupcao/instabilidade, cria casos investigados por
// detetives (com sorteio), julga com juizes, prende ou multa, administra
// a prisao (lotacao, fugas, motins), organizacoes criminosas e operacoes
// policiais (inclusive anticorrupcao, que se integra a Fase 9).

const db = require('../database/db');
const C = require('./securityCatalog');
const Characters = require('./charactersCatalog');

const E = () => require('./gameEngine');
const Tech = () => require('./techEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'seguranca');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const kingdomDay = (kingdomId) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;

function ensureState(kingdomId) {
  if (!db.prepare('SELECT 1 FROM security_state WHERE kingdom_id = ?').get(kingdomId)) {
    db.prepare('INSERT INTO security_state (kingdom_id) VALUES (?)').run(kingdomId);
  }
}

function createPersonnel(kingdomId, day, role, origin, min = 30, max = 70) {
  const def = C.PERSONNEL[role];
  const c = Characters.generateCitizen();
  const character = db.prepare(`INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, c.name, def.name, def.icon, ri(24, 60), c.sex, c.personality, JSON.stringify(c.attributes),
    `${c.name} serve o reino como ${def.name.toLowerCase()}.`, ri(20, 150), ri(3, 20), 'ativo', c.birthplace, ri(45, 85), ri(30, 65));
  const cid = character.lastInsertRowid;
  const p = db.prepare('INSERT INTO security_personnel (kingdom_id, character_id, name, age, sex, role, skill, joined_day) VALUES (?,?,?,?,?,?,?,?)')
    .run(kingdomId, cid, c.name, ri(24, 60), c.sex, role, ri(min, max), day);
  db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(cid, day, def.icon, `Tornou-se ${def.name.toLowerCase()} do reino (${origin}).`);
  return { id: p.lastInsertRowid, name: c.name };
}
function maxPersonnel(kingdomId) {
  const n = E().getActiveWithStats(kingdomId).filter(b => b.def.category === 'policia').length;
  return 2 + n * 2;
}
function countPersonnel(kingdomId, role) {
  return db.prepare("SELECT COUNT(*) c FROM security_personnel WHERE kingdom_id = ? AND role = ? AND status = 'ativo'").get(kingdomId, role).c;
}
function hirePersonnel(kingdomId, role) {
  ensureState(kingdomId);
  if (!C.PERSONNEL[role]) throw new Error('Cargo inválido.');
  const total = db.prepare("SELECT COUNT(*) c FROM security_personnel WHERE kingdom_id = ? AND status IN ('ativo','ocupado')").get(kingdomId).c;
  if (total >= maxPersonnel(kingdomId)) throw new Error(`Limite de ${maxPersonnel(kingdomId)} funcionários de segurança. Construa mais delegacias, tribunais ou postos.`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 130) throw new Error('Contratar custa 130 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 130 WHERE kingdom_id = ?').run(kingdomId);
  const r = createPersonnel(kingdomId, kingdomDay(kingdomId), role, 'contratado');
  return { message: `${r.name} agora serve o reino como ${C.PERSONNEL[role].name.toLowerCase()} (também na aba Personagens).` };
}

function riskFactors(kingdomId) {
  const kingdom = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  const population = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kingdomId);
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kingdomId) || { corruption: 15 };
  const classes = E().computeEconomicClasses(population, kingdom);
  const poorPct = classes.filter(c => ['miseravel', 'pobre'].includes(c.key)).reduce((s, c) => s + c.percent, 0);
  const unemploymentRate = population.total ? perceivedUnemployment(population.unemployed / population.total) * 100 : 0;
  return {
    poverty: poorPct, unemployment: unemploymentRate, corruption: pol.corruption,
    instability: clamp(100 - kingdom.stability), stability: kingdom.stability, popTotal: population.total,
  };
}
function guardCoverage(kingdomId) {
  const guards = countPersonnel(kingdomId, 'guarda');
  const buildings = E().getActiveWithStats(kingdomId).filter(b => b.def.category === 'policia').length;
  const population = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
  const per1000 = population.total ? ((guards * 6 + buildings * 8) / population.total) * 1000 : 0;
  return clamp(per1000 * 2, 0, 100);
}
function eraIndex(kingdomId) {
  try { return Tech().getOverview(kingdomId).era.index || 0; } catch (_e) { __kotDev(_e); return 0; }
}
function computeCrimeRate(kingdomId) {
  const f = riskFactors(kingdomId);
  const coverage = guardCoverage(kingdomId);
  const st = db.prepare('SELECT patrol_boost_until FROM security_state WHERE kingdom_id = ?').get(kingdomId);
  const day = kingdomDay(kingdomId);
  const patrolBoost = st && st.patrol_boost_until > day ? 15 : 0;
  let relCrime = 0; try { relCrime = require('./religionEngine').getModifiers(kingdomId).crime || 0; } catch (_e) { __kotDev(_e); /* noop */ }
  try { relCrime += require('./infraEngine').getModifiers(kingdomId).crime || 0; } catch (_e) { __kotDev(_e); /* noop */ }
  try { relCrime += require('./cityEngine').capitalModifiers(kingdomId).crime || 0; } catch (_e) { __kotDev(_e); /* noop */ }
  const raw = 10 + f.poverty * 0.35 + f.unemployment * 0.3 + f.corruption * 0.25 + f.instability * 0.2 - coverage * 0.4 - patrolBoost + relCrime;
  return clamp(raw, 3, 95);
}
function safetyLabel(crimeRate) {
  const safety = 100 - crimeRate;
  return { safety: Math.round(safety), ...(C.SAFETY_LABELS.find(s => safety < s.max) || C.SAFETY_LABELS[C.SAFETY_LABELS.length - 1]) };
}

function eligibleCrimes(kingdomId) {
  const era = eraIndex(kingdomId);
  return C.CRIME_TYPES.filter(c => c.minEra <= era);
}
function pickCrime(kingdomId, factors) {
  const crimes = eligibleCrimes(kingdomId);
  const weights = crimes.map(c => {
    let w = c.weight;
    for (const f of c.factors) w *= 1 + (factors[f] || 0) / 60;
    return w;
  });
  let r = rnd() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < crimes.length; i++) { r -= weights[i]; if (r <= 0) return crimes[i]; }
  return crimes[0];
}
function makeEvidence(caseId, crime, day) {
  const n = ri(2, 4);
  const picked = [];
  for (let i = 0; i < n; i++) {
    const ev = pick(C.EVIDENCE_TYPES.filter(e => e.key !== 'prova_falsa' || rnd() < 0.15));
    const reliability = ri(ev.reliability[0], ev.reliability[1]);
    db.prepare('INSERT INTO case_evidence (case_id, kind, reliability, day) VALUES (?,?,?,?)').run(caseId, ev.key, reliability, day);
    picked.push({ kind: ev.key, reliability });
  }
  return picked;
}
function makeWitnesses(caseId, crime, day) {
  const n = crime.severity >= 3 ? ri(0, 2) : ri(0, 1);
  const list = [];
  for (let i = 0; i < n; i++) {
    const name = Characters.generateCitizen().name;
    const credibility = ri(25, 85);
    const lied = rnd() < 0.2 ? 1 : 0;
    db.prepare('INSERT INTO case_witnesses (case_id, name, credibility, lied, day) VALUES (?,?,?,?,?)').run(caseId, name, credibility, lied, day);
    list.push({ name, credibility, lied });
  }
  return list;
}
function makeSuspects(caseId, crime) {
  const n = ri(1, 3);
  const hasGuilty = rnd() < 0.85; // as vezes o culpado nunca eh identificado entre os suspeitos
  const guiltyIdx = hasGuilty ? ri(0, n - 1) : -1;
  const list = [];
  for (let i = 0; i < n; i++) {
    const name = Characters.generateCitizen().name;
    const isGuilty = i === guiltyIdx ? 1 : 0;
    const alibi = isGuilty ? ri(10, 45) : ri(40, 90);
    const r = db.prepare('INSERT INTO case_suspects (case_id, name, is_guilty, alibi_strength) VALUES (?,?,?,?)').run(caseId, name, isGuilty, alibi);
    list.push({ id: r.lastInsertRowid, name, isGuilty: !!isGuilty });
  }
  return list;
}
function openCase(kingdomId, day, notifications, forcedKey) {
  const factors = riskFactors(kingdomId);
  const crime = (forcedKey && C.CRIME_TYPES.find(c => c.key === forcedKey)) || pickCrime(kingdomId, factors);
  const orgs = db.prepare("SELECT * FROM criminal_orgs WHERE kingdom_id = ? AND status = 'ativa'").all(kingdomId);
  const org = orgs.length && rnd() < 0.25 + orgs[0].strength / 300 ? pick(orgs) : null;
  const r = db.prepare('INSERT INTO criminal_cases (kingdom_id, crime_key, day_opened, org_id) VALUES (?,?,?,?)').run(kingdomId, crime.key, day, org ? org.id : null);
  const caseId = r.lastInsertRowid;
  makeEvidence(caseId, crime, day);
  makeWitnesses(caseId, crime, day);
  makeSuspects(caseId, crime);
  db.prepare('UPDATE security_state SET cases_opened = cases_opened + 1 WHERE kingdom_id = ?').run(kingdomId);
  const loss = crime.severity * ri(10, 30);
  E().applyEffectToKingdom(kingdomId, { gold: -loss });
  if (['roubo', 'roubo_comercial', 'roubo_reliquia', 'extorsao', 'contrabando'].includes(crime.key) && C.STOLEN_ITEM_NAMES[crime.key] && rnd() < 0.5) {
    const name = pick(C.STOLEN_ITEM_NAMES[crime.key]);
    const price = crime.severity * ri(30, 70);
    db.prepare('INSERT INTO stolen_goods (kingdom_id, name, price, source_case_id, day) VALUES (?,?,?,?,?)').run(kingdomId, name, price, caseId, day);
  }
  const text = `${crime.icon} ${crime.name} registrado no reino${org ? ` (suspeita de ligação com ${org.name})` : ''}.`;
  hist(kingdomId, day, crime.icon, text);
  notif(notifications, crime.icon, crime.severity >= 4 ? 'alert' : 'warning', text);
  return caseId;
}
function assignDetective(kingdomId, caseId, detectiveId) {
  const kase = db.prepare("SELECT * FROM criminal_cases WHERE id = ? AND kingdom_id = ? AND status IN ('aberto','investigacao')").get(caseId, kingdomId);
  if (!kase) throw new Error('Caso não encontrado ou já encerrado.');
  const det = db.prepare("SELECT * FROM security_personnel WHERE id = ? AND kingdom_id = ? AND role = 'detetive' AND status = 'ativo'").get(detectiveId, kingdomId);
  if (!det) throw new Error('Detetive indisponível.');
  db.prepare("UPDATE criminal_cases SET detective_id = ?, status = 'investigacao' WHERE id = ?").run(detectiveId, caseId);
  db.prepare("UPDATE security_personnel SET status = 'ocupado' WHERE id = ?").run(detectiveId);
  return { message: `${det.name} foi designado(a) para o caso.` };
}
function caseStrength(caseId) {
  const evidence = db.prepare('SELECT * FROM case_evidence WHERE case_id = ?').all(caseId);
  const witnesses = db.prepare('SELECT * FROM case_witnesses WHERE case_id = ?').all(caseId);
  const evScore = evidence.length ? evidence.reduce((s, e) => s + e.reliability, 0) / evidence.length : 40;
  const wScore = witnesses.length ? witnesses.reduce((s, w) => s + (w.lied ? (100 - w.credibility) : w.credibility), 0) / witnesses.length : 50;
  return Math.round((evScore * 0.6 + wScore * 0.4));
}
function progressCase(kingdomId, kase, day, notifications) {
  const crime = C.CRIME_TYPES.find(c => c.key === kase.crime_key);
  const det = kase.detective_id ? db.prepare('SELECT * FROM security_personnel WHERE id = ?').get(kase.detective_id) : null;
  const baseSpeed = det ? 15 + det.skill * 0.3 : 4;
  let progress = kase.progress + baseSpeed * (0.7 + rnd() * 0.6);
  let note = '';
  if (rnd() < 0.25) {
    const ev = pick(C.CASE_EVENTS);
    progress = Math.max(0, progress + ev.mod * 40);
    note = ` ${ev.icon} ${ev.text}`;
  }
  progress = clamp(progress, 0, 100);
  db.prepare('UPDATE criminal_cases SET progress = ? WHERE id = ?').run(progress, kase.id);
  if (progress >= 100) {
    const strength = caseStrength(kase.id);
    const magicBonus = crime.key === 'crime_magico' && db.prepare("SELECT COUNT(*) c FROM security_personnel WHERE kingdom_id = ? AND role = 'investigador_magico' AND status = 'ativo'").get(kingdomId).c > 0 ? 25 : 0;
    const solveChance = clamp(20 + (det ? det.skill * 0.4 : 0) + strength * 0.35 - crime.severity * 3 + magicBonus, 8, 92);
    const roll = ri(1, 100);
    if (roll <= solveChance) resolveCase(kingdomId, kase, crime, day, notifications, 'solucionado', note);
    else resolveCase(kingdomId, kase, crime, day, notifications, 'inconclusivo', note);
  } else if (day - kase.day_opened > 60) {
    resolveCase(kingdomId, kase, crime, day, notifications, 'arquivado', note);
  }
}
function interrogateSuspect(kingdomId, caseId, suspectId) {
  const kase = db.prepare("SELECT * FROM criminal_cases WHERE id = ? AND kingdom_id = ? AND status IN ('aberto','investigacao')").get(caseId, kingdomId);
  if (!kase) throw new Error('Caso não encontrado ou já encerrado.');
  const suspect = db.prepare("SELECT * FROM case_suspects WHERE id = ? AND case_id = ? AND status = 'suspeito'").get(suspectId, caseId);
  if (!suspect) throw new Error('Suspeito não encontrado ou já interrogado.');
  const det = kase.detective_id ? db.prepare('SELECT * FROM security_personnel WHERE id = ?').get(kase.detective_id) : null;
  const detSkill = det ? det.skill : 25;
  const chance = clamp(detSkill - suspect.alibi_strength * 0.6 + (suspect.is_guilty ? 10 : -10), 8, 90);
  const roll = ri(1, 100);
  const day = kingdomDay(kingdomId);
  db.prepare('UPDATE security_state SET interrogations = interrogations + 1 WHERE kingdom_id = ?').run(kingdomId);
  db.prepare("UPDATE case_suspects SET interrogated = 1 WHERE id = ?").run(suspectId);
  if (det) db.prepare('UPDATE security_personnel SET experience = experience + 3 WHERE id = ?').run(det.id);
  let message;
  if (roll <= chance) {
    if (suspect.is_guilty) {
      db.prepare("UPDATE case_suspects SET status = 'confessou' WHERE id = ?").run(suspectId);
      db.prepare('UPDATE criminal_cases SET progress = 100 WHERE id = ?').run(caseId);
      message = `${suspect.name} confessou sob interrogatório! (sorteio ${roll} ≤ ${Math.round(chance)}%)`;
    } else {
      db.prepare("UPDATE case_suspects SET status = 'inocentado' WHERE id = ?").run(suspectId);
      message = `${suspect.name} tinha um álibi sólido e foi inocentado(a). (sorteio ${roll} ≤ ${Math.round(chance)}%)`;
    }
  } else {
    message = `O interrogatório não levou a lugar nenhum. ${suspect.name} não falou nada de útil. (sorteio ${roll} > ${Math.round(chance)}%)`;
    if (rnd() < 0.1) { E().applyEffectToKingdom(kingdomId, { happiness: -0.5 }); message += ' Rumores de brutalidade policial se espalharam.'; }
  }
  hist(kingdomId, day, '🎙️', `Interrogatório no caso de ${C.CRIME_TYPES.find(c => c.key === kase.crime_key).name}: ${message}`);
  return { message };
}
function resolveCase(kingdomId, kase, crime, day, notifications, outcome, note) {
  if (kase.detective_id) db.prepare("UPDATE security_personnel SET status = 'ativo', experience = experience + 6, cases_closed = cases_closed + (CASE WHEN ? THEN 1 ELSE 0 END) WHERE id = ?").run(outcome === 'solucionado' ? 1 : 0, kase.detective_id);
  db.prepare("UPDATE criminal_cases SET status = ?, day_closed = ?, outcome = ? WHERE id = ?").run(outcome === 'solucionado' ? 'julgamento' : outcome, day, outcome, kase.id);
  if (outcome === 'solucionado') { holdTrial(kingdomId, kase.id, crime, day, notifications); return; }
  db.prepare('UPDATE security_state SET cases_unsolved = cases_unsolved + 1 WHERE kingdom_id = ?').run(kingdomId);
  if (kase.org_id) growOrg(kingdomId, kase.org_id, day, notifications);
  else maybeFormOrg(kingdomId, day, notifications);
  const text = `Caso de ${crime.name} ficou ${outcome === 'arquivado' ? 'sem solução e foi arquivado' : 'inconclusivo'}.${note || ''}`;
  hist(kingdomId, day, '❓', text);
  notif(notifications, '❓', 'warning', text);
}
function pickDefendant(caseId) {
  const confessed = db.prepare("SELECT * FROM case_suspects WHERE case_id = ? AND status = 'confessou'").get(caseId);
  if (confessed) return { suspect: confessed, wrongPerson: false };
  const suspects = db.prepare("SELECT * FROM case_suspects WHERE case_id = ? AND status = 'suspeito'").all(caseId);
  if (!suspects.length) return { suspect: null, wrongPerson: false };
  const guilty = suspects.find(s => s.is_guilty);
  // sem confissao, ha chance de acusar a pessoa errada mesmo com o caso "solucionado"
  if (guilty && rnd() < 0.75) return { suspect: guilty, wrongPerson: false };
  return { suspect: pick(suspects), wrongPerson: true };
}
function holdTrial(kingdomId, caseId, crime, day, notifications) {
  const judges = db.prepare("SELECT * FROM security_personnel WHERE kingdom_id = ? AND role = 'juiz' AND status = 'ativo'").all(kingdomId);
  const judge = judges.length ? pick(judges) : null;
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kingdomId) || { corruption: 15 };
  const fairness = clamp((judge ? judge.skill : 30) - pol.corruption * 0.3, 10, 95);
  const roll = ri(1, 100);
  db.prepare('UPDATE security_state SET cases_solved = cases_solved + 1 WHERE kingdom_id = ?').run(kingdomId);
  const { suspect, wrongPerson } = pickDefendant(caseId);
  const name = suspect ? suspect.name : Characters.generateCitizen().name;
  if (roll > fairness) {
    hist(kingdomId, day, '⚖️', `Julgamento de ${crime.name} terminou em absolvição duvidosa (possível influência ou corrupção).`);
    notif(notifications, '⚖️', 'warning', `${name}, suspeito(a) de ${crime.name}, foi absolvido(a) — o julgamento parece ter sofrido influência.`);
    return;
  }
  const sentDef = C.SENTENCE_TYPES[crime.sentence];
  if (sentDef.fine) E().applyEffectToKingdom(kingdomId, { gold: sentDef.fine });
  if (sentDef.days > 0) {
    db.prepare('INSERT INTO convicts (kingdom_id, name, crime_key, sentence_key, day_start, days_remaining, sentence_total) VALUES (?,?,?,?,?,?,?)')
      .run(kingdomId, name, crime.key, crime.sentence, day, sentDef.days, sentDef.days);
  }
  if (suspect) db.prepare("UPDATE case_suspects SET status = 'condenado' WHERE id = ?").run(suspect.id);
  const text = `${name} foi julgado(a) e condenado(a) por ${crime.name}: ${sentDef.name}.${wrongPerson ? ' (Há indícios de que a pessoa errada pode ter sido condenada.)' : ''}`;
  hist(kingdomId, day, wrongPerson ? '⚠️' : '⚖️', text);
  notif(notifications, sentDef.icon, wrongPerson ? 'warning' : 'success', text);
  if (wrongPerson) E().applyEffectToKingdom(kingdomId, { happiness: -0.5 });
}

function maybeFormOrg(kingdomId, day, notifications) {
  const unsolvedRecent = db.prepare("SELECT COUNT(*) c FROM criminal_cases WHERE kingdom_id = ? AND status IN ('inconclusivo','arquivado') AND org_id IS NULL AND day_opened > ?").get(kingdomId, day - 40).c;
  if (unsolvedRecent < C.ORG_GROWTH_THRESHOLD) return;
  if (rnd() > 0.2) return;
  const existingNames = new Set(db.prepare('SELECT name FROM criminal_orgs WHERE kingdom_id = ?').all(kingdomId).map(o => o.name));
  const cands = C.ORG_NAMES.filter(n => !existingNames.has(n));
  if (!cands.length) return;
  const name = pick(cands);
  db.prepare('INSERT INTO criminal_orgs (kingdom_id, name, day_formed) VALUES (?,?,?)').run(kingdomId, name, day);
  hist(kingdomId, day, '🏴', `Uma nova organização criminosa surgiu: ${name}.`);
  notif(notifications, '🏴', 'alert', `Uma organização criminosa se formou: ${name}!`);
}
function growOrg(kingdomId, orgId, day, notifications) {
  const org = db.prepare('SELECT * FROM criminal_orgs WHERE id = ?').get(orgId);
  if (!org || org.status !== 'ativa') return;
  db.prepare('UPDATE criminal_orgs SET strength = MIN(100, strength + ?) WHERE id = ?').run(org.faction_key ? ri(1, 2) : ri(3, 8), orgId); // Etapa 123: as facções do submundo crescem mais devagar com cada crime (o resto do crescimento é diário)
}

function prisonCapacity(kingdomId) {
  return E().getActiveWithStats(kingdomId).filter(b => b.def.key === 'prisao').reduce((s, b) => s + (b.stats.workersRequired || 0) * 6 + 10, 0);
}
function enrollRehab(kingdomId, convictId, programKey) {
  const program = C.REHAB_PROGRAMS[programKey];
  if (!program) throw new Error('Programa de reabilitação inválido.');
  const convict = db.prepare("SELECT * FROM convicts WHERE id = ? AND kingdom_id = ? AND status = 'preso'").get(convictId, kingdomId);
  if (!convict) throw new Error('Condenado não encontrado.');
  if (convict.rehab_program) throw new Error(`${convict.name} já está num programa de reabilitação.`);
  if (program.building && !E().getActiveWithStats(kingdomId).some(b => b.def.key === program.building)) {
    throw new Error(`Este programa exige uma construção "${program.building}" ativa.`);
  }
  if (program.cost) {
    const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
    if (gold < program.cost) throw new Error(`Custo do programa: ${program.cost} de ouro.`);
    E().applyEffectToKingdom(kingdomId, { gold: -program.cost });
  }
  db.prepare('UPDATE convicts SET rehab_program = ?, rehab_days = 0 WHERE id = ?').run(programKey, convictId);
  return { message: `${convict.name} foi matriculado(a) no programa de ${program.name}.` };
}
function runPrisons(kingdomId, day, notifications) {
  const inmates = db.prepare("SELECT * FROM convicts WHERE kingdom_id = ? AND status = 'preso'").all(kingdomId);
  const capacity = prisonCapacity(kingdomId);
  const overcrowded = inmates.length > capacity;
  for (const c of inmates) {
    if (c.rehab_program) {
      const program = C.REHAB_PROGRAMS[c.rehab_program];
      db.prepare('UPDATE convicts SET rehab_days = rehab_days + 1 WHERE id = ?').run(c.id);
      if (program.goldPerDay) E().applyEffectToKingdom(kingdomId, { gold: program.goldPerDay });
    }
    const remaining = c.days_remaining - 1;
    if (remaining <= 0) {
      let recidivismChance = overcrowded ? C.BASE_RECIDIVISM.overcrowded : C.BASE_RECIDIVISM.normal;
      if (c.rehab_program) {
        const program = C.REHAB_PROGRAMS[c.rehab_program];
        const completion = clamp((c.rehab_days + 1) / program.days, 0, 1.3);
        recidivismChance *= 1 - program.recidivismCut * Math.min(1, completion);
      }
      const recidivist = rnd() < recidivismChance;
      db.prepare("UPDATE convicts SET status = 'liberado', days_remaining = 0, recidivist = ? WHERE id = ?").run(recidivist ? 1 : 0, c.id);
      const text = recidivist
        ? `${c.name} foi libertado(a), mas voltou à vida do crime pouco depois (reincidência).`
        : `${c.name} foi libertado(a) e ${c.rehab_program ? 'parece ter se reabilitado de verdade' : 'tenta reconstruir a vida'}.`;
      hist(kingdomId, day, recidivist ? '🔁' : '🔓', text);
      if (recidivist) notif(notifications, '🔁', 'warning', text);
      continue;
    }
    db.prepare('UPDATE convicts SET days_remaining = ? WHERE id = ?').run(remaining, c.id);
    const escapeChance = 0.004 * (overcrowded ? 2.5 : 1);
    if (rnd() < escapeChance) {
      db.prepare("UPDATE convicts SET status = 'fugitivo' WHERE id = ?").run(c.id);
      db.prepare('UPDATE security_state SET escapes = escapes + 1 WHERE kingdom_id = ?').run(kingdomId);
      const text = `${c.name} fugiu da prisão!`;
      hist(kingdomId, day, '🏃', text); notif(notifications, '🏃', 'alert', text);
    }
  }
  if (overcrowded && rnd() < 0.01) {
    E().applyEffectToKingdom(kingdomId, { stability: -3, happiness: -1 });
    db.prepare('UPDATE security_state SET riots = riots + 1 WHERE kingdom_id = ?').run(kingdomId);
    const text = 'Um motim eclodiu na prisão superlotada!';
    hist(kingdomId, day, '🔥', text); notif(notifications, '🔥', 'alert', text);
  }
}


// ------------------------------------------------------------------
// Seguranca do governante (Etapa 19): ataques de assassinato/sequestro,
// mitigados pela quantidade de guardas e pelo nivel de protecao
// ------------------------------------------------------------------
function setProtectionLevel(kingdomId, level) {
  ensureState(kingdomId);
  if (!C.PROTECTION_LEVELS[level]) throw new Error('Nível de proteção inválido.');
  db.prepare('UPDATE security_state SET protection_level = ? WHERE kingdom_id = ?').run(level, kingdomId);
  return { message: `Proteção do governante ajustada para "${C.PROTECTION_LEVELS[level].name}".` };
}
function runRulerThreats(kingdomId, day, notifications) {
  const st = db.prepare('SELECT protection_level FROM security_state WHERE kingdom_id = ?').get(kingdomId);
  const prot = C.PROTECTION_LEVELS[st.protection_level] || C.PROTECTION_LEVELS.normal;
  const guards = countPersonnel(kingdomId, 'guarda');
  const guardMult = clamp(1 - guards * 0.04, 0.2, 1);
  for (const [key, def] of Object.entries(C.RULER_THREATS)) {
    const chance = def.baseChance * prot.mult * guardMult;
    if (rnd() >= chance) continue;
    const kingdom = db.prepare('SELECT ruler_name FROM kingdoms WHERE id = ?').get(kingdomId);
    const foiled = rnd() < clamp(0.35 + guards * 0.05 + (prot.mult < 1 ? 0.25 : 0), 0.15, 0.85);
    if (foiled) {
      db.prepare(`UPDATE security_state SET ${key === 'assassinato' ? 'assassination_attempts' : 'kidnap_attempts'} = ${key === 'assassinato' ? 'assassination_attempts' : 'kidnap_attempts'} + 1 WHERE kingdom_id = ?`).run(kingdomId);
      const text = `${def.icon} Uma ${def.name.toLowerCase()} contra ${kingdom.ruler_name} foi frustrada pela guarda!`;
      hist(kingdomId, day, def.icon, text); notif(notifications, def.icon, 'success', text);
      continue;
    }
    db.prepare(`UPDATE security_state SET ${key === 'assassinato' ? 'assassination_attempts' : 'kidnap_attempts'} = ${key === 'assassinato' ? 'assassination_attempts' : 'kidnap_attempts'} + 1 WHERE kingdom_id = ?`).run(kingdomId);
    if (key === 'assassinato') {
      const text = `${kingdom.ruler_name} foi ASSASSINADO(A)! O reino entra em crise de sucessão.`;
      hist(kingdomId, day, '💀', text); notif(notifications, '💀', 'alert', text);
      try { require('./politicsEngine').handleSuccession(kingdomId, 'morte', day, notifications); } catch (_e) { __kotDev(_e); /* noop */ }
    } else {
      const ransom = ri(200, 600);
      E().applyEffectToKingdom(kingdomId, { gold: -ransom, stability: -4 });
      const text = `${kingdom.ruler_name} foi SEQUESTRADO(A)! O reino pagou um resgate de 💰 ${ransom} para tê-lo(a) de volta.`;
      hist(kingdomId, day, '⛓️', text); notif(notifications, '⛓️', 'alert', text);
    }
  }
}

// ------------------------------------------------------------------
// Mercado negro de itens roubados (Etapa 19): distinto do mercado negro
// de recursos da Fase 12
// ------------------------------------------------------------------
function recoverStolenGood(kingdomId, itemId) {
  const item = db.prepare("SELECT * FROM stolen_goods WHERE id = ? AND kingdom_id = ? AND status = 'disponivel'").get(itemId, kingdomId);
  if (!item) throw new Error('Item não encontrado ou já resolvido.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < item.price) throw new Error(`Recuperar "${item.name}" custa 💰 ${item.price}.`);
  E().applyEffectToKingdom(kingdomId, { gold: -item.price });
  db.prepare("UPDATE stolen_goods SET status = 'recuperado' WHERE id = ?").run(itemId);
  db.prepare('UPDATE security_state SET stolen_recovered = stolen_recovered + 1 WHERE kingdom_id = ?').run(kingdomId);
  const day = kingdomDay(kingdomId);
  hist(kingdomId, day, '📦', `"${item.name}" foi recuperado(a) do mercado negro.`);
  return { message: `"${item.name}" recuperado(a) por 💰 ${item.price}.` };
}
function ignoreStolenGood(kingdomId, itemId) {
  const item = db.prepare("SELECT * FROM stolen_goods WHERE id = ? AND kingdom_id = ? AND status = 'disponivel'").get(itemId, kingdomId);
  if (!item) throw new Error('Item não encontrado ou já resolvido.');
  db.prepare("UPDATE stolen_goods SET status = 'perdido' WHERE id = ?").run(itemId);
  return { message: `"${item.name}" foi dado como perdido para sempre.` };
}

// ------------------------------------------------------------------
// Fuga para o exterior e extradicao (Etapa 19)
// ------------------------------------------------------------------
function tryFleeAbroad(kingdomId, day, notifications) {
  for (const w of db.prepare("SELECT * FROM wanted_criminals WHERE kingdom_id = ? AND status = 'procurado' AND fled_to_ai_kingdom_id IS NULL").all(kingdomId)) {
    if (day - w.day_wanted < 15 || rnd() > 0.03) continue;
    const ais = db.prepare('SELECT id, name FROM ai_kingdoms').all();
    if (!ais.length) continue;
    const ai = pick(ais);
    db.prepare('UPDATE wanted_criminals SET fled_to_ai_kingdom_id = ? WHERE id = ?').run(ai.id, w.id);
    const text = `${w.name} fugiu para ${ai.name}, fora do alcance da justiça local.`;
    hist(kingdomId, day, '🛂', text); notif(notifications, '🛂', 'warning', text);
  }
}
function requestExtradition(kingdomId, wantedId) {
  const w = db.prepare("SELECT * FROM wanted_criminals WHERE id = ? AND kingdom_id = ? AND status = 'procurado'").get(wantedId, kingdomId);
  if (!w) throw new Error('Procurado não encontrado.');
  if (!w.fled_to_ai_kingdom_id) throw new Error('Este procurado ainda está dentro do reino — use "Caçar Procurado".');
  const rel = db.prepare('SELECT trust FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kingdomId, w.fled_to_ai_kingdom_id);
  const trust = rel ? rel.trust : 50;
  if (trust < C.EXTRADITION_MIN_TRUST) throw new Error(`Confiança insuficiente com aquele reino para pedir extradição (mínimo ${C.EXTRADITION_MIN_TRUST}).`);
  const ai = db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(w.fled_to_ai_kingdom_id);
  const chance = clamp(30 + (trust - 50) * 0.6, 10, 85);
  const roll = ri(1, 100);
  const day = kingdomDay(kingdomId);
  db.prepare('UPDATE security_state SET extraditions = extraditions + 1 WHERE kingdom_id = ?').run(kingdomId);
  if (roll <= chance) {
    db.prepare("UPDATE wanted_criminals SET status = 'capturado', fled_to_ai_kingdom_id = NULL WHERE id = ?").run(w.id);
    hist(kingdomId, day, '🛂', `${ai.name} concedeu a extradição de ${w.name}.`);
    return { message: `Extradição concedida (sorteio ${roll} ≤ ${Math.round(chance)}%)! ${w.name} foi entregue à justiça.` };
  }
  return { message: `${ai.name} recusou o pedido de extradição (sorteio ${roll} > ${Math.round(chance)}%).` };
}

function launchOperation(kingdomId, kind, targetId) {
  ensureState(kingdomId);
  const op = C.OPERATIONS[kind];
  if (!op) throw new Error('Operação inválida.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < op.cost) throw new Error(`Custo da operação: 💰 ${op.cost}.`);
  E().applyEffectToKingdom(kingdomId, { gold: -op.cost });
  const day = kingdomDay(kingdomId);
  db.prepare('UPDATE security_state SET operations_run = operations_run + 1 WHERE kingdom_id = ?').run(kingdomId);

  if (kind === 'patrulha_extra') {
    db.prepare('UPDATE security_state SET patrol_boost_until = ? WHERE kingdom_id = ?').run(day + op.duration, kingdomId);
    return { message: `Patrulhamento reforçado por ${op.duration} dias.` };
  }
  if (kind === 'batida') {
    const open = db.prepare("SELECT * FROM criminal_cases WHERE kingdom_id = ? AND status IN ('aberto','investigacao') ORDER BY day_opened LIMIT 3").all(kingdomId);
    const notifications = [];
    let solved = 0;
    for (const kase of open) {
      const crime = C.CRIME_TYPES.find(c => c.key === kase.crime_key);
      if (ri(1, 100) <= 45) { resolveCase(kingdomId, kase, crime, day, notifications, 'solucionado', ''); solved++; }
      else resolveCase(kingdomId, kase, crime, day, notifications, 'inconclusivo', '');
    }
    for (const n of notifications) E().addNotification(kingdomId, day, n.icon, n.category, n.message);
    return { message: `Batida policial concluída: ${solved}/${open.length} casos resolvidos na força bruta.` };
  }
  if (kind === 'anticorrupcao') {
    const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kingdomId);
    const chance = clamp(50 - (pol ? pol.corruption * 0.2 : 0), 15, 80);
    const roll = ri(1, 100);
    db.prepare('UPDATE security_state SET corruption_investigations = corruption_investigations + 1 WHERE kingdom_id = ?').run(kingdomId);
    if (roll <= chance) {
      db.prepare('UPDATE politics SET corruption = MAX(0, corruption - ?) WHERE kingdom_id = ?').run(ri(8, 18), kingdomId);
      hist(kingdomId, day, '🕵️', 'Uma operação anticorrupção revelou uma rede de suborno.');
      return { message: `Operação bem-sucedida (sorteio ${roll} ≤ ${Math.round(chance)}%): a corrupção do governo caiu.` };
    }
    return { message: `Operação sem provas suficientes (sorteio ${roll} > ${Math.round(chance)}%). Nenhuma mudança.` };
  }
  if (kind === 'operacao_org') {
    const org = db.prepare("SELECT * FROM criminal_orgs WHERE id = ? AND kingdom_id = ? AND status = 'ativa'").get(targetId, kingdomId);
    if (!org) throw new Error('Organização não encontrada.');
    const chance = clamp(55 - org.strength * 0.4, 10, 85);
    const roll = ri(1, 100);
    if (roll <= chance) {
      const newStrength = org.strength - ri(20, 40);
      if (newStrength <= 5) {
        db.prepare("UPDATE criminal_orgs SET status = 'desmontada', strength = 0 WHERE id = ?").run(org.id);
        db.prepare('UPDATE security_state SET orgs_dismantled = orgs_dismantled + 1 WHERE kingdom_id = ?').run(kingdomId);
        hist(kingdomId, day, '💥', `A organização criminosa "${org.name}" foi desmontada!`);
        return { message: `SUCESSO TOTAL (sorteio ${roll} ≤ ${Math.round(chance)}%)! ${org.name} foi desmontada.` };
      }
      db.prepare('UPDATE criminal_orgs SET strength = ? WHERE id = ?').run(Math.max(0, newStrength), org.id);
      return { message: `Sucesso parcial (sorteio ${roll} ≤ ${Math.round(chance)}%): ${org.name} foi enfraquecida.` };
    }
    E().applyEffectToKingdom(kingdomId, { stability: -1 });
    return { message: `Operação FRACASSOU (sorteio ${roll} > ${Math.round(chance)}%). ${org.name} resistiu, e a estabilidade caiu levemente.` };
  }
  if (kind === 'cacar_procurado') {
    const w = db.prepare("SELECT * FROM wanted_criminals WHERE id = ? AND kingdom_id = ? AND status = 'procurado'").get(targetId, kingdomId);
    if (!w) throw new Error('Procurado não encontrado.');
    const chance = clamp(45 + countPersonnel(kingdomId, 'cacador_recompensas') * 8, 15, 85);
    const roll = ri(1, 100);
    if (roll <= chance) {
      db.prepare("UPDATE wanted_criminals SET status = 'capturado' WHERE id = ?").run(w.id);
      E().applyEffectToKingdom(kingdomId, { gold: -w.reward });
      hist(kingdomId, day, '🎯', `${w.name} foi capturado(a)! Recompensa de ${w.reward} paga.`);
      return { message: `Capturado (sorteio ${roll} ≤ ${Math.round(chance)}%)! ${w.name} está preso(a).` };
    }
    return { message: `A caçada falhou (sorteio ${roll} > ${Math.round(chance)}%). ${w.name} continua foragido(a).` };
  }
  return { message: 'Operação concluída.' };
}

function maybeSpawnWanted(kingdomId, day, notifications) {
  const active = db.prepare("SELECT COUNT(*) c FROM wanted_criminals WHERE kingdom_id = ? AND status = 'procurado'").get(kingdomId).c;
  if (active >= 5 || rnd() > 0.015) return;
  const crime = pick(C.CRIME_TYPES.filter(c => c.severity >= 3));
  const name = Characters.generateCitizen().name;
  const reward = crime.severity * ri(40, 80);
  db.prepare('INSERT INTO wanted_criminals (kingdom_id, name, crime_key, reward, day_wanted) VALUES (?,?,?,?,?)').run(kingdomId, name, crime.key, reward, day);
  const text = `${name} tornou-se procurado(a) por ${crime.name} (recompensa: ${reward}).`;
  hist(kingdomId, day, '🎯', text); notif(notifications, '🎯', 'warning', text);
}


// ------------------------------------------------------------------
// Cidades com taxa de crime propria (Etapa 19): capital e cada cidade
// calculam sua propria criminalidade, usando desemprego/policiamento
// LOCAIS, mas compartilhando corrupcao/instabilidade (que sao do reino)
// ------------------------------------------------------------------
function settlementRiskFactors(kingdomId, settlementId) {
  const kingdom = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kingdomId);
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kingdomId) || { corruption: 15 };
  if (!settlementId) {
    const f = riskFactors(kingdomId);
    return f;
  }
  const sp = db.prepare('SELECT * FROM settlement_population WHERE settlement_id = ?').get(settlementId);
  if (!sp || !sp.total) return { poverty: 20, unemployment: 0, corruption: pol.corruption, instability: clamp(100 - kingdom.stability), stability: kingdom.stability, popTotal: 0 };
  const unemploymentRate = perceivedUnemployment(sp.unemployed / sp.total) * 100;
  // pobreza local estimada a partir do desemprego local (nao ha classes economicas por cidade)
  const poverty = clamp(15 + unemploymentRate * 0.6, 0, 90);
  return { poverty, unemployment: unemploymentRate, corruption: pol.corruption, instability: clamp(100 - kingdom.stability), stability: kingdom.stability, popTotal: sp.total };
}
function settlementGuardCoverage(kingdomId, settlementId) {
  const buildings = E().getActiveWithStats(kingdomId).filter(b => b.def.category === 'policia' && (settlementId ? b.row.settlement_id === settlementId : !b.row.settlement_id));
  const population = settlementId
    ? db.prepare('SELECT total FROM settlement_population WHERE settlement_id = ?').get(settlementId)
    : db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
  const totalPop = population ? population.total : 0;
  // guardas/detetives sao um pool do reino inteiro (nao alocados por cidade), contam parcialmente para todas as localidades
  const guards = countPersonnel(kingdomId, 'guarda');
  const per1000 = totalPop ? ((guards * 2 + buildings.length * 10) / totalPop) * 1000 : 0;
  return clamp(per1000 * 2, 0, 100);
}
function computeSettlementCrimeRate(kingdomId, settlementId) {
  const f = settlementRiskFactors(kingdomId, settlementId);
  const coverage = settlementGuardCoverage(kingdomId, settlementId);
  const st = db.prepare('SELECT patrol_boost_until FROM security_state WHERE kingdom_id = ?').get(kingdomId);
  const day = kingdomDay(kingdomId);
  const patrolBoost = st && st.patrol_boost_until > day ? 15 : 0;
  const raw = 10 + f.poverty * 0.35 + f.unemployment * 0.3 + f.corruption * 0.25 + f.instability * 0.2 - coverage * 0.4 - patrolBoost;
  return clamp(raw, 3, 95);
}
function citiesCrimeOverview(kingdomId) {
  const kingdom = db.prepare('SELECT capital_name, territory_id FROM kingdoms WHERE id = ?').get(kingdomId);
  const capTerritory = db.prepare('SELECT row, col FROM territories WHERE id = ?').get(kingdom.territory_id);
  const list = [{ settlementId: null, name: kingdom.capital_name, isCapital: true, crimeRate: Math.round(computeSettlementCrimeRate(kingdomId, null)),
    territory: capTerritory ? { row: capTerritory.row, col: capTerritory.col } : null }];
  for (const s of db.prepare('SELECT s.id, s.name, t.row, t.col FROM settlements s LEFT JOIN territories t ON t.id = s.territory_id WHERE s.kingdom_id = ? AND s.is_capital = 0').all(kingdomId)) {
    list.push({ settlementId: s.id, name: s.name, isCapital: false, crimeRate: Math.round(computeSettlementCrimeRate(kingdomId, s.id)),
      territory: s.row != null ? { row: s.row, col: s.col } : null });
  }
  return list.map(c => ({ ...c, safety: safetyLabel(c.crimeRate) }));
}

function getModifiers(kingdomId) {
  ensureState(kingdomId);
  const crimeRate = computeCrimeRate(kingdomId);
  const orgsStrength = db.prepare("SELECT COALESCE(SUM(strength),0) s FROM criminal_orgs WHERE kingdom_id = ? AND status = 'ativa'").get(kingdomId).s;
  return {
    happiness: -(crimeRate - 20) * 0.03, stability: -(crimeRate - 20) * 0.02 - orgsStrength * 0.01,
    goldPct: -(crimeRate > 50 ? (crimeRate - 50) * 0.08 : 0), tariffDelta: crimeRate > 50 ? Math.round((crimeRate - 50) * 0.1) : 0,
    tourismPenaltyPct: crimeRate > 40 ? Math.round((crimeRate - 40) * 0.3) : 0, crimeRate,
  };
}

function advanceDay(kingdomId, day) {
  const notifications = [];
  ensureState(kingdomId);
  const crimeRate = computeCrimeRate(kingdomId);
  db.prepare('UPDATE security_state SET crime_rate = ? WHERE kingdom_id = ?').run(crimeRate, kingdomId);
  if (rnd() * 100 < crimeRate * 0.35) openCase(kingdomId, day, notifications);
  for (const kase of db.prepare("SELECT * FROM criminal_cases WHERE kingdom_id = ? AND status IN ('aberto','investigacao')").all(kingdomId)) {
    progressCase(kingdomId, kase, day, notifications);
  }
  runPrisons(kingdomId, day, notifications);
  maybeSpawnWanted(kingdomId, day, notifications);
  runRulerThreats(kingdomId, day, notifications);
  tryFleeAbroad(kingdomId, day, notifications);
  return notifications;
}

function getOverview(kingdomId) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM security_state WHERE kingdom_id = ?').get(kingdomId);
  const crimeRate = Math.round(st.crime_rate);
  const safety = safetyLabel(crimeRate);
  const personnel = db.prepare("SELECT * FROM security_personnel WHERE kingdom_id = ? AND status IN ('ativo','ocupado') ORDER BY skill DESC").all(kingdomId).map(p => ({
    id: p.id, characterId: p.character_id, name: p.name, age: p.age, sex: p.sex, role: p.role, roleName: C.PERSONNEL[p.role].name, icon: C.PERSONNEL[p.role].icon,
    skill: p.skill, experience: p.experience, status: p.status, casesClosed: p.cases_closed }));
  const cases = db.prepare("SELECT * FROM criminal_cases WHERE kingdom_id = ? ORDER BY (status IN ('aberto','investigacao')) DESC, id DESC LIMIT 25").all(kingdomId).map(c => {
    const crime = C.CRIME_TYPES.find(x => x.key === c.crime_key);
    const det = c.detective_id ? db.prepare('SELECT name FROM security_personnel WHERE id = ?').get(c.detective_id) : null;
    const evidence = db.prepare('SELECT kind, reliability FROM case_evidence WHERE case_id = ?').all(c.id).map(e => ({ kind: e.kind, name: C.EVIDENCE_TYPES.find(x => x.key === e.kind).name, icon: C.EVIDENCE_TYPES.find(x => x.key === e.kind).icon, reliability: e.reliability }));
    const witnesses = db.prepare('SELECT id, name, credibility FROM case_witnesses WHERE case_id = ?').all(c.id);
    const suspects = db.prepare('SELECT id, name, status, interrogated FROM case_suspects WHERE case_id = ?').all(c.id);
    return { id: c.id, crimeKey: c.crime_key, crimeName: crime.name, icon: crime.icon, severity: crime.severity, status: c.status, progress: Math.round(c.progress),
      detective: det ? det.name : null, dayOpened: c.day_opened, outcome: c.outcome, hasOrg: !!c.org_id, evidence, witnesses, suspects,
      strength: ['aberto', 'investigacao'].includes(c.status) ? caseStrength(c.id) : null };
  });
  const convicts = db.prepare("SELECT * FROM convicts WHERE kingdom_id = ? AND status = 'preso' ORDER BY id DESC").all(kingdomId).map(c => ({
    id: c.id, name: c.name, crimeName: C.CRIME_TYPES.find(x => x.key === c.crime_key).name, sentenceName: C.SENTENCE_TYPES[c.sentence_key].name, daysRemaining: c.days_remaining,
    rehabProgram: c.rehab_program, rehabProgramName: c.rehab_program ? C.REHAB_PROGRAMS[c.rehab_program].name : null, rehabDays: c.rehab_days }));
  const orgs = db.prepare("SELECT * FROM criminal_orgs WHERE kingdom_id = ? ORDER BY (status = 'ativa') DESC, id DESC").all(kingdomId).map(o => ({
    id: o.id, name: o.name, strength: Math.round(o.strength), status: o.status }));
  const wanted = db.prepare("SELECT * FROM wanted_criminals WHERE kingdom_id = ? ORDER BY (status = 'procurado') DESC, reward DESC").all(kingdomId).map(w => {
    const ai = w.fled_to_ai_kingdom_id ? db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(w.fled_to_ai_kingdom_id) : null;
    return { id: w.id, name: w.name, crimeName: C.CRIME_TYPES.find(x => x.key === w.crime_key).name, reward: w.reward, status: w.status, fledTo: ai ? ai.name : null, fledToAiId: w.fled_to_ai_kingdom_id };
  });
  const capacity = prisonCapacity(kingdomId);
  const occupied = convicts.length;
  const recidivistCount = db.prepare("SELECT COUNT(*) c FROM convicts WHERE kingdom_id = ? AND status = 'liberado' AND recidivist = 1").get(kingdomId).c;
  const reformedCount = db.prepare("SELECT COUNT(*) c FROM convicts WHERE kingdom_id = ? AND status = 'liberado' AND recidivist = 0").get(kingdomId).c;
  return {
    crimeRate, safety, factors: riskFactors(kingdomId), guardCoverage: Math.round(guardCoverage(kingdomId)),
    counters: { casesOpened: st.cases_opened, casesSolved: st.cases_solved, casesUnsolved: st.cases_unsolved, operationsRun: st.operations_run,
      orgsDismantled: st.orgs_dismantled, escapes: st.escapes, riots: st.riots, corruptionInvestigations: st.corruption_investigations,
      interrogations: st.interrogations, extraditions: st.extraditions, stolenRecovered: st.stolen_recovered,
      assassinationAttempts: st.assassination_attempts, kidnapAttempts: st.kidnap_attempts, recidivistCount, reformedCount },
    personnel, maxPersonnel: maxPersonnel(kingdomId), personnelTypes: Object.entries(C.PERSONNEL).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    cases, convicts, prison: { capacity, occupied, overcrowded: occupied > capacity },
    orgs, wanted, operations: Object.entries(C.OPERATIONS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, cost: v.cost, desc: v.desc })),
    sentenceTypes: Object.entries(C.SENTENCE_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    rehabPrograms: Object.entries(C.REHAB_PROGRAMS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, days: v.days, cost: v.cost, building: v.building })),
    protectionLevel: st.protection_level, protectionLevels: Object.entries(C.PROTECTION_LEVELS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    stolenGoods: db.prepare("SELECT * FROM stolen_goods WHERE kingdom_id = ? AND status = 'disponivel' ORDER BY id DESC").all(kingdomId).map(g => ({ id: g.id, name: g.name, price: g.price })),
    citiesCrime: citiesCrimeOverview(kingdomId),
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'seguranca' ORDER BY id DESC LIMIT 40").all(kingdomId),
  };
}
function getSnapshotFields(kingdomId) {
  const st = db.prepare('SELECT * FROM security_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st) return { casesSolved: 0, orgsDismantled: 0, personnelCount: 0, crimeRate: 20, wantedCaptured: 0, interrogationsDone: 0, extraditionsGranted: 0, rehabCompletions: 0 };
  return {
    casesSolved: st.cases_solved, orgsDismantled: st.orgs_dismantled, crimeRate: Math.round(st.crime_rate),
    personnelCount: db.prepare("SELECT COUNT(*) c FROM security_personnel WHERE kingdom_id = ? AND status IN ('ativo','ocupado')").get(kingdomId).c,
    wantedCaptured: db.prepare("SELECT COUNT(*) c FROM wanted_criminals WHERE kingdom_id = ? AND status = 'capturado'").get(kingdomId).c,
    interrogationsDone: st.interrogations, extraditionsGranted: st.extraditions,
    rehabCompletions: db.prepare("SELECT COUNT(*) c FROM convicts WHERE kingdom_id = ? AND status = 'liberado' AND recidivist = 0 AND rehab_program IS NOT NULL").get(kingdomId).c,
  };
}

module.exports = {
  ensureState, advanceDay, getModifiers, getOverview, getSnapshotFields,
  hirePersonnel, assignDetective, launchOperation, openCase, // Etapa 129: openCase estava sem export (espionagem industrial nunca abria caso)
  interrogateSuspect, enrollRehab, setProtectionLevel, recoverStolenGood, ignoreStolenGood, requestExtradition, computeCrimeRate,
};
