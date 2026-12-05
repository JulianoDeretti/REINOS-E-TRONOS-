require('../database/dev');
// game/religionExtra.js — Etapa 115: FÉ POR FAMÍLIA E CIDADE, 25 PROFISSÕES RELIGIOSAS como personagens, GUERRA SANTA e
// BÊNÇÃOS DE BATALHA, CISMAS CRIADOS POR IAs, FESTIVAIS, PEREGRINAÇÕES e LIVRO-CAIXA do tesouro (cada linha detalhável).
// Estende religionEngine.js (não o substitui). Todo resultado tem sorteio visível; nada é automático.
const db = require('../database/db');
const Cult = require('./cultureCatalog');

const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const kingdomDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const envOf = (n) => process.env[n];
function hist(kid, day, icon, title) { db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, E().getYear(day), icon, title, 'religiao'); }
function ledger(kid, day, kind, amount, label) { db.prepare('INSERT INTO religion_ledger (kingdom_id, day, kind, amount, label) VALUES (?,?,?,?,?)').run(kid, day, kind, Math.round(amount), label); }
function spend(kid, cost) {
  if (!cost) return;
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
  if (gold < cost) throw new Error(`Esta ação custa 💰 ${cost} (você tem ${Math.floor(gold)}): faltam ${Math.ceil(cost - gold)}.`);
  E().applyEffectToKingdom(kid, { gold: -cost });
}
const qtyOf = (q, max) => Math.max(1, Math.min(max, Math.floor(Number(q)) || 1));
const stateRel = (kid) => db.prepare('SELECT * FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid);
const needState = (kid) => { const r = stateRel(kid); if (!r) throw new Error('Escolha primeiro uma religião de Estado (aba Religiões).'); return r; };
const relState = (kid) => { db.prepare('INSERT OR IGNORE INTO religion_state (kingdom_id) VALUES (?)').run(kid); return db.prepare('SELECT * FROM religion_state WHERE kingdom_id = ?').get(kid); };
const faithName = (key) => { const c = Cult.RELIGIONS.find((x) => x.key === key); return c ? c.name : (key || 'fé desconhecida'); };

// ------------------------------------------------------------------
// 1. PROFISSÕES RELIGIOSAS (25) como personagens
// ------------------------------------------------------------------
// fx: efeito a cada 5 dias, multiplicado pela piedade (0–1). conv = fervor da religião; cult = reduz cultos secretos.
const PROFESSIONS = {
  sacerdote: { name: 'Sacerdote', icon: '⛪', fx: { stability: 0.06 }, desc: 'Conduz os ritos diários e mantém a ordem.' },
  monge: { name: 'Monge', icon: '🧘', fx: { happiness: 0.05 }, desc: 'Vive em oração e dá exemplo ao povo.' },
  freira: { name: 'Freira', icon: '🕊️', fx: { happiness: 0.04 }, desc: 'Cuida dos doentes e dos órfãos.' },
  abade: { name: 'Abade', icon: '🏛️', fx: { stability: 0.05, gold: 1 }, desc: 'Dirige um mosteiro e suas terras.' },
  bispo: { name: 'Bispo', icon: '👑', fx: { stability: 0.09, gold: -1 }, desc: 'Autoridade regional; custa caro e dá estabilidade.' },
  inquisidor: { name: 'Inquisidor', icon: '🔥', fx: { stability: 0.03, happiness: -0.04, cult: 3 }, desc: 'Caça cultos e heresias, e assusta o povo.' },
  exorcista: { name: 'Exorcista', icon: '✝️', fx: { happiness: 0.02, cult: 2 }, desc: 'Combate o que a fé chama de possessões.' },
  missionario: { name: 'Missionário', icon: '🧳', fx: { conv: 0.6 }, desc: 'Leva a doutrina a quem ainda não a conhece.' },
  profeta: { name: 'Profeta', icon: '🌟', fx: { conv: 0.5, happiness: 0.03 }, desc: 'Anuncia visões; inspira e inquieta.' },
  oraculo: { name: 'Oráculo', icon: '🔮', fx: { stability: 0.04, happiness: 0.02 }, desc: 'Interpreta presságios para o governante.' },
  curandeiro: { name: 'Curandeiro sagrado', icon: '🌿', fx: { happiness: 0.06 }, desc: 'Cura com ervas, rezas e imposição de mãos.' },
  paladino: { name: 'Paladino', icon: '🛡️', fx: { stability: 0.07 }, desc: 'Cavaleiro consagrado que protege os templos.' },
  cruzado: { name: 'Cruzado', icon: '⚔️', fx: { stability: 0.04, conv: 0.3 }, desc: 'Guerreiro da fé, forte em guerras santas.' },
  eremita: { name: 'Eremita', icon: '⛰️', fx: { happiness: 0.03, conv: 0.2 }, desc: 'Vive só na montanha; o povo o procura em busca de conselho.' },
  peregrino: { name: 'Peregrino guia', icon: '🥾', fx: { gold: 2 }, desc: 'Conduz romarias e atrai viajantes que gastam ouro.' },
  esmoler: { name: 'Esmoler', icon: '🪙', fx: { happiness: 0.08, gold: -1.5 }, desc: 'Distribui esmolas: o povo ama, o tesouro sente.' },
  escriba: { name: 'Escriba sagrado', icon: '📜', fx: { gold: 1.2, conv: 0.1 }, desc: 'Copia textos e vende cópias devotas.' },
  cronista: { name: 'Cronista da fé', icon: '📖', fx: { stability: 0.03, conv: 0.2 }, desc: 'Registra milagres e consolida a tradição.' },
  cantor: { name: 'Cantor do coro', icon: '🎶', fx: { happiness: 0.05 }, desc: 'Seus hinos enchem os templos.' },
  sacristao: { name: 'Sacristão', icon: '🔔', fx: { stability: 0.02, gold: 0.5 }, desc: 'Cuida das alfaias e do dinheiro do culto.' },
  construtor: { name: 'Mestre de templos', icon: '🧱', fx: { gold: 1, stability: 0.02 }, desc: 'Conserva os templos e economiza reparos.' },
  druida: { name: 'Druida', icon: '🌳', fx: { happiness: 0.04, gold: 0.5 }, desc: 'Guardião dos bosques e das estações.' },
  xama: { name: 'Xamã', icon: '🥁', fx: { happiness: 0.04, conv: 0.2 }, desc: 'Fala com os espíritos dos antepassados.' },
  anciao: { name: 'Ancião do culto', icon: '🧓', fx: { stability: 0.05 }, desc: 'Guardião da memória e árbitro de disputas.' },
  martir_vivo: { name: 'Pregador perseguido', icon: '🩸', fx: { conv: 0.5, stability: -0.03 }, desc: 'Sofre pela fé; ganha seguidores e gera atrito.' },
};
const PROF_KEYS = Object.keys(PROFESSIONS);
const FIG_MAX = 12;
const NAMES_M = ['Aurelio', 'Benedito', 'Cassian', 'Dorian', 'Elias', 'Fabrício', 'Gaspar', 'Hilário', 'Isidoro', 'Jonas', 'Lucano', 'Mateus'];
const NAMES_F = ['Ágata', 'Berta', 'Clara', 'Dalila', 'Eulália', 'Fausta', 'Gertrudes', 'Helena', 'Irene', 'Júlia', 'Lúcia', 'Marta'];
const figName = () => (rnd() < 0.5 ? `Irmão ${pick(NAMES_M)}` : `Irmã ${pick(NAMES_F)}`);
function figures(kid) { return db.prepare("SELECT * FROM religious_figures WHERE kingdom_id = ? AND status = 'ativo' ORDER BY piety DESC").all(kid); }
function addFigure(kid, day, profession, piety) {
  const st = stateRel(kid);
  const name = figName(); const id = db.prepare('INSERT INTO religious_figures (kingdom_id, religion_id, name, profession, piety, age, day) VALUES (?,?,?,?,?,?,?)').run(kid, st ? st.id : null, name, profession, piety, ri(24, 62), day).lastInsertRowid;
  return { id, name };
}
function consecrate(kid, profession, qty) {
  const st = needState(kid); const P = PROFESSIONS[profession]; if (!P) throw new Error('Profissão desconhecida.');
  const n = qtyOf(qty, 5); const day = kingdomDay(kid); const room = FIG_MAX - figures(kid).length;
  if (room <= 0) throw new Error(`O clero já tem ${FIG_MAX} figuras ativas: espere alguém partir.`);
  const cnt = Math.min(n, room); const cost = 100 * cnt; spend(kid, cost); ledger(kid, day, 'consagracao', -cost, `Consagrar ${cnt} ${P.name}`);
  const chance = clamp(Math.round(55 + st.fervor * 0.3), 40, 90); const out = []; let ok = 0;
  for (let i = 0; i < cnt; i++) { const roll = ri(1, 100); if (roll <= chance) { const f = addFigure(kid, day, profession, ri(50, 85)); ok++; out.push(`${f.name} aceitou (sorteio ${roll} ≤ ${chance}%)`); } else out.push(`ninguém digno aceitou o chamado (sorteio ${roll} > ${chance}%)`); }
  if (ok) hist(kid, day, P.icon, `${ok} novo(s) ${P.name} servem a ${st.name}.`);
  return { message: `Consagração (💰 ${cost}): ${out.join('; ')}.` };
}
function figuresTick(kid, day, notifications) {
  const st = stateRel(kid); if (!st) return;
  const list = figures(kid);
  const p = envOf('KOT_REL_FIGURA') === 'sempre' ? 1 : (st.fervor >= 35 ? 0.1 : 0.03);
  if (list.length < FIG_MAX && rnd() < p) {
    const prof = pick(PROF_KEYS); const f = addFigure(kid, day, prof, ri(45, 80)); const P = PROFESSIONS[prof];
    const t = `${P.icon} ${f.name} surgiu como ${P.name} de ${st.name}.`; hist(kid, day, P.icon, t); notif(notifications, P.icon, 'info', t);
  }
  const fx = { stability: 0, happiness: 0, gold: 0 }; let conv = 0; let cultHit = 0;
  for (const f of list) {
    const P = PROFESSIONS[f.profession]; if (!P) continue; const k = f.piety / 100;
    for (const key of ['stability', 'happiness', 'gold']) if (P.fx[key]) fx[key] += P.fx[key] * k;
    conv += (P.fx.conv || 0) * k; cultHit += (P.fx.cult || 0) * k;
    const aged = ri(0, 4) === 0; if (aged) db.prepare('UPDATE religious_figures SET age = age + 1 WHERE id = ?').run(f.id);
    if (rnd() < 0.004 + Math.max(0, f.age - 60) * 0.0015) {
      db.prepare("UPDATE religious_figures SET status = 'falecido', death_day = ? WHERE id = ?").run(day, f.id);
      const t = `${f.name} (${P.name}) faleceu aos ${f.age} anos.`; hist(kid, day, '🕯️', t); notif(notifications, '🕯️', 'info', t);
    }
  }
  if (fx.stability || fx.happiness || fx.gold) E().applyEffectToKingdom(kid, { stability: fx.stability, happiness: fx.happiness, gold: Math.round(fx.gold * 10) / 10 });
  if (conv) db.prepare('UPDATE religions SET fervor = MIN(100, fervor + ?) WHERE id = ?').run(conv * 0.3, st.id);
  if (cultHit) db.prepare("UPDATE secret_cults SET members = MAX(0, members - ?) WHERE kingdom_id = ? AND status = 'oculto'").run(Math.round(cultHit), kid);
}

// ------------------------------------------------------------------
// 2. FÉ POR FAMÍLIA E POR CIDADE
// ------------------------------------------------------------------
function unitFaith(kid, kind, unitId) {
  const row = db.prepare('SELECT * FROM faith_units WHERE kind = ? AND unit_id = ?').get(kind, unitId);
  if (row) return { religionId: row.religion_id, fervor: row.fervor, explicit: true, lastTry: row.last_try };
  const st = stateRel(kid); return { religionId: st ? st.id : null, fervor: 50, explicit: false, lastTry: -999 };
}
function unitsView(kid) {
  const st = stateRel(kid); const rel = db.prepare("SELECT id, name, symbol, share FROM religions WHERE kingdom_id = ? AND status != 'extinta'").all(kid); const R = Object.fromEntries(rel.map((r) => [r.id, r]));
  const day = kingdomDay(kid);
  const mk = (kind, id, name, extra) => { const f = unitFaith(kid, kind, id); const r = R[f.religionId]; return { kind, id, name, ...extra, religionId: f.religionId, religion: r ? `${r.symbol} ${r.name}` : 'sem fé definida', fervor: Math.round(f.fervor), dissident: !!(st && f.religionId && f.religionId !== st.id), cooldown: Math.max(0, 20 - (day - f.lastTry)) }; };
  const families = db.prepare("SELECT id, name, is_royal FROM families WHERE kingdom_id = ? AND status = 'ativa' ORDER BY is_royal DESC, prestige DESC").all(kid).map((f) => mk('familia', f.id, `Casa ${f.name}`, { royal: !!f.is_royal }));
  const cities = db.prepare('SELECT id, name, is_capital FROM settlements WHERE kingdom_id = ? ORDER BY is_capital DESC, id').all(kid).map((c) => mk('cidade', c.id, c.name, { capital: !!c.is_capital }));
  const CE = require('./cityEngine'); const Bl = require('./buildingsCatalog'); const zoneKeys = Object.keys(CE.ZONES); const bairros = [];
  for (const c of db.prepare('SELECT id, name, is_capital, kingdom_id FROM settlements WHERE kingdom_id = ? ORDER BY is_capital DESC, id').all(kid)) {
    const rows = c.is_capital ? db.prepare('SELECT building_key FROM buildings WHERE kingdom_id = ? AND (settlement_id IS NULL OR settlement_id = ?)').all(kid, c.id) : db.prepare('SELECT building_key FROM buildings WHERE settlement_id = ?').all(c.id);
    const zs = new Set(); for (const r of rows) { try { zs.add(CE.zoneOf(Bl.getDef(r.building_key).category)); } catch (_e) { __kotDev(_e); /* edifício desconhecido */ } }
    for (const z of zoneKeys) if (zs.has(z)) bairros.push(mk('bairro', c.id * 10 + zoneKeys.indexOf(z), `${CE.ZONES[z].icon} Bairro ${CE.ZONES[z].name} de ${c.name}`, {}));
  }
  const people = db.prepare('SELECT id, name, role, icon FROM characters WHERE kingdom_id = ? ORDER BY id LIMIT 40').all(kid).map((c) => mk('pessoa', c.id, `${c.icon || '🧑'} ${c.name} (${c.role})`, {}));
  return { families, cities, bairros, people, religions: rel.map((r) => ({ id: r.id, name: `${r.symbol} ${r.name}`, share: Math.round(r.share) })) };
}
const CONV_COST = { familia: 60, cidade: 200, bairro: 90, pessoa: 30 };
function convertUnit(kid, kind, unitId, religionId) {
  if (!CONV_COST[kind]) throw new Error('Escolha uma pessoa, família, bairro ou cidade.');
  const target = db.prepare("SELECT * FROM religions WHERE id = ? AND kingdom_id = ? AND status != 'extinta'").get(religionId, kid); if (!target) throw new Error('Religião não encontrada.');
  const day = kingdomDay(kid); let label;
  if (kind === 'familia') { const f = db.prepare('SELECT * FROM families WHERE id = ? AND kingdom_id = ?').get(unitId, kid); if (!f) throw new Error('Família não encontrada.'); label = `Casa ${f.name}`; }
  else if (kind === 'pessoa') { const c = db.prepare('SELECT * FROM characters WHERE id = ? AND kingdom_id = ?').get(unitId, kid); if (!c) throw new Error('Pessoa não encontrada.'); label = c.name; }
  else if (kind === 'bairro') { const sid = Math.floor(unitId / 10); const c = db.prepare('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?').get(sid, kid); if (!c) throw new Error('Bairro não encontrado.'); const zk = Object.keys(require('./cityEngine').ZONES)[unitId % 10]; if (!zk) throw new Error('Bairro não encontrado.'); label = `Bairro ${require('./cityEngine').ZONES[zk].name} de ${c.name}`; }
  else { const c = db.prepare('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?').get(unitId, kid); if (!c) throw new Error('Cidade não encontrada.'); label = c.name; }
  const cur = unitFaith(kid, kind, unitId); if (cur.religionId === target.id) throw new Error(`${label} já segue ${target.name}.`);
  if (day - cur.lastTry < 20) throw new Error(`${label} ainda resiste à última tentativa: espere ${20 - (day - cur.lastTry)} dia(s).`);
  const cost = CONV_COST[kind]; spend(kid, cost); ledger(kid, day, 'conversao', -cost, `Converter ${label} a ${target.name}`);
  const chance = clamp(Math.round(35 + target.prestige * 0.4 + target.fervor * 0.25 - (cur.fervor - 50) * 0.3 + (kind === 'cidade' ? -8 : kind === 'bairro' ? -4 : kind === 'pessoa' ? 5 : 0)), 10, 90); const roll = ri(1, 100);
  db.prepare('INSERT OR IGNORE INTO faith_units (kingdom_id, kind, unit_id, religion_id, fervor, since_day, last_try) VALUES (?,?,?,?,?,?,?)').run(kid, kind, unitId, cur.religionId || target.id, cur.fervor, day, day);
  db.prepare('UPDATE faith_units SET last_try = ? WHERE kind = ? AND unit_id = ?').run(day, kind, unitId);
  if (roll > chance) { E().applyEffectToKingdom(kid, { stability: -0.3 }); return { message: `${label} recusou ${target.name} (sorteio ${roll} > ${chance}%). 💰 ${cost} perdidos e o clima azedou (estabilidade −0,3).` }; }
  db.prepare('UPDATE faith_units SET religion_id = ?, fervor = ?, since_day = ? WHERE kind = ? AND unit_id = ?').run(target.id, ri(45, 70), day, kind, unitId);
  const st = stateRel(kid); const sameState = st && st.id === target.id; let extra = '';
  if (kind === 'familia') { db.prepare('UPDATE families SET loyalty = MAX(0, MIN(100, loyalty + ?)) WHERE id = ?').run(sameState ? 4 : -2, unitId); extra = sameState ? ' A lealdade da casa subiu.' : ' A casa ficou menos leal por seguir outra fé.'; }
  else if (kind === 'pessoa') { db.prepare('UPDATE characters SET loyalty = MAX(0, MIN(100, loyalty + ?)) WHERE id = ?').run(sameState ? 5 : -4, unitId); extra = sameState ? ' A lealdade dela subiu.' : ' A lealdade dela caiu por seguir outra fé.'; }
  else if (kind === 'bairro') { db.prepare('UPDATE city_state SET happiness = MAX(0, MIN(100, happiness + ?)) WHERE settlement_id = ?').run(sameState ? 1.5 : -1.5, Math.floor(unitId / 10)); extra = sameState ? ' O bairro ficou mais feliz.' : ' O bairro se dividiu: felicidade local −1,5.'; }
  else { db.prepare('UPDATE city_state SET happiness = MAX(0, MIN(100, happiness + ?)) WHERE settlement_id = ?').run(sameState ? 3 : -3, unitId); extra = sameState ? ' A cidade ficou mais feliz.' : ' A cidade se dividiu: felicidade local −3.'; }
  hist(kid, day, target.symbol, `${label} converteu-se a ${target.name}.`);
  return { message: `${label} agora segue ${target.name} (sorteio ${roll} ≤ ${chance}%, 💰 ${cost}).${extra}` };
}
function faithUnitsTick(kid) {
  const st = stateRel(kid); if (!st) return; let dissidents = 0;
  for (const u of db.prepare('SELECT * FROM faith_units WHERE kingdom_id = ?').all(kid)) {
    const dis = u.religion_id !== st.id; if (dis) dissidents++;
    if (u.kind === 'familia') db.prepare('UPDATE families SET loyalty = MAX(0, MIN(100, loyalty + ?)) WHERE id = ?').run(dis ? -0.3 : 0.1, u.unit_id);
    else if (u.kind === 'pessoa') db.prepare('UPDATE characters SET loyalty = MAX(0, MIN(100, loyalty + ?)) WHERE id = ?').run(dis ? -0.2 : 0.05, u.unit_id);
    else if (u.kind === 'bairro') db.prepare('UPDATE city_state SET happiness = MAX(0, MIN(100, happiness + ?)) WHERE settlement_id = ?').run(dis ? -0.1 : 0.03, Math.floor(u.unit_id / 10));
    else db.prepare('UPDATE city_state SET happiness = MAX(0, MIN(100, happiness + ?)) WHERE settlement_id = ?').run(dis ? -0.2 : 0.05, u.unit_id);
  }
  if (dissidents) db.prepare('UPDATE religion_state SET tension = MIN(100, tension + ?) WHERE kingdom_id = ?').run(Math.min(1, dissidents * 0.05), kid);
}

// ------------------------------------------------------------------
// 3. GUERRA SANTA E BÊNÇÃOS DE BATALHA
// ------------------------------------------------------------------
const HOLY_DAYS = 60; const HOLY_COST = 250;
function activeHolyWar(kid) { return db.prepare("SELECT * FROM holy_wars WHERE kingdom_id = ? AND status = 'ativa' ORDER BY id DESC LIMIT 1").get(kid); }
function declareHolyWar(kid, aiId) {
  const st = needState(kid); if (activeHolyWar(kid)) throw new Error('Já existe uma guerra santa em curso.');
  const ai = db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(aiId); if (!ai) throw new Error('Reino não encontrado.');
  if (ai.faith_key && ai.faith_key === st.catalog_key) throw new Error(`${ai.name} segue a mesma fé: não há infiéis para combater.`);
  const day = kingdomDay(kid); spend(kid, HOLY_COST); ledger(kid, day, 'guerra_santa', -HOLY_COST, `Guerra santa contra ${ai.name}`);
  const rel = db.prepare('SELECT at_war FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, aiId);
  if (!rel || !rel.at_war) require('./diplomacyEngine').declareWar(kid, aiId);
  db.prepare('INSERT INTO holy_wars (kingdom_id, ai_id, start_day, end_day, zeal) VALUES (?,?,?,?,?)').run(kid, aiId, day, day + HOLY_DAYS, 50);
  db.prepare('UPDATE religion_state SET tension = MIN(100, tension + 4) WHERE kingdom_id = ?').run(kid);
  const t = `GUERRA SANTA: ${st.name} proclama cruzada contra ${ai.name} (${faithName(ai.faith_key)}). Dura ${HOLY_DAYS} dias.`; hist(kid, day, '⚔️', t);
  return { message: `${t} +${Math.round((holyMod(50) - 1) * 100)}% de força nas batalhas contra eles; o zelo cresce com o fervor. Custou 💰 ${HOLY_COST}.` };
}
const holyMod = (zeal) => 1 + 0.06 + clamp(zeal, 0, 100) * 0.0009;
function endHolyWar(kid) {
  const w = activeHolyWar(kid); if (!w) throw new Error('Não há guerra santa em curso.'); const day = kingdomDay(kid);
  db.prepare("UPDATE holy_wars SET status = 'encerrada', outcome = ? WHERE id = ?").run('Encerrada por decisão do governante.', w.id); E().applyEffectToKingdom(kid, { stability: 0.5 });
  hist(kid, day, '🕊️', 'A guerra santa foi encerrada pelo governante.'); return { message: 'Guerra santa encerrada (estabilidade +0,5). A guerra comum continua até a paz.' };
}
function holyWarsTick(kid, day, notifications) {
  const w = activeHolyWar(kid); if (!w) return; const st = stateRel(kid);
  const ai = db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(w.ai_id);
  const rel = db.prepare('SELECT at_war FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, w.ai_id);
  const peace = !rel || !rel.at_war;
  if (day >= w.end_day || peace) {
    const out = peace ? 'A paz foi assinada e a cruzada se desfez.' : 'Os 60 dias da cruzada se encerraram.';
    db.prepare("UPDATE holy_wars SET status = 'encerrada', outcome = ? WHERE id = ?").run(out, w.id); hist(kid, day, '🕊️', `Guerra santa contra ${ai ? ai.name : 'o inimigo'} terminou. ${out}`); notif(notifications, '🕊️', 'info', out); return;
  }
  db.prepare('UPDATE holy_wars SET zeal = MIN(100, zeal + ?) WHERE id = ?').run(st ? Math.max(0.5, st.fervor / 40) : 1, w.id);
  E().applyEffectToKingdom(kid, { stability: -0.1 }); if (st) db.prepare('UPDATE religions SET fervor = MIN(100, fervor + 0.3) WHERE id = ?').run(st.id);
  db.prepare('UPDATE religion_state SET tension = MIN(100, tension + 0.2) WHERE kingdom_id = ?').run(kid);
}
function blessRow(kid) { db.prepare('INSERT OR IGNORE INTO battle_blessings (kingdom_id) VALUES (?)').run(kid); return db.prepare('SELECT * FROM battle_blessings WHERE kingdom_id = ?').get(kid); }
const BLESS_COST = 120; const BLESS_DAYS = 25; const BLESS_MAX = 5;
function blessArmy(kid, qty) {
  const st = needState(kid); const n = qtyOf(qty, BLESS_MAX); const day = kingdomDay(kid); const b = blessRow(kid); const cur = b.until_day > day ? b.power : 0;
  if (cur >= BLESS_MAX) throw new Error(`O exército já tem a bênção máxima (${BLESS_MAX}).`);
  const tries = Math.min(n, BLESS_MAX - cur); const cost = BLESS_COST * tries; spend(kid, cost); ledger(kid, day, 'bencao', -cost, `Bênçãos de batalha ×${tries}`);
  const priests = figures(kid).filter((f) => ['sacerdote', 'bispo', 'paladino', 'cruzado', 'abade'].includes(f.profession)).length;
  const chance = clamp(Math.round(40 + st.fervor * 0.5 + priests * 3), 40, 92); let power = cur; const rolls = [];
  for (let i = 0; i < tries; i++) { const roll = ri(1, 100); if (roll <= chance) { power++; rolls.push(`${roll}✔`); } else rolls.push(`${roll}✘`); }
  db.prepare('UPDATE battle_blessings SET power = ?, until_day = ?, tries = tries + ?, granted = granted + ? WHERE kingdom_id = ?').run(power, day + BLESS_DAYS, tries, power - cur, kid);
  return { message: `Bênçãos (💰 ${cost}, chance ${chance}% cada): ${rolls.join(' ')}. Bênção ativa: ${power}/${BLESS_MAX} → +${power * 3}% de ataque por ${BLESS_DAYS} dias.` };
}
// usado por militaryEngine.resolveBattle: multiplicador de ataque + notas para o relatório
function battleMod(kid, aiId) {
  const day = kingdomDay(kid); let mult = 1; const notes = [];
  const b = db.prepare('SELECT * FROM battle_blessings WHERE kingdom_id = ?').get(kid);
  if (b && b.until_day > day && b.power > 0) { mult *= 1 + 0.03 * b.power; notes.push(`🙏 Bênção de batalha ${b.power}/${BLESS_MAX}: +${b.power * 3}% de ataque.`); }
  const w = activeHolyWar(kid);
  if (w && aiId && w.ai_id === aiId) { const m = holyMod(w.zeal); mult *= m; notes.push(`⚔️ Guerra santa (zelo ${Math.round(w.zeal)}): +${Math.round((m - 1) * 100)}% de ataque contra os infiéis.`); }
  return { mult, notes };
}

// ------------------------------------------------------------------
// 4. CISMAS CRIADOS POR IAs
// ------------------------------------------------------------------
const SECT_NAMES = ['Reforma de {f}', 'Os Puros de {f}', 'Igreja Velha de {f}', 'Caminho Interior de {f}', 'Irmandade do Sol Novo', 'Filhos do Segundo Livro'];
function aiSectsTick(kid, day, notifications) {
  const force = envOf('KOT_REL_CISMA_IA') === 'sempre';
  for (const ai of db.prepare('SELECT * FROM ai_kingdoms ORDER BY id').all()) {
    const mine = db.prepare("SELECT * FROM ai_sects WHERE ai_id = ? AND status IN ('tolerada','perseguida')").all(ai.id);
    if (mine.length < 2 && (force ? mine.length === 0 : rnd() < 0.004 + Math.max(0, 50 - ai.faith_fervor) * 0.0002)) {
      const name = pick(SECT_NAMES).replace('{f}', faithName(ai.faith_key)); const followers = ri(15, 35);
      db.prepare('INSERT INTO ai_sects (ai_id, name, parent_faith, born_day, followers) VALUES (?,?,?,?,?)').run(ai.id, name, ai.faith_key || null, day, followers);
      db.prepare('UPDATE ai_kingdoms SET faith_fervor = MAX(0, faith_fervor - 8) WHERE id = ?').run(ai.id);
      const rel = db.prepare('SELECT embassy_level FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, ai.id);
      if (rel && rel.embassy_level > 0) { const t = `Cisma em ${ai.name}: nasceu a seita “${name}” (${followers}% dos fiéis).`; hist(kid, day, '✂️', t); notif(notifications, '✂️', 'info', t); }
    }
    for (const s of mine) {
      if (rnd() < 0.02) {
        const roll = rnd(); let out; let st = 'absorvida';
        if (roll < 0.4) { st = 'perseguida'; out = `${ai.name} passou a perseguir a seita.`; }
        else if (roll < 0.7) { st = 'absorvida'; out = 'A seita foi reabsorvida pela fé oficial.'; db.prepare('UPDATE ai_kingdoms SET faith_fervor = MIN(100, faith_fervor + 6) WHERE id = ?').run(ai.id); }
        else { st = 'tolerada'; out = 'A seita continua tolerada.'; }
        if (st !== s.status) db.prepare('UPDATE ai_sects SET status = ?, outcome = ? WHERE id = ?').run(st, out, s.id);
      }
      const st = stateRel(kid);
      if (st && st.catalog_key && st.catalog_key === s.parent_faith) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 0.05) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, ai.id);
    }
  }
}
function supportSect(kid, sectId) {
  const s = db.prepare("SELECT * FROM ai_sects WHERE id = ? AND status IN ('tolerada','perseguida')").get(sectId); if (!s) throw new Error('Seita não encontrada ou já extinta.');
  const rel = db.prepare('SELECT embassy_level FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, s.ai_id); if (!rel || rel.embassy_level < 1) throw new Error('Só se apoia uma seita estrangeira com embaixada no reino dela.');
  const day = kingdomDay(kid); const ai = db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(s.ai_id); const cost = 200; spend(kid, cost); ledger(kid, day, 'seita', -cost, `Apoio secreto a ${s.name}`);
  const roll = ri(1, 100); const chance = 55;
  if (roll <= chance) { db.prepare('UPDATE ai_sects SET followers = MIN(80, followers + 10) WHERE id = ?').run(s.id); db.prepare('UPDATE ai_kingdoms SET faith_fervor = MAX(0, faith_fervor - 5) WHERE id = ?').run(s.ai_id); db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 4) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, s.ai_id); return { message: `Seu ouro chegou à seita “${s.name}” em segredo (sorteio ${roll} ≤ ${chance}%): +10% de fiéis e ${ai.name} enfraquecido. 💰 ${cost}.` }; }
  db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 15) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, s.ai_id); return { message: `A trama foi descoberta (sorteio ${roll} > ${chance}%): ${ai.name} perdeu 15 de confiança em você. 💰 ${cost} perdidos.` };
}

// ------------------------------------------------------------------
// 5. FESTIVAIS E PEREGRINAÇÕES
// ------------------------------------------------------------------
const FESTIVALS = {
  colheita: { name: 'Festa da Colheita', icon: '🌾', cost: 150, hap: 3, fer: 3, stab: 0, desc: 'Agradece a safra; o povo se alegra.' },
  luzes: { name: 'Festival das Luzes', icon: '🕯️', cost: 250, hap: 2, fer: 1, stab: 2, desc: 'Procissão noturna que une a cidade.' },
  martires: { name: 'Dia dos Mártires', icon: '🩸', cost: 200, hap: 1, fer: 6, stab: 0, desc: 'Lembra os que morreram pela fé.' },
  grande: { name: 'Grande Festa do Deus', icon: '🎊', cost: 400, hap: 5, fer: 2, stab: 0, desc: 'Caro e animado; pode sair do controle.' },
};
const FEST_COOLDOWN = 30;
function festival(kid, kind) {
  const st = needState(kid); const F = FESTIVALS[kind]; if (!F) throw new Error('Festival desconhecido.'); const day = kingdomDay(kid);
  const last = db.prepare("SELECT MAX(day) d FROM religion_ledger WHERE kingdom_id = ? AND kind = 'festival' AND label LIKE ?").get(kid, `${F.name}%`).d;
  if (last != null && day - last < FEST_COOLDOWN) throw new Error(`${F.name} aconteceu há pouco: espere ${FEST_COOLDOWN - (day - last)} dia(s).`);
  spend(kid, F.cost); ledger(kid, day, 'festival', -F.cost, `${F.name}`);
  const chance = clamp(Math.round(65 + st.fervor * 0.25), 50, 92); const roll = ri(1, 100);
  const chaos = kind === 'grande' && ri(1, 100) <= 12;
  if (roll > chance || chaos) { E().applyEffectToKingdom(kid, { happiness: -1, stability: chaos ? -2 : -1 }); return { message: `${F.name} deu errado (${chaos ? 'a multidão saiu do controle' : `sorteio ${roll} > ${chance}%`}): felicidade −1, estabilidade ${chaos ? '−2' : '−1'}. 💰 ${F.cost} gastos.` }; }
  E().applyEffectToKingdom(kid, { happiness: F.hap, stability: F.stab }); db.prepare('UPDATE religions SET fervor = MIN(100, fervor + ?) WHERE id = ?').run(F.fer, st.id);
  db.prepare('UPDATE religion_state SET festival_bonus_until = ? WHERE kingdom_id = ?').run(day + 15, kid); hist(kid, day, F.icon, `${F.name} em honra de ${st.name}.`);
  return { message: `${F.name} foi um sucesso (sorteio ${roll} ≤ ${chance}%): felicidade +${F.hap}${F.stab ? `, estabilidade +${F.stab}` : ''}, fervor +${F.fer}. 💰 ${F.cost}.` };
}
const PIL_COST = 100; const PIL_COOLDOWN = 20;
function pilgrimage(kid, qty) {
  const st = needState(kid); const n = qtyOf(qty, 5); const day = kingdomDay(kid);
  const last = db.prepare("SELECT MAX(day) d FROM religion_ledger WHERE kingdom_id = ? AND kind = 'peregrinacao' AND amount < 0").get(kid).d;
  if (last != null && day - last < PIL_COOLDOWN) throw new Error(`A última romaria saiu há pouco: espere ${PIL_COOLDOWN - (day - last)} dia(s).`);
  const cost = PIL_COST * n; spend(kid, cost); ledger(kid, day, 'peregrinacao', -cost, `Organizar ${n} romaria(s)`);
  const exposed = db.prepare("SELECT COUNT(*) c FROM holy_relics WHERE kingdom_id = ? AND status = 'exposta'").get(kid).c; const guides = figures(kid).filter((f) => f.profession === 'peregrino').length;
  const chance = clamp(70 + exposed * 3 + guides * 4, 60, 92); let income = 0; const out = [];
  for (let i = 0; i < n; i++) { const roll = ri(1, 100); if (roll <= chance) { const g = Math.round(ri(80, 230) * (1 + 0.15 * exposed + 0.1 * guides)); income += g; out.push(`+${g}💰`); } else { E().applyEffectToKingdom(kid, { stability: -0.2 }); out.push('assaltada'); } }
  if (income) { E().applyEffectToKingdom(kid, { gold: income }); ledger(kid, day, 'peregrinacao', income, `Oferendas de ${n} romaria(s)`); db.prepare('UPDATE religions SET fervor = MIN(100, fervor + ?) WHERE id = ?').run(0.5 * n, st.id); }
  return { message: `Romarias (💰 ${cost}, chance ${chance}% cada): ${out.join(', ')}. Entrou 💰 ${income}.${exposed ? ` (${exposed} relíquia(s) exposta(s) atraem mais fiéis)` : ''}` };
}

// ------------------------------------------------------------------
// Visões, gancho diário
// ------------------------------------------------------------------
function ledgerView(kid) {
  const rows = db.prepare('SELECT * FROM religion_ledger WHERE kingdom_id = ? ORDER BY id DESC LIMIT 200').all(kid);
  const groups = {}; for (const r of rows) { (groups[r.kind] = groups[r.kind] || { kind: r.kind, total: 0, entries: [] }); groups[r.kind].total += r.amount; if (groups[r.kind].entries.length < 12) groups[r.kind].entries.push({ day: r.day, amount: r.amount, label: r.label }); }
  const st = relState(kid); const NAMES = { consagracao: '🙌 Consagrações', conversao: '🔁 Conversões', guerra_santa: '⚔️ Guerra santa', bencao: '🙏 Bênçãos', seita: '✂️ Apoio a seitas', festival: '🎊 Festivais', peregrinacao: '🥾 Peregrinações' };
  return { groups: Object.values(groups).map((g) => ({ ...g, name: NAMES[g.kind] || g.kind })), base: { tithe: Math.round(st.tithe_collected), income: Math.round(st.treasury_in), out: Math.round(st.treasury_out), subsidy: st.subsidy } };
}
function overview(kid) {
  const day = kingdomDay(kid); const st = stateRel(kid); const w = activeHolyWar(kid); const b = blessRow(kid);
  const ais = db.prepare('SELECT a.id, a.name, a.faith_key, d.embassy_level, d.at_war FROM ai_kingdoms a LEFT JOIN diplomacy_relations d ON d.ai_kingdom_id = a.id AND d.kingdom_id = ? ORDER BY a.id').all(kid);
  const sects = []; for (const a of ais) { if (!(a.embassy_level > 0)) continue; for (const s of db.prepare("SELECT * FROM ai_sects WHERE ai_id = ? ORDER BY id DESC LIMIT 4").all(a.id)) sects.push({ id: s.id, ai: a.name, name: s.name, parent: faithName(s.parent_faith), followers: s.followers, status: s.status, outcome: s.outcome, born: s.born_day }); }
  return {
    hasState: !!st, stateName: st ? st.name : null,
    units: unitsView(kid), convCost: CONV_COST,
    figures: figures(kid).map((f) => ({ id: f.id, name: f.name, profession: f.profession, professionName: (PROFESSIONS[f.profession] || {}).name, icon: (PROFESSIONS[f.profession] || {}).icon, piety: Math.round(f.piety), age: f.age, desc: (PROFESSIONS[f.profession] || {}).desc })),
    professions: PROF_KEYS.map((k) => ({ key: k, name: PROFESSIONS[k].name, icon: PROFESSIONS[k].icon, desc: PROFESSIONS[k].desc })), figMax: FIG_MAX,
    holyWar: w ? { id: w.id, ai: (db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(w.ai_id) || {}).name, daysLeft: Math.max(0, w.end_day - day), zeal: Math.round(w.zeal), bonus: Math.round((holyMod(w.zeal) - 1) * 100) } : null,
    holyTargets: ais.filter((a) => !(st && a.faith_key && a.faith_key === st.catalog_key)).map((a) => ({ id: a.id, name: a.name, faith: faithName(a.faith_key), atWar: !!a.at_war })), holyCost: HOLY_COST,
    blessing: { power: b.until_day > day ? b.power : 0, max: BLESS_MAX, daysLeft: Math.max(0, b.until_day - day), cost: BLESS_COST, granted: b.granted },
    festivals: Object.entries(FESTIVALS).map(([k, f]) => ({ key: k, name: f.name, icon: f.icon, cost: f.cost, desc: f.desc })), pilgrimCost: PIL_COST,
    sects, ledger: ledgerView(kid),
  };
}
function advanceDay(kid, day, notifications) {
  if (!stateRel(kid)) { aiSectsTick(kid, day, notifications); return; }
  figuresTick(kid, day, notifications); faithUnitsTick(kid); holyWarsTick(kid, day, notifications); aiSectsTick(kid, day, notifications);
}
module.exports = { advanceDay, overview, consecrate, convertUnit, declareHolyWar, endHolyWar, blessArmy, battleMod, supportSect, festival, pilgrimage, PROFESSIONS, FESTIVALS };
