require('../database/dev');
// game/dominion.js — Etapa 125: GOVERNANTE LOCAL das cidades, DOMÍNIOS conquistados (vassalo / servo / produtivo), CAMINHO DA CORRUPÇÃO com facções,
// MENTE AUTÔNOMA de cidades e domínios (pactos secretos, independência e guerra contra a coroa e seus aliados).
// Regras de ouro: (1) o governante local NUNCA mexe no ouro do reino nem da cidade sem você autorizar (só pede verba: "pedido");
// (2) num domínio conquistado você só decide o macro (imposto, tributo, foco); o dia a dia é do governante que você enviou;
// (3) pactos secretos só aparecem para você quando vazam, quando você investiga, ou quando a cidade se rebela.
const db = require('../database/db');
const E = () => require('./gameEngine');
const q1 = (sql, ...a) => db.prepare(sql).get(...a); const qa = (sql, ...a) => db.prepare(sql).all(...a); const run = (sql, ...a) => db.prepare(sql).run(...a);
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const kday = (kid) => (q1('SELECT current_day d FROM kingdoms WHERE id = ?', kid) || { d: 1 }).d;
const kgold = (kid) => (q1('SELECT gold g FROM resources WHERE kingdom_id = ?', kid) || { g: 0 }).g;
function rngFor(kid, day, salt) { let h = 2166136261; for (const c of `${kid}|${day}|${salt}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const fail = (m, status) => { const e = new Error(m); if (status) e.status = status; throw e; };
const note = (kid, day, icon, cat, text) => { try { E().addNotification(kid, day, icon, cat, text); } catch (_e) { __kotDev(_e); /* sem aviso */ } };
const dlog = (kid, day, icon, text) => run('INSERT INTO dominion_log (kingdom_id, day, icon, text) VALUES (?,?,?,?)', kid, day, icon, text);
const spend = (kid, amount) => { if (amount <= 0) return; if (kgold(kid) < amount) fail(`Ouro insuficiente (precisa de ${amount}).`); E().applyEffectToKingdom(kid, { gold: -amount }); };
const ensurePol = (kid) => { try { run('INSERT OR IGNORE INTO politics (kingdom_id) VALUES (?)', kid); } catch (_e) { __kotDev(_e); /* já existe */ } };
const cityGold = (sid) => (q1('SELECT gold g FROM settlement_resources WHERE settlement_id = ?', sid) || { g: 0 }).g;

// =================================================================== 1) GOVERNANTE LOCAL
const GOV_TRAITS = ['prudente', 'zeloso', 'ambicioso', 'generoso', 'austero', 'popular', 'estrategista'];
function ownedCity(kid, sid) { const s = q1('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?', Number(sid), kid); if (!s) fail('Cidade não encontrada.', 404); if (s.is_capital) fail('A capital é governada por você.'); return s; }
function ensureGovernor(sid) {
  const g = q1('SELECT * FROM local_governors WHERE settlement_id = ?', sid); if (g) return g;
  const s = q1('SELECT * FROM settlements WHERE id = ?', sid); if (!s) return null; const r = rngFor(s.kingdom_id, sid, 'gov'); const t1 = GOV_TRAITS[Math.floor(r() * GOV_TRAITS.length)]; let t2 = GOV_TRAITS[Math.floor(r() * GOV_TRAITS.length)]; if (t2 === t1) t2 = GOV_TRAITS[(GOV_TRAITS.indexOf(t1) + 1) % GOV_TRAITS.length];
  let name = 'Governante'; try { name = require('./politicsCatalog').randomPerson().name; } catch (_e) { __kotDev(_e); /* nome genérico */ }
  const amb = clamp(Math.round(15 + r() * 45) + (t1 === 'ambicioso' || t2 === 'ambicioso' ? 20 : 0), 5, 90);
  run('INSERT INTO local_governors (settlement_id, name, traits_json, skill, loyalty, honesty, ambition, since_day) VALUES (?,?,?,?,?,?,?,?)', sid, name, JSON.stringify([t1, t2]), 40 + Math.floor(r() * 41), 65 + Math.floor(r() * 26), 45 + Math.floor(r() * 46), amb, kday(s.kingdom_id));
  const c = q1('SELECT * FROM local_governors WHERE settlement_id = ?', sid); msg(sid, kday(s.kingdom_id), 'dica', `${c.name} assume o governo de ${s.name}. Cuidarei da comida, do trabalho e da ordem. Não toco no tesouro sem a sua ordem: se precisar de verba, eu peço.`); return c;
}
function msg(sid, day, kind, text, req, cost) { return run('INSERT INTO governor_msgs (settlement_id, day, kind, text, req_json, cost, status) VALUES (?,?,?,?,?,?,?)', sid, day, kind, text, req ? JSON.stringify(req) : null, cost || 0, kind === 'pedido' ? 'pendente' : 'nova').lastInsertRowid; }
const govTips = (sid) => qa("SELECT * FROM governor_msgs WHERE settlement_id = ? ORDER BY id DESC LIMIT 40", sid);

/** Um ciclo do governante: só mexe em ração, postura, alocação de trabalho e segurança. NUNCA no ouro (o teste confere antes/depois). */
function governorThink(kid, s, day, notifications) {
  const g = ensureGovernor(s.id); if (!g || day - g.last_day < 10) return;
  const cs = q1('SELECT * FROM city_state WHERE settlement_id = ?', s.id); if (!cs || ['independente', 'ocupada', 'livre'].includes(cs.status)) return;
  const goldBefore = kgold(kid), cgBefore = cityGold(s.id); const res = q1('SELECT food FROM settlement_resources WHERE settlement_id = ?', s.id) || { food: 0 }; const pop = (q1('SELECT population p FROM settlements WHERE id = ?', s.id) || { p: 0 }).p; const traits = jget(g.traits_json, []); const r = rngFor(kid, day, 'gv' + s.id); const done = [];
  const daysOfFood = pop > 0 ? res.food / Math.max(1, pop * 0.3) : 99;
  if (daysOfFood < 12 && cs.ration !== 0) { run('UPDATE city_state SET ration = 0 WHERE settlement_id = ?', s.id); done.push('coloquei a cidade em racionamento: a comida dura poucos dias'); }
  else if (daysOfFood > 40 && cs.ration === 0) { run('UPDATE city_state SET ration = 1 WHERE settlement_id = ?', s.id); done.push('encerrei o racionamento: a despensa se recuperou'); }
  if (!cs.auto_workers) { run('UPDATE city_state SET auto_workers = 1 WHERE settlement_id = ?', s.id); done.push('liguei a alocação automática de trabalhadores'); }
  if (cs.happiness < 45 || cs.unrest_days > 0) { const gain = Math.round(1 + g.skill / 25); run('UPDATE city_state SET security = MIN(100, security + ?), stability = MIN(100, stability + ?) WHERE settlement_id = ?', gain, Math.ceil(gain / 2), s.id); done.push(`reforcei as rondas para conter o descontentamento (+${gain} segurança)`); }
  if (cs.stance === 'tolerante' && cs.security < 35) { run("UPDATE city_state SET stance = 'normal' WHERE settlement_id = ?", s.id); done.push('endureci a postura: o crime estava solto'); }
  for (const t of done) { msg(s.id, day, 'acao', `${g.name}: ${t}.`); }
  // dicas (o jogador decide) e pedidos de verba (só o jogador autoriza)
  const tips = [];
  if (daysOfFood < 20) tips.push(`A comida de ${s.name} dura cerca de ${Math.max(1, Math.round(daysOfFood))} dias. Construa fazendas ou envie comida da capital.`);
  if (cs.happiness < 50) tips.push(`A felicidade está em ${Math.round(cs.happiness)}. Um festival ou uma biblioteca ajudariam.`);
  if (cityGold(s.id) < 40 && !q1("SELECT 1 x FROM governor_msgs WHERE settlement_id = ? AND kind = 'pedido' AND status = 'pendente'", s.id)) { const val = 150; msg(s.id, day, 'pedido', `${g.name} pede ${val} de ouro da capital para o caixa de ${s.name}, que está quase vazio. Não posso gastar sem a sua autorização.`, { type: 'verba', amount: val }, val); }
  if (cs.happiness >= 50 && !q1("SELECT 1 x FROM governor_msgs WHERE settlement_id = ? AND kind = 'pedido' AND status = 'pendente'", s.id) && r() < 0.25) msg(s.id, day, 'pedido', `${g.name} propõe um festival em ${s.name} (80 de ouro do caixa da cidade) para animar o povo.`, { type: 'festival', amount: 80 }, 80);
  const hidden = qa("SELECT * FROM secret_pacts WHERE kingdom_id = ? AND src_type = 'city' AND src_id = ? AND revealed = 0 AND status = 'ativo'", kid, s.id);
  if (hidden.length && g.honesty >= 60 && r() < 0.5) tips.push(`Ouvi rumores de encontros secretos de enviados estrangeiros em ${s.name}. Vale investigar.`);
  for (const t of tips.slice(0, 2)) if (!q1('SELECT 1 x FROM governor_msgs WHERE settlement_id = ? AND text = ? AND day > ?', s.id, `${g.name}: ${t}`, day - 40)) msg(s.id, day, 'dica', `${g.name}: ${t}`);
  run('UPDATE local_governors SET last_day = ?, acts = acts + ? WHERE settlement_id = ?', day, done.length, s.id);
  if (kgold(kid) !== goldBefore || cityGold(s.id) !== cgBefore) { // trava de segurança: se algo mexeu no ouro, desfaz e registra
    run('UPDATE resources SET gold = ? WHERE kingdom_id = ?', goldBefore, kid); run('UPDATE settlement_resources SET gold = ? WHERE settlement_id = ?', cgBefore, s.id); console.error('governante local alterou o ouro (revertido)');
  }
  if (done.length && notifications) notifications.push({ icon: '🧑‍⚖️', category: 'info', message: `${g.name} (${s.name}): ${done[0]}.` });
}

function answerRequest(kid, sid, msgId, approve) {
  const s = ownedCity(kid, sid); const m = q1("SELECT * FROM governor_msgs WHERE id = ? AND settlement_id = ? AND kind = 'pedido' AND status = 'pendente'", Number(msgId), s.id); if (!m) fail('Pedido não encontrado ou já respondido.');
  const day = kday(kid); if (!approve) { run("UPDATE governor_msgs SET status = 'negado' WHERE id = ?", m.id); return { message: 'Pedido negado. O governante acata.' }; }
  const req = jget(m.req_json, {});
  if (req.type === 'verba') { spend(kid, m.cost); run('UPDATE settlement_resources SET gold = gold + ? WHERE settlement_id = ?', m.cost, s.id); }
  else if (req.type === 'festival') { if (cityGold(s.id) < m.cost) fail('O caixa da cidade não cobre o festival.'); run('UPDATE settlement_resources SET gold = gold - ? WHERE settlement_id = ?', m.cost, s.id); run('UPDATE city_state SET festival_until = ?, happiness = MIN(100, happiness + 6) WHERE settlement_id = ?', day + 20, s.id); }
  run("UPDATE governor_msgs SET status = 'aprovado' WHERE id = ?", m.id); return { message: 'Pedido aprovado e executado.' };
}
function governorView(kid, sid) {
  const s = ownedCity(kid, sid); const g = ensureGovernor(s.id); const cs = q1('SELECT * FROM city_state WHERE settlement_id = ?', s.id) || {};
  const msgs = govTips(s.id); run("UPDATE governor_msgs SET status = 'lida' WHERE settlement_id = ? AND kind IN ('dica','acao') AND status = 'nova'", s.id);
  return { governor: { name: g.name, traits: jget(g.traits_json, []), skill: g.skill, loyalty: g.loyalty, honesty: g.honesty, since: g.since_day, actions: g.acts }, rule: 'O governante local nunca mexe no ouro sem a sua autorização: ele só pede verba.', city: { name: s.name, happiness: Math.round(cs.happiness || 0), ration: cs.ration, auto: !!cs.auto_workers, security: Math.round(cs.security || 0) }, tips: msgs.filter((m) => m.kind === 'dica'), actions: msgs.filter((m) => m.kind === 'acao'), requests: msgs.filter((m) => m.kind === 'pedido') };
}

// =================================================================== 2) DOMÍNIOS CONQUISTADOS
const KINDS = {
  vassalo: { name: 'Reino Vassalo', icon: '👑', desc: 'Mantém o governo local e jura fidelidade. Tributo moderado; a lealdade custa pouco.', baseTribute: 15, minT: 5, maxT: 30, loyaltyBase: 8, goldMult: 1.0 },
  produtivo: { name: 'Reino Produtivo', icon: '⚒️', desc: 'Existe para produzir: entrega o recurso do foco escolhido (e um pouco de ouro).', baseTribute: 25, minT: 10, maxT: 45, loyaltyBase: 0, goldMult: 0.5 },
  servo: { name: 'Reino Servo', icon: '⛓️', desc: 'Servo da coroa, espremido ao máximo: rende muito, mas a lealdade desaba, a revolta é quase certa e a sua reputação sofre.', baseTribute: 40, minT: 30, maxT: 70, loyaltyBase: -40, goldMult: 1.5 },
};
const FOCUS = { gold: 'Ouro', food: 'Comida', wood: 'Madeira', stone: 'Pedra', iron: 'Ferro' };
const aiName = (id) => (q1('SELECT name FROM ai_kingdoms WHERE id = ?', id) || { name: 'Reino' }).name;
const outcome = (kid, aiId, kind) => q1('SELECT * FROM war_outcomes WHERE kingdom_id = ? AND ai_id = ? AND kind = ?', kid, Number(aiId), kind);
const aiFallen = (aiId) => !!(q1('SELECT fallen f FROM ai_kingdoms WHERE id = ?', Number(aiId)) || {}).f;
/** 'Inerte' para os sistemas de IA: domínio conquistado por este jogador OU reino que CAIU (foi absorvido por outro numa guerra). */
const isConquered = (kid, aiId) => aiFallen(aiId) || !!q1("SELECT 1 x FROM conquered_realms WHERE kingdom_id = ? AND ai_id = ? AND status = 'ativo'", kid, Number(aiId));
function armyPower(kid) { let p = 0; try { const U = require('./militaryUnitsCatalog'); for (const r of qa('SELECT unit_key k, quantity q FROM army_units WHERE kingdom_id = ?', kid)) { const u = U.getUnit ? U.getUnit(r.k) : null; if (u && !u.noRecruit) p += r.q * (u.attack + u.defense) / 2; } } catch (_e) { __kotDev(_e); /* sem catálogo */ } return p; }
const ASSAULT = { cost: 200, cooldown: 30, minRegions: 1, lossWin: [0.08, 0.18], lossFail: [0.25, 0.4] };
function kingDefense(kid, aiId) { const st = q1('SELECT military m FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, aiId) || { m: 40 }; const ai = q1('SELECT tech_level t FROM ai_kingdoms WHERE id = ?', aiId) || { t: 5 }; return 300 + st.m * 8 + (ai.t || 0) * 40; }
function victoryInfo(kid, aiId) {
  aiId = Number(aiId); const rel = q1('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, aiId); const atWar = !!(rel && rel.at_war); const since = (rel && rel.war_started_day) || 0;
  const taken = q1("SELECT COUNT(*) c FROM sieges WHERE kingdom_id = ? AND ai_kingdom_id = ? AND status = 'vencido' AND started_day >= ?", kid, aiId, since).c + q1('SELECT COUNT(*) c FROM battles WHERE kingdom_id = ? AND ai_kingdom_id = ? AND territory_captured = 1 AND day >= ?', kid, aiId, since).c; const st = q1('SELECT military m FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, aiId); const mil = st ? st.m : 40;
  const dead = !!outcome(kid, aiId, 'rei_morto'); const day = kday(kid); const cd = outcome(kid, aiId, 'assalto_falhou'); const wait = cd ? Math.max(0, cd.day + ASSAULT.cooldown - day) : 0;
  const A = armyPower(kid), D = kingDefense(kid, aiId); const chance = Math.round(clamp(A / (A + D), 0.05, 0.9) * 100);
  const victory = dead; // o jogo tem DOIS fins de guerra: acordo de paz, ou derrotar o reino matando o rei principal e tomando o reino
  return { aiId, name: aiName(aiId), atWar, regionsTaken: taken, military: Math.round(mil), kingDead: dead, victory, canAssault: atWar && !dead && taken >= ASSAULT.minRegions && wait === 0 && A > 0, assaultWait: wait, assaultCost: ASSAULT.cost, assaultChance: chance, armyPower: Math.round(A), defense: Math.round(D),
    why: dead ? 'O rei principal está morto: o reino pode ser tomado.' : !atWar ? 'Vocês não estão em guerra.' : taken < ASSAULT.minRegions ? 'Para chegar ao rei, primeiro tome ao menos 1 região do inimigo (cerco vencido).' : A <= 0 ? 'Você não tem exército.' : wait > 0 ? `Você falhou no assalto; reorganize as tropas (${wait} dias).` : 'Você pode lançar o assalto ao rei.' };
}
/** Fim de guerra, jeito 2: assalto decisivo à capital para matar o rei principal. Exige base (1+ região tomada), ouro e exército. */
function assaultKing(kid, aiId) {
  aiId = Number(aiId); const v = victoryInfo(kid, aiId); if (!v.atWar) fail('Vocês não estão em guerra.'); if (v.kingDead) fail('O rei já está morto.'); if (!v.canAssault) fail(v.why); spend(kid, ASSAULT.cost);
  const day = kday(kid), r = rngFor(kid, day, 'rei' + aiId), total = q1('SELECT COALESCE(SUM(quantity),0) q FROM army_units WHERE kingdom_id = ?', kid).q; const win = r() < v.assaultChance / 100; const rng = (a, b) => a + r() * (b - a); const lossPct = win ? rng(...ASSAULT.lossWin) : rng(...ASSAULT.lossFail);
  for (const u of qa('SELECT unit_key k, quantity q FROM army_units WHERE kingdom_id = ? AND quantity > 0', kid)) run('UPDATE army_units SET quantity = MAX(0, quantity - ?) WHERE kingdom_id = ? AND unit_key = ?', Math.ceil(u.q * lossPct), kid, u.k);
  const name = aiName(aiId);
  if (!win) { run('INSERT OR REPLACE INTO war_outcomes (kingdom_id, ai_id, kind, day, text) VALUES (?,?,?,?,?)', kid, aiId, 'assalto_falhou', day, 'assalto fracassado'); const t = `O assalto à capital de ${name} FRACASSOU: o rei sobreviveu e você perdeu ${Math.round(total * lossPct)} soldados.`; dlog(kid, day, '💀', t); note(kid, day, '💀', 'alert', t); return { message: '💀 ' + t, success: false, lost: Math.round(total * lossPct) }; }
  try { require('./worldAI').ensure(kid); } catch (_e) { __kotDev(_e); /* sem mundo de IA */ } // um reino novo ainda não tem as pessoas criadas: o rei precisa existir para poder morrer
  const king = q1("SELECT * FROM ai_people WHERE kingdom_id = ? AND ai_id = ? AND role = 'governante' AND status = 'ativo'", kid, aiId); const kname = king ? king.name : 'o rei';
  if (king) run("UPDATE ai_people SET status = 'morto' WHERE id = ?", king.id); try { run("UPDATE ai_rulers SET death_day = ?, death_cause = ? WHERE ai_kingdom_id = ?", day, 'morto no assalto à capital', aiId); } catch (_e) { __kotDev(_e); /* sem coluna */ }
  run('UPDATE ai_state SET legitimacy = 0, military = MAX(0, military - 30), unrest = MIN(100, unrest + 40) WHERE kingdom_id = ? AND ai_id = ?', kid, aiId);
  run('INSERT OR REPLACE INTO war_outcomes (kingdom_id, ai_id, kind, day, text) VALUES (?,?,?,?,?)', kid, aiId, 'rei_morto', day, kname); try { require('./aiMind').chron(kid, aiId, day, 'queda', `${kname} foi morto no assalto à capital de ${name}.`, true); } catch (_e) { __kotDev(_e); /* sem crônica */ }
  const t = `${kname}, rei de ${name}, MORREU no assalto à capital. O reino está à sua mercê: tome-o ou aceite a paz.`; dlog(kid, day, '👑', t); note(kid, day, '👑', 'success', t); return { message: '👑 ' + t, success: true, lost: Math.round(total * lossPct) };
}
/** Fim de guerra, jeito 1: acordo de paz (usa o tratado de paz da diplomacia; a IA pode recusar por rancor). */
function makePeace(kid, aiId) {
  aiId = Number(aiId); const rel = q1('SELECT at_war w FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, aiId); if (!rel || !rel.w) fail('Vocês não estão em guerra.'); if (isConquered(kid, aiId)) fail('Este reino já é seu domínio.');
  const r = require('./diplomacyEngine').signTreaty(kid, aiId, 'paz'); const day = kday(kid); run('INSERT OR REPLACE INTO war_outcomes (kingdom_id, ai_id, kind, day, text) VALUES (?,?,?,?,?)', kid, aiId, 'paz', day, 'acordo de paz'); run("DELETE FROM war_outcomes WHERE kingdom_id = ? AND ai_id = ? AND kind IN ('rei_morto','assalto_falhou')", kid, aiId); dlog(kid, day, '🕊️', `Paz assinada com ${aiName(aiId)}.`); return { message: r.message, ended: 'paz' };
}
function worldView(kid) { return qa('SELECT ak.id, ak.name, ak.fallen, ak.fallen_to ft, COALESCE(s.military, 40) m, (SELECT COUNT(*) FROM territories t WHERE t.owner_ai_kingdom_id = ak.id) tiles FROM ai_kingdoms ak LEFT JOIN ai_state s ON s.ai_id = ak.id AND s.kingdom_id = ? ORDER BY tiles DESC, ak.id', kid).map((a) => ({ id: a.id, name: a.name, tiles: a.tiles, military: Math.round(a.m), fallen: !!a.fallen, fallenTo: a.ft ? aiName(a.ft) : null, conquered: !a.fallen && isConquered(kid, a.id) })); }
function warView(kid) { return qa('SELECT ai_kingdom_id id FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1', kid).filter((r) => !isConquered(kid, r.id)).map((r) => { const v = victoryInfo(kid, r.id); let refuse = null; try { const x = require('./rivals').peaceRefusal(kid, r.id); refuse = x ? x.text : null; } catch (_e) { __kotDev(_e); /* sem rivais */ } return { ...v, peaceRefusal: refuse, peaceCost: 100 }; }); }
const realmOf = (kid, aiId) => q1('SELECT * FROM conquered_realms WHERE kingdom_id = ? AND ai_id = ?', kid, Number(aiId));
function candidates(kid) { return qa('SELECT ai_kingdom_id id FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1', kid).map((r) => victoryInfo(kid, r.id)).filter((v) => v.victory && !realmOf(kid, v.aiId)); }
function availableGovernors(kid) { return qa("SELECT id, name, role, icon FROM characters WHERE kingdom_id = ? AND status = 'ativo' AND role != 'Governante' AND id NOT IN (SELECT governor_id FROM city_state WHERE governor_id IS NOT NULL) AND id NOT IN (SELECT gov_character_id FROM conquered_realms WHERE gov_character_id IS NOT NULL)", kid).map((c) => ({ ...c, skill: charSkill(c.id) })); }
function charSkill(cid) { try { return Math.round(require('./cityEngine').governorSkill(cid) * 100); } catch (_e) { __kotDev(_e); return 50; } }
function conquer(kid, { aiId, kind, governorId }) {
  ensurePol(kid);
  if (kind === 'escravo') kind = 'servo'; /* nome antigo (até a Etapa 126): aceito como apelido */
  aiId = Number(aiId); const K = KINDS[kind]; if (!K) fail('Escolha o status do reino conquistado: vassalo, servo ou produtivo.');
  const v = victoryInfo(kid, aiId); if (!v.victory) fail(v.why); if (realmOf(kid, aiId)) fail('Este reino já é um domínio seu.');
  const c = q1("SELECT * FROM characters WHERE id = ? AND kingdom_id = ? AND status = 'ativo'", Number(governorId), kid); if (!c) fail('Escolha uma pessoa de confiança do seu reino para governar em seu nome.');
  if (!availableGovernors(kid).some((x) => x.id === c.id)) fail('Esta pessoa já governa outro lugar.');
  const day = kday(kid), r = rngFor(kid, day, 'conq' + aiId); const skill = charSkill(c.id);
  run('INSERT INTO conquered_realms (kingdom_id, ai_id, kind, since_day, gov_character_id, gov_name, gov_skill, gov_loyalty, tax_rate, tribute_pct, focus, loyalty, unrest, ambition, last_tick, last_mind) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', kid, aiId, kind, day, c.id, c.name, skill, clamp(c.loyalty, 30, 100), 10, K.baseTribute, 'gold', clamp(50 + K.loyaltyBase, 15, 80), kind === 'servo' ? 45 : 12, clamp(Math.round(20 + r() * 40) + (kind === 'servo' ? 25 : 0), 5, 95), day, day);
  run('UPDATE diplomacy_relations SET at_war = 0, trust = MAX(0, MIN(trust, 35) - 5), fear = MIN(100, fear + 30) WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, aiId);
  if (kind === 'servo') { run('UPDATE politics SET reputation = MAX(0, reputation - 12) WHERE kingdom_id = ?', kid); E().applyEffectToKingdom(kid, { happiness: -2 }); }
  const text = `${v.name} foi conquistado e agora é um ${K.name}. ${c.name} foi enviado para governar em seu nome.`; dlog(kid, day, K.icon, text); note(kid, day, K.icon, 'success', text);
  return { message: `${K.icon} ${text}`, realm: realmView(kid, aiId) };
}
function setMacro(kid, aiId, p) {
  const r = realmOf(kid, aiId); if (!r) fail('Domínio não encontrado.', 404); if (r.status !== 'ativo') fail('Este domínio não obedece mais.'); const K = KINDS[r.kind]; p = p || {};
  const allowed = ['taxRate', 'tributePct', 'focus']; for (const k of Object.keys(p)) if (!allowed.includes(k)) fail(`Num domínio conquistado você só decide o macro (imposto, tributo e foco): "${k}" é do governante.`);
  const tax = p.taxRate === undefined ? r.tax_rate : clamp(Math.round(Number(p.taxRate)), 0, 40), tri = p.tributePct === undefined ? r.tribute_pct : clamp(Math.round(Number(p.tributePct)), K.minT, K.maxT), foc = p.focus === undefined ? r.focus : String(p.focus);
  if (!FOCUS[foc]) fail('Foco inválido.'); if (foc !== 'gold' && r.kind !== 'produtivo') fail('Só um Reino Produtivo entrega outro recurso que não seja ouro.');
  run('UPDATE conquered_realms SET tax_rate = ?, tribute_pct = ?, focus = ? WHERE kingdom_id = ? AND ai_id = ?', tax, tri, foc, kid, Number(aiId)); return { message: 'Decisões macro aplicadas.', realm: realmView(kid, aiId) };
}
function replaceRealmGovernor(kid, aiId, characterId) {
  const r = realmOf(kid, aiId); if (!r) fail('Domínio não encontrado.', 404); const c = availableGovernors(kid).find((x) => x.id === Number(characterId)); if (!c) fail('Pessoa indisponível.');
  const ch = q1('SELECT loyalty FROM characters WHERE id = ?', c.id); run('UPDATE conquered_realms SET gov_character_id = ?, gov_name = ?, gov_skill = ?, gov_loyalty = ? WHERE kingdom_id = ? AND ai_id = ?', c.id, c.name, c.skill, clamp(ch.loyalty, 30, 100), kid, Number(aiId)); return { message: `${c.name} agora governa ${aiName(aiId)} em seu nome.` };
}
function releaseRealm(kid, aiId) {
  const r = realmOf(kid, aiId); if (!r) fail('Domínio não encontrado.', 404); run('DELETE FROM conquered_realms WHERE kingdom_id = ? AND ai_id = ?', kid, Number(aiId)); run("UPDATE secret_pacts SET status = 'encerrado' WHERE kingdom_id = ? AND src_type = 'realm' AND src_id = ?", kid, Number(aiId)); run('UPDATE diplomacy_relations SET trust = MIN(100, trust + 15) WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, Number(aiId)); return { message: `${aiName(aiId)} foi libertado e volta a ser livre (a confiança melhora).` };
}
function realmView(kid, aiId) {
  const r = realmOf(kid, aiId); if (!r) return null; const K = KINDS[r.kind]; const st = q1('SELECT wealth w, military m FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, Number(aiId)) || { w: 50, m: 40 };
  const advice = []; if (r.loyalty < 40) advice.push('A lealdade está baixa. Reduza o tributo ou o imposto para evitar uma revolta.'); if (r.unrest > 40) advice.push('A agitação cresce; o governante pede alívio.'); if (r.kind === 'servo') advice.push('Reinos servos se revoltam com frequência e manchar a sua reputação.');
  return { aiId: Number(aiId), name: aiName(aiId), kind: r.kind, kindName: K.name, icon: K.icon, desc: K.desc, since: r.since_day, status: r.status, governor: { name: r.gov_name, skill: r.gov_skill, loyalty: r.gov_loyalty }, macro: { taxRate: r.tax_rate, tributePct: r.tribute_pct, focus: r.focus, focusName: FOCUS[r.focus], tributeRange: [K.minT, K.maxT] }, loyalty: Math.round(r.loyalty), unrest: Math.round(r.unrest), wealth: Math.round(st.w), military: Math.round(st.m), totalPaid: Math.round(r.total_paid), advice, pacts: knownPacts(kid, 'realm', Number(aiId)), locked: ['O jogador decide só imposto, tributo e foco. O resto é do governante.'] };
}
function realmTick(kid, day, notifications) {
  for (const r of qa("SELECT * FROM conquered_realms WHERE kingdom_id = ? AND status = 'ativo'", kid)) {
    run('UPDATE diplomacy_relations SET at_war = 0 WHERE kingdom_id = ? AND ai_kingdom_id = ? AND at_war = 1', kid, r.ai_id);
    if (day - r.last_tick < 10) continue; const K = KINDS[r.kind]; const st = q1('SELECT wealth w FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, r.ai_id) || { w: 50 }; const skillF = 0.6 + r.gov_skill / 125;
    const mult = K.goldMult * (r.tribute_pct / 20) * skillF; let gold = Math.round((60 + st.w * 3) * mult), out = {};
    if (r.kind === 'produtivo' && r.focus !== 'gold') { const qty = Math.round((40 + st.w * 2) * (r.tribute_pct / 10) * skillF); out[r.focus] = qty; } else out.gold = gold;
    if (r.kind === 'produtivo' && r.focus !== 'gold') out.gold = Math.round(gold * 0.5);
    let skim = 0; if (r.gov_loyalty < 40 && rngFor(kid, day, 'sk' + r.ai_id)() < 0.4) { skim = Math.round((out.gold || 0) * 0.25); out.gold = (out.gold || 0) - skim; }
    try { E().applyEffectToKingdom(kid, out); } catch (_e) { __kotDev(_e); /* sem cofre */ }
    const target = clamp(60 + K.loyaltyBase - (r.tribute_pct - K.baseTribute) * 0.9 - (r.tax_rate - 10) * 0.5 + r.gov_skill * 0.15, 0, 100);
    const loyalty = clamp(r.loyalty + (target - r.loyalty) * 0.25), unrest = clamp(loyalty < 40 ? r.unrest + (40 - loyalty) * 0.5 : r.unrest - 4 - r.gov_skill / 25), govL = clamp(r.gov_loyalty + (skim ? -2 : 1) - (r.kind === 'servo' ? 2 : 0));
    run('UPDATE conquered_realms SET loyalty = ?, unrest = ?, gov_loyalty = ?, last_tick = ?, total_paid = total_paid + ? WHERE kingdom_id = ? AND ai_id = ?', loyalty, unrest, govL, day, (out.gold || 0) + (out[r.focus] || 0), kid, r.ai_id);
    if (skim) { const t = `O governante ${r.gov_name} desviou ${skim} de ouro do tributo de ${aiName(r.ai_id)}.`; dlog(kid, day, '🕵️', t); if (notifications) notifications.push({ icon: '🕵️', category: 'warning', message: t }); }
    if (loyalty < 25 && unrest >= 50 && day - r.since_day >= 40) declareIndependence(kid, 'realm', r.ai_id, day, notifications); // 40 dias de carência: ninguém se rebela no primeiro mês
  }
}

// =================================================================== 3) MENTE AUTÔNOMA: PACTOS SECRETOS E INDEPENDÊNCIA
function sourceInfo(kid, type, id) {
  if (type === 'city') { const s = q1('SELECT s.*, cs.loyalty l, cs.status st FROM settlements s LEFT JOIN city_state cs ON cs.settlement_id = s.id WHERE s.id = ? AND s.kingdom_id = ?', Number(id), kid); if (!s) return null; const g = ensureGovernor(s.id); return { name: s.name, loyalty: s.l == null ? 70 : s.l, ambition: g ? g.ambition : 30, status: s.st || 'leal' }; }
  const r = realmOf(kid, id); if (!r) return null; return { name: aiName(id), loyalty: r.loyalty, ambition: r.ambition, status: r.status };
}
function pactsOf(kid, type, id) { return qa("SELECT * FROM secret_pacts WHERE kingdom_id = ? AND src_type = ? AND src_id = ? AND status = 'ativo'", kid, type, Number(id)); }
function knownPacts(kid, type, id) { return pactsOf(kid, type, id).filter((p) => p.revealed).map((p) => ({ id: p.id, partner: p.partner_name, partnerType: p.partner_type, strength: p.strength, since: p.day })); }
const backing = (kid, type, id) => pactsOf(kid, type, id).reduce((a, p) => a + p.strength, 0);
function pickPartner(kid, type, id, r) {
  const used = new Set(pactsOf(kid, type, id).map((p) => p.partner_type + ':' + p.partner_id)); const opts = [];
  for (const a of qa('SELECT ak.id, ak.name, COALESCE(dr.trust, 50) trust, COALESCE(s.military, 40) mil FROM ai_kingdoms ak LEFT JOIN diplomacy_relations dr ON dr.ai_kingdom_id = ak.id AND dr.kingdom_id = ? LEFT JOIN ai_state s ON s.ai_id = ak.id AND s.kingdom_id = ?', kid, kid)) { if (type === 'realm' && a.id === Number(id)) continue; if (!used.has('ai:' + a.id)) opts.push({ t: 'ai', id: a.id, name: a.name, w: (100 - a.trust) + 10, str: Math.round(10 + a.mil / 4) }); }
  for (const o of qa("SELECT id, name, strength FROM criminal_orgs WHERE kingdom_id = ? AND faction_key IS NOT NULL AND status = 'ativa' AND strength >= 25", kid)) if (!used.has('faction:' + o.id)) opts.push({ t: 'faction', id: o.id, name: o.name, w: 30, str: Math.round(8 + o.strength / 5) });
  if (!opts.length) return null; let tot = opts.reduce((a, o) => a + o.w, 0), x = r() * tot; for (const o of opts) { x -= o.w; if (x <= 0) return o; } return opts[0];
}
/** Um ciclo do pensamento de uma cidade/domínio (a cada 20 dias): esperar, fechar um pacto secreto ou, com força e ambição, declarar independência. */
function think(kid, type, id, day, notifications) {
  const info = sourceInfo(kid, type, id); if (!info || ['independente', 'ocupada', 'livre'].includes(info.status)) return; const r = rngFor(kid, day, `mind${type}${id}`); const pacts = pactsOf(kid, type, id); const back = pacts.reduce((a, p) => a + p.strength, 0);
  // vazamentos: cada pacto escondido pode vir à tona
  for (const p of pacts) if (!p.revealed && r() < 0.06 + 0.04 * pacts.length) { run('UPDATE secret_pacts SET revealed = 1 WHERE id = ?', p.id); const t = `Vazou: ${info.name} mantinha uma aliança secreta com ${p.partner_name}.`; dlog(kid, day, '🕵️', t); note(kid, day, '🕵️', 'warning', t); if (notifications) notifications.push({ icon: '🕵️', category: 'warning', message: t }); }
  const wantsPact = pacts.length < 2 && r() < ((info.loyalty < 60 ? (60 - info.loyalty) / 100 : 0.02) * (0.4 + info.ambition / 100) + (info.ambition >= 70 ? 0.05 : 0));
  if (wantsPact) { const o = pickPartner(kid, type, id, r); if (o) run('INSERT INTO secret_pacts (kingdom_id, src_type, src_id, partner_type, partner_id, partner_name, day, strength) VALUES (?,?,?,?,?,?,?,?)', kid, type, Number(id), o.t, o.id, o.name, day, o.str); }
  // independência: ambição + apoio secreto + lealdade baixa
  const score = info.ambition + back * 1.2;
  if (info.loyalty < 55 && score >= 95 && r() < 0.35) declareIndependence(kid, type, id, day, notifications);
}
function declareIndependence(kid, type, id, day, notifications) {
  const info = sourceInfo(kid, type, id); if (!info) return null; day = day || kday(kid); if (q1("SELECT 1 x FROM rebellions WHERE kingdom_id = ? AND src_type = ? AND src_id = ? AND status = 'guerra'", kid, type, Number(id))) return null;
  const pacts = pactsOf(kid, type, id); for (const p of pacts) run('UPDATE secret_pacts SET revealed = 1 WHERE id = ?', p.id);
  const allies = qa("SELECT t.ai_kingdom_id id FROM treaties t WHERE t.kingdom_id = ? AND t.type = 'alianca' AND t.status = 'ativo'", kid).map((a) => ({ id: a.id, name: aiName(a.id) }));
  const backers = pacts.map((p) => ({ type: p.partner_type, id: p.partner_id, name: p.partner_name, strength: p.strength })); const str = Math.round(20 + backers.reduce((a, b) => a + b.strength, 0));
  if (type === 'city') run("UPDATE city_state SET status = 'independente', status_day = ?, unrest_days = 0 WHERE settlement_id = ?", day, Number(id));
  else { run("UPDATE conquered_realms SET status = 'independente' WHERE kingdom_id = ? AND ai_id = ?", kid, Number(id)); run('UPDATE diplomacy_relations SET at_war = 1, war_started_day = ?, trust = MAX(0, trust - 40) WHERE kingdom_id = ? AND ai_kingdom_id = ?', day, kid, Number(id)); }
  const rid = run('INSERT INTO rebellions (kingdom_id, src_type, src_id, name, day, backers_json, enemies_json, strength) VALUES (?,?,?,?,?,?,?,?)', kid, type, Number(id), info.name, day, JSON.stringify(backers), JSON.stringify([{ name: 'a coroa (você)' }, ...allies]), str).lastInsertRowid;
  for (const al of allies) for (const bk of backers) if (bk.type === 'ai' && bk.id !== al.id) run('INSERT INTO ai_wars (kingdom_id, a_id, b_id, since_day, rebellion_id) VALUES (?,?,?,?,?)', kid, al.id, bk.id, day, rid); // guerra de verdade entre os aliados da coroa e os apoiadores do rebelde
  for (const b of backers) if (b.type === 'ai') run('UPDATE diplomacy_relations SET trust = MAX(0, trust - 10) WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, b.id);
  const txt = `${info.name} DECLAROU INDEPENDÊNCIA e declarou guerra à coroa${allies.length ? ' e a todos os seus aliados (' + allies.map((a) => a.name).join(', ') + ')' : ''}.${backers.length ? ' Apoiada em segredo por: ' + backers.map((b) => b.name).join(', ') + '.' : ''}`;
  dlog(kid, day, '🏴', txt); note(kid, day, '🏴', 'alert', txt); if (notifications) notifications.push({ icon: '🏴', category: 'alert', message: txt }); return { text: txt, strength: str };
}
/** Hook chamado pelos sistemas antigos (vassalo que rompe, cidade em revolta) para a rebelião herdar guerra e aliados. */
function onIndependence(kid, sid, day) { try { declareIndependence(kid, 'city', sid, day); } catch (_e) { __kotDev(_e); /* não derruba o dia */ } }
function investigate(kid, type, id) {
  const info = sourceInfo(kid, type, id); if (!info) fail('Alvo não encontrado.', 404); spend(kid, 100); const day = kday(kid), r = rngFor(kid, day, 'inv' + type + id); const hidden = pactsOf(kid, type, id).filter((p) => !p.revealed);
  if (!hidden.length) return { message: `Seus agentes não encontraram nada suspeito em ${info.name}.`, found: 0 };
  if (r() < 0.55) { for (const p of hidden) run('UPDATE secret_pacts SET revealed = 1 WHERE id = ?', p.id); const t = `Seus agentes descobriram ${hidden.length} aliança(s) secreta(s) em ${info.name}: ${hidden.map((p) => p.partner_name).join(', ')}.`; dlog(kid, day, '🕵️', t); return { message: t, found: hidden.length }; }
  return { message: `A investigação em ${info.name} não encontrou provas desta vez.`, found: 0 };
}
function breakPact(kid, pactId) {
  const p = q1("SELECT * FROM secret_pacts WHERE id = ? AND kingdom_id = ? AND status = 'ativo' AND revealed = 1", Number(pactId), kid); if (!p) fail('Pacto não encontrado (só os descobertos podem ser rompidos).', 404); spend(kid, 150);
  run("UPDATE secret_pacts SET status = 'rompido' WHERE id = ?", p.id); if (p.src_type === 'city') run('UPDATE city_state SET loyalty = MIN(100, loyalty + 5) WHERE settlement_id = ?', p.src_id); else run('UPDATE conquered_realms SET loyalty = MIN(100, loyalty + 5) WHERE kingdom_id = ? AND ai_id = ?', kid, p.src_id);
  return { message: `A aliança secreta com ${p.partner_name} foi desfeita.` };
}
function mindTick(kid, day, notifications) {
  for (const s of qa('SELECT id FROM settlements WHERE kingdom_id = ? AND is_capital = 0', kid)) { const g = ensureGovernor(s.id); if (g && day - (g.last_day || 0) >= 10) { const sr = q1('SELECT * FROM settlements WHERE id = ?', s.id); governorThink(kid, sr, day, notifications); } if (day % 20 === (s.id % 20)) think(kid, 'city', s.id, day, notifications); }
  for (const r of qa("SELECT ai_id FROM conquered_realms WHERE kingdom_id = ? AND status = 'ativo'", kid)) if (day % 20 === (r.ai_id % 20)) think(kid, 'realm', r.ai_id, day, notifications);
}

// =================================================================== 4) CAMINHO DA CORRUPÇÃO
const CORR = { adoptCost: 300, leaveCost: 500, allyCost: 200, levelCost: 300, maxLevel: 3 };
const BONUS = { jogo: { name: 'Jogo e cassinos', icon: '🎲', gold: 1.0, desc: 'Parte do jogo clandestino vai para o seu cofre (mais, se você tem cassino).' }, contrabando: { name: 'Contrabando', icon: '📦', gold: 0.9, iron: 0.25, desc: 'Propina em ouro e carregamentos de ferro desviados do mercado negro.' }, extorsao: { name: 'Extorsão e proteção', icon: '🧤', gold: 1.4, happiness: -0.6, desc: 'Muito ouro, mas os comerciantes extorquidos ficam infelizes.' } };
const corrState = (kid) => { let c = q1('SELECT * FROM corrupt_state WHERE kingdom_id = ?', kid); if (!c) { run('INSERT INTO corrupt_state (kingdom_id) VALUES (?)', kid); c = q1('SELECT * FROM corrupt_state WHERE kingdom_id = ?', kid); } return c; };
const allied = (kid, orgId) => !!q1("SELECT 1 x FROM faction_alliances WHERE kingdom_id = ? AND org_id = ? AND status = 'ativa'", kid, Number(orgId));
function corruptView(kid) {
  const c = corrState(kid); try { require('./underworld').view(kid); } catch (_e) { __kotDev(_e); /* garante as facções */ }
  const pol = q1('SELECT corruption c, reputation r FROM politics WHERE kingdom_id = ?', kid) || { c: 0, r: 50 };
  const orgs = qa("SELECT o.id, o.name, o.specialty, o.strength, o.known, fa.level, fa.status ast, fa.earned FROM criminal_orgs o LEFT JOIN faction_alliances fa ON fa.org_id = o.id AND fa.kingdom_id = o.kingdom_id AND fa.status = 'ativa' WHERE o.kingdom_id = ? AND o.faction_key IS NOT NULL AND o.status = 'ativa'", kid);
  return { active: !!c.active, since: c.since_day, exposure: Math.round(c.exposure), scandals: c.scandals, earned: Math.round(c.earned), corruption: Math.round(pol.c), reputation: Math.round(pol.r), costs: CORR,
    orgs: orgs.map((o) => ({ id: o.id, name: o.known >= 15 || o.level ? o.name : 'Uma facção desconhecida', specialty: BONUS[o.specialty] ? BONUS[o.specialty].name : o.specialty, icon: (BONUS[o.specialty] || {}).icon || '🕶️', strength: o.level ? Math.round(o.strength) : null, allied: !!o.level, level: o.level || 0, earned: Math.round(o.earned || 0), bonus: (BONUS[o.specialty] || {}).desc || '' })),
    pros: ['Propinas e cotas das facções aliadas entram no seu cofre', 'Facções aliadas não atacam o seu reino', 'Bônus próprios por tipo de facção (jogo, contrabando, extorsão)'], cons: ['A exposição sobe e pode estourar em ESCÂNDALO (estabilidade, felicidade e reputação caem)', 'As facções aliadas crescem mais rápido e cobram "taxas" de tempos em tempos', 'Romper a aliança provoca vingança da facção', 'A corrupção do reino aumenta'] };
}
function adoptCorruption(kid) { ensurePol(kid); const c = corrState(kid); if (c.active) fail('Seu reino já trilha o caminho da corrupção.'); spend(kid, CORR.adoptCost); const day = kday(kid); run('UPDATE corrupt_state SET active = 1, since_day = ?, exposure = 10, last_day = ? WHERE kingdom_id = ?', day, day, kid); run('UPDATE politics SET corruption = MIN(100, corruption + 10) WHERE kingdom_id = ?', kid); E().applyEffectToKingdom(kid, { stability: -2 }); dlog(kid, day, '🕶️', 'O reino abraçou o caminho da corrupção.'); return { message: '🕶️ Seu reino agora é um REINO CORRUPTO. Procure facções para aliar-se, mas cuidado com a exposição.', state: corruptView(kid) }; }
function allyFaction(kid, orgId) {
  const c = corrState(kid); if (!c.active) fail('Primeiro adote o caminho da corrupção.'); const o = q1("SELECT * FROM criminal_orgs WHERE id = ? AND kingdom_id = ? AND faction_key IS NOT NULL AND status = 'ativa'", Number(orgId), kid); if (!o) fail('Facção não encontrada.', 404);
  const cur = q1('SELECT * FROM faction_alliances WHERE kingdom_id = ? AND org_id = ?', kid, o.id); const day = kday(kid);
  if (cur && cur.status === 'ativa') { if (cur.level >= CORR.maxLevel) fail('A aliança já está no nível máximo.'); spend(kid, CORR.levelCost * cur.level); run('UPDATE faction_alliances SET level = level + 1 WHERE id = ?', cur.id); return { message: `A aliança com ${o.name} subiu para o nível ${cur.level + 1}: mais ganhos e mais risco.`, state: corruptView(kid) }; }
  spend(kid, CORR.allyCost); if (cur) run("UPDATE faction_alliances SET status = 'ativa', level = 1, since_day = ? WHERE id = ?", day, cur.id); else run('INSERT INTO faction_alliances (kingdom_id, org_id, since_day) VALUES (?,?,?)', kid, o.id, day);
  run('UPDATE criminal_orgs SET known = MAX(known, 20) WHERE id = ?', o.id); run('UPDATE corrupt_state SET exposure = MIN(100, exposure + 6) WHERE kingdom_id = ?', kid); dlog(kid, day, '🤝', `Aliança fechada com ${o.name}.`); return { message: `🤝 Aliança com ${o.name} fechada.`, state: corruptView(kid) };
}
function breakAlliance(kid, orgId) {
  const fa = q1("SELECT * FROM faction_alliances WHERE kingdom_id = ? AND org_id = ? AND status = 'ativa'", kid, Number(orgId)); if (!fa) fail('Você não tem aliança com esta facção.'); const day = kday(kid); run("UPDATE faction_alliances SET status = 'rompida' WHERE id = ?", fa.id);
  try { run('UPDATE criminal_orgs SET revenge_until = ? WHERE id = ?', day + 60, fa.org_id); } catch (_e) { __kotDev(_e); /* coluna ausente */ } dlog(kid, day, '💢', 'Aliança rompida: a facção jurou vingança.'); return { message: 'Aliança rompida. A facção promete vingança pelos próximos 60 dias.', state: corruptView(kid) };
}
function leaveCorruption(kid) { const c = corrState(kid); if (!c.active) fail('Seu reino não está no caminho da corrupção.'); spend(kid, CORR.leaveCost); const day = kday(kid); for (const fa of qa("SELECT * FROM faction_alliances WHERE kingdom_id = ? AND status = 'ativa'", kid)) { run("UPDATE faction_alliances SET status = 'rompida' WHERE id = ?", fa.id); try { run('UPDATE criminal_orgs SET revenge_until = ? WHERE id = ?', day + 60, fa.org_id); } catch (_e) { __kotDev(_e); /* sem coluna */ } } run('UPDATE corrupt_state SET active = 0, exposure = 0 WHERE kingdom_id = ?', kid); run('UPDATE politics SET corruption = MAX(0, corruption - 15), reputation = MIN(100, reputation + 4) WHERE kingdom_id = ?', kid); dlog(kid, day, '⚖️', 'O reino abandonou o caminho da corrupção.'); return { message: '⚖️ O reino abandonou a corrupção. As facções antes aliadas podem se vingar.', state: corruptView(kid) }; }
function corruptTick(kid, day, notifications) {
  const c = corrState(kid); if (!c.active || day - c.last_day < 10) return; const ally = qa("SELECT fa.*, o.specialty, o.strength FROM faction_alliances fa JOIN criminal_orgs o ON o.id = fa.org_id WHERE fa.kingdom_id = ? AND fa.status = 'ativa'", kid); const casino = (q1("SELECT MAX(level) l FROM buildings WHERE kingdom_id = ? AND building_key = 'cassino' AND status = 'active'", kid) || { l: 0 }).l || 0;
  const r = rngFor(kid, day, 'corr'); let total = 0, hap = 0; const eff = {};
  for (const a of ally) { const B = BONUS[a.specialty] || { gold: 1 }; let g = Math.round(a.strength * 1.5 * a.level * (B.gold || 1)) + (a.specialty === 'jogo' ? casino * 12 * a.level : 0); eff.gold = (eff.gold || 0) + g; if (B.iron) eff.iron = (eff.iron || 0) + Math.round(a.strength * B.iron * a.level); hap += (B.happiness || 0) * a.level; total += g; run('UPDATE faction_alliances SET earned = earned + ? WHERE id = ?', g, a.id); }
  if (hap) eff.happiness = Math.round(hap * 10) / 10; if (Object.keys(eff).length) { try { E().applyEffectToKingdom(kid, eff); } catch (_e) { __kotDev(_e); /* sem cofre */ } }
  // cobrança das facções (risco)
  if (ally.length && r() < 0.2 * ally.length) { const cut = Math.min(kgold(kid), Math.round(40 * ally.reduce((x, a) => x + a.level, 0))); if (cut > 0) { try { E().applyEffectToKingdom(kid, { gold: -cut }); } catch (_e) { __kotDev(_e); /* sem cofre */ } const t = `As facções aliadas cobraram ${cut} de ouro em "taxas de proteção".`; dlog(kid, day, '💸', t); if (notifications) notifications.push({ icon: '💸', category: 'warning', message: t }); } }
  let exposure = clamp(c.exposure + 1.5 + ally.reduce((x, a) => x + a.level * 2.2, 0) + ((q1('SELECT corruption c FROM politics WHERE kingdom_id = ?', kid) || { c: 0 }).c) / 40 - 1.2);
  let scandals = c.scandals; if (exposure >= 100) { exposure = 40; scandals++; E().applyEffectToKingdom(kid, { stability: -8, happiness: -5 }); run('UPDATE politics SET reputation = MAX(0, reputation - 10), popularity = MAX(0, popularity - 8) WHERE kingdom_id = ?', kid); const t = '🗞️ ESCÂNDALO! Provas das suas ligações com as facções vieram a público: estabilidade, felicidade e reputação despencam.'; dlog(kid, day, '🗞️', t); note(kid, day, '🗞️', 'alert', t); if (notifications) notifications.push({ icon: '🗞️', category: 'alert', message: t }); }
  run('UPDATE corrupt_state SET exposure = ?, scandals = ?, earned = earned + ?, last_day = ? WHERE kingdom_id = ?', exposure, scandals, total, day, kid);
}


// =================================================================== GUERRA DA REBELIÃO (aliados da coroa x rebelde e apoiadores)
function endRebellion(kid, rb, status, day) {
  run('UPDATE rebellions SET status = ? WHERE id = ?', status, rb.id); run("UPDATE ai_wars SET status = 'encerrada' WHERE rebellion_id = ?", rb.id);
}
/** Batalha entre duas IAs (a × b): poder = exército × (1 + 2% por nível tecnológico) × sorte (0,7–1,3). O vencedor perde 6–12% do exército, o perdedor 14–26%.
 *  E as FRONTEIRAS MEXEM: vitória decisiva (poder ≥ 1,35× o do rival) toma 2–5 regiões de fronteira do perdedor; vitória comum, 35% de chance de tomar 1–2. A capital só cai
 *  quando o perdedor está reduzido a 3 regiões ou menos e foi esmagado (≥ 2×): aí o reino CAI e tudo vai para o vencedor. */
const aiTiles = (id) => qa('SELECT id, row, col FROM territories WHERE owner_ai_kingdom_id = ?', Number(id));
function capitalOf(id) {
  const t = aiTiles(id); if (!t.length) return null; const c = (q1('SELECT capital_territory_id c FROM ai_kingdoms WHERE id = ?', id) || {}).c; if (c && t.some((x) => x.id === c)) return c;
  const cr = t.reduce((a, x) => a + x.row, 0) / t.length, cc = t.reduce((a, x) => a + x.col, 0) / t.length; const best = t.slice().sort((a, b) => (Math.abs(a.row - cr) + Math.abs(a.col - cc)) - (Math.abs(b.row - cr) + Math.abs(b.col - cc)))[0];
  run('UPDATE ai_kingdoms SET capital_territory_id = ? WHERE id = ?', best.id, id); return best.id;
}
function shiftBorders(kid, w, winner, loser, decisive, ratio, r, day) {
  const W = aiTiles(winner), L = aiTiles(loser); if (!L.length || !W.length) return { taken: 0, fell: false };
  const cap = capitalOf(loser), dist = (t) => Math.min(...W.map((x) => Math.abs(x.row - t.row) + Math.abs(x.col - t.col)));
  const cand = L.filter((t) => t.id !== cap).map((t) => ({ t, d: dist(t) })).filter((c) => c.d <= 6).sort((a, b) => a.d - b.d);
  if ((decisive && ratio >= 2 && L.length <= 3) || (!L.some((t) => t.id !== cap) && decisive)) { // o reino CAI
    for (const t of L) run('UPDATE territories SET owner_ai_kingdom_id = ? WHERE id = ?', winner, t.id);
    run('UPDATE ai_kingdoms SET fallen = 1, fallen_day = ?, fallen_to = ? WHERE id = ?', day, winner, loser); run("UPDATE ai_wars SET status = 'encerrada' WHERE (a_id = ? OR b_id = ?) AND status = 'ativa'", loser, loser); run('UPDATE diplomacy_relations SET at_war = 0 WHERE ai_kingdom_id = ? AND at_war = 1', loser);
    try { run("UPDATE treaties SET status = 'encerrado' WHERE ai_kingdom_id = ? AND status = 'ativo'", loser); } catch (_e) { __kotDev(_e); /* sem tratados */ }
    return { taken: L.length, fell: true };
  }
  const n = Math.min(cand.length, decisive ? 2 + Math.floor(r() * 4) : (r() < 0.35 ? 1 + Math.floor(r() * 2) : 0)); for (let i = 0; i < n; i++) run('UPDATE territories SET owner_ai_kingdom_id = ? WHERE id = ?', winner, cand[i].t.id);
  return { taken: n, fell: false };
}
function resolveAiBattle(kid, w, day) {
  if (aiFallen(w.a_id) || aiFallen(w.b_id)) { run("UPDATE ai_wars SET status = 'encerrada' WHERE id = ?", w.id); return { ended: true }; }
  const get = (id) => { const st = q1('SELECT military m FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, id) || { m: 40 }, ai = q1('SELECT tech_level t FROM ai_kingdoms WHERE id = ?', id) || { t: 5 }; return { m: st.m, t: ai.t || 0 }; };
  const A = get(w.a_id), B = get(w.b_id), r = rngFor(kid, day, 'aib' + w.id); const pa = A.m * (1 + A.t * 0.02) * (0.7 + r() * 0.6), pb = B.m * (1 + B.t * 0.02) * (0.7 + r() * 0.6); const aWin = pa >= pb;
  const lw = 0.06 + r() * 0.06, ll = 0.14 + r() * 0.12; const lossA = A.m * (aWin ? lw : ll), lossB = B.m * (aWin ? ll : lw);
  run('UPDATE ai_state SET military = MAX(0, military - ?) WHERE kingdom_id = ? AND ai_id = ?', lossA, kid, w.a_id); run('UPDATE ai_state SET military = MAX(0, military - ?) WHERE kingdom_id = ? AND ai_id = ?', lossB, kid, w.b_id);
  const winner = aWin ? w.a_id : w.b_id, loser = aWin ? w.b_id : w.a_id, ratio = Math.max(pa, pb) / Math.max(1, Math.min(pa, pb)), decisive = ratio >= 1.35;
  const sh = (isConquered(kid, winner) || isConquered(kid, loser)) ? { taken: 0, fell: false } : shiftBorders(kid, w, winner, loser, decisive, ratio, r, day);
  run(`UPDATE ai_wars SET battles = battles + 1, ${aWin ? 'a_wins = a_wins + 1, a_tiles = a_tiles + ?' : 'b_wins = b_wins + 1, b_tiles = b_tiles + ?'} WHERE id = ?`, sh.taken, w.id);
  try { const M = require('./aiMind'); const na = aiName(w.a_id), nb = aiName(w.b_id), nw = aiName(winner), nl = aiName(loser); const why = w.rebellion_id ? ' por causa da rebelião' : '';
    M.chron(kid, w.a_id, day, 'guerra', `Batalha contra ${nb}${why}: ${aWin ? 'vitória' : 'derrota'} (−${Math.round(lossA)} de exército).${sh.taken ? (aWin ? ` Tomamos ${sh.taken} região(ões).` : ` Perdemos ${sh.taken} região(ões).`) : ''}`, sh.fell);
    M.chron(kid, w.b_id, day, 'guerra', `Batalha contra ${na}${why}: ${aWin ? 'derrota' : 'vitória'} (−${Math.round(lossB)} de exército).${sh.taken ? (aWin ? ` Perdemos ${sh.taken} região(ões).` : ` Tomamos ${sh.taken} região(ões).`) : ''}`, sh.fell);
    if (sh.taken || sh.fell) { const t = sh.fell ? `🏚️ ${nl} CAIU: ${nw} absorveu o reino inteiro (${sh.taken} regiões). O mapa mudou.` : `🗺️ ${nw} tomou ${sh.taken} região(ões) de ${nl}. As fronteiras mudaram.`; dlog(kid, day, sh.fell ? '🏚️' : '🗺️', t); note(kid, day, sh.fell ? '🏚️' : '🗺️', sh.fell ? 'alert' : 'info', t); } } catch (_e) { __kotDev(_e); /* sem crônica */ }
  return { aWin, lossA, lossB, taken: sh.taken, fell: sh.fell };
}
/** Guerras entre IAs que NÃO vêm de rebelião: a cada 30 dias duas vizinhas podem entrar em guerra; ela acaba por exaustão (exército < 12) ou depois de 150 dias. */
function worldWarsTick(kid, day) {
  for (const w of qa("SELECT * FROM ai_wars WHERE kingdom_id = ? AND rebellion_id IS NULL AND status = 'ativa'", kid)) {
    if (aiFallen(w.a_id) || aiFallen(w.b_id)) { run("UPDATE ai_wars SET status = 'encerrada' WHERE id = ?", w.id); continue; }
    if (day - w.since_day >= 10 && (day - w.since_day) % 10 === 0) { resolveAiBattle(kid, w, day); }
    const ma = (q1('SELECT military m FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, w.a_id) || { m: 40 }).m, mb = (q1('SELECT military m FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, w.b_id) || { m: 40 }).m;
    if (day - w.since_day >= 150 || Math.min(ma, mb) < 12) { run("UPDATE ai_wars SET status = 'encerrada' WHERE id = ?", w.id); try { const M = require('./aiMind'); M.chron(kid, w.a_id, day, 'paz', `Trégua com ${aiName(w.b_id)}: as duas partes estão exaustas.`, false); M.chron(kid, w.b_id, day, 'paz', `Trégua com ${aiName(w.a_id)}: as duas partes estão exaustas.`, false); } catch (_e) { __kotDev(_e); /* sem crônica */ } }
  }
  if (day % 30 !== 0 || qa("SELECT 1 x FROM ai_wars WHERE kingdom_id = ? AND rebellion_id IS NULL AND status = 'ativa'", kid).length >= 3) return;
  const r = rngFor(kid, day, 'worldwar'); if (r() > 0.7) return;
  const ais = qa('SELECT ak.id, ak.personality p, COALESCE(s.military, 40) m FROM ai_kingdoms ak LEFT JOIN ai_state s ON s.ai_id = ak.id AND s.kingdom_id = ? WHERE ak.fallen = 0', kid).filter((a) => !isConquered(kid, a.id) && aiTiles(a.id).length);
  const aggr = { militarista: 3, expansionista: 2.5, mercantil: 1, diplomatico: 0.6, isolacionista: 0.4 }; const wts = ais.map((a) => (aggr[a.p] || 1) * (10 + a.m)); let x = r() * wts.reduce((a, b) => a + b, 0), atk = ais[0]; for (let i = 0; i < ais.length; i++) { x -= wts[i]; if (x <= 0) { atk = ais[i]; break; } }
  if (!atk) return; const AT = aiTiles(atk.id);
  const vis = ais.filter((a) => a.id !== atk.id && !q1("SELECT 1 x FROM ai_wars WHERE kingdom_id = ? AND status = 'ativa' AND ((a_id = ? AND b_id = ?) OR (a_id = ? AND b_id = ?))", kid, atk.id, a.id, a.id, atk.id)).map((a) => ({ a, d: Math.min(...aiTiles(a.id).map((t) => Math.min(...AT.map((y) => Math.abs(y.row - t.row) + Math.abs(y.col - t.col))))) })).filter((c) => c.d <= 4).sort((p, q) => p.d - q.d);
  if (!vis.length) return; const def = vis[0].a; run('INSERT INTO ai_wars (kingdom_id, a_id, b_id, since_day, rebellion_id) VALUES (?,?,?,?,NULL)', kid, atk.id, def.id, day);
  const t = `⚔️ ${aiName(atk.id)} declarou guerra a ${aiName(def.id)}: as fronteiras vão mudar.`; dlog(kid, day, '⚔️', t); note(kid, day, '⚔️', 'info', t); try { const M = require('./aiMind'); M.chron(kid, atk.id, day, 'guerra', `Declaramos guerra a ${aiName(def.id)}.`, true); M.chron(kid, def.id, day, 'guerra', `${aiName(atk.id)} nos declarou guerra.`, true); } catch (_e) { __kotDev(_e); /* sem crônica */ }
}
function rebelWarTick(kid, day, notifications) {
  for (const rb of qa("SELECT * FROM rebellions WHERE kingdom_id = ? AND status = 'guerra'", kid)) {
    if (day - rb.day < 10 || ((day - rb.day) % 10 !== 0 && day - rb.day < 120)) continue;
    const stillRebel = rb.src_type === 'city' ? (q1('SELECT status st FROM city_state WHERE settlement_id = ?', rb.src_id) || {}).st === 'independente' : (realmOf(kid, rb.src_id) || {}).status === 'independente';
    if (!stillRebel) { endRebellion(kid, rb, 'encerrada', day); continue; }
    const allies = jget(rb.enemies_json, []).filter((e) => e.id), backers = jget(rb.backers_json, []);
    const pressure = allies.reduce((a, al) => a + ((q1('SELECT military m FROM ai_state WHERE kingdom_id = ? AND ai_id = ?', kid, al.id) || { m: 40 }).m) / 4, 0), support = backers.reduce((a, b) => a + b.strength, 0);
    const wars = qa("SELECT a_wins aw, b_wins bw FROM ai_wars WHERE rebellion_id = ? AND status = 'ativa'", rb.id); const edge = wars.reduce((a, x) => a + x.aw - x.bw, 0); // vitórias dos aliados pesam sobre o rebelde
    const strength = clamp(rb.strength - pressure * 0.25 - edge * 1.5 + support * 0.05 + 1, 0, 150);
    for (const w of qa("SELECT * FROM ai_wars WHERE rebellion_id = ? AND status = 'ativa'", rb.id)) resolveAiBattle(kid, w, day); // combate de verdade entre as duas IAs
    run('UPDATE rebellions SET strength = ? WHERE id = ?', Math.round(strength), rb.id);
    if (strength <= 0) {
      if (rb.src_type === 'city') run("UPDATE city_state SET status = 'leal', status_day = ?, loyalty = 35, unrest_days = 0, occupier_ai = 0 WHERE settlement_id = ?", day, rb.src_id); else { run("UPDATE conquered_realms SET status = 'ativo', loyalty = 30, unrest = 20 WHERE kingdom_id = ? AND ai_id = ?", kid, rb.src_id); run('UPDATE diplomacy_relations SET at_war = 0 WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, rb.src_id); }
      run("UPDATE secret_pacts SET status = 'rompido' WHERE kingdom_id = ? AND src_type = ? AND src_id = ?", kid, rb.src_type, rb.src_id); endRebellion(kid, rb, 'esmagada', day);
      const t = `Seus aliados (${allies.map((a) => a.name).join(', ')}) ESMAGARAM a rebelião de ${rb.name}: o lugar volta à coroa, com a lealdade abalada.`; dlog(kid, day, '🛡️', t); note(kid, day, '🛡️', 'success', t); if (notifications) notifications.push({ icon: '🛡️', category: 'success', message: t });
    } else if (day - rb.day >= 120) { endRebellion(kid, rb, 'consolidada', day); const t = `A independência de ${rb.name} se consolidou: o lugar resistiu por 120 dias.`; dlog(kid, day, '🏴', t); if (notifications) notifications.push({ icon: '🏴', category: 'warning', message: t }); }
  }
}
function reconquerRealm(kid, aiId) {
  const r = realmOf(kid, aiId); if (!r || r.status !== 'independente') fail('Só um domínio rebelde pode ser reconquistado.'); const rb = q1("SELECT * FROM rebellions WHERE kingdom_id = ? AND src_type = 'realm' AND src_id = ? AND status IN ('guerra','consolidada') ORDER BY id DESC LIMIT 1", kid, Number(aiId));
  spend(kid, 300); const A = armyPower(kid), D = 200 + ((rb ? rb.strength : 20) * 8); const chance = A <= 0 ? 0 : clamp(A / (A + D), 0.05, 0.9); const day = kday(kid), win = rngFor(kid, day, 'rec' + aiId)() < chance;
  const total = q1('SELECT COALESCE(SUM(quantity),0) q FROM army_units WHERE kingdom_id = ?', kid).q; const lossPct = win ? 0.1 : 0.25; for (const u of qa('SELECT unit_key k, quantity q FROM army_units WHERE kingdom_id = ? AND quantity > 0', kid)) run('UPDATE army_units SET quantity = MAX(0, quantity - ?) WHERE kingdom_id = ? AND unit_key = ?', Math.ceil(u.q * lossPct), kid, u.k);
  if (!win) return { message: `A reconquista de ${aiName(aiId)} fracassou (chance ${Math.round(chance * 100)}%); você perdeu ${Math.round(total * lossPct)} soldados.`, success: false };
  run("UPDATE conquered_realms SET status = 'ativo', loyalty = 40, unrest = 30 WHERE kingdom_id = ? AND ai_id = ?", kid, Number(aiId)); run('UPDATE diplomacy_relations SET at_war = 0 WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, Number(aiId)); if (rb) endRebellion(kid, rb, 'esmagada', day); dlog(kid, day, '⚔️', `${aiName(aiId)} foi reconquistado.`);
  return { message: `⚔️ ${aiName(aiId)} foi reconquistado.`, success: true };
}

// =================================================================== VISÃO GERAL E GANCHO DO DIA
function view(kid) {
  const realms = qa('SELECT ai_id FROM conquered_realms WHERE kingdom_id = ?', kid).map((r) => realmView(kid, r.ai_id));
  const rebels = qa("SELECT * FROM rebellions WHERE kingdom_id = ? ORDER BY id DESC LIMIT 10", kid).map((b) => ({ id: b.id, srcId: b.src_id, name: b.name, day: b.day, status: b.status, type: b.src_type, backers: jget(b.backers_json, []), enemies: jget(b.enemies_json, []), strength: b.strength }));
  const cities = qa('SELECT id, name FROM settlements WHERE kingdom_id = ? AND is_capital = 0', kid).map((s) => ({ id: s.id, name: s.name, pacts: knownPacts(kid, 'city', s.id) }));
  return { kinds: Object.entries(KINDS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, desc: v.desc, tributeRange: [v.minT, v.maxT], baseTribute: v.baseTribute })), focuses: FOCUS, war: warView(kid), candidates: candidates(kid), governors: availableGovernors(kid), realms, world: worldView(kid), rebellions: rebels, aiWars: qa("SELECT w.since_day since, w.battles, w.a_wins aWins, w.b_wins bWins, w.a_tiles aTiles, w.b_tiles bTiles, w.rebellion_id rid, a.name a, b.name b FROM ai_wars w JOIN ai_kingdoms a ON a.id = w.a_id JOIN ai_kingdoms b ON b.id = w.b_id WHERE w.kingdom_id = ? AND w.status = 'ativa'", kid), cities, corruption: corruptView(kid), log: qa('SELECT day, icon, text FROM dominion_log WHERE kingdom_id = ? ORDER BY id DESC LIMIT 25', kid) };
}
function advanceDay(kid, day) {
  const notifications = [];
  try { realmTick(kid, day, notifications); } catch (e) { console.error('dominion realm:', e && e.message); }
  try { mindTick(kid, day, notifications); } catch (e) { console.error('dominion mind:', e && e.message); }
  try { rebelWarTick(kid, day, notifications); } catch (e) { console.error('dominion rebel:', e && e.message); }
  try { worldWarsTick(kid, day); } catch (e) { console.error('dominion worldwar:', e && e.message); }
  try { corruptTick(kid, day, notifications); } catch (e) { console.error('dominion corrupt:', e && e.message); }
  return notifications;
}
module.exports = { resolveAiBattle, worldWarsTick, shiftBorders, capitalOf, aiTiles, aiFallen, worldView, assaultKing, makePeace, warView, isConquered, reconquerRealm, rebelWarTick, KINDS, FOCUS, ensureGovernor, governorThink, governorView, answerRequest, victoryInfo, candidates, availableGovernors, conquer, setMacro, replaceRealmGovernor, releaseRealm, realmView, realmTick, think, declareIndependence, onIndependence, investigate, breakPact, backing, allied, corruptView, adoptCorruption, allyFaction, breakAlliance, leaveCorruption, corruptTick, view, advanceDay, mindTick };
