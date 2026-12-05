require('../database/dev');
// game/pressureExtra.js — Etapa 118: AMEAÇAS DAS ERAS 4 E 5 e COFRE EM DISPUTA (usos do ouro que competem entre si).
// Antes: a tensão tardia vinha só de guerras/incursões (Etapas 71 e 75) e o ouro, a partir da era 3, sobrava. Agora:
//  1) AMEAÇAS DE ERA: nas eras 4 e 5 surgem ameaças próprias (horda, armada pirata, grande peste, ultimato do hegemon, revolta das províncias).
//     Cada uma abre uma janela de 20 dias e exige UMA escolha: pagar tributo (ouro) OU resistir (força do exército ou ordem pública).
//     Ignorar também é uma escolha: o dano cai inteiro e pode custar uma região de fronteira. Todo resultado tem sorteio d100 visível.
//  2) COFRE EM DISPUTA: gastar ouro em rivais compete com tributo, mercenários e obras: INCITAR REBELIÃO num rival (ele fica ocupado e menos agressivo
//     contra você por 40 dias; se for descoberto, fica mais agressivo) e COMPRAR INFLUÊNCIA na corte (confiança e respeito). Custos escalam com o tamanho do reino.
// Flags de teste: KOT_ERA_AMEACA=sempre|nunca (sempre = uma ameaça na próxima verificação, com era mínima 1).
const db = require('../database/db');

const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const notif = (list, icon, category, message) => { if (list) list.push({ icon, category, message }); };
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const envOf = (n) => process.env[n];
function hist(kid, day, icon, title) { db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, E().getYear(day), icon, title, 'ameaca'); }

const THREAT_WINDOW = 20; const THREAT_GAP = 40; const OP_COOLDOWN = 30; const OP_DURATION = 40;
// kind: força = o exército resiste; ordem = a estabilidade resiste. dmg: estabilidade, felicidade, % do ouro (teto), chance de perder região.
const THREATS = {
  horda: { name: 'Horda das Estepes', icon: '🐎', resist: 'forca', minEra: 4, text: 'Uma horda cruza a fronteira, queimando aldeias e exigindo passagem.', dmg: { stab: 9, hap: 4, goldPct: 0.12, tile: 0.3 } },
  armada: { name: 'Armada Pirata', icon: '🏴‍☠️', resist: 'forca', minEra: 4, text: 'Uma armada pirata bloqueia os portos e saqueia os armazéns.', dmg: { stab: 4, hap: 2, goldPct: 0.25, tile: 0 } },
  peste: { name: 'A Grande Peste', icon: '☠️', resist: 'ordem', minEra: 4, text: 'Uma peste vinda do além-mar esvazia as ruas; só a ordem pública segura o povo.', dmg: { stab: 5, hap: 9, goldPct: 0.08, tile: 0 } },
  ultimato: { name: 'Ultimato do Hegemon', icon: '📜', resist: 'forca', minEra: 5, text: 'O maior reino exige vassalagem e tributo, com exércitos na fronteira.', dmg: { stab: 12, hap: 3, goldPct: 0.15, tile: 0.4 } },
  provincias: { name: 'Revolta das Províncias', icon: '🔥', resist: 'ordem', minEra: 5, text: 'Províncias distantes se recusam a obedecer e queimam os coletores.', dmg: { stab: 14, hap: 6, goldPct: 0.1, tile: 0 } },
};
const OPS = {
  rebeliao: { name: 'Incitar rebelião', icon: '🔥', base: 1500, desc: 'Paga agitadores no reino rival: por 40 dias ele fica ocupado e muito menos agressivo contra você. Se for descoberto, fica 50% mais agressivo.' },
  influencia: { name: 'Comprar influência', icon: '🪙', base: 1000, desc: 'Presenteia nobres da corte rival: confiança +8 e respeito +6. Se falhar, o ouro some e a confiança cai 3.' },
};

const popOf = (kid) => { try { return (db.prepare('SELECT total t FROM population WHERE kingdom_id = ?').get(kid) || { t: 1000 }).t; } catch (_e) { __kotDev(_e); return 1000; } };
const sizeMult = (kid) => Math.min(25, Math.max(1, popOf(kid) / 2000));
const eraOf = (kid) => { try { return require('./campaignEngine').ensureState(kid).era || 1; } catch (_e) { __kotDev(_e); return 1; } };
const diffOf = (kid) => { try { const C = require('./campaignCatalog'); return (C.DIFFICULTIES[require('./campaignEngine').ensureState(kid).difficulty] || C.DIFFICULTIES.normal).crisisMult || 1; } catch (_e) { __kotDev(_e); return 1; } };
const goldOf = (kid) => db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
function spend(kid, cost) { const g = goldOf(kid); if (g < cost) throw new Error(`Custa 💰 ${cost} (você tem ${Math.floor(g)}): faltam ${Math.ceil(cost - g)}.`); E().applyEffectToKingdom(kid, { gold: -cost }); }

// força do exército (ataque+defesa)/2 das unidades possuídas, com a tecnologia militar
function armyScore(kid) {
  const Units = require('./militaryUnitsCatalog'); let s = 0;
  for (const r of db.prepare('SELECT unit_key, quantity FROM army_units WHERE kingdom_id = ?').all(kid)) { let u = null; try { u = Units.getUnit(r.unit_key); } catch (_e) { __kotDev(_e); u = null; } if (u) s += ((u.attack || 0) + (u.defense || 0)) / 2 * r.quantity; }
  let tm = 1; try { tm = require('./militaryEngine').techMult(kid); } catch (_e) { __kotDev(_e); tm = 1; }
  return Math.round(s * tm);
}
const threatPower = (kid, era) => Math.round(250 * Math.max(1, era - 3) * (1 + popOf(kid) / 8000));
const tributeCost = (kid, era) => Math.round(400 * sizeMult(kid) * Math.max(1, era - 3));
const opCost = (kid, key) => Math.round(OPS[key].base * Math.min(10, Math.max(1, popOf(kid) / 3000)));
function forceChance(kid, th) { const ratio = armyScore(kid) / Math.max(1, th.power); return clamp(Math.round(50 + (ratio - 1) * 40), 10, 90); }
function orderChance(kid) { const st = (db.prepare('SELECT stability s FROM kingdoms WHERE id = ?').get(kid) || { s: 50 }).s; return clamp(Math.round(45 + (st - 50) * 0.5), 10, 85); }
const resistChance = (kid, th) => (THREATS[th.kind].resist === 'forca' ? forceChance(kid, th) : orderChance(kid));

// ---------------------------------------------------------------- AMEAÇAS
function openThreat(kid) { return db.prepare("SELECT * FROM era_threats WHERE kingdom_id = ? AND status = 'aberta' ORDER BY id DESC LIMIT 1").get(kid); }
function spawn(kid, day, notifications) {
  const era = Math.max(eraOf(kid), envOf('KOT_ERA_AMEACA') === 'sempre' ? 4 : 1);
  const kinds = Object.entries(THREATS).filter(([, t]) => t.minEra <= era).map(([k]) => k); if (!kinds.length) return null;
  const kind = pick(kinds); const t = THREATS[kind]; const power = threatPower(kid, era);
  const id = db.prepare("INSERT INTO era_threats (kingdom_id, kind, era, power, day, deadline_day, status) VALUES (?,?,?,?,?,?, 'aberta')").run(kid, kind, era, power, day, day + THREAT_WINDOW).lastInsertRowid;
  const msg = `${t.icon} AMEAÇA: ${t.name}! ${t.text} Você tem ${THREAT_WINDOW} dias para decidir: pagar tributo (💰 ${tributeCost(kid, era)}) ou resistir (${t.resist === 'forca' ? `força do exército contra ${power}` : 'ordem pública'}). Ignorar custa caro. Veja a aba Mundo → Ameaças.`;
  hist(kid, day, t.icon, msg); notif(notifications, t.icon, 'alert', msg); return id;
}
function suffer(kid, th, factor, day, notifications, how) {
  const t = THREATS[th.kind]; const eraMul = 1 + 0.2 * Math.max(0, th.era - 4); const gold = goldOf(kid);
  const stab = Math.round(t.dmg.stab * eraMul * factor); const hap = Math.round(t.dmg.hap * eraMul * factor); const lost = Math.round(Math.min(gold * t.dmg.goldPct * factor, 30000 * Math.max(1, th.era - 3)));
  E().applyEffectToKingdom(kid, { stability: -stab, happiness: -hap, gold: -lost });
  let tileTxt = ''; const pTile = t.dmg.tile * factor;
  if (pTile > 0) { const roll = ri(1, 100); const ch = Math.round(pTile * 100);
    if (roll <= ch) { try { const ai = db.prepare('SELECT * FROM ai_kingdoms WHERE id IN (SELECT DISTINCT owner_ai_kingdom_id FROM territories WHERE owner_ai_kingdom_id IS NOT NULL) ORDER BY tech_level DESC LIMIT 1').get(); const lt = ai && require('./militaryEngine').loseBorderTerritory(kid, ai); tileTxt = lt ? ` Perdeu a região (${lt.row + 1},${lt.col + 1}) para ${ai.name} (sorteio ${roll} ≤ ${ch}%).` : ` Uma região quase caiu (sorteio ${roll} ≤ ${ch}%), mas não havia fronteira a tomar.`; } catch (_e) { __kotDev(_e); tileTxt = ''; } }
    else tileTxt = ` Nenhuma região foi tomada (sorteio ${roll} > ${ch}%).`; }
  const text = `${t.icon} ${t.name} — ${how}: −${stab} de estabilidade, −${hap} de felicidade, 💰 −${lost}.${tileTxt}`;
  hist(kid, day, t.icon, text); notif(notifications, t.icon, 'alert', text); return text;
}
function close(id, outcome) { db.prepare("UPDATE era_threats SET status = 'resolvida', outcome = ? WHERE id = ?").run(outcome, id); }

function respond(kid, id, response) {
  const th = db.prepare("SELECT * FROM era_threats WHERE id = ? AND kingdom_id = ? AND status = 'aberta'").get(id, kid); if (!th) throw new Error('Ameaça não encontrada ou já decidida.');
  const day = kDay(kid); const t = THREATS[th.kind]; const notes = [];
  if (response === 'tributo') {
    const cost = tributeCost(kid, th.era); spend(kid, cost); const ch = 75; const roll = ri(1, 100);
    if (roll <= ch) { const text = `${t.icon} Você pagou 💰 ${cost} a ${t.name}: a ameaça se retirou (sorteio ${roll} ≤ ${ch}%).`; hist(kid, day, t.icon, text); close(id, 'tributo: evitada'); return { ok: true, success: true, roll, chance: ch, message: text }; }
    const dmg = suffer(kid, th, 0.5, day, notes, `o tributo de 💰 ${cost} não bastou (sorteio ${roll} > ${ch}%); metade do dano`); close(id, 'tributo: falhou'); return { ok: true, success: false, roll, chance: ch, message: dmg };
  }
  if (response === 'resistir') {
    const ch = resistChance(kid, th); const roll = ri(1, 100);
    if (roll <= ch) {
      const gain = t.resist === 'forca' ? { stability: 3, gold: Math.round(th.power * 0.5) } : { stability: 4, happiness: 3 }; E().applyEffectToKingdom(kid, gain);
      const text = `${t.icon} Você resistiu a ${t.name} (sorteio ${roll} ≤ ${ch}%): ${t.resist === 'forca' ? `butim de 💰 ${gain.gold}` : 'o povo reconhece a firmeza'}, estabilidade +${gain.stability}.`; hist(kid, day, t.icon, text); close(id, 'resistência: vitória'); return { ok: true, success: true, roll, chance: ch, message: text };
    }
    if (t.resist === 'forca') db.prepare('UPDATE army_units SET quantity = MAX(0, CAST(quantity * 0.92 AS INTEGER)) WHERE kingdom_id = ?').run(kid);
    const dmg = suffer(kid, th, 0.7, day, notes, `a resistência falhou (sorteio ${roll} > ${ch}%)${t.resist === 'forca' ? ', o exército perdeu 8%' : ''}; 70% do dano`); close(id, 'resistência: derrota'); return { ok: true, success: false, roll, chance: ch, message: dmg };
  }
  throw new Error('Resposta inválida (use "tributo" ou "resistir").');
}

// ---------------------------------------------------------------- COFRE: operações em reinos rivais
function opsView(kid, day) {
  return db.prepare('SELECT id, name, personality, tech_level FROM ai_kingdoms ORDER BY id').all().map((ai) => {
    const active = db.prepare("SELECT * FROM rival_ops WHERE kingdom_id = ? AND ai_id = ? AND kind IN ('rebeliao','descoberto') AND until_day > ? ORDER BY id DESC LIMIT 1").get(kid, ai.id, day);
    const last = db.prepare("SELECT MAX(day) d FROM rival_ops WHERE kingdom_id = ? AND ai_id = ? AND kind IN ('rebeliao','descoberto','influencia')").get(kid, ai.id).d;
    return { aiId: ai.id, name: ai.name, personality: ai.personality, cooldown: last ? Math.max(0, OP_COOLDOWN - (day - last)) : 0, effect: active ? { kind: active.kind, daysLeft: active.until_day - day } : null,
      rebeliao: { cost: opCost(kid, 'rebeliao'), chance: rebelChance(ai) }, influencia: { cost: opCost(kid, 'influencia'), chance: 60 } };
  });
}
const rebelChance = (ai) => clamp(45 + ({ mercantil: 5, diplomatico: 0, expansionista: -3, militarista: -5, isolacionista: -10 }[ai.personality] || 0), 15, 80);
function rivalOp(kid, aiId, op) {
  const ai = db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(aiId); if (!ai) throw new Error('Reino não encontrado.'); if (!OPS[op]) throw new Error('Operação inválida.');
  const day = kDay(kid); const last = db.prepare("SELECT MAX(day) d FROM rival_ops WHERE kingdom_id = ? AND ai_id = ? AND kind IN ('rebeliao','descoberto','influencia')").get(kid, aiId).d;
  if (last && day - last < OP_COOLDOWN) throw new Error(`Espere ${OP_COOLDOWN - (day - last)} dia(s) antes de nova operação em ${ai.name}.`);
  const cost = opCost(kid, op); spend(kid, cost); const Dip = require('./diplomacyEngine'); const roll = ri(1, 100);
  if (op === 'influencia') { const ch = 60;
    if (roll <= ch) { Dip.adjustRelation(kid, aiId, { trust: 8, respect: 6 }); db.prepare("INSERT INTO rival_ops (kingdom_id, ai_id, kind, day, until_day, roll, chance, result) VALUES (?,?,?,?,?,?,?, 'ok')").run(kid, aiId, 'influencia', day, day, roll, ch); const m = `🪙 Os nobres de ${ai.name} aceitaram seu ouro (💰 ${cost}): confiança +8, respeito +6 (sorteio ${roll} ≤ ${ch}%).`; hist(kid, day, '🪙', m); return { ok: true, success: true, roll, chance: ch, message: m }; }
    Dip.adjustRelation(kid, aiId, { trust: -3 }); db.prepare("INSERT INTO rival_ops (kingdom_id, ai_id, kind, day, until_day, roll, chance, result) VALUES (?,?,?,?,?,?,?, 'falha')").run(kid, aiId, 'influencia', day, day, roll, ch); const m = `🪙 A corte de ${ai.name} recusou o ouro (💰 ${cost} perdidos; sorteio ${roll} > ${ch}%): confiança −3.`; hist(kid, day, '🪙', m); return { ok: true, success: false, roll, chance: ch, message: m };
  }
  const ch = rebelChance(ai);
  if (roll <= ch) { db.prepare("INSERT INTO rival_ops (kingdom_id, ai_id, kind, day, until_day, roll, chance, result) VALUES (?,?,?,?,?,?,?, 'ok')").run(kid, aiId, 'rebeliao', day, day + OP_DURATION, roll, ch); const m = `🔥 Agitadores pagos (💰 ${cost}) incendiaram ${ai.name}: por ${OP_DURATION} dias o reino está ocupado e menos agressivo contra você (sorteio ${roll} ≤ ${ch}%).`; hist(kid, day, '🔥', m); return { ok: true, success: true, roll, chance: ch, message: m }; }
  Dip.adjustRelation(kid, aiId, { trust: -12, respect: -5 }); db.prepare("INSERT INTO rival_ops (kingdom_id, ai_id, kind, day, until_day, roll, chance, result) VALUES (?,?,?,?,?,?,?, 'falha')").run(kid, aiId, 'descoberto', day, day + OP_DURATION, roll, ch);
  const m = `🔥 A trama contra ${ai.name} foi DESCOBERTA (💰 ${cost} perdidos; sorteio ${roll} > ${ch}%): confiança −12, respeito −5 e agressividade +50% por ${OP_DURATION} dias.`; hist(kid, day, '🔥', m); return { ok: true, success: false, roll, chance: ch, message: m };
}
// multiplicador de agressividade da IA contra o jogador (usado por worldAI.aggressionFactor)
function aggressionMult(kid, aiId) {
  try { const day = kDay(kid); const r = db.prepare("SELECT kind FROM rival_ops WHERE kingdom_id = ? AND ai_id = ? AND kind IN ('rebeliao','descoberto') AND until_day > ? ORDER BY id DESC LIMIT 1").get(kid, aiId, day); return r ? (r.kind === 'rebeliao' ? 0.4 : 1.5) : 1; } catch (_e) { __kotDev(_e); return 1; }
}

// ---------------------------------------------------------------- ciclo diário
function advanceDay(kid, day, notifications) {
  const open = openThreat(kid);
  if (open && day >= open.deadline_day) { const dmg = suffer(kid, open, 1, day, notifications, 'ignorada: dano total'); close(open.id, 'ignorada'); void dmg; return; }
  if (open || day % 15 !== 0 || envOf('KOT_ERA_AMEACA') === 'nunca') return;
  const sempre = envOf('KOT_ERA_AMEACA') === 'sempre'; const era = eraOf(kid); if (!sempre && era < 4) return;
  const last = db.prepare('SELECT MAX(day) d FROM era_threats WHERE kingdom_id = ?').get(kid).d; if (last && day - last < THREAT_GAP) return;
  const p = (era >= 5 ? 0.2 : 0.12) * clamp(diffOf(kid), 0.3, 1.9); if (sempre || rnd() < p) spawn(kid, day, notifications);
}

function overview(kid) {
  const day = kDay(kid); const era = eraOf(kid); const th = openThreat(kid); const ten = (() => { try { return require('./diplomacyEngine').tensionOf(kid); } catch (_e) { __kotDev(_e); return null; } })();
  const cur = th ? (() => { const t = THREATS[th.kind]; return { id: th.id, kind: th.kind, name: t.name, icon: t.icon, text: t.text, resist: t.resist, power: th.power, daysLeft: Math.max(0, th.deadline_day - day),
    tribute: { cost: tributeCost(kid, th.era), chance: 75 }, resistOption: { chance: resistChance(kid, th), label: t.resist === 'forca' ? `Resistir com o exército (força ${armyScore(kid)} contra ${th.power})` : 'Resistir com a ordem pública (estabilidade)' },
    damage: { stability: t.dmg.stab, happiness: t.dmg.hap, goldPct: Math.round(t.dmg.goldPct * 100), tilePct: Math.round(t.dmg.tile * 100) } }; })() : null;
  const past = db.prepare("SELECT id, kind, era, day, outcome FROM era_threats WHERE kingdom_id = ? AND status = 'resolvida' ORDER BY id DESC LIMIT 10").all(kid).map((r) => ({ ...r, name: THREATS[r.kind].name, icon: THREATS[r.kind].icon }));
  return { era, active: era >= 4, nextCheck: 15 - (day % 15), threat: cur, past, tension: ten && { era: ten.era, eraMult: ten.eraMult, dominance: Math.round(ten.dom * 100) / 100 }, gold: Math.floor(goldOf(kid)), ops: OPS, rivals: opsView(kid, day), catalog: Object.entries(THREATS).map(([k, t]) => ({ key: k, name: t.name, icon: t.icon, minEra: t.minEra, resist: t.resist })) };
}

module.exports = { THREATS, OPS, advanceDay, respond, rivalOp, aggressionMult, overview, openThreat, tributeCost, opCost, armyScore };
