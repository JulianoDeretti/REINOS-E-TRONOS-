require('../database/dev');
// game/underworld.js — Etapa 122: SUBMUNDO. Facções criminosas (jogo, contrabando, extorsão) que crescem no reino, tomam conta dos cassinos
// e vivem do mercado negro; o jogador investiga, infiltra, fiscaliza, intervém, negocia ou combate (operação da Segurança).
const db = require('../database/db'); const Cat = require('./underworldCatalog');
const E = () => require('./gameEngine');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const kday = (kid) => (db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid) || { d: 1 }).d;
function rngFor(kid, day, salt) { let h = 2166136261; for (const c of `${kid}|${day}|${salt}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const stageOf = (s) => { let k = 0; for (let i = 0; i < Cat.STAGES.length; i++) if (s >= Cat.STAGES[i].min) k = i; return k; };
const log = (kid, day, icon, text, orgId) => db.prepare('INSERT INTO underworld_log (kingdom_id, day, icon, text, org_id) VALUES (?, ?, ?, ?, ?)').run(kid, day, icon, text, orgId || null);
const note = (kid, day, icon, cat, text, orgId) => { log(kid, day, icon, text, orgId); try { E().addNotification(kid, day, icon, cat, text); } catch (_e) { __kotDev(_e); /* sem aviso */ } };

function casinoLevel(kid) { const r = db.prepare("SELECT MAX(level) l FROM buildings WHERE kingdom_id = ? AND building_key = 'cassino' AND status = 'active' AND level >= 1").get(kid); return (r && r.l) || 0; }
function patronGross(kid, lvl) { if (!lvl) return 0; const h = (db.prepare('SELECT happiness h FROM kingdoms WHERE id = ?').get(kid) || { h: 50 }).h; return Math.round((8 + 8 * lvl) * (0.7 + clamp(h, 0, 100) * 0.006)); }
const factionOrgs = (kid, all) => db.prepare(`SELECT * FROM criminal_orgs WHERE kingdom_id = ? AND faction_key IS NOT NULL ${all ? '' : "AND status = 'ativa'"} ORDER BY id`).all(kid);
const gamblingOrg = (kid) => db.prepare("SELECT * FROM criminal_orgs WHERE kingdom_id = ? AND specialty = 'jogo' AND status = 'ativa' ORDER BY id LIMIT 1").get(kid);

function ensure(kid) {
  if (db.prepare('SELECT 1 x FROM criminal_orgs WHERE kingdom_id = ? AND faction_key IS NOT NULL').get(kid)) return;
  const day = kday(kid), r = rngFor(kid, 0, 'seed');
  for (const f of Cat.FACTIONS) db.prepare("INSERT INTO criminal_orgs (kingdom_id, name, strength, day_formed, status, specialty, boss, faction_key, hq, known) VALUES (?, ?, ?, ?, 'ativa', ?, ?, ?, ?, 0)").run(kid, f.name, f.start + Math.floor(r() * 5), day, f.specialty, f.bosses[Math.floor(r() * f.bosses.length)], f.key, f.hq);
}
function casinoControl(kid) { const o = gamblingOrg(kid); return o ? Math.round(o.control) : 0; }
/* a casa recebe uma parte do que o jogador perdeu: o que fica com a facção vai para o cofre dela (o resto some, como toda perda de aposta) */
function onCasinoLoss(kid, loss) { const o = gamblingOrg(kid); if (!o || loss <= 0 || o.control <= 0) return 0; const cut = loss * o.control / 100; db.prepare('UPDATE criminal_orgs SET treasury = treasury + ? WHERE id = ?').run(cut, o.id); return cut; }

function advanceDay(kid, day) {
  ensure(kid); const out = [], lvl = casinoLevel(kid), gross = patronGross(kid, lvl);
  const corr = (db.prepare('SELECT corruption c FROM politics WHERE kingdom_id = ?').get(kid) || { c: 0 }).c;
  const sec = db.prepare('SELECT patrol_boost_until p FROM security_state WHERE kingdom_id = ?').get(kid) || { p: 0 };
  const cops = db.prepare("SELECT COUNT(*) c FROM security_personnel WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c;
  let orgCutToday = 0;
  for (const o of factionOrgs(kid)) {
    const r = rngFor(kid, day, 'org' + o.id), spec = o.specialty, truce = o.truce_until > day, res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid);
    let gain = (require('./dominion').allied(kid, o.id) ? 0.12 : 0) + 0.07 + corr / 100 * 0.25 + (spec === 'jogo' && lvl > 0 ? 0.05 + 0.015 * lvl : 0) - Math.min(.3, cops * 0.03) - (sec.p > day ? .15 : 0) - (o.agent_until > day ? .5 : 0) + (o.revenge_until > day ? .4 : 0);
    if (truce) gain *= 0.6; const strength = clamp(o.strength + gain, 0, 100);
    let control = o.control; if (spec === 'jogo') { control = lvl > 0 ? Math.min(Math.min(95, strength * 1.2), control + 0.3 + strength / 200) : Math.max(0, control - 1); control = Math.min(control, Math.min(95, strength * 1.2)); } else control = 0;
    let treasury = o.treasury + strength * 0.10; if (spec === 'jogo' && lvl > 0) { const cut = gross * control / 100; treasury += cut; orgCutToday += cut; }
    if (o.agent_until > day) { treasury *= 0.992; if (r() < Math.min(.12, .02 + strength / 1000)) { db.prepare('UPDATE criminal_orgs SET agent_until = 0 WHERE id = ?').run(o.id); note(kid, day, '🩸', 'warning', `Seu agente infiltrado em ${o.known >= 30 ? o.name : 'uma facção'} foi descoberto. Eles ficaram mais cautelosos.`, o.id); } }
    if (truce && o.known >= 0) { const propina = Math.round(strength * 0.05 * 10) / 10; if (propina > 0) { try { E().applyEffectToKingdom(kid, { gold: propina }); } catch (_e) { __kotDev(_e); /* sem tesouro */ } db.prepare('UPDATE criminal_orgs SET paid_total = paid_total + ? WHERE id = ?').run(propina, o.id); } }
    db.prepare('UPDATE criminal_orgs SET strength = ?, control = ?, treasury = ? WHERE id = ?').run(strength, control, treasury, o.id);
    // história: estágios
    const st = stageOf(strength); if (st > o.stage) { db.prepare('UPDATE criminal_orgs SET stage = ? WHERE id = ?').run(st, o.id); const t = (Cat.STORY[spec] || [])[st]; if (t) note(kid, day, Cat.FACTIONS.find((f) => f.key === o.faction_key).icon, st >= 3 ? 'alert' : 'warning', t, o.id); }
    // consequências
    if (!truce) for (const ev of (Cat.EVENTS[spec] || [])) { if (strength < ev.min || r() > 0.05) continue;
      if (ev.res) { const have = res[ev.res] || 0, n = Math.min(have, Math.max(ev.minLoss, Math.round(have * ev.pct))); if (n <= 0) continue; try { E().applyEffectToKingdom(kid, { [ev.res]: -n }); } catch (_e) { __kotDev(_e); continue; } const nm = { iron: 'ferro', food: 'comida', wood: 'madeira', gold: 'ouro' }[ev.res]; note(kid, day, Cat.FACTIONS.find((f) => f.key === o.faction_key).icon, 'warning', ev.text.replace('{rec}', nm).replace('{n}', n), o.id); }
      else { try { E().applyEffectToKingdom(kid, { happiness: ev.happiness || 0, stability: ev.stability || 0 }); } catch (_e) { __kotDev(_e); /* idem */ } note(kid, day, '🎲', 'warning', ev.text, o.id); } break; }
    if (st >= 3) { db.prepare('UPDATE politics SET corruption = MIN(100, corruption + 0.05) WHERE kingdom_id = ?').run(kid); }
    if (st >= 4) { try { E().applyEffectToKingdom(kid, { stability: -0.05 }); } catch (_e) { __kotDev(_e); /* idem */ } }
  }
  opAdvance(kid, day);
  // guerra de facções
  const fortes = factionOrgs(kid).filter((o) => o.strength >= 40);
  if (fortes.length >= 2 && rngFor(kid, day, 'guerra')() < .03) { for (const o of fortes.slice(0, 2)) db.prepare('UPDATE criminal_orgs SET strength = MAX(0, strength - 8) WHERE id = ?').run(o.id); note(kid, day, '🔥', 'warning', `Guerra de facções nas ruas: ${fortes[0].known >= 30 ? fortes[0].name : 'uma facção'} e ${fortes[1].known >= 30 ? fortes[1].name : 'outra'} trocaram tiros. As duas saíram enfraquecidas, o povo saiu assustado.`); }
  // receita do cassino (clientes): o que a facção não leva vai para o tesouro
  if (lvl > 0 && gross > 0) { const keep = Math.max(0, Math.round(gross - orgCutToday)); try { E().applyEffectToKingdom(kid, { gold: keep }); } catch (_e) { __kotDev(_e); /* sem tesouro */ } db.prepare('INSERT INTO casino_daily (kingdom_id, day, wagered, net, hands) VALUES (?, ?, 0, 0, 0) ON CONFLICT(kingdom_id, day) DO NOTHING').run(kid, day);
    if (day % 10 === 0) log(kid, day, '🎰', `Receita do cassino nos últimos dias: ${keep} de ouro por dia para o tesouro; a facção levou ${Math.round(orgCutToday)} por dia.`); }
  // epílogos: facção desmontada pela Segurança
  for (const o of db.prepare("SELECT * FROM criminal_orgs WHERE kingdom_id = ? AND faction_key IS NOT NULL AND status = 'desmontada' AND epilogue = 0").all(kid)) {
    const seized = Math.round(o.treasury * 0.5); try { E().applyEffectToKingdom(kid, { gold: seized }); } catch (_e) { __kotDev(_e); /* idem */ }
    db.prepare('UPDATE criminal_orgs SET epilogue = 1, treasury = 0, control = 0 WHERE id = ?').run(o.id); const t = Cat.EPILOGUE[Math.floor(rngFor(kid, day, 'epi' + o.id)() * Cat.EPILOGUE.length)];
    note(kid, day, '⚖️', 'success', t.replace('{boss}', o.boss || 'O chefe').replace('{sei}', `rendeu ${seized} de ouro ao reino`), o.id);
  }
  return out;
}

/* ---------------- ações do jogador ---------------- */
function act(kid, action, orgId) {
  ensure(kid); const A = Cat.ACTIONS[action]; if (!A) throw new Error('Ação desconhecida.');
  const o = db.prepare("SELECT * FROM criminal_orgs WHERE id = ? AND kingdom_id = ? AND faction_key IS NOT NULL AND status = 'ativa'").get(Number(orgId), kid); if (!o) throw new Error('Facção não encontrada (ou já desmontada).');
  const day = kday(kid), lvl = casinoLevel(kid), last = db.prepare('SELECT day FROM underworld_actions WHERE kingdom_id = ? AND org_id = ? AND action = ?').get(kid, o.id, action);
  if (last && day - last.day < A.cooldown) throw new Error(`Aguarde ${A.cooldown - (day - last.day)} dia(s) para repetir: ${A.name}.`);
  if (A.needCasino && !(lvl > 0 && o.specialty === 'jogo')) throw new Error(lvl > 0 ? 'Só a facção do jogo controla o cassino.' : 'Você precisa de um cassino ativo.');
  if (A.needKnown && o.known < A.needKnown) throw new Error(`Você ainda sabe pouco sobre eles (conhecimento ${Math.round(o.known)}/${A.needKnown}). Investigue primeiro.`);
  const gold = (db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid) || { g: 0 }).g; if (gold < A.cost) throw new Error(`Custa ${A.cost} de ouro.`);
  const r = rngFor(kid, day, action + o.id); let message;
  if (A.cost) E().applyEffectToKingdom(kid, { gold: -A.cost }); db.prepare('INSERT INTO underworld_actions (kingdom_id, org_id, action, day) VALUES (?, ?, ?, ?) ON CONFLICT(kingdom_id, org_id, action) DO UPDATE SET day = excluded.day').run(kid, o.id, action, day);
  if (action === 'investigar') { const add = 20 + Math.floor(r() * 26) - Math.floor(o.strength / 10); const known = clamp(o.known + Math.max(8, add), 0, 100); db.prepare('UPDATE criminal_orgs SET known = ? WHERE id = ?').run(known, o.id); message = `Seus espiões voltaram: conhecimento sobre a facção ${Math.round(o.known)} → ${Math.round(known)}.`; log(kid, day, '🔎', message, o.id); }
  else if (action === 'infiltrar') { const ok = r() < clamp(.8 - o.strength / 200, .35, .8); if (ok) { db.prepare('UPDATE criminal_orgs SET agent_until = ?, known = MIN(100, known + 10) WHERE id = ?').run(day + A.days, o.id); message = `O agente entrou na facção. Por ${A.days} dias ela perde força e dinheiro.`; } else { db.prepare('UPDATE criminal_orgs SET strength = MIN(100, strength + 2) WHERE id = ?').run(o.id); message = 'O agente foi descoberto antes de entrar. A facção ficou mais cautelosa (+2 de força).'; } log(kid, day, '🕵️', message, o.id); }
  else if (action === 'fiscalizar') { const ok = r() < clamp(.75 - o.strength / 160, .2, .75); if (ok) { const cut = 10 + Math.floor(r() * 16); db.prepare('UPDATE criminal_orgs SET control = MAX(0, control - ?), strength = MAX(0, strength - 2) WHERE id = ?').run(cut, o.id); message = `A auditoria achou fichas marcadas e crupiês comprados: o controle da facção sobre o cassino caiu ${cut} pontos.`; } else { db.prepare('UPDATE criminal_orgs SET strength = MIN(100, strength + 3) WHERE id = ?').run(o.id); message = 'O fiscal foi "convencido" a não ver nada. A facção cresceu (+3).'; } log(kid, day, '📋', message, o.id); }
  else if (action === 'intervir') { db.prepare('UPDATE criminal_orgs SET control = 0, strength = MAX(0, strength - 8), revenge_until = ? WHERE id = ?').run(day + 15, o.id); message = 'A guarda tomou a gerência do cassino. A facção perdeu 8 de força, mas jurou vingança: por 15 dias ela cresce mais rápido.'; log(kid, day, '⚔️', message, o.id); }
  else if (action === 'tolerar') { db.prepare('UPDATE criminal_orgs SET truce_until = ? WHERE id = ?').run(day + 40, o.id); db.prepare('UPDATE politics SET corruption = MIN(100, corruption + 6) WHERE kingdom_id = ?').run(kid); message = 'Acordo fechado: 40 dias de trégua com propina diária ao tesouro. A corrupção do governo subiu.'; log(kid, day, '🤝', message, o.id); }
  return { message, gold: Math.floor((db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid) || { g: 0 }).g) };
}


/* ---------------- operação em etapas ---------------- */
const jget = (t, d) => { try { return JSON.parse(t); } catch (_e) { __kotDev(_e); return d; } };
const activeOp = (kid, orgId) => db.prepare("SELECT * FROM underworld_ops WHERE kingdom_id = ? AND org_id = ? AND status = 'ativa'").get(kid, orgId);
const guards = (kid) => db.prepare("SELECT COUNT(*) c FROM security_personnel WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c;
function opTrail(op, text) { const t = jget(op.trail, []); t.push(text); db.prepare('UPDATE underworld_ops SET trail = ? WHERE id = ?').run(JSON.stringify(t.slice(-12)), op.id); op.trail = JSON.stringify(t.slice(-12)); }
function opStart(kid, orgId) {
  ensure(kid); const o = db.prepare("SELECT * FROM criminal_orgs WHERE id = ? AND kingdom_id = ? AND faction_key IS NOT NULL AND status = 'ativa'").get(Number(orgId), kid); if (!o) throw new Error('Facção não encontrada (ou já desmontada).');
  const day = kday(kid), C = Cat.OP; if (o.known < C.needKnown) throw new Error(`Para planejar uma operação você precisa conhecer a facção (conhecimento ${Math.round(o.known)}/${C.needKnown}). Investigue primeiro.`);
  if (require('./dominion').allied(kid, o.id)) throw new Error('Você é aliado desta facção (caminho da corrupção): rompa a aliança antes de atacá-la.');
  if (activeOp(kid, o.id)) throw new Error('Já existe uma operação em andamento contra esta facção.');
  const last = db.prepare("SELECT day FROM underworld_actions WHERE kingdom_id = ? AND org_id = ? AND action = 'operacao'").get(kid, o.id); if (last && day - last.day < C.cooldown) throw new Error(`A guarda precisa descansar: aguarde ${C.cooldown - (day - last.day)} dia(s).`);
  const gold = (db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid) || { g: 0 }).g; if (gold < C.cost) throw new Error(`Planejar a operação custa ${C.cost} de ouro.`);
  E().applyEffectToKingdom(kid, { gold: -C.cost }); db.prepare("INSERT INTO underworld_actions (kingdom_id, org_id, action, day) VALUES (?, ?, 'operacao', ?) ON CONFLICT(kingdom_id, org_id, action) DO UPDATE SET day = excluded.day").run(kid, o.id, day);
  const id = db.prepare("INSERT INTO underworld_ops (kingdom_id, org_id, started_day, trail) VALUES (?, ?, ?, '[]')").run(kid, o.id, day).lastInsertRowid; const op = db.prepare('SELECT * FROM underworld_ops WHERE id = ?').get(id);
  const t = `Operação aberta contra ${o.name}. Etapa 1: ${C.stages[1].name}.`; opTrail(op, t); log(kid, day, '🗂️', t, o.id); return { message: t, opId: id };
}
function opChoose(kid, orgId, choice) {
  const o = db.prepare("SELECT * FROM criminal_orgs WHERE id = ? AND kingdom_id = ? AND faction_key IS NOT NULL").get(Number(orgId), kid), op = o && activeOp(kid, o.id); if (!op) throw new Error('Não há operação ativa contra esta facção.');
  if (op.phase !== 'escolher') throw new Error('A etapa já está em andamento: aguarde os dias passarem.');
  const stg = Cat.OP.stages[op.stage], ch = stg.choices[choice]; if (!ch) throw new Error('Escolha inválida.'); const day = kday(kid), gold = (db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid) || { g: 0 }).g; if (gold < ch.cost) throw new Error(`Essa escolha custa ${ch.cost} de ouro.`);
  if (ch.cost) E().applyEffectToKingdom(kid, { gold: -ch.cost }); db.prepare("UPDATE underworld_ops SET phase = 'andamento', due_day = ?, result = ? WHERE id = ?").run(day + stg.days, choice, op.id);
  const t = `${stg.name}: ${ch.name}. ${stg.days} dia(s) até o resultado.`; opTrail(op, t); log(kid, day, stg.icon, t, o.id); return { message: t };
}
function opAdvance(kid, day) {
  for (const op of db.prepare("SELECT * FROM underworld_ops WHERE kingdom_id = ? AND status = 'ativa' AND phase = 'andamento' AND due_day <= ?").all(kid, day)) {
    const o = db.prepare('SELECT * FROM criminal_orgs WHERE id = ?').get(op.org_id); if (!o || o.status !== 'ativa') { db.prepare("UPDATE underworld_ops SET status = 'abortada' WHERE id = ?").run(op.id); continue; }
    const stg = Cat.OP.stages[op.stage], ch = stg.choices[op.result], r = rngFor(kid, day, 'op' + op.id + ':' + op.stage); let score = op.score;
    if (op.stage < 3) {
      const leaked = r() < (ch.leak || 0) * (o.agent_until > day ? .5 : 1); let msg = ch.text;
      if (leaked) { score -= 15; msg += ' ' + Cat.OP_END.vazou; db.prepare('UPDATE criminal_orgs SET strength = MIN(100, strength + 2) WHERE id = ?').run(o.id); }
      score += ch.scoreAgent != null && o.agent_until > day ? ch.scoreAgent : ch.score; if (ch.known) db.prepare('UPDATE criminal_orgs SET known = MIN(100, known + ?) WHERE id = ?').run(ch.known, o.id); if (ch.drain) db.prepare('UPDATE criminal_orgs SET treasury = treasury * ? WHERE id = ?').run(1 - ch.drain, o.id);
      db.prepare("UPDATE underworld_ops SET score = ?, stage = ?, phase = 'escolher', result = NULL WHERE id = ?").run(score, op.stage + 1, op.id); opTrail(op, `${stg.name} concluída. ${msg}`); note(kid, day, stg.icon, leaked ? 'warning' : 'info', `${stg.name} concluída contra ${o.name}. ${msg} Próxima etapa: ${Cat.OP.stages[op.stage + 1].name}.`, o.id);
    } else {
      const chance = clamp(30 + score * 0.9 - o.strength * 0.45 + o.known * 0.15 + guards(kid) * 1.5 + ch.bonus, 10, 92), roll = r() * 100, boss = o.boss || 'O chefe'; let res;
      if (roll <= chance * 0.6) res = 'total'; else if (roll <= chance) res = 'parcial'; else res = 'fracasso'; const pick = (arr) => arr[Math.floor(r() * arr.length)].replace('{boss}', boss);
      if (res === 'total') { db.prepare("UPDATE criminal_orgs SET status = 'desmontada', strength = 0 WHERE id = ?").run(o.id); try { db.prepare('UPDATE security_state SET orgs_dismantled = orgs_dismantled + 1 WHERE kingdom_id = ?').run(kid); } catch (_e) { __kotDev(_e); /* sem contador */ } }
      else if (res === 'parcial') { const seized = Math.round(o.treasury * 0.5); try { E().applyEffectToKingdom(kid, { gold: seized }); } catch (_e) { __kotDev(_e); /* idem */ } db.prepare('UPDATE criminal_orgs SET strength = MAX(3, strength - 35), control = 0, treasury = treasury * 0.2, revenge_until = ? WHERE id = ?').run(day + 20, o.id); }
      else { db.prepare('UPDATE criminal_orgs SET strength = MIN(100, strength + 6), revenge_until = ? WHERE id = ?').run(day + 25, o.id); try { E().applyEffectToKingdom(kid, { stability: ch.collateral ? -2.5 : -1.5, happiness: -.5 }); } catch (_e) { __kotDev(_e); /* idem */ } }
      const msg = pick(Cat.OP_END[res]); db.prepare("UPDATE underworld_ops SET status = 'concluida', result = ?, phase = 'fim' WHERE id = ?").run(res, op.id); opTrail(op, msg); note(kid, day, res === 'fracasso' ? '💥' : '⚖️', res === 'fracasso' ? 'alert' : 'success', `Batida final contra ${o.name} (chance ${Math.round(chance)}%): ${msg}`, o.id);
    }
  }
}
function opView(kid, o, day) {
  const op = activeOp(kid, o.id), done = db.prepare("SELECT * FROM underworld_ops WHERE kingdom_id = ? AND org_id = ? AND status = 'concluida' ORDER BY id DESC LIMIT 1").get(kid, o.id), C = Cat.OP;
  if (!op) return { active: false, canStart: o.known >= C.needKnown, cost: C.cost, why: o.known >= C.needKnown ? '' : `precisa conhecimento ${C.needKnown}`, last: done ? done.result : null };
  const stg = C.stages[op.stage]; const prep = op.score >= 50 ? 'sólido' : op.score >= 25 ? 'razoável' : 'fraco';
  return { active: true, stage: op.stage, stageName: stg.name, icon: stg.icon, phase: op.phase, daysLeft: Math.max(0, op.due_day - day), prep, trail: jget(op.trail, []), intro: stg.intro, choices: op.phase === 'escolher' ? Object.entries(stg.choices).map(([k, c]) => ({ key: k, name: c.name, cost: c.cost, text: c.text })) : [] };
}

/* ---------------- visão (com névoa: o que o jogador não investigou fica escondido) ---------------- */
const band = (s) => (s < 25 ? 'baixa' : s < 50 ? 'média' : s < 75 ? 'alta' : 'enorme');
function view(kid) {
  ensure(kid); const day = kday(kid), lvl = casinoLevel(kid), gross = patronGross(kid, lvl), orgs = factionOrgs(kid, true);
  const out = orgs.map((o, i) => { const k = o.known, F = Cat.FACTIONS.find((f) => f.key === o.faction_key), st = stageOf(o.strength), ativa = o.status === 'ativa';
    return { id: o.id, status: o.status, known: Math.round(k), name: k >= 30 || !ativa ? o.name : `Facção desconhecida ${i + 1}`, icon: k >= 30 ? F.icon : '❔', specialty: k >= 30 ? o.specialty : null, blurb: k >= 30 ? F.blurb : 'Só se ouvem boatos. Investigue para saber mais.',
      strengthBand: band(o.strength), strength: k >= 50 || !ativa ? Math.round(o.strength) : null, stage: ativa ? { n: st, name: Cat.STAGES[st].name, desc: Cat.STAGES[st].desc } : { n: 0, name: 'Desmontada', desc: 'A facção caiu.' },
      boss: k >= 50 ? o.boss : null, hq: k >= 70 ? o.hq : null, treasury: k >= 85 ? Math.round(o.treasury) : null, control: o.specialty === 'jogo' && k >= 50 ? Math.round(o.control) : null,
      op: ativa ? opView(kid, o, day) : null, truceDays: Math.max(0, o.truce_until - day), agentDays: Math.max(0, o.agent_until - day), revengeDays: Math.max(0, o.revenge_until - day), paid: Math.round(o.paid_total),
      actions: ativa ? Object.entries(Cat.ACTIONS).map(([key, a]) => { const last = db.prepare('SELECT day FROM underworld_actions WHERE kingdom_id = ? AND org_id = ? AND action = ?').get(kid, o.id, key); const wait = last ? Math.max(0, a.cooldown - (day - last.day)) : 0; let why = ''; if (a.needCasino && !(lvl > 0 && o.specialty === 'jogo')) why = lvl > 0 ? 'só vale para a facção do jogo' : 'precisa de um cassino ativo'; else if (a.needKnown && k < a.needKnown) why = `precisa conhecimento ${a.needKnown}`; else if (wait) why = `espere ${wait} dia(s)`; return { key, name: a.name, icon: a.icon, cost: a.cost, desc: a.desc, ok: !why, why }; }) : [] }; });
  const lg = db.prepare('SELECT day, icon, text FROM underworld_log WHERE kingdom_id = ? ORDER BY id DESC LIMIT 25').all(kid);
  const j = gamblingOrg(kid); const control = j ? Math.round(j.control) : 0;
  return { day, casino: { level: lvl, patronsPerDay: gross, control, toFaction: Math.round(gross * control / 100), toKingdom: Math.round(gross - gross * control / 100) }, orgs: out, log: lg, threat: Math.round(orgs.filter((o) => o.status === 'ativa').reduce((s, o) => s + o.strength, 0) / Math.max(1, orgs.filter((o) => o.status === 'ativa').length)) };
}
module.exports = { opStart, opChoose, ensure, advanceDay, act, view, onCasinoLoss, casinoControl, casinoLevel, patronGross, stageOf };
