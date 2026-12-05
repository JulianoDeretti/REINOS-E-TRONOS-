// game/dynastyExtra.js — Etapa 113: GUERRAS DE SUCESSÃO jogáveis, DIVÓRCIO, HERANÇA concreta (ouro, terras, relíquias) e
// FAMÍLIAS DAS CORTES DE IA com membros individuais (cônjuge, filhos, netos que nascem, casam, morrem e herdam o trono).
// Estende dynastyEngine.js (não o substitui). Todo resultado usa sorteio e mostra a chance; nada é automático.
const db = require('../database/db');
const D = require('./dynastyCatalog');

const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const kingdomDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const member = (id) => db.prepare('SELECT * FROM dynasty_members WHERE id = ?').get(id);
const famRow = (id) => db.prepare('SELECT * FROM families WHERE id = ?').get(id);
const nm = (sex, surname) => `${pick(sex === 'F' ? D.FEMALE_NAMES : D.MALE_NAMES)} ${surname || pick(D.SURNAMES)}`;
function hist(kid, day, icon, title) { db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, E().getYear(day), icon, title, 'dinastia'); }
function state(kid) { db.prepare('INSERT OR IGNORE INTO dynasty_extra_state (kingdom_id) VALUES (?)').run(kid); return db.prepare('SELECT * FROM dynasty_extra_state WHERE kingdom_id = ?').get(kid); }
const bump = (kid, col, n = 1) => { state(kid); db.prepare(`UPDATE dynasty_extra_state SET ${col} = ${col} + ? WHERE kingdom_id = ?`).run(n, kid); };
function spend(kid, cost) {
  if (!cost) return;
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  if (gold < cost) throw new Error(`Esta ação custa 💰 ${cost} (você tem ${Math.floor(gold)}): faltam ${Math.ceil(cost - gold)}.`);
  E().applyEffectToKingdom(kid, { gold: -cost });
}
const armyTotal = (kid) => db.prepare('SELECT COALESCE(SUM(quantity),0) s FROM army_units WHERE kingdom_id = ?').get(kid).s;
function loseTroops(kid, n) {
  let left = Math.max(0, Math.floor(n)); let lost = 0;
  for (const r of db.prepare('SELECT id, quantity FROM army_units WHERE kingdom_id = ? AND quantity > 0 ORDER BY quantity DESC').all(kid)) {
    if (left <= 0) break; const t = Math.min(r.quantity, left); db.prepare('UPDATE army_units SET quantity = quantity - ? WHERE id = ?').run(t, r.id); left -= t; lost += t;
  }
  return lost;
}
const lawOf = (kid) => D.lawFor(db.prepare('SELECT government FROM kingdoms WHERE id = ?').get(kid).government);
const rulerOf = (kid) => db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo' ORDER BY id DESC LIMIT 1").get(kid);
const envOf = (n) => process.env[n];

// ------------------------------------------------------------------
// 1. GUERRAS DE SUCESSÃO
// ------------------------------------------------------------------
const WAR_KINDS = {
  irmaos: { icon: '⚔️', name: 'Dois irmãos disputando', force: 22 },
  tio_sobrinho: { icon: '🗡️', name: 'Tio contra sobrinho', force: 26 },
  pretendente: { icon: '👑', name: 'Pretendente ignorado', force: 20 },
  casa_rival: { icon: '🏰', name: 'Casas nobres rivais', force: 30 },
  general: { icon: '🪖', name: 'General tomando o poder', force: 38 },
  vizinho: { icon: '🌍', name: 'Reino vizinho apoia o candidato', force: 34 },
};
const ROUNDS_MAX = 12; const WIN_MARGIN = 3; const ROUND_EVERY = 10;
const activeWar = (kid) => db.prepare("SELECT * FROM succession_wars WHERE kingdom_id = ? AND status = 'ativa' ORDER BY id DESC LIMIT 1").get(kid);
function power(kid, w) {
  const stab = db.prepare('SELECT stability FROM kingdoms WHERE id = ?').get(kid).stability;
  const troops = Math.min(w.committed, armyTotal(kid)) * 0.35; // 100 soldados = 35 pontos
  return { player: w.support + Math.min(40, troops) + (stab >= 60 ? 5 : stab < 30 ? -6 : 0), rival: w.rival_support + w.rival_force };
}
const roundChance = (kid, w) => { const p = power(kid, w); return { chance: Math.round(clamp(50 + (p.player - p.rival) * 0.6, 10, 90)), ...p }; };

function startWar(kid, o, notifications) {
  if (activeWar(kid)) return null;
  const day = o.day; const K = WAR_KINDS[o.kind] || WAR_KINDS.pretendente;
  const claimant = o.claimantId ? member(o.claimantId) : null;
  const rivalName = o.rivalName || (claimant ? claimant.name : nm('M'));
  const fam = claimant && claimant.family_id ? famRow(claimant.family_id) : null;
  const famBoost = fam ? Math.round((fam.prestige - 20) / 6 + (fam.loyalty - 55) / 8) : 0;
  const trustLow = o.rivalAiId ? 8 : 0;
  const force = clamp(K.force + famBoost + trustLow + ri(-4, 4), 8, 60);
  const loy = db.prepare('SELECT stability, happiness FROM kingdoms WHERE id = ?').get(kid);
  const support = clamp(38 + loy.stability * 0.25 + (loy.happiness - 50) * 0.1 + ri(-3, 3), 20, 75);
  const r = db.prepare(`INSERT INTO succession_wars (kingdom_id, claimant_id, rival_name, kind, rival_ai_id, start_day, support, rival_support, rival_force, cause)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(kid, claimant ? claimant.id : null, rivalName, o.kind, o.rivalAiId || null, day, support, clamp(34 + ri(0, 14) + famBoost, 20, 65), force, o.cause || '');
  if (claimant) db.prepare('UPDATE dynasty_members SET pretender = 1 WHERE id = ?').run(claimant.id);
  const t = `GUERRA DE SUCESSÃO (${K.name}): ${rivalName} disputa o trono pelas armas${o.cause ? ' — ' + o.cause : ''}. Reúna apoio, convoque tropas ou negocie antes que o reino se divida.`;
  hist(kid, day, K.icon, t); if (notifications) notif(notifications, K.icon, 'alert', t);
  return db.prepare('SELECT * FROM succession_wars WHERE id = ?').get(r.lastInsertRowid);
}

// chamado quando um pretendente ignorado perde o prazo
function onPretenderExpired(kid, m, day, notifications) {
  if (envOf('KOT_DYN_GUERRA') === 'nunca' || lawOf(kid) === 'eleicao') return;
  const p = envOf('KOT_DYN_GUERRA') === 'sempre' ? 1 : (m.foreign_ai_id ? 0.55 : 0.4);
  if (rnd() >= p) return;
  startWar(kid, { day, kind: m.foreign_ai_id ? 'vizinho' : 'pretendente', claimantId: m.id, rivalAiId: m.foreign_ai_id, cause: 'ninguém respondeu à reivindicação a tempo' }, notifications);
}
// chamado logo depois de uma sucessão por morte
function onSuccession(kid, day, reason, notifications) {
  if (reason !== 'morte' || envOf('KOT_DYN_GUERRA') === 'nunca' || lawOf(kid) === 'eleicao' || activeWar(kid)) return;
  const ruler = rulerOf(kid); if (!ruler) return;
  const reg = ruler.age < 16;
  const rivals = db.prepare("SELECT * FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo' AND age >= 18 AND id != ? AND designated = 0 AND role NOT IN ('governante','consorte') AND legit != 0 ORDER BY age DESC").all(kid, ruler.id);
  const gov = db.prepare('SELECT government FROM kingdoms WHERE id = ?').get(kid).government;
  const militar = ['ditadura', 'totalitarismo'].includes(gov);
  const p = envOf('KOT_DYN_GUERRA') === 'sempre' ? 1 : (reg ? 0.3 : ruler.age < 25 ? 0.18 : 0.08);
  if (!rivals.length && !(militar && rnd() < p)) return;
  if (rnd() >= p) return;
  if (militar && rnd() < 0.5) return void startWar(kid, { day, kind: 'general', rivalName: 'General ' + nm('M').split(' ').slice(1).join(' '), cause: 'os militares não aceitam o sucessor' }, notifications);
  const c = rivals[0]; if (!c) return;
  const kind = c.father_id && c.father_id === ruler.father_id ? 'irmaos' : (c.age >= ruler.age + 15 ? 'tio_sobrinho' : 'casa_rival');
  startWar(kid, { day, kind, claimantId: c.id, cause: reg ? 'o novo governante é menor de idade' : 'o herdeiro não tinha o apoio de todos' }, notifications);
}

function roundTick(kid, w, day, notifications) {
  const army = armyTotal(kid); if (w.committed > army) w.committed = army;
  const c = roundChance(kid, w); const roll = ri(1, 100); const win = roll <= c.chance;
  const upkeep = 20 + Math.round(w.committed / 10);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  let sup = w.support;
  if (gold >= upkeep) E().applyEffectToKingdom(kid, { gold: -upkeep }); else sup -= 4;
  const casualties = w.committed ? Math.max(1, Math.round(w.committed * (win ? 0.04 : 0.09) * (0.7 + rnd() * 0.6))) : 0;
  const lost = loseTroops(kid, casualties);
  E().applyEffectToKingdom(kid, { stability: -0.7, happiness: -0.3 });
  const rs = clamp(w.rival_support + (win ? -3 : 4) + ri(-1, 1), 5, 90); const rf = clamp(w.rival_force + ri(-2, 3), 5, 70);
  sup = clamp(sup + (win ? 2 : -2), 5, 100);
  db.prepare('UPDATE succession_wars SET rounds = rounds + 1, won = won + ?, lost = lost + ?, support = ?, rival_support = ?, rival_force = ?, committed = ? WHERE id = ?')
    .run(win ? 1 : 0, win ? 0 : 1, sup, rs, rf, Math.max(0, w.committed - lost), w.id);
  const t = `Guerra de sucessão contra ${w.rival_name} — rodada ${w.rounds + 1}: ${win ? 'VITÓRIA' : 'DERROTA'} (sorteio ${roll} ${win ? '≤' : '>'} ${c.chance}%)${lost ? `; ${lost} soldado(s) perdido(s)` : ''}. Placar ${w.won + (win ? 1 : 0)}×${w.lost + (win ? 0 : 1)}.`;
  hist(kid, day, win ? '🏆' : '💥', t); notif(notifications, win ? '🏆' : '💥', 'warning', t);
}
function endWar(kid, w, status, day, notifications, why) {
  const claimant = w.claimant_id ? member(w.claimant_id) : null; let out; const K = WAR_KINDS[w.kind] || WAR_KINDS.pretendente;
  if (status === 'vitoria') {
    if (claimant) db.prepare("UPDATE dynasty_members SET status = 'banido', pretender = 0, designated = 0, death_cause = 'Derrotado na guerra de sucessão' WHERE id = ?").run(claimant.id);
    E().applyEffectToKingdom(kid, { stability: 4, happiness: 0.5 }); bump(kid, 'wars_won');
    if (w.rival_ai_id) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 12) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, w.rival_ai_id);
    out = `VITÓRIA na guerra de sucessão: ${w.rival_name} foi derrotado${claimant ? ' e banido' : ''}. O trono está seguro (estabilidade +4).`;
  } else if (status === 'acordo') {
    if (claimant) db.prepare("UPDATE dynasty_members SET pretender = 0, legit = 2, title = COALESCE(title, 'conde') WHERE id = ?").run(claimant.id);
    E().applyEffectToKingdom(kid, { stability: 1 }); bump(kid, 'wars_settled');
    out = `ACORDO: ${w.rival_name} aceitou ${claimant ? 'um título de conde e ' : ''}a paz em troca de concessões${why ? ' (' + why + ')' : ''}.`;
  } else {
    const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; const perda = Math.floor(gold * 0.2);
    E().applyEffectToKingdom(kid, { stability: -8, happiness: -1, gold: -perda }); loseTroops(kid, Math.floor(armyTotal(kid) * 0.1));
    if (claimant) {
      db.prepare("UPDATE dynasty_members SET designated = 0 WHERE kingdom_id = ?").run(kid);
      db.prepare("UPDATE dynasty_members SET designated = 1, pretender = 0, legit = 2, role = 'herdeiro' WHERE id = ?").run(claimant.id);
    }
    db.prepare('UPDATE families SET loyalty = MAX(0, loyalty - 8) WHERE kingdom_id = ? AND is_royal = 0').run(kid); bump(kid, 'wars_lost');
    out = `DERROTA na guerra de sucessão: ${w.rival_name} impôs as condições${claimant ? ' e foi reconhecido como HERDEIRO do trono' : ''}. Estabilidade −8, 💰 −${perda}, 10% do exército perdido.`;
  }
  db.prepare('UPDATE succession_wars SET status = ?, end_day = ?, outcome = ?, committed = 0 WHERE id = ?').run(status, day, out, w.id);
  db.prepare('UPDATE dynasty_state SET disputes_resolved = disputes_resolved + 1 WHERE kingdom_id = ?').run(kid);
  hist(kid, day, K.icon, out); notif(notifications, status === 'vitoria' ? '🏆' : status === 'acordo' ? '🤝' : '💀', 'alert', out);
}
function warAdvance(kid, day, notifications) {
  const w = activeWar(kid); if (!w || day % ROUND_EVERY !== 0 || day === w.start_day) return;
  roundTick(kid, w, day, notifications);
  const f = db.prepare('SELECT * FROM succession_wars WHERE id = ?').get(w.id);
  if (f.won - f.lost >= WIN_MARGIN) endWar(kid, f, 'vitoria', day, notifications);
  else if (f.lost - f.won >= WIN_MARGIN) endWar(kid, f, 'derrota', day, notifications);
  else if (f.rounds >= ROUNDS_MAX) { E().applyEffectToKingdom(kid, { stability: -2 }); endWar(kid, f, 'acordo', day, notifications, 'impasse depois de ' + ROUNDS_MAX + ' rodadas'); }
}
function warAct(kid, warId, kind, qty) {
  const w = db.prepare("SELECT * FROM succession_wars WHERE id = ? AND kingdom_id = ? AND status = 'ativa'").get(warId, kid);
  if (!w) throw new Error('Esta guerra de sucessão já terminou ou não existe.');
  const n = clamp(Math.round(Number(qty) || 1), 1, 20); const day = kingdomDay(kid);
  if (kind === 'apoio') {
    const cost = 150 * n; spend(kid, cost); let ganho = 0; const rolls = [];
    for (let i = 0; i < n; i++) { const roll = ri(1, 100); rolls.push(roll); ganho += roll <= 75 ? 7 : 2; }
    db.prepare('UPDATE succession_wars SET support = ? WHERE id = ?').run(clamp(w.support + ganho, 0, 100), w.id);
    return { message: `🤝 ${n} campanha(s) de apoio (💰 ${cost}): +${ganho} de apoio (sorteios ${rolls.join(', ')}; ≤ 75 funciona).` };
  }
  if (kind === 'tropas') {
    const free = armyTotal(kid) - w.committed; const want = 10 * n;
    if (free < want) throw new Error(`Faltam ${want - free} soldado(s): você tem ${free} livre(s) e quer convocar ${want}. O máximo agora é ${Math.floor(free / 10)} lote(s) de 10.`);
    if (w.committed + want > 300) throw new Error('No máximo 300 soldados podem lutar na guerra de sucessão.');
    db.prepare('UPDATE succession_wars SET committed = committed + ? WHERE id = ?').run(want, w.id);
    return { message: `🪖 ${want} soldados convocados (${w.committed + want} no total). Cada 100 valem +35 de força; lutar custa soldados e ouro a cada rodada.` };
  }
  if (kind === 'recolher') { db.prepare('UPDATE succession_wars SET committed = 0 WHERE id = ?').run(w.id); return { message: '🪖 As tropas voltaram aos quartéis.' }; }
  if (kind === 'negociar') {
    spend(kid, 300); const p = power(kid, w); const chance = Math.round(clamp(70 - (p.rival - p.player) * 0.5, 15, 85)); const roll = ri(1, 100); const notes = [];
    if (roll <= chance) { endWar(kid, w, 'acordo', day, notes, `sorteio ${roll} ≤ ${chance}%`); return { message: '🤝 ' + notes[0].message }; }
    db.prepare('UPDATE succession_wars SET rival_support = MIN(90, rival_support + 5) WHERE id = ?').run(w.id); E().applyEffectToKingdom(kid, { stability: -1 });
    return { message: `❌ A negociação falhou (sorteio ${roll} > ${chance}%): o rival ganhou apoio e a estabilidade caiu 1.` };
  }
  throw new Error('Ação inválida.');
}
function warView(kid) {
  const w = activeWar(kid); const K = (x) => WAR_KINDS[x.kind] || WAR_KINDS.pretendente;
  const shape = (x) => ({ id: x.id, kind: x.kind, kindName: K(x).name, icon: K(x).icon, rival: x.rival_name, startDay: x.start_day, endDay: x.end_day, status: x.status, rounds: x.rounds, won: x.won, lost: x.lost, support: Math.round(x.support), rivalSupport: Math.round(x.rival_support), rivalForce: Math.round(x.rival_force), committed: x.committed, cause: x.cause, outcome: x.outcome });
  const cur = w ? { ...shape(w), chance: roundChance(kid, w).chance, armyFree: armyTotal(kid) - w.committed, nextRoundIn: ROUND_EVERY - (kingdomDay(kid) % ROUND_EVERY), marginToWin: WIN_MARGIN, roundsMax: ROUNDS_MAX } : null;
  return { active: cur, history: db.prepare("SELECT * FROM succession_wars WHERE kingdom_id = ? AND status != 'ativa' ORDER BY id DESC LIMIT 8").all(kid).map(shape), kinds: Object.entries(WAR_KINDS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })) };
}

// ------------------------------------------------------------------
// 2. DIVÓRCIO
// ------------------------------------------------------------------
function divorce(kid, memberId) {
  const m = member(memberId); if (!m || m.kingdom_id !== kid) throw new Error('Pessoa não encontrada.');
  const sp = m.spouse_id ? member(m.spouse_id) : null;
  if (!sp || sp.status !== 'vivo') throw new Error(`${m.name} não tem cônjuge vivo para o divórcio.`);
  const day = kingdomDay(kid); const ruler = m.role === 'governante' || sp.role === 'governante';
  const cost = ruler ? 400 : 150; spend(kid, cost);
  db.prepare('UPDATE dynasty_members SET spouse_id = NULL WHERE id IN (?, ?)').run(m.id, sp.id);
  const foreign = [m, sp].find((x) => x.foreign_ai_id);
  const fx = { happiness: ruler ? -0.4 : 0, stability: ruler ? -2 : 0 }; if (ruler) E().applyEffectToKingdom(kid, fx);
  for (const x of [m, sp]) if (x.family_id) { const f = famRow(x.family_id); if (f && !f.is_royal) db.prepare('UPDATE families SET prestige = MAX(0, prestige - 4), loyalty = MAX(0, loyalty - 6) WHERE id = ?').run(f.id); }
  let extra = '';
  if (foreign) {
    const ai = db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(foreign.foreign_ai_id);
    db.prepare("UPDATE dynasty_members SET status = 'banido', death_cause = ? WHERE id = ?").run(`Voltou à corte de ${ai ? ai.name : 'seu reino'} após o divórcio`, foreign.id);
    db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 15), respect = MAX(0, respect - 8) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, foreign.foreign_ai_id);
    extra = ` ${ai ? ai.name : 'O reino estrangeiro'} considerou uma ofensa: confiança −15.`;
  }
  bump(kid, 'divorces');
  const t = `Divórcio: ${m.name} e ${sp.name} se separaram (💰 ${cost}).${ruler ? ' O escândalo na corte abalou o reino (estabilidade −2).' : ''}${extra} Os filhos continuam legítimos.`;
  hist(kid, day, '💔', t);
  return { message: '💔 ' + t };
}
function marriedView(kid) {
  return db.prepare("SELECT m.id, m.name, m.age, m.sex, m.role, s.id sid, s.name sname FROM dynasty_members m JOIN dynasty_members s ON s.id = m.spouse_id WHERE m.kingdom_id = ? AND m.status = 'vivo' AND s.status = 'vivo' AND m.id < s.id").all(kid)
    .map((x) => ({ id: x.id, name: x.name, spouseName: x.sname, ruler: x.role === 'governante' || x.role === 'consorte', cost: x.role === 'governante' || x.role === 'consorte' ? 400 : 150 }));
}

// ------------------------------------------------------------------
// 3. HERANÇA CONCRETA (ouro, terras, relíquias)
// ------------------------------------------------------------------
const RELICS = ['Espada do Fundador', 'Coroa de Ferro Antiga', 'Anel do Selo da Casa', 'Livro de Genealogias', 'Cálice de Prata', 'Estandarte Rasgado da Primeira Guerra', 'Cetro de Carvalho', 'Medalhão da Rainha Viúva'];
function ensureEstate(m) {
  let e = db.prepare('SELECT * FROM member_estate WHERE member_id = ?').get(m.id); if (e) return e;
  const fam = m.family_id ? famRow(m.family_id) : null; const head = fam && fam.head_id === m.id;
  const share = m.age < 16 ? 0.03 : head ? 0.5 : 0.15; const wealth = fam ? fam.wealth : 60;
  const lands = fam ? Math.max(0, Math.round(fam.title_level * (head ? 2 : 1))) : 0;
  const relic = (fam && (fam.title_level >= 1 || fam.is_royal) && rnd() < (head ? 0.3 : 0.1)) ? pick(RELICS) : null;
  db.prepare('INSERT INTO member_estate (member_id, kingdom_id, gold, lands, relic) VALUES (?,?,?,?,?)').run(m.id, m.kingdom_id, Math.round(wealth * share), lands, relic);
  return db.prepare('SELECT * FROM member_estate WHERE member_id = ?').get(m.id);
}
function give(heir, e) {
  const cur = ensureEstate(heir);
  db.prepare('UPDATE member_estate SET gold = gold + ?, lands = lands + ?, relic = COALESCE(relic, ?) WHERE member_id = ?').run(e.gold, e.lands, e.relic || null, heir.id);
  if (heir.family_id) db.prepare('UPDATE families SET wealth = wealth + ?, prestige = prestige + ? WHERE id = ?').run(Math.round(e.gold / 4) + e.lands * 15, (e.relic ? 2 : 0) + e.lands, heir.family_id);
  return cur;
}
// chamado quando alguém morre. Retorna se abriu uma disputa.
function onDeath(kid, m, day, notifications) {
  if (envOf('KOT_DYN_HERANCA') === 'nunca') return;
  if (m.role === 'governante' || m.age < 16) return;
  const e = ensureEstate(m); if (e.gold < 20 && e.lands === 0 && !e.relic) return;
  const kids = db.prepare("SELECT * FROM dynasty_members WHERE (father_id = ? OR mother_id = ?) AND status = 'vivo' AND legit != 0 ORDER BY age DESC").all(m.id, m.id);
  const spouse = m.spouse_id ? member(m.spouse_id) : null; const will = db.prepare('SELECT heir_id FROM wills WHERE member_id = ?').get(m.id);
  const willHeir = will && will.heir_id ? member(will.heir_id) : null;
  const heir = (willHeir && willHeir.status === 'vivo') ? willHeir : (kids[0] || (spouse && spouse.status === 'vivo' ? spouse : null));
  const rival = kids.find((k) => heir && k.id !== heir.id) || null;
  const asset = { gold: e.gold, lands: e.lands, relic: e.relic };
  db.prepare('DELETE FROM member_estate WHERE member_id = ?').run(m.id);
  const desc = `${asset.gold} de ouro${asset.lands ? `, ${asset.lands} terra(s)` : ''}${asset.relic ? `, a relíquia “${asset.relic}”` : ''}`;
  if (!heir) {
    E().applyEffectToKingdom(kid, { gold: asset.gold }); bump(kid, 'confiscated_gold', asset.gold);
    const t = `${m.name} morreu sem herdeiros: a Coroa recolheu ${desc} (💰 +${asset.gold}).`; hist(kid, day, '🏺', t); notif(notifications, '🏺', 'info', t); return;
  }
  const contestP = envOf('KOT_DYN_HERANCA') === 'direta' ? 0 : envOf('KOT_DYN_HERANCA') === 'disputa' ? 1 : (willHeir && kids[0] && willHeir.id !== kids[0].id ? 0.4 : rival ? 0.15 : 0.04);
  if (rnd() < contestP && rival) {
    db.prepare('INSERT INTO estate_disputes (kingdom_id, deceased, heir_id, rival_id, gold, lands, relic, day, deadline_day) VALUES (?,?,?,?,?,?,?,?,?)').run(kid, m.name, heir.id, rival.id, asset.gold, asset.lands, asset.relic, day, day + 30);
    bump(kid, 'disputes'); const t = `HERANÇA CONTESTADA: ${m.name} deixou ${desc}; ${heir.name} e ${rival.name} disputam. Decida em 30 dias.`; hist(kid, day, '⚖️', t); notif(notifications, '⚖️', 'alert', t); return;
  }
  give(heir, asset); bump(kid, 'inheritances');
  const t = `${heir.name} herdou de ${m.name}: ${desc}.`; hist(kid, day, '🏺', t); notif(notifications, '🏺', 'info', t);
}
function resolveEstate(kid, id, choice) {
  const d = db.prepare("SELECT * FROM estate_disputes WHERE id = ? AND kingdom_id = ? AND status = 'pendente'").get(id, kid);
  if (!d) throw new Error('Disputa de herança não encontrada ou já decidida.');
  const day = kingdomDay(kid); const heir = member(d.heir_id); const rival = member(d.rival_id); let out;
  const asset = { gold: d.gold, lands: d.lands, relic: d.relic };
  const half = { gold: Math.floor(d.gold / 2), lands: Math.floor(d.lands / 2), relic: null };
  const rest = { gold: d.gold - half.gold, lands: d.lands - half.lands, relic: d.relic };
  const loy = (m, v) => m && m.family_id && db.prepare('UPDATE families SET loyalty = MAX(0, MIN(100, loyalty + ?)) WHERE id = ?').run(v, m.family_id);
  if (choice === 'confirmar') { give(heir, asset); loy(rival, -6); out = `A vontade do testador foi cumprida: ${heir.name} ficou com tudo. ${rival ? rival.name + ' guarda ressentimento (lealdade −6).' : ''}`; }
  else if (choice === 'dividir') { give(heir, rest); if (rival) give(rival, half); out = `A herança foi dividida: ${heir.name} ficou com a maior parte e ${rival ? rival.name : 'o outro'} com 💰 ${half.gold} e ${half.lands} terra(s).`; }
  else if (choice === 'confiscar') { E().applyEffectToKingdom(kid, { gold: d.gold, stability: -1 }); loy(heir, -12); loy(rival, -12); bump(kid, 'confiscated_gold', d.gold); out = `A Coroa CONFISCOU a herança: 💰 +${d.gold}${d.relic ? ' e a relíquia “' + d.relic + '”' : ''}. As duas casas se revoltaram (lealdade −12, estabilidade −1).`; }
  else if (choice === 'tribunal') {
    spend(kid, 80); const roll = ri(1, 100); const byBlood = roll <= 60;
    if (byBlood && rival) { give(rival, asset); out = `O tribunal julgou pelo sangue (sorteio ${roll} ≤ 60%): ${rival.name} ficou com tudo.`; } else { give(heir, asset); out = `O tribunal confirmou o testamento (sorteio ${roll} > 60%): ${heir.name} ficou com tudo.`; }
    loy(byBlood ? heir : rival, -4);
  } else throw new Error('Escolha inválida.');
  db.prepare("UPDATE estate_disputes SET status = 'resolvida', outcome = ? WHERE id = ?").run(out, d.id); bump(kid, 'inheritances');
  hist(kid, day, '⚖️', out); return { message: '⚖️ ' + out };
}
function expireEstates(kid, day, notifications) {
  for (const d of db.prepare("SELECT * FROM estate_disputes WHERE kingdom_id = ? AND status = 'pendente' AND deadline_day <= ?").all(kid, day)) {
    const heir = member(d.heir_id); const rival = member(d.rival_id);
    const half = { gold: Math.floor(d.gold / 2), lands: Math.floor(d.lands / 2), relic: null };
    if (heir) give(heir, { gold: d.gold - half.gold, lands: d.lands - half.lands, relic: d.relic }); if (rival) give(rival, half);
    for (const x of [heir, rival]) if (x && x.family_id) db.prepare('UPDATE families SET prestige = MAX(0, prestige - 5), loyalty = MAX(0, loyalty - 8) WHERE id = ?').run(x.family_id);
    const out = 'Sem decisão, as famílias brigaram e dividiram a herança por conta própria; ambas perderam prestígio.';
    db.prepare("UPDATE estate_disputes SET status = 'expirada', outcome = ? WHERE id = ?").run(out, d.id); notif(notifications, '⌛', 'warning', `${d.deceased}: ${out}`);
  }
}
function estateView(kid) {
  const rows = db.prepare("SELECT m.* FROM dynasty_members m WHERE m.kingdom_id = ? AND m.status = 'vivo' AND m.age >= 16 ORDER BY m.age DESC LIMIT 40").all(kid);
  const estates = rows.map((m) => { const e = ensureEstate(m); return { id: m.id, name: m.name, role: m.role, age: m.age, gold: e.gold, lands: e.lands, relic: e.relic }; }).filter((e) => e.gold || e.lands || e.relic);
  const disputes = db.prepare("SELECT * FROM estate_disputes WHERE kingdom_id = ? AND status = 'pendente' ORDER BY id").all(kid).map((d) => ({ id: d.id, deceased: d.deceased, heir: (member(d.heir_id) || {}).name, rival: (member(d.rival_id) || {}).name, gold: d.gold, lands: d.lands, relic: d.relic, daysLeft: Math.max(0, d.deadline_day - kingdomDay(kid)) }));
  const past = db.prepare("SELECT deceased, outcome, day FROM estate_disputes WHERE kingdom_id = ? AND status != 'pendente' ORDER BY id DESC LIMIT 5").all(kid);
  return { estates, disputes, past };
}

// ------------------------------------------------------------------
// 4. FAMÍLIAS DAS CORTES DE IA
// ------------------------------------------------------------------
const kv = (k) => { const r = db.prepare('SELECT v FROM dynasty_kv WHERE k = ?').get(k); return r ? r.v : null; };
const setKv = (k, v) => db.prepare('INSERT INTO dynasty_kv (k, v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, String(v));
const rulerAge = (r, day) => r.base_age + Math.floor((day - r.since_day) / 365);
const ageOf = (m, day) => Math.max(0, Math.floor((day - m.birth_day) / 365));
function ensureAiFamily(aiId, day) {
  if (db.prepare('SELECT 1 FROM ai_family WHERE ai_id = ? LIMIT 1').get(aiId)) return;
  const r = db.prepare('SELECT * FROM ai_rulers WHERE ai_kingdom_id = ?').get(aiId); if (!r) return;
  const age = rulerAge(r, day); const ins = db.prepare('INSERT INTO ai_family (ai_id, name, sex, role, birth_day, parent_id, married) VALUES (?,?,?,?,?,?,?)');
  const rulerSex = /^(Ana|Beatriz|Clara|Elena|Helena|Isabel|Julia|Lúcia|Maria|Sofia)/.test(r.name) || D.FEMALE_NAMES.includes(r.name.split(' ')[0]) ? 'F' : 'M';
  const sSex = rulerSex === 'F' ? 'M' : 'F'; const surname = r.dynasty;
  ins.run(aiId, nm(sSex, surname === r.dynasty && sSex === 'F' ? pick(D.SURNAMES) : surname), sSex, 'consorte', day - clamp(age + ri(-6, 3), 18, 80) * 365, null, null);
  const n = clamp(Math.floor((age - 20) / 9) + ri(0, 2), 0, 5);
  for (let i = 0; i < n; i++) { const sex = rnd() < 0.5 ? 'M' : 'F'; ins.run(aiId, nm(sex, r.dynasty), sex, sex === 'M' ? 'filho' : 'filha', day - ri(0, Math.max(0, age - 19)) * 365 - ri(0, 300), null, null); }
}
function resetAiFamily(aiId) { db.prepare('DELETE FROM ai_family WHERE ai_id = ?').run(aiId); }
function aiFamilyTick(day) {
  if (Number(kv('ai_family_day') || -1) >= day) return; setKv('ai_family_day', day);
  const ins = db.prepare('INSERT INTO ai_family (ai_id, name, sex, role, birth_day, parent_id) VALUES (?,?,?,?,?,?)');
  for (const ai of db.prepare('SELECT id FROM ai_kingdoms').all()) {
    ensureAiFamily(ai.id, day); const r = db.prepare('SELECT * FROM ai_rulers WHERE ai_kingdom_id = ?').get(ai.id); if (!r) continue;
    const live = db.prepare("SELECT * FROM ai_family WHERE ai_id = ? AND status = 'vivo'").all(ai.id);
    for (const m of live) {
      const a = ageOf(m, day); const q = (a < 3 ? 0.04 : a < 50 ? 0.006 : a < 65 ? 0.03 : 0.1) * 5 / 365;
      if (rnd() < q) { db.prepare("UPDATE ai_family SET status = 'falecido', death_day = ? WHERE id = ?").run(day, m.id); continue; }
      if (a >= 18 && a <= 32 && !m.married && (m.role === 'filho' || m.role === 'filha') && rnd() < 0.15 * 5 / 365) db.prepare('UPDATE ai_family SET married = ? WHERE id = ?').run(nm(m.sex === 'M' ? 'F' : 'M'), m.id);
      const fertile = (m.role === 'consorte' && m.sex === 'F' && a >= 18 && a <= 42) || (m.married && a >= 18 && a <= 42);
      const nKids = db.prepare('SELECT COUNT(*) c FROM ai_family WHERE parent_id = ?').get(m.id).c + (m.role === 'consorte' ? live.filter((x) => x.role === 'filho' || x.role === 'filha').length : 0);
      if (fertile && live.length < 14 && nKids < 6 && rnd() < 0.2 * 5 / 365) { const sex = rnd() < 0.5 ? 'M' : 'F'; const child = m.role === 'consorte'; ins.run(ai.id, nm(sex, r.dynasty), sex, child ? (sex === 'M' ? 'filho' : 'filha') : (sex === 'M' ? 'neto' : 'neta'), day - ri(0, 4), child ? null : m.id); }
    }
  }
}
// quem herda o trono de uma IA: o mais velho entre filhos (depois netos). Marca o sucessor como governante.
function aiSuccessor(aiId, day) {
  ensureAiFamily(aiId, day);
  const pool = ['filho', 'filha', 'neto', 'neta'].flatMap((role) => db.prepare("SELECT * FROM ai_family WHERE ai_id = ? AND status = 'vivo' AND role = ?").all(aiId, role));
  if (!pool.length) return null; const m = pool.sort((a, b) => a.birth_day - b.birth_day)[0];
  db.prepare("UPDATE ai_family SET role = 'governante' WHERE id = ?").run(m.id);
  db.prepare("UPDATE ai_family SET role = 'governante_anterior', status = 'falecido', death_day = ? WHERE ai_id = ? AND role = 'governante' AND id != ?").run(day, aiId, m.id);
  return { name: m.name, age: ageOf(m, day) };
}
function aiFamilyView(kid) {
  const day = kingdomDay(kid); aiFamilyTick(day);
  const out = [];
  for (const ai of db.prepare('SELECT id, name FROM ai_kingdoms ORDER BY id').all()) {
    ensureAiFamily(ai.id, day); const r = db.prepare('SELECT * FROM ai_rulers WHERE ai_kingdom_id = ?').get(ai.id);
    const rel = db.prepare('SELECT embassy_level, trust FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, ai.id);
    const known = !!(rel && rel.embassy_level > 0);
    const rows = known ? db.prepare("SELECT * FROM ai_family WHERE ai_id = ? ORDER BY (status = 'vivo') DESC, birth_day").all(ai.id) : [];
    out.push({ aiId: ai.id, kingdom: ai.name, known, dynasty: r ? r.dynasty : null, ruler: r ? { name: r.name, age: rulerAge(r, day), generation: r.generation } : null,
      members: rows.map((m) => ({ id: m.id, name: m.name, sex: m.sex, role: m.role, age: m.status === 'vivo' ? ageOf(m, day) : Math.floor((m.death_day - m.birth_day) / 365), status: m.status, married: m.married || null })),
      livingCount: known ? rows.filter((m) => m.status === 'vivo').length : null });
  }
  return { courts: out };
}

function advanceDay(kid, day, notifications) {
  warAdvance(kid, day, notifications); expireEstates(kid, day, notifications); aiFamilyTick(day);
}
function getOverview(kid) {
  const s = state(kid);
  return { war: warView(kid), married: marriedView(kid), inheritance: estateView(kid), stats: { warsWon: s.wars_won, warsLost: s.wars_lost, warsSettled: s.wars_settled, divorces: s.divorces, inheritances: s.inheritances, disputes: s.disputes, confiscatedGold: s.confiscated_gold } };
}

module.exports = { startWar, onPretenderExpired, onSuccession, warAdvance, warAct, warView, divorce, marriedView, onDeath, resolveEstate, estateView, aiFamilyTick, aiSuccessor, resetAiFamily, aiFamilyView, advanceDay, getOverview, WAR_KINDS, ensureAiFamily };
