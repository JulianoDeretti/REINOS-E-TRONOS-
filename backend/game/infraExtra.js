require('../database/dev');
// game/infraExtra.js
// Extensoes da infraestrutura (Etapa 28): transporte aereo e urbano,
// empresas de transporte, disputas de rota com reinos de IA, logistica
// de guerra (comboios de suprimentos, bloqueio, ataques a portos),
// espionagem/contraespionagem de infraestrutura e o painel por regiao.

const db = require('../database/db');
const C = require('./infraCatalog');

const I = () => require('./infraEngine');
const H = () => I()._h;
const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 2;
const RES = { gold: 'ouro', food: 'comida', wood: 'madeira', stone: 'pedra', iron: 'ferro', crystals: 'cristais', coal: 'carvão', mana: 'mana', marble: 'mármore' };
const dist = (a, b) => Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
const notif2 = (list, icon, category, message) => list.push({ icon, category, message });

function totalCost(def, n) { const t = {}; for (const [k, v] of Object.entries(def.cost)) t[k] = v * n; return t; }
const maxAffordable = (kid, def) => { const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid); return Math.max(0, Math.min(...Object.entries(def.cost).map(([k, v]) => Math.floor((res[k] || 0) / v)))); };

// ------------------------------------------------------------------
// Transporte aereo
// ------------------------------------------------------------------
function airAvailable(kid, def, fac) {
  const h = H(); const tl = h.techLevel(kid);
  if (def.minTech && tl < def.minTech) return { ok: false, why: `exige desenvolvimento tecnológico ${def.minTech}+ (o seu é ${Math.floor(tl)})` };
  if (def.tech && !h.doneTechs(kid).has(def.tech)) return { ok: false, why: `🔒 requer "${h.techName(def.tech)}"` };
  if (def.needsMage && db.prepare("SELECT COUNT(*) c FROM mages WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c < 1) return { ok: false, why: 'exige um mago ativo' };
  if (def.needsCreature) {
    const have = db.prepare("SELECT COUNT(*) c FROM magic_creatures WHERE kingdom_id = ? AND creature_key = ? AND status = 'domesticada'").get(kid, def.needsCreature).c;
    const used = db.prepare("SELECT COUNT(*) c FROM aircraft WHERE kingdom_id = ? AND type = 'grifo' AND status != 'perdido'").get(kid).c;
    if (have <= used) return { ok: false, why: 'exige um Grifo domesticado (convoque na aba Magia) sem montaria' };
  }
  if (fac && fac.level < def.minFacility) return { ok: false, why: `exige ${C.FACILITY_TYPES.porto_aereo.levelNames[def.minFacility - 1]} (nível ${def.minFacility})` };
  return { ok: true };
}
function buildAircraft(kid, facilityId, type, qty) {
  const h = H(); h.ensureState(kid);
  const fac = db.prepare("SELECT * FROM facilities WHERE id = ? AND kingdom_id = ? AND kind = 'porto_aereo' AND status = 'ativo'").get(facilityId, kid);
  if (!fac) throw new Error('Porto aéreo não encontrado ou ainda em obras.');
  const def = C.AIRCRAFT_TYPES[type]; if (!def) throw new Error('Tipo de aeronave inválido.');
  const av = airAvailable(kid, def, fac); if (!av.ok) throw new Error(`${def.name}: ${av.why}.`);
  const n = clamp(Math.round(Number(qty) || 1), 1, 20);
  const cap = fac.level * 3; const have = db.prepare("SELECT COUNT(*) c FROM aircraft WHERE facility_id = ? AND status != 'perdido'").get(fac.id).c;
  if (have + n > cap) throw new Error(`Este porto aéreo comporta ${cap} aeronaves (tem ${have}). Você pode adicionar no máximo ${Math.max(0, cap - have)}.`);
  const total = totalCost(def, n);
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid);
  if (Object.entries(total).some(([k, v]) => (res[k] || 0) < v)) {
    throw new Error(`Custo total de ${n}× ${def.name}: ${Object.entries(total).map(([k, v]) => `${v} ${RES[k] || k}`).join(', ')}. Faltam: ${Object.entries(total).filter(([k, v]) => (res[k] || 0) < v).map(([k, v]) => `${Math.ceil(v - (res[k] || 0))} de ${RES[k] || k}`).join(', ')}. Com os recursos atuais você pode construir no máximo ${maxAffordable(kid, def)}.`);
  }
  h.spend(kid, total);
  const day = h.kingdomDay(kid); const names = ['Falcão', 'Andorinha', 'Nuvem Dourada', 'Condor', 'Vento Norte', 'Estrela Cadente'];
  for (let i = 0; i < n; i++) db.prepare('INSERT INTO aircraft (kingdom_id, facility_id, type, name, built_day) VALUES (?,?,?,?,?)').run(kid, fac.id, type, `${pick(names)} ${ri(2, 99)}`, day);
  h.hist(kid, day, def.icon, `${n}× ${def.name} entraram em serviço.`); h.bump(kid, true);
  return { message: `${def.icon} ${n}× ${def.name} em serviço (💰 ${total.gold || 0}).` };
}
function sendAirMission(kid, aircraftId, kind) {
  const h = H();
  const ac = db.prepare("SELECT * FROM aircraft WHERE id = ? AND kingdom_id = ? AND status = 'base'").get(aircraftId, kid);
  if (!ac) throw new Error('Aeronave indisponível.');
  const m = C.AIR_MISSIONS[kind]; if (!m) throw new Error('Missão inválida.');
  if (ac.condition < 25) throw new Error('A aeronave está em péssimo estado: repare-a antes.');
  const def = C.AIRCRAFT_TYPES[ac.type];
  if (Object.keys(def.fuel).length) h.spend(kid, def.fuel);
  const day = h.kingdomDay(kid); const days = Math.max(2, Math.round(m.days / def.speed));
  db.prepare("UPDATE aircraft SET status = 'missao', mission = ?, mission_end = ? WHERE id = ?").run(kind, day + days, ac.id);
  return { message: `${m.icon} ${ac.name} decolou em ${m.name}${Object.keys(def.fuel).length ? ` (combustível: ${Object.entries(def.fuel).map(([k, v]) => v + ' ' + RES[k]).join(', ')})` : ''}; retorna em ~${days} dias.` };
}
function repairAircraft(kid, aircraftId) {
  const h = H(); const ac = db.prepare("SELECT * FROM aircraft WHERE id = ? AND kingdom_id = ? AND status = 'base'").get(aircraftId, kid);
  if (!ac) throw new Error('Aeronave indisponível.'); if (ac.condition > 90) throw new Error('A aeronave está em boas condições.');
  const def = C.AIRCRAFT_TYPES[ac.type]; h.spend(kid, { gold: Math.ceil(def.cost.gold * 0.12 * (100 - ac.condition) / 100) + 10 });
  const roll = ri(1, 100); db.prepare('UPDATE aircraft SET condition = MIN(100, condition + ?) WHERE id = ?').run(roll <= 80 ? 60 : 15, ac.id);
  return { message: roll <= 80 ? `🔧 ${ac.name} foi reparada (sorteio ${roll} ≤ 80%).` : `❌ O reparo de ${ac.name} deu pouco resultado (sorteio ${roll} > 80%).` };
}
function resolveAirMission(kid, ac, day, notifications) {
  const h = H(); const def = C.AIRCRAFT_TYPES[ac.type]; const fac = db.prepare('SELECT * FROM facilities WHERE id = ?').get(ac.facility_id);
  const node = db.prepare('SELECT t.row, t.col FROM settlements s JOIN territories t ON t.id = s.territory_id WHERE s.id = ?').get(fac.settlement_id);
  const chance = clamp(66 + ac.condition * 0.12 - def.risk * 8, 25, 92), roll = ri(1, 100);
  let text, dmg = ri(3, 8), lost = false;
  if (roll <= chance) {
    if (ac.mission === 'transporte_aereo') { const g = Math.round(def.capacity * 0.5 * (0.8 + rnd() * 0.6) * (1 + fac.level * 0.1)); E().applyEffectToKingdom(kid, { gold: g }); text = `✅ ${ac.name} concluiu o transporte aéreo: 💰 ${g} (sorteio ${roll} ≤ ${Math.round(chance)}%).`; }
    else {
      const R = 4 + fac.level * 2; let revealed = 0;
      if (node) {
        const tiles = db.prepare('SELECT id FROM territories WHERE ABS(row - ?) <= ? AND ABS(col - ?) <= ?').all(node.row, R, node.col, R);
        const up = db.prepare('INSERT INTO region_knowledge (kingdom_id, territory_id, level) VALUES (?,?,3) ON CONFLICT(kingdom_id, territory_id) DO UPDATE SET level = MAX(level, 3)');
        const known = new Map(db.prepare('SELECT territory_id, level FROM region_knowledge WHERE kingdom_id = ?').all(kid).map(r => [r.territory_id, r.level]));
        db.transaction(() => { for (const t of tiles) { if ((known.get(t.id) || 1) < 3) revealed++; up.run(kid, t.id); } })();
      }
      const k = 10 + Math.round(def.capacity / 30); try { db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(k, kid); } catch (_e) { __kotDev(_e); /* noop */ }
      text = `🔭 ${ac.name} revelou ${revealed} regiões NOVAS ao redor da base (+${k} de conhecimento) (sorteio ${roll} ≤ ${Math.round(chance)}%).`;
    }
    db.prepare('UPDATE infra_state SET air_missions_ok = air_missions_ok + 1 WHERE kingdom_id = ?').run(kid);
  } else {
    const bad = rnd();
    if (bad < 0.5) { dmg = ri(15, 32); text = `⛈️ Uma tempestade atingiu ${ac.name} (sorteio ${roll} > ${Math.round(chance)}%): voltou avariada, sem resultado.`; }
    else if (bad < 0.8) { dmg = ri(20, 40); text = `🦅 ${ac.name} foi atacada por criaturas voadoras (sorteio ${roll} > ${Math.round(chance)}%) e voltou muito avariada.`; }
    else { lost = true; text = `💥 ACIDENTE AÉREO! ${ac.name} caiu (sorteio ${roll} > ${Math.round(chance)}%).`; }
  }
  if (lost) { db.prepare("UPDATE aircraft SET status = 'perdido' WHERE id = ?").run(ac.id); h.inc(kid, 'aircraft_lost'); }
  else db.prepare("UPDATE aircraft SET status = 'base', mission = NULL, mission_end = NULL, condition = MAX(5, condition - ?) WHERE id = ?").run(dmg, ac.id);
  h.hist(kid, day, def.icon, text); h.notif(notifications, def.icon, lost ? 'alert' : roll <= chance ? 'success' : 'warning', text);
}

// ------------------------------------------------------------------
// Transporte urbano e congestionamento
// ------------------------------------------------------------------
function urbanInfo(kid) {
  const h = H(); const net = h.analyze(kid); const nodes = h.getNodes(kid);
  const capPop = (db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid) || { total: 500 }).total;
  const segs = db.prepare('SELECT row, col FROM road_segments WHERE kingdom_id = ?').all(kid);
  return nodes.map(n => {
    const pop = n.isCapital ? capPop : n.population;
    const f = db.prepare("SELECT level FROM facilities WHERE kingdom_id = ? AND settlement_id = ? AND kind = 'transporte_publico' AND status = 'ativo'").get(kid, n.id);
    const level = f ? f.level : 0;
    const local = segs.filter(s => Math.abs(s.row - n.row) <= 1 && Math.abs(s.col - n.col) <= 1).length / 8;
    const capacity = 0.5 + level * 1.0 + Math.min(1, local) * 0.8 + net.roadScore * 0.4;
    const need = Math.max(0.2, pop / 2500);
    const congestion = pop > 1500 ? clamp((need - capacity) / need, 0, 1) : 0;
    return { id: n.id, name: n.name, isCapital: !!n.isCapital, population: pop, need: Math.round(need * 100) / 100, capacity: Math.round(capacity * 100) / 100, congestion: Math.round(congestion * 100), level, tierName: C.URBAN_TIER_NAMES[level] };
  });
}

// ------------------------------------------------------------------
// Empresas de transporte
// ------------------------------------------------------------------
function foundCompany(kid, kind, name, amount) {
  const h = H(); h.ensureState(kid);
  const def = C.COMPANY_KINDS[kind]; if (!def) throw new Error('Tipo de empresa inválido.');
  const inv = Math.round(Number(amount) || def.min);
  if (inv < def.min) throw new Error(`O investimento mínimo para uma ${def.name} é 💰 ${def.min}.`);
  if (def.needsPort && db.prepare("SELECT COUNT(*) c FROM ports WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c < 1) throw new Error('Esta empresa precisa de ao menos um porto ativo.');
  if (def.needsRail && db.prepare("SELECT COUNT(*) c FROM road_segments WHERE kingdom_id = ? AND road_type = 'ferrovia'").get(kid).c < 5) throw new Error('Uma empresa ferroviária exige ao menos 5 regiões de ferrovia.');
  if (db.prepare("SELECT COUNT(*) c FROM transport_companies WHERE kingdom_id = ? AND status = 'ativa'").get(kid).c >= 8) throw new Error('Limite de 8 empresas ativas.');
  h.spend(kid, { gold: inv });
  const day = h.kingdomDay(kid); const nm = (name || '').trim() || `${def.name} ${pick(C.COMPANY_NAMES)}`;
  db.prepare('INSERT INTO transport_companies (kingdom_id, kind, name, capital, vehicles, founded_day) VALUES (?,?,?,?,?,?)').run(kid, kind, nm, inv, Math.max(1, Math.floor(inv / 90)), day);
  h.hist(kid, day, def.icon, `${nm} foi fundada com 💰 ${inv}.`); h.bump(kid, false);
  return { message: `${def.icon} ${nm} fundada com 💰 ${inv}. Empresas crescem com a qualidade da rede — e podem falir.` };
}
function investCompany(kid, id, amount) {
  const h = H(); const c = db.prepare("SELECT * FROM transport_companies WHERE id = ? AND kingdom_id = ? AND status = 'ativa'").get(id, kid);
  if (!c) throw new Error('Empresa não encontrada.'); const a = Math.round(Number(amount) || 0); if (a < 50) throw new Error('Aporte mínimo: 💰 50.');
  h.spend(kid, { gold: a }); db.prepare('UPDATE transport_companies SET capital = capital + ?, vehicles = MAX(1, CAST((capital + ?) / 90 AS INTEGER)) WHERE id = ?').run(a, a, c.id); h.bump(kid, false);
  return { message: `Aporte de 💰 ${a} em ${c.name}.` };
}
function liquidateCompany(kid, id) {
  const h = H(); const c = db.prepare("SELECT * FROM transport_companies WHERE id = ? AND kingdom_id = ? AND status = 'ativa'").get(id, kid);
  if (!c) throw new Error('Empresa não encontrada.'); const back = Math.round(c.capital * 0.7);
  db.prepare("UPDATE transport_companies SET status = 'liquidada' WHERE id = ?").run(c.id); E().applyEffectToKingdom(kid, { gold: back }); h.bump(kid, false);
  return { message: `${c.name} liquidada: 💰 ${back} devolvidos (70% do capital).` };
}
const activeCompanies = (kid) => db.prepare("SELECT * FROM transport_companies WHERE kingdom_id = ? AND status = 'ativa'").all(kid);
const freightDiscount = (kid) => Math.min(0.25, activeCompanies(kid).reduce((s, c) => { const d = C.COMPANY_KINDS[c.kind]; return s + (d.freight || 0) * Math.min(1, c.capital / (d.min * 2)); }, 0));
const buildDiscount = (kid) => activeCompanies(kid).reduce((s, c) => s + (C.COMPANY_KINDS[c.kind].build || 0) * Math.min(1, c.capital / 1000), 0);
function runCompanies(kid, day, notifications) {
  const h = H(); const net = h.analyze(kid);
  const ports = db.prepare("SELECT COUNT(*) c FROM ports WHERE kingdom_id = ? AND status = 'ativo'").get(kid).c;
  const list = activeCompanies(kid);
  for (const c of list) {
    const def = C.COMPANY_KINDS[c.kind];
    const same = list.filter(x => x.kind === c.kind).length;
    const margin = 0.003 + net.roadScore * 0.010 + ((def.needsPort && ports) ? 0.004 : 0) - (same - 1) * 0.004 + gauss() * 0.006;
    const profit = c.capital * margin;
    let capital = c.capital + profit * 0.6;
    if (profit > 0) { E().applyEffectToKingdom(kid, { gold: Math.round(profit * 0.4) }); db.prepare('UPDATE infra_state SET company_profit = company_profit + ? WHERE kingdom_id = ?').run(profit * 0.4, kid); }
    const streak = profit < 0 ? c.losing_streak + 1 : 0;
    let status = 'ativa';
    if (rnd() < 0.04) { const bonus = capital * 0.07; capital += bonus; db.prepare('UPDATE transport_companies SET contracts = contracts + 1 WHERE id = ?').run(c.id); h.notif(notifications, def.icon, 'success', `${c.name} fechou um grande contrato (+💰 ${Math.round(bonus)} de capital).`); }
    if (capital < 60 || streak >= 6) { status = 'falida'; const t = `${c.name} FALIU depois de uma sequência de prejuízos.`; h.hist(kid, day, '📉', t); h.notif(notifications, '📉', 'warning', t); }
    db.prepare('UPDATE transport_companies SET capital = ?, vehicles = ?, status = ?, losing_streak = ?, profit_total = profit_total + ?, last_profit = ? WHERE id = ?').run(Math.max(0, capital), Math.max(1, Math.floor(capital / 90)), status, streak, profit, profit, c.id);
  }
}

// ------------------------------------------------------------------
// Disputas de rota
// ------------------------------------------------------------------
const aiRow = (id) => db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(id);
const relOf = (kid, aid) => db.prepare('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, aid);
const tollFor = (kid, aid) => db.prepare("SELECT COALESCE(SUM(toll_pct),0) s FROM route_disputes WHERE kingdom_id = ? AND ai_kingdom_id = ? AND kind = 'pedagio' AND status = 'em_vigor'").get(kid, aid).s;
const isBlocked = (kid, aid) => !!db.prepare("SELECT 1 FROM route_disputes WHERE kingdom_id = ? AND ai_kingdom_id = ? AND kind = 'bloqueio' AND status = 'em_vigor'").get(kid, aid);
function runDisputes(kid, day, notifications) {
  const h = H(); const mods = I().getModifiers(kid);
  for (const d of db.prepare("SELECT * FROM route_disputes WHERE kingdom_id = ? AND status = 'em_vigor' AND until_day <= ?").all(kid, day)) {
    db.prepare("UPDATE route_disputes SET status = 'expirada' WHERE id = ?").run(d.id); h.bump(kid, false);
    const ai = aiRow(d.ai_kingdom_id); h.notif(notifications, '🕊️', 'info', `A disputa de rota (${C.DISPUTE_KINDS[d.kind].name}) com ${ai ? ai.name : '?'} terminou.`);
  }
  for (const d of db.prepare("SELECT * FROM route_disputes WHERE kingdom_id = ? AND status = 'pendente' AND deadline_day <= ?").all(kid, day)) {
    const ai = aiRow(d.ai_kingdom_id);
    if (d.kind === 'passagem') db.prepare("UPDATE route_disputes SET status = 'expirada', outcome = 'Sem resposta, o pedido foi retirado.' WHERE id = ?").run(d.id);
    else { db.prepare("UPDATE route_disputes SET status = 'em_vigor', until_day = ?, outcome = 'Sem resposta, a medida entrou em vigor.' WHERE id = ?").run(day + 60, d.id); h.notif(notifications, C.DISPUTE_KINDS[d.kind].icon, 'alert', `Sem sua resposta, ${C.DISPUTE_KINDS[d.kind].name.toLowerCase()} de ${ai ? ai.name : '?'} entrou em vigor por 60 dias.`); h.bump(kid, false); }
  }
  const eligible = new Set(mods.links);
  const ports = db.prepare("SELECT s.territory_id tid FROM ports p JOIN settlements s ON s.id = p.settlement_id WHERE p.kingdom_id = ? AND p.status = 'ativo'").all(kid).map(p => db.prepare('SELECT row, col FROM territories WHERE id = ?').get(p.tid));
  for (const ai of db.prepare('SELECT id FROM ai_kingdoms').all()) {
    if (eligible.has(ai.id)) continue;
    const tiles = db.prepare('SELECT row, col FROM territories WHERE owner_ai_kingdom_id = ?').all(ai.id);
    if (ports.some(p => tiles.some(t => dist(p, t) <= 12))) eligible.add(ai.id);
  }
  for (const aid of eligible) {
    if (db.prepare("SELECT 1 FROM route_disputes WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status IN ('pendente','em_vigor')").get(kid, aid)) continue;
    if (rnd() >= 0.02) continue;
    const rel = relOf(kid, aid); const trust = rel ? rel.trust : 50; const ai = aiRow(aid); if (!ai) continue;
    const kind = trust < 35 ? pick(['bloqueio', 'pedagio']) : trust < 65 ? (rnd() < 0.7 ? 'pedagio' : 'passagem') : 'passagem';
    const toll = kind === 'pedagio' ? ri(6, 16) : 0;
    db.prepare('INSERT INTO route_disputes (kingdom_id, ai_kingdom_id, kind, toll_pct, day, deadline_day) VALUES (?,?,?,?,?,?)').run(kid, aid, kind, toll, day, day + 15);
    const text = `DISPUTA DE ROTA: ${ai.name} — ${C.DISPUTE_KINDS[kind].name}${toll ? ` (${toll}%)` : ''}. Decida em 15 dias.`;
    h.hist(kid, day, C.DISPUTE_KINDS[kind].icon, text); h.notif(notifications, C.DISPUTE_KINDS[kind].icon, 'alert', text);
  }
}
function resolveDispute(kid, id, choice) {
  const h = H(); const d = db.prepare("SELECT * FROM route_disputes WHERE id = ? AND kingdom_id = ? AND status = 'pendente'").get(id, kid);
  if (!d) throw new Error('Disputa não encontrada ou já resolvida.');
  const ai = aiRow(d.ai_kingdom_id); const rel = relOf(kid, d.ai_kingdom_id); const trust = rel ? rel.trust : 50; const day = h.kingdomDay(kid);
  const setRel = (t, f) => { if (rel) db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, MAX(0, trust + ?)), fear = MIN(100, MAX(0, fear + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(t, f || 0, kid, d.ai_kingdom_id); };
  let status = 'resolvida', msg, until = null;
  if (d.kind === 'pedagio') {
    if (choice === 'negociar') { h.spend(kid, { gold: 60 }); const chance = clamp(35 + trust * 0.5 - d.toll_pct, 15, 85), roll = ri(1, 100); if (roll <= chance) { msg = `Negociação bem-sucedida (sorteio ${roll} ≤ ${Math.round(chance)}%): ${ai.name} desistiu do pedágio.`; h.inc(kid, 'disputes_won'); setRel(2); } else { status = 'em_vigor'; until = day + 60; msg = `A negociação FALHOU (sorteio ${roll} > ${Math.round(chance)}%): o pedágio de ${d.toll_pct}% vale por 60 dias.`; } }
    else if (choice === 'pagar') { h.spend(kid, { gold: d.toll_pct * 20 }); msg = `Você pagou 💰 ${d.toll_pct * 20}: sem pedágio por enquanto.`; setRel(1); }
    else if (choice === 'retaliar') { const roll = ri(1, 100); db.prepare('UPDATE ai_kingdoms SET infra_level = MAX(2, infra_level - 6) WHERE id = ?').run(ai.id); setRel(-8, 3); if (roll <= 50) { msg = `Retaliação: o desenvolvimento de ${ai.name} caiu e eles recuaram (sorteio ${roll} ≤ 50%).`; h.inc(kid, 'disputes_won'); } else { status = 'em_vigor'; until = day + 30; msg = `A retaliação ofendeu ${ai.name} e o pedágio vale por 30 dias (sorteio ${roll} > 50%).`; } }
    else if (choice === 'ignorar') { status = 'em_vigor'; until = day + 60; msg = `Você ignorou: o pedágio de ${d.toll_pct}% vale por 60 dias.`; }
    else throw new Error('Escolha inválida.');
  } else if (d.kind === 'bloqueio') {
    if (choice === 'negociar') { h.spend(kid, { gold: 80 }); const chance = clamp(30 + trust * 0.4, 10, 75), roll = ri(1, 100); if (roll <= chance) { msg = `Negociação bem-sucedida (sorteio ${roll} ≤ ${Math.round(chance)}%): o bloqueio foi suspenso.`; h.inc(kid, 'disputes_won'); setRel(3); } else { status = 'em_vigor'; until = day + 45; msg = `A negociação FALHOU (sorteio ${roll} > ${Math.round(chance)}%): o bloqueio vale por 45 dias.`; } }
    else if (choice === 'pressionar') { const fa = h.facilityAgg(kid); const chance = clamp(40 + fa.military * 6, 15, 80), roll = ri(1, 100); if (roll <= chance) { msg = `Pressão militar eficaz (sorteio ${roll} ≤ ${Math.round(chance)}%): o bloqueio foi levantado.`; h.inc(kid, 'disputes_won'); setRel(-3, 4); } else { status = 'em_vigor'; until = day + 45; msg = `A pressão FALHOU (sorteio ${roll} > ${Math.round(chance)}%): o bloqueio continua por 45 dias.`; setRel(-5, 2); } }
    else if (choice === 'ignorar') { status = 'em_vigor'; until = day + 60; msg = 'Você ignorou: o bloqueio vale por 60 dias.'; }
    else throw new Error('Escolha inválida.');
  } else {
    if (choice === 'aceitar') { const g = ri(80, 200); E().applyEffectToKingdom(kid, { gold: g }); setRel(4); msg = `Você permitiu a passagem e recebeu 💰 ${g}; a relação melhorou.`; h.inc(kid, 'disputes_won'); }
    else if (choice === 'cobrar') { const roll = ri(1, 100); if (roll <= 60) { E().applyEffectToKingdom(kid, { gold: 120 }); msg = `${ai.name} aceitou pagar pedágio: 💰 120 (sorteio ${roll} ≤ 60%).`; h.inc(kid, 'disputes_won'); } else { setRel(-3); msg = `${ai.name} se ofendeu com a cobrança (sorteio ${roll} > 60%).`; } }
    else if (choice === 'recusar') { setRel(-2); msg = 'Pedido recusado; a relação esfriou um pouco.'; }
    else throw new Error('Escolha inválida.');
  }
  db.prepare('UPDATE route_disputes SET status = ?, until_day = ?, outcome = ? WHERE id = ?').run(status, until, msg, d.id);
  h.hist(kid, day, C.DISPUTE_KINDS[d.kind].icon, msg); h.bump(kid, false);
  return { message: msg };
}

// ------------------------------------------------------------------
// Logistica de guerra
// ------------------------------------------------------------------
function logisticsFor(kid, target) {
  const h = H(); const nodes = h.getNodes(kid);
  if (!nodes.length || !target) return { distance: 0, drainMult: 1, depot: false, milRoads: 0, base: null };
  let best = null; for (const n of nodes) { const d = dist(n, target); if (!best || d < best.d) best = { d, n }; }
  const facs = db.prepare("SELECT f.kind, f.level, t.row, t.col FROM facilities f JOIN settlements s ON s.id = f.settlement_id JOIN territories t ON t.id = s.territory_id WHERE f.kingdom_id = ? AND f.status = 'ativo' AND f.kind IN ('deposito_militar','fortaleza_estrada')").all(kid);
  let cover = 0; for (const f of facs) if (dist(f, target) <= 8 + f.level * 4) cover += f.level * (f.kind === 'deposito_militar' ? 1.5 : 1);
  const mil = db.prepare('SELECT road_type, row, col FROM road_segments WHERE kingdom_id = ?').all(kid).filter(s => dist(s, target) <= 6).reduce((a, s) => a + C.ROAD_TYPES[s.road_type].military, 0);
  const drainMult = clamp(0.6 + best.d / 25 - Math.min(1.2, cover) * 0.25 - Math.min(10, mil) * 0.03, 0.45, 2.2);
  return { distance: best.d, drainMult: Math.round(drainMult * 100) / 100, depot: cover > 0, coverage: Math.round(cover * 10) / 10, milRoads: Math.round(mil * 10) / 10, base: best.n.name };
}
function supplyDrainMult(kid, territoryId) {
  try { const t = db.prepare('SELECT row, col FROM territories WHERE id = ?').get(territoryId); return logisticsFor(kid, t).drainMult; } catch (_e) { __kotDev(_e); return 1; }
}
function armyTarget(a) {
  let tid = a.target_territory_id;
  if (!tid) { const sg = db.prepare("SELECT territory_id FROM sieges WHERE army_id = ? AND status = 'ativo'").get(a.id); if (sg) tid = sg.territory_id; }
  return tid ? db.prepare('SELECT id, row, col, owner_ai_kingdom_id ai FROM territories WHERE id = ?').get(tid) : null;
}
function sendSupplyConvoy(kid, armyId, vehicles, guards) {
  const h = H(); h.ensureState(kid);
  const army = db.prepare('SELECT * FROM armies WHERE id = ? AND kingdom_id = ?').get(armyId, kid);
  if (!army) throw new Error('Exército não encontrado.');
  if (army.status === 'em_casa') throw new Error('Este exército está em casa e se reabastece sozinho. Comboios servem para exércitos em campanha.');
  if (army.supplies >= 98) throw new Error('O exército já está bem abastecido.');
  const v = clamp(Math.round(Number(vehicles) || 1), 1, 10), g = clamp(Math.round(Number(guards) || 0), 0, 20);
  const target = armyTarget(army);
  const lf = logisticsFor(kid, target); const fa = h.facilityAgg(kid);
  const days = Math.max(1, Math.ceil(lf.distance * 0.6 / (1 + Math.min(1, lf.milRoads * 0.05) + fa.shipments)));
  const total = { gold: v * C.SUPPLY_VEHICLE_COST.gold + g * C.GUARD_COST, food: v * C.SUPPLY_VEHICLE_COST.food };
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid);
  if (Object.entries(total).some(([k, x]) => (res[k] || 0) < x)) throw new Error(`Custo do comboio: ${Object.entries(total).map(([k, x]) => `${x} ${RES[k]}`).join(', ')}. Faltam: ${Object.entries(total).filter(([k, x]) => (res[k] || 0) < x).map(([k, x]) => `${Math.ceil(x - (res[k] || 0))} de ${RES[k]}`).join(', ')}. Máximo possível: ${Math.max(0, Math.min(Math.floor((res.gold || 0) / C.SUPPLY_VEHICLE_COST.gold), Math.floor((res.food || 0) / C.SUPPLY_VEHICLE_COST.food)))} carroças.`);
  h.spend(kid, total);
  const atWar = target && target.ai && db.prepare('SELECT 1 FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ? AND at_war = 1').get(kid, target.ai) ? 1 : 0;
  const sec = Math.round(clamp(50 + fa.security * 0.8 + g * 4 + lf.milRoads * 1.2 - lf.distance * 0.6 - atWar * 10, 5, 95));
  const day = h.kingdomDay(kid); const pts = v * C.SUPPLY_PER_VEHICLE;
  db.prepare('INSERT INTO supply_convoys (kingdom_id, army_id, vehicles, guards, supply_points, day_start, travel_days, security, log_json) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(kid, army.id, v, g, pts, day, days, sec, JSON.stringify([`Dia ${day}: ${v} carroça(s) partiram de ${lf.base || 'casa'} rumo a "${army.name}" (${lf.distance} regiões).`]));
  return { message: `🛒 Comboio de suprimentos a caminho de "${army.name}": ${days} dia(s), rota ${C.secLabel(sec).name.toLowerCase()} (${sec}), +${pts} de suprimentos se chegar inteiro.` };
}
function processSupply(kid, day, notifications) {
  const h = H();
  for (const c of db.prepare("SELECT * FROM supply_convoys WHERE kingdom_id = ? AND status = 'em_curso'").all(kid)) {
    const log = JSON.parse(c.log_json); let elapsed = c.elapsed + 1, travel = c.travel_days, loss = c.loss_pct, status = 'em_curso';
    const army = db.prepare('SELECT * FROM armies WHERE id = ?').get(c.army_id);
    if (rnd() < 0.07 * (1 - c.security / 115)) {
      if (rnd() < 0.6) { const l = Math.max(8, ri(30, 60) - c.guards * 6); loss = Math.min(95, loss + l); log.push(`Dia ${day}: 🗡️ EMBOSCADA! ${l}% dos suprimentos foram perdidos.`); }
      else { travel += 1; log.push(`Dia ${day}: 🌧️ Atraso de 1 dia.`); }
    }
    if (!army || army.status === 'em_casa') { status = 'cancelado'; log.push(`Dia ${day}: o exército voltou para casa; o comboio retornou.`); }
    else if (elapsed >= travel) {
      const got = c.supply_points * (1 - loss / 100);
      db.prepare('UPDATE armies SET supplies = MIN(100, supplies + ?) WHERE id = ?').run(got, army.id); status = 'entregue'; h.inc(kid, 'supply_convoys_done');
      log.push(`Dia ${day}: ✅ Entregue: +${got.toFixed(1)} de suprimentos (perda ${Math.round(loss)}%).`);
      h.notif(notifications, '🛒', loss > 30 ? 'warning' : 'success', `Comboio de suprimentos chegou a "${army.name}": +${got.toFixed(1)} (perda ${Math.round(loss)}%).`);
    }
    db.prepare('UPDATE supply_convoys SET elapsed = ?, travel_days = ?, loss_pct = ?, status = ?, log_json = ? WHERE id = ?').run(elapsed, travel, loss, status, JSON.stringify(log.slice(-6)), c.id);
  }
}
function blockadeRoutes(kid, aiId) {
  const h = H(); h.ensureState(kid);
  const ai = aiRow(aiId); if (!ai) throw new Error('Reino não encontrado.');
  const rel = relOf(kid, aiId); if (!rel || !rel.at_war) throw new Error('Só é possível bloquear as rotas de um reino com quem você está em GUERRA.');
  h.spend(kid, { gold: 200 });
  const fa = h.facilityAgg(kid); const escorts = db.prepare("SELECT COUNT(*) c FROM ships WHERE kingdom_id = ? AND type IN ('navio_escolta','navio_guerra') AND status = 'porto'").get(kid).c;
  const chance = clamp(45 + fa.military * 4 + escorts * 3 + (ai.infra_level < 30 ? 5 : 0) - ai.infra_level * 0.1, 15, 85), roll = ri(1, 100), day = h.kingdomDay(kid);
  if (roll <= chance) {
    const d = ri(8, 16); db.prepare('UPDATE ai_kingdoms SET infra_level = MAX(2, infra_level - ?), defense_debuff_until = ? WHERE id = ?').run(d, day + 20, ai.id); h.inc(kid, 'blockades_done');
    const t = `BLOQUEIO bem-sucedido contra ${ai.name} (sorteio ${roll} ≤ ${Math.round(chance)}%): estradas e portos cortados (−${d} de desenvolvimento) e defesa enfraquecida por 20 dias.`; h.hist(kid, day, '🚧', t); return { message: `🚧 ${t}` };
  }
  E().applyEffectToKingdom(kid, { gold: -100, stability: -0.5 });
  const t = `O bloqueio contra ${ai.name} FALHOU (sorteio ${roll} > ${Math.round(chance)}%): perda de 💰 100 e estabilidade −0,5.`; h.hist(kid, day, '🚧', t); return { message: `❌ ${t}` };
}
function runWarRaids(kid, day, notifications) {
  const h = H();
  for (const w of db.prepare('SELECT ai_kingdom_id id FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1').all(kid)) {
    if (rnd() >= 0.03) continue;
    const enemy = db.prepare('SELECT row, col FROM territories WHERE owner_ai_kingdom_id = ?').all(w.id);
    const ports = db.prepare("SELECT p.*, t.row, t.col FROM ports p JOIN settlements s ON s.id = p.settlement_id JOIN territories t ON t.id = s.territory_id WHERE p.kingdom_id = ? AND p.status = 'ativo'").all(kid).filter(p => enemy.some(e => dist(p, e) <= 14));
    if (!ports.length) continue;
    const p = pick(ports); const dmg = ri(35, 65);
    db.prepare('UPDATE ports SET condition = MAX(5, condition - ?) WHERE id = ?').run(dmg, p.id); h.bump(kid, true);
    const ai = aiRow(w.id); const sn = db.prepare('SELECT name FROM settlements WHERE id = ?').get(p.settlement_id);
    const t = `PORTO ATACADO: ${ai ? ai.name : 'o inimigo'} atacou o porto de ${sn ? sn.name : '?'} (−${dmg}% de condição).`; h.hist(kid, day, '🏴‍☠️', t); h.notif(notifications, '🏴‍☠️', 'alert', t);
  }
}
function repairPort(kid, portId) {
  const h = H(); const p = db.prepare("SELECT * FROM ports WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(portId, kid);
  if (!p) throw new Error('Porto não encontrado.'); if (p.condition > 90) throw new Error('O porto está em boas condições.');
  const cost = Math.ceil(C.PORT_LEVELS[p.level].cost.gold * 0.15 * (100 - p.condition) / 100) + 10; h.spend(kid, { gold: cost });
  const roll = ri(1, 100); db.prepare('UPDATE ports SET condition = MIN(100, condition + ?) WHERE id = ?').run(roll <= 80 ? 100 : 25, p.id); h.bump(kid, true);
  return { message: roll <= 80 ? `🔧 Porto reparado (sorteio ${roll} ≤ 80%): custou 💰 ${cost}.` : `❌ O reparo deu pouco resultado (sorteio ${roll} > 80%): custou 💰 ${cost}.` };
}

// ------------------------------------------------------------------
// Espionagem e contraespionagem
// ------------------------------------------------------------------
function counterChance(kid) { const st = H().stateOf(kid); const fa = H().facilityAgg(kid); return Math.round(clamp(25 + st.counter_level * 20 + fa.border * 6 + fa.counter, 10, 92)); }
function setCounterIntel(kid, level) {
  const h = H(); h.ensureState(kid); const l = clamp(Math.round(Number(level) || 0), 0, 2);
  db.prepare('UPDATE infra_state SET counter_level = ? WHERE kingdom_id = ?').run(l, kid); h.bump(kid, false);
  return { message: `Contraespionagem: ${['nenhuma', 'básica (💰 25/ciclo)', 'completa (💰 60/ciclo)'][l]}. Chance de capturar agentes: ${counterChance(kid)}%.` };
}
function runEnemySpies(kid, day, notifications) {
  const h = H(); const st = h.stateOf(kid);
  const fee = [0, 25, 60][st.counter_level];
  if (fee) { const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (gold >= fee) E().applyEffectToKingdom(kid, { gold: -fee }); else { db.prepare('UPDATE infra_state SET counter_level = 0 WHERE kingdom_id = ?').run(kid); notif2(notifications, '🕵️', 'warning', 'Sem ouro para a contraespionagem: o serviço foi suspenso.'); } }
  const chanceCatch = counterChance(kid);
  for (const ai of db.prepare('SELECT id, name FROM ai_kingdoms').all()) {
    const rel = relOf(kid, ai.id); const hostile = rel && (rel.trust < 35 || rel.at_war);
    let netPow = 1; try { netPow = require('./lifeExtra').networkPower(kid, ai.id); } catch (_e) { __kotDev(_e); /* noop */ }
    if (!hostile || rnd() >= (rel.at_war ? 0.06 : 0.03) * netPow) continue;
    const kind = pick(C.ENEMY_SPY_KINDS);
    if (rnd() * 100 < chanceCatch) {
      db.prepare('UPDATE infra_state SET spies_caught = spies_caught + 1 WHERE kingdom_id = ?').run(kid);
      db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 4), fear = MIN(100, fear + 1) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, ai.id);
      try { require('./securityEngine').openCase(kid, day, notifications, 'espionagem_industrial'); } catch (_e) { __kotDev(_e); /* noop */ }
      const t = `CONTRAESPIONAGEM: um agente de ${ai.name} foi capturado tentando ${({ sabotar_ponte: 'sabotar uma ponte', interceptar_comboio: 'interceptar um comboio', roubar_documentos: 'roubar documentos', bloquear_rota: 'bloquear uma rota' })[kind]}.`;
      h.hist(kid, day, '🕵️', t); h.notif(notifications, '🕵️', 'success', t); continue;
    }
    db.prepare('UPDATE infra_state SET spy_hits = spy_hits + 1 WHERE kingdom_id = ?').run(kid);
    let t = null;
    if (kind === 'sabotar_ponte' || kind === 'bloquear_rota') {
      const segs = db.prepare('SELECT * FROM road_segments WHERE kingdom_id = ?').all(kid); const pool = kind === 'sabotar_ponte' ? segs.filter(s => s.structure) : segs;
      if (pool.length) { const s = pick(pool); const nc = kind === 'bloquear_rota' ? 5 : Math.max(2, s.condition - 55); db.prepare('UPDATE road_segments SET condition = ? WHERE id = ?').run(nc, s.id); h.bump(kid, true); t = `SABOTAGEM: agentes de ${ai.name} ${kind === 'bloquear_rota' ? 'bloquearam' : 'danificaram'} a rota em (${s.row + 1},${s.col + 1}).`; }
    } else if (kind === 'interceptar_comboio') {
      const sh = db.prepare("SELECT * FROM shipments WHERE kingdom_id = ? AND status = 'em_curso' LIMIT 1").get(kid);
      if (sh) { db.prepare('UPDATE shipments SET loss_pct = MIN(95, loss_pct + 40) WHERE id = ?').run(sh.id); t = `Agentes de ${ai.name} INTERCEPTARAM um comboio e levaram 40% da carga.`; }
    } else { const g = ri(40, 160); E().applyEffectToKingdom(kid, { gold: -g }); t = `Agentes de ${ai.name} roubaram documentos do tesouro de transportes (💰 −${g}).`; }
    if (t) { h.hist(kid, day, '🕵️', t); h.notif(notifications, '🕵️', 'alert', t); }
  }
}
function spyOnInfra(kid, aiId, missionKey) {
  const h = H(); h.ensureState(kid);
  const m = C.INFRA_SPY_MISSIONS[missionKey]; if (!m) throw new Error('Missão inválida.');
  const ai = aiRow(aiId); if (!ai) throw new Error('Reino não encontrado.');
  h.spend(kid, { gold: m.cost });
  const rel = relOf(kid, aiId); const day = h.kingdomDay(kid);
  const chance = clamp(50 + (rel ? rel.embassy_level * 5 : 0) - ai.infra_level * 0.1, 20, 85), roll = ri(1, 100);
  const caught = rnd() < 0.35;
  if (roll > chance) {
    if (caught && rel) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 6), fear = MIN(100, fear + 2) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, aiId);
    return { message: `❌ ${m.name} FALHOU (sorteio ${roll} > ${Math.round(chance)}%)${caught ? ' e os agentes foram descobertos: a relação com ' + ai.name + ' piorou.' : ', mas os agentes escaparam sem ser identificados.'}` };
  }
  if (missionKey === 'espiar_infra') { db.prepare('INSERT INTO infra_intel (kingdom_id, ai_kingdom_id, until_day) VALUES (?,?,?) ON CONFLICT(kingdom_id, ai_kingdom_id) DO UPDATE SET until_day = excluded.until_day').run(kid, aiId, day + 60); return { message: `🔭 Sucesso (sorteio ${roll} ≤ ${Math.round(chance)}%): você conhece a infraestrutura de ${ai.name} por 60 dias — desenvolvimento ${Math.round(ai.infra_level)}, estratégia ${C.AI_STRATEGIES[ai.infra_strategy]}.` }; }
  if (missionKey === 'sabotar_infra') { const d = ri(6, 12); db.prepare('UPDATE ai_kingdoms SET infra_level = MAX(2, infra_level - ?) WHERE id = ?').run(d, aiId); if (caught && rel) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 8) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, aiId); return { message: `💣 Sucesso (sorteio ${roll} ≤ ${Math.round(chance)}%): a infraestrutura de ${ai.name} perdeu ${d} de desenvolvimento${caught ? ' — mas seus agentes foram vistos e a relação piorou' : ''}.` }; }
  const k = ri(15, 40), g = ri(40, 140); try { db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(k, kid); } catch (_e) { __kotDev(_e); /* noop */ } E().applyEffectToKingdom(kid, { gold: g });
  return { message: `📐 Planos roubados (sorteio ${roll} ≤ ${Math.round(chance)}%): +${k} de conhecimento e 💰 ${g}.` };
}

// ------------------------------------------------------------------
// Painel por regiao
// ------------------------------------------------------------------
function getTile(kid, territoryId) {
  const h = H(); h.ensureState(kid);
  const t = db.prepare('SELECT t.*, a.name ai_name FROM territories t LEFT JOIN ai_kingdoms a ON a.id = t.owner_ai_kingdom_id WHERE t.id = ?').get(territoryId);
  if (!t) throw new Error('Região não encontrada.');
  const out = { id: t.id, row: t.row, col: t.col, terrain: t.terrain, river: !!t.river, mine: t.owner_kingdom_id === kid, aiOwner: t.ai_name || null, road: null, canal: null, city: null, disaster: null, value: null, notes: [] };
  const seg = db.prepare('SELECT * FROM road_segments WHERE kingdom_id = ? AND territory_id = ?').get(kid, territoryId);
  if (seg) {
    const rt = C.ROAD_TYPES[seg.road_type]; const proj = seg.route_id ? db.prepare('SELECT name FROM infra_projects WHERE id = ?').get(seg.route_id) : null;
    const st = seg.structure ? (seg.structure === 'tunel' ? C.TUNNEL : seg.structure === 'vau' ? C.FORD : C.BRIDGE_TYPES[seg.structure]) : null;
    const eff = seg.condition < 8 ? 1 : Math.min(1, rt.mult / (0.35 + 0.65 * seg.condition / 100));
    out.road = { type: seg.road_type, name: rt.name, icon: rt.icon, condition: Math.round(seg.condition), structure: st ? st.name : null, routeId: seg.route_id, routeName: proj ? proj.name : null, speed: Math.round((1 / eff) * 10) / 10, security: rt.security, capacity: rt.capacity, maintPerCycle: Math.round(rt.maint * (seg.structure ? 2 : 1) * 10) / 10, canRepair: seg.condition < 95 && !!seg.route_id };
    if (seg.condition < 8) out.notes.push('Estrada em ruínas: não ajuda mais na viagem.');
  }
  const can = db.prepare('SELECT * FROM canal_segments WHERE kingdom_id = ? AND territory_id = ?').get(kid, territoryId);
  if (can) out.canal = { condition: Math.round(can.condition), routeId: can.route_id, canRepair: can.condition < 95 && !!can.route_id };
  const disKey = t.river ? 'enchente' : (C.TERRAIN_DISASTER[t.terrain] || null);
  out.disaster = disKey ? ({ enchente: 'Enchentes', deslizamento: 'Deslizamentos', incendio: 'Incêndios' })[disKey] : null;
  const node = h.getNodes(kid).find(n => n.territoryId === territoryId);
  if (node) {
    const port = db.prepare('SELECT * FROM ports WHERE kingdom_id = ? AND settlement_id = ?').get(kid, node.id);
    const facs = db.prepare('SELECT kind, level, status FROM facilities WHERE kingdom_id = ? AND settlement_id = ?').all(kid, node.id).map(f => ({ name: C.FACILITY_TYPES[f.kind].name, icon: C.FACILITY_TYPES[f.kind].icon, level: f.level, status: f.status }));
    const urb = urbanInfo(kid).find(u => u.id === node.id); const net = h.analyze(kid).nodes.find(n => n.id === node.id);
    out.city = { name: node.name, isCapital: !!node.isCapital, population: node.population, port: port ? { kind: port.kind, level: port.level, name: C.PORT_LEVELS[Math.max(1, port.level)].name, status: port.status, condition: Math.round(port.condition) } : null, facilities: facs, urban: urb || null,
      connection: net && !node.isCapital ? { reachable: net.reachable, days: net.days === null ? null : Math.round(net.days * 10) / 10, via: net.via, coverage: Math.round(net.coverage * 100) } : null, waterAccess: h.waterKind(kid, node) };
  }
  out.value = (() => { try { const v = I().getTerritoryValuesFor(kid, [territoryId]); return v[0] ? v[0].value : null; } catch (_e) { __kotDev(_e); return null; } })();
  if (t.owner_ai_kingdom_id) {
    const intel = db.prepare('SELECT until_day FROM infra_intel WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, t.owner_ai_kingdom_id);
    const rel = relOf(kid, t.owner_ai_kingdom_id); const ai = aiRow(t.owner_ai_kingdom_id); const known = (rel && rel.embassy_level > 0) || (intel && intel.until_day > h.kingdomDay(kid));
    out.foreign = { name: ai.name, infraLevel: known ? Math.round(ai.infra_level) : null, strategy: known ? C.AI_STRATEGIES[ai.infra_strategy] : null, toll: tollFor(kid, ai.id), blocked: isBlocked(kid, ai.id) };
  }
  return out;
}

// ------------------------------------------------------------------
// Ganchos
// ------------------------------------------------------------------
function advanceDay(kid, day, notifications) {
  const h = H();
  for (const ac of db.prepare("SELECT * FROM aircraft WHERE kingdom_id = ? AND status = 'missao' AND mission_end <= ?").all(kid, day)) { resolveAirMission(kid, ac, day, notifications); h.bump(kid, true); }
  processSupply(kid, day, notifications);
}
function cycle(kid, day, notifications) {
  const h = H();
  runCompanies(kid, day, notifications);
  require('./transportExtra').advanceDay(kid, day); // Etapa 117: rios que alimentam
  runDisputes(kid, day, notifications);
  runEnemySpies(kid, day, notifications);
  runWarRaids(kid, day, notifications);
  for (const u of urbanInfo(kid)) {
    if (u.congestion > 35 && rnd() < 0.1 * (u.congestion / 100)) {
      const g = Math.round(20 + 40 * u.congestion / 100); E().applyEffectToKingdom(kid, { gold: -g, happiness: -0.2 });
      h.notif(notifications, '🚦', 'warning', `Congestionamento em ${u.name}: acidentes e atrasos custaram 💰 ${g} (congestionamento ${u.congestion}%).`);
    }
  }
}
function modifiers(kid) {
  const m = { happiness: 0, goldPct: 0, crime: 0, stability: 0 };
  let cong = 0; for (const u of urbanInfo(kid)) cong += u.congestion / 100;
  m.happiness -= Math.min(2.5, cong * 0.6); m.goldPct -= Math.min(3, cong * 0.5); m.crime += Math.min(2, cong * 0.4);
  m.goldPct += Math.min(1.5, activeCompanies(kid).reduce((s, c) => s + Math.min(0.25, c.capital / 6000), 0));
  return m;
}
function overview(kid) {
  const h = H(); const day = h.kingdomDay(kid); const tl = h.techLevel(kid);
  const airFacs = db.prepare("SELECT f.*, s.name sname FROM facilities f JOIN settlements s ON s.id = f.settlement_id WHERE f.kingdom_id = ? AND f.kind = 'porto_aereo'").all(kid);
  const aircraft = db.prepare("SELECT * FROM aircraft WHERE kingdom_id = ? AND status != 'perdido' ORDER BY id DESC").all(kid).map(a => { const d = C.AIRCRAFT_TYPES[a.type]; const f = airFacs.find(x => x.id === a.facility_id); return { id: a.id, name: a.name, type: a.type, typeName: d.name, icon: d.icon, capacity: d.capacity, condition: Math.round(a.condition), status: a.status, mission: a.mission ? C.AIR_MISSIONS[a.mission].name : null, daysLeft: a.mission_end ? Math.max(0, a.mission_end - day) : null, base: f ? f.sname : '?' }; });
  const companies = db.prepare('SELECT * FROM transport_companies WHERE kingdom_id = ? ORDER BY (status = ?) DESC, id DESC LIMIT 20').all(kid, 'ativa').map(c => { const d = C.COMPANY_KINDS[c.kind]; return { id: c.id, name: c.name, kind: c.kind, kindName: d.name, icon: d.icon, capital: Math.round(c.capital), vehicles: c.vehicles, status: c.status, profitTotal: Math.round(c.profit_total), lastProfit: Math.round(c.last_profit), contracts: c.contracts, losingStreak: c.losing_streak }; });
  const disputes = db.prepare('SELECT * FROM route_disputes WHERE kingdom_id = ? ORDER BY (status = ?) DESC, id DESC LIMIT 15').all(kid, 'pendente').map(d => { const ai = aiRow(d.ai_kingdom_id); return { id: d.id, aiId: d.ai_kingdom_id, aiName: ai ? ai.name : '?', kind: d.kind, kindName: C.DISPUTE_KINDS[d.kind].name, icon: C.DISPUTE_KINDS[d.kind].icon, desc: C.DISPUTE_KINDS[d.kind].desc, status: d.status, toll: d.toll_pct, daysLeft: d.status === 'pendente' ? Math.max(0, d.deadline_day - day) : (d.until_day ? Math.max(0, d.until_day - day) : 0), outcome: d.outcome }; });
  const armies = db.prepare('SELECT * FROM armies WHERE kingdom_id = ?').all(kid).map(a => {
    const target = armyTarget(a); const lf = target ? logisticsFor(kid, target) : null;
    return { id: a.id, name: a.name, status: a.status, supplies: Math.round(a.supplies), morale: Math.round(a.morale), inCampaign: a.status !== 'em_casa', plan: lf };
  });
  const convoys = db.prepare('SELECT * FROM supply_convoys WHERE kingdom_id = ? ORDER BY id DESC LIMIT 10').all(kid).map(c => { const a = db.prepare('SELECT name FROM armies WHERE id = ?').get(c.army_id); return { id: c.id, army: a ? a.name : '?', vehicles: c.vehicles, status: c.status, elapsed: c.elapsed, travelDays: c.travel_days, lossPct: Math.round(c.loss_pct), security: Math.round(c.security), securityLabel: C.secLabel(c.security), log: JSON.parse(c.log_json) }; });
  const warAis = db.prepare('SELECT a.id, a.name, a.infra_level FROM diplomacy_relations r JOIN ai_kingdoms a ON a.id = r.ai_kingdom_id WHERE r.kingdom_id = ? AND r.at_war = 1').all(kid).map(a => ({ id: a.id, name: a.name, infraLevel: Math.round(a.infra_level) }));
  const st = h.stateOf(kid);
  return {
    airFacilities: airFacs.map(f => ({ id: f.id, city: f.sname, level: f.level, status: f.status, levelName: C.FACILITY_TYPES.porto_aereo.levelNames[Math.max(0, f.level - 1)], capacity: f.level * 3 })), aircraft,
    aircraftCatalog: Object.entries(C.AIRCRAFT_TYPES).map(([k, v]) => { const av = airAvailable(kid, v, null); return { key: k, name: v.name, icon: v.icon, capacity: v.capacity, speed: v.speed, crew: v.crew, maint: v.maint, cost: v.cost, minFacility: v.minFacility, fuel: v.fuel, locked: !av.ok, why: av.ok ? null : av.why }; }),
    airMissions: Object.entries(C.AIR_MISSIONS).map(([k, v]) => ({ key: k, ...v })),
    urban: urbanInfo(kid), companies, companyKinds: Object.entries(C.COMPANY_KINDS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, min: v.min, needsPort: !!v.needsPort, needsRail: !!v.needsRail })),
    freightDiscount: Math.round(freightDiscount(kid) * 100), buildDiscount: Math.round(Math.min(0.2, buildDiscount(kid)) * 100),
    disputes, supply: { armies, convoys, vehicleCost: C.SUPPLY_VEHICLE_COST, perVehicle: C.SUPPLY_PER_VEHICLE },
    war: { warAis, blockadeCost: 200 }, counterIntel: { level: st.counter_level, catchChance: counterChance(kid), spiesCaught: st.spies_caught, spyHits: st.spy_hits },
    spyMissions: Object.entries(C.INFRA_SPY_MISSIONS).map(([k, v]) => ({ key: k, ...v })),
    extraCounters: { blockadesDone: st.blockades_done, disputesWon: st.disputes_won, supplyConvoysDone: st.supply_convoys_done, airMissionsOk: st.air_missions_ok, aircraftLost: st.aircraft_lost, companyProfit: Math.round(st.company_profit) },
    techLevel: Math.floor(tl),
  };
}
function snapshot(kid) {
  const st = H().stateOf(kid);
  if (!st) return { infCanals: 0, infAircraft: 0, infCompanies: 0, infDisputesWon: 0, infSupply: 0, infBlockades: 0, infSpies: 0, infPublicTransport: 0, infRiverPorts: 0, infAirMissions: 0 };
  return {
    infCanals: db.prepare('SELECT COUNT(*) c FROM canal_segments WHERE kingdom_id = ?').get(kid).c, infAircraft: db.prepare("SELECT COUNT(*) c FROM aircraft WHERE kingdom_id = ? AND status != 'perdido'").get(kid).c,
    infCompanies: activeCompanies(kid).length, infDisputesWon: st.disputes_won, infSupply: st.supply_convoys_done, infBlockades: st.blockades_done, infSpies: st.spies_caught,
    infPublicTransport: db.prepare("SELECT COALESCE(MAX(level),0) m FROM facilities WHERE kingdom_id = ? AND kind = 'transporte_publico' AND status = 'ativo'").get(kid).m,
    infRiverPorts: db.prepare("SELECT COUNT(*) c FROM ports WHERE kingdom_id = ? AND kind = 'rio' AND status = 'ativo'").get(kid).c, infAirMissions: st.air_missions_ok,
  };
}

module.exports = {
  buildAircraft, sendAirMission, repairAircraft, foundCompany, investCompany, liquidateCompany, freightDiscount, buildDiscount,
  resolveDispute, tollFor, isBlocked, sendSupplyConvoy, blockadeRoutes, supplyDrainMult, repairPort, setCounterIntel, spyOnInfra, getTile,
  advanceDay, cycle, modifiers, overview, snapshot, urbanInfo, logisticsFor,
};
