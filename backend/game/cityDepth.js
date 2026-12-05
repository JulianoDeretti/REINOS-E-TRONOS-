require('../database/dev');
// game/cityDepth.js — Etapa 91: PROFUNDIDADE DAS CIDADES (fora a capital). Vocação escolhida a cada nível, cartões de decisão na subida de nível, lealdade à coroa (com petições, recusa de tributo, motim e independência),
// Foral (autonomia), governadores com personalidade (31 traços), defesa (guarnição, muralhas) e ameaças a partir da era 2, e a perda possível e rara de uma cidade, com saída por reconquista, compra ou vassalagem.
// A capital NUNCA entra aqui: ela segue os painéis do reino.
const db = require('../database/db');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)); const rnd = () => Math.random(); const ri = (a, b) => Math.floor(a + rnd() * (b - a + 1));
const ERA_DAYS = [0, 2800, 8000, 14400, 32800]; const eraOf = (day) => { let e = 1; ERA_DAYS.forEach((d, i) => { if (day >= d) e = i + 1; }); return e; };
const CE = () => require('./cityEngine'); const GE = () => require('./gameEngine');

// ----------------------------------------------------------------- VOCAÇÕES
const COASTAL = ['costa', 'recife'];
const VOCATIONS = {
  celeiro: { name: 'Celeiro do Reino', icon: '🌾', desc: 'Campos fartos alimentam a cidade e sobram grãos para as vizinhas.', mods: { hlt: 3, pros: 2, hap: 1 }, food: 0.015, aff: { planicie: 3, vale: 3, savana: 2, floresta: 1, selva: 1 }, perk: 'Produz comida extra todo dia (0,012 por habitante).' },
  forja: { name: 'Cidade-Forja', icon: '⚒️', desc: 'Fornalhas e martelos: ferro, armas e ferramentas para o reino.', mods: { pros: 6, sec: 2 }, gold: 0.002, iron: 0.0025, stone: 0.0025, aff: { colina: 3, montanha: 3, vulcanica: 3, tundra: 1 }, perk: 'Prosperidade +6, segurança +2 e produz ferro e pedra todo dia (rotas de comércio levam o metal onde ele falta).' },
  porto: { name: 'Porto Livre', icon: '⚓', desc: 'Docas, frota e comércio marítimo. Só nasce numa costa.', mods: { pros: 6, sec: -1 }, gold: 0.03, needs: 'costa', aff: { costa: 5 }, perk: 'A maior renda de comércio (0,014 de ouro por habitante), mas exige costa.' },
  universitaria: { name: 'Cidade Universitária', icon: '📚', desc: 'Escolas, bibliotecas e sábios: a cidade que pensa.', mods: { pros: 7, hlt: 2 }, gold: 0.012, crystals: 0.0006, aff: { planicie: 2, vale: 2, ruinas: 3, antigas: 3 }, perk: 'Prosperidade +7, saúde +2 e produz cristais todo dia.' },
  santa: { name: 'Cidade Santa', icon: '⛪', desc: 'Peregrinos, procissões e fé: o povo se une em torno do sagrado.', mods: { stab: 6, hap: 2 }, loyalty: 6, aff: { magico: 3, antigas: 2, ruinas: 2 }, perk: 'Estabilidade +6, felicidade +2 e mais lealdade à coroa.' },
  fronteira: { name: 'Fortaleza de Fronteira', icon: '🛡️', desc: 'Muralhas, torres e guarnição numerosa vigiando o limite do reino.', mods: { sec: 10, stab: 2, hap: -2 }, garrisonMult: 1.5, aff: {}, perk: 'Segurança +10, guarnição 50% maior, mas o povo vive tenso.' },
};
const SECOND_WEIGHT = 0.5;      // a segunda vocação vale metade
const DEPTH_MULT = [1, 1, 1.6]; // aprofundar = ×1,6
const isCoastal = (terrain) => COASTAL.includes(terrain);
function affinity(key, terrain, border) { const v = VOCATIONS[key]; let a = (v.aff && v.aff[terrain]) || 0; if (key === 'fronteira' && border) a += 4; if (key === 'porto' && !isCoastal(terrain)) a = -99; return a; }
function rankVocations(terrain, border, exclude = []) { return Object.keys(VOCATIONS).filter((k) => !exclude.includes(k)).map((k, i) => ({ k, a: affinity(k, terrain, border), i })).filter((x) => x.a > -50).sort((x, y) => y.a - x.a || x.i - y.i).map((x) => x.k); }

// ----------------------------------------------------------------- CARTÕES DE ESCOLHA (um por nível que a cidade alcança)
const MARCOS = { celeiro: 'Grande Celeiro Real', forja: 'Forja Colossal', porto: 'Farol do Porto Livre', universitaria: 'Grande Biblioteca', santa: 'Catedral', fronteira: 'Torre da Vigília' };
function buildCard(level, ctx) {
  const { terrain, border, voc } = ctx;
  if (level === 2) { const top = rankVocations(terrain, border).slice(0, 3); return { kind: 'vocacao', title: 'Uma vocação para a cidade', text: 'A vila cresce e já tem um jeito próprio. O que ela vai ser para o reino? A escolha define bônus, construções e os acontecimentos que vão aparecer aqui.', options: top.map((k) => ({ key: 'v:' + k, label: VOCATIONS[k].name, desc: VOCATIONS[k].desc + ' ' + VOCATIONS[k].perk, cost: 0 })) }; }
  if (level === 3) { const outros = rankVocations(terrain, border, [voc]).slice(0, 2); const nm = VOCATIONS[voc] ? VOCATIONS[voc].name : 'a vocação'; return { kind: 'caminho', title: 'Aprofundar ou diversificar', text: 'A cidade amadureceu. Dá para se especializar ainda mais ou abrir uma segunda frente (que rende metade do bônus).', options: [{ key: 'depth', label: 'Aprofundar: ' + nm, desc: 'O bônus da vocação sobe 60%.', cost: 0 }, ...outros.map((k) => ({ key: 'v2:' + k, label: 'Diversificar com ' + VOCATIONS[k].name, desc: VOCATIONS[k].desc, cost: 0 }))] }; }
  if (level === 4) return { kind: 'obra', title: 'Uma grande obra para a cidade', text: 'A Grande Cidade pode bancar uma obra que marque sua história. Todas custam ouro do tesouro do reino.', options: [
    { key: 'walls', label: 'Erguer muralhas e arregimentar guarnição', desc: 'Muralhas nível +1 e 8 soldados de guarnição.', cost: 300 },
    { key: 'market', label: 'Abrir o mercado franco', desc: 'Prosperidade +4 e renda de comércio permanente.', cost: 250 },
    { key: 'landmark', label: 'Construir o ' + (MARCOS[voc] || 'Grande Marco'), desc: 'Um marco único: fama, felicidade +3 e prosperidade +3.', cost: 450 }] };
  if (level === 5) return { kind: 'destino', title: 'O destino da Metrópole', text: 'A cidade virou uma das maiores do reino. Como a coroa quer tratá-la daqui para a frente?', options: [
    { key: 'foral', label: 'Conceder o Foral de cidade livre', desc: 'Autonomia: tributo limitado a 10%, felicidade e lealdade bem maiores, menos controle.', cost: 0 },
    { key: 'palace', label: 'Erguer o Palácio do Governador', desc: 'Estabilidade +5 e segurança +4, e o governador rende mais.', cost: 600 },
    { key: 'ambition', label: 'Apoiar a ambição de ser capital', desc: 'Prosperidade +8 e felicidade +3, mas a lealdade fica mais frágil.', cost: 0 }] };
  return null;
}
const PERKS_BY_OPTION = { market: { pros: 4, gold: 0.004 }, landmark: { hap: 3, pros: 3 }, palace: { stab: 5, sec: 4 }, ambition: { pros: 8, hap: 3, loyalty: -6 } };

// ----------------------------------------------------------------- GOVERNADOR: 31 TRAÇOS
const GOV_TRAITS = {
  leal_ate_a_morte: { stab: 1, loyalty: 6 }, ambicioso: { pros: 2, loyalty: -8, revolt: 1.4 }, avarento: { pros: 2, skim: 0.1 }, generoso: { hap: 3, pros: -1 }, corajoso: { sec: 4 }, covarde: { sec: -4, stab: -1 },
  curioso: { pros: 2 }, reservado: {}, carismatico: { hap: 2, loyalty: 5 }, rancoroso: { stab: -1, loyalty: -4 }, boemio: { hap: 3, pros: -2, stab: -1 }, devoto: { stab: 3, hap: 1 },
  racional: { pros: 3 }, impulsivo: { stab: -2, sec: 1 }, romantico: { hap: 2 }, orgulhoso: { stab: 1, loyalty: -4 }, humilde: { hap: 1, loyalty: 4 }, trabalhador: { pros: 3 },
  preguicoso: { pros: -3 }, honesto: { stab: 1, loyalty: 3 }, mentiroso: { stab: -1, skim: 0.06 }, desconfiado: { sec: 3, hap: -1 }, curandeiro_nato: { hlt: 6 }, saudavel: { hlt: 2 },
  fragil: { hlt: -2 }, sortudo: { pros: 1, luck: 0.15 }, azarado: { pros: -1, luck: -0.15 }, estudioso: { pros: 3 }, patriota: { stab: 1, loyalty: 6 }, mercenario: { sec: 2, loyalty: -5, skim: 0.04 }, protetor: { sec: 3, hap: 1 },
};
const TRAIT_TXT = { skim: (v) => `desvia ${Math.round(v * 100)}% do tributo`, revolt: () => 'pode liderar uma revolta', luck: (v) => (v > 0 ? 'ameniza ataques' : 'agrava ataques') };
function governorOf(sid) {
  const cs = db.prepare('SELECT governor_id FROM city_state WHERE settlement_id = ?').get(sid); if (!cs || !cs.governor_id) return null;
  const c = db.prepare('SELECT id, name, role, icon, loyalty FROM characters WHERE id = ?').get(cs.governor_id); if (!c) return null;
  let keys = []; try { const l = db.prepare('SELECT traits_json FROM character_life WHERE character_id = ?').get(c.id); keys = JSON.parse((l && l.traits_json) || '[]'); } catch (_e) { __kotDev(_e); keys = []; }
  const eff = { hap: 0, stab: 0, sec: 0, hlt: 0, pros: 0, loyalty: 0, skim: 0, revolt: 1, luck: 0 }; const traits = [];
  const L = require('./lifeCatalog').TRAITS;
  for (const k of keys) { const e = GOV_TRAITS[k]; if (!e) continue; for (const [a, v] of Object.entries(e)) { if (a === 'revolt') eff.revolt *= v; else eff[a] += v; } const def = L[k] || { name: k, icon: '' }; const parts = []; for (const [a, v] of Object.entries(e)) { if (TRAIT_TXT[a]) parts.push(TRAIT_TXT[a](v)); } const lab = { hap: 'felicidade', stab: 'estabilidade', sec: 'segurança', hlt: 'saúde', pros: 'prosperidade', loyalty: 'lealdade' }; for (const [a, v] of Object.entries(e)) if (lab[a]) parts.push(`${lab[a]} ${v > 0 ? '+' : ''}${v}`); traits.push({ key: k, name: def.name || k, icon: def.icon || '', effect: parts.join(', ') || 'sem efeito mecânico' }); }
  return { ...c, traits, eff };
}


// ----------------------------------------------------------------- ESTADO
function ctxOf(sid) { const s = db.prepare('SELECT s.*, k.current_day AS day, k.happiness AS khap FROM settlements s JOIN kingdoms k ON k.id = s.kingdom_id WHERE s.id = ?').get(sid); if (!s) return null; const tr = db.prepare('SELECT terrain, row, col FROM territories WHERE id = ?').get(s.territory_id) || {}; return { ...s, terrain: tr.terrain, row: tr.row, col: tr.col }; }
const popOf = (sid) => (db.prepare('SELECT total FROM settlement_population WHERE settlement_id = ?').get(sid) || { total: 0 }).total;
const stockOf = (sid) => db.prepare('SELECT * FROM settlement_resources WHERE settlement_id = ?').get(sid) || { gold: 0, food: 0 };
const csOf = (sid) => CE().ensureCity(sid);
const perksOf = (cs) => { try { return JSON.parse(cs.perks_json || '{}'); } catch (_e) { __kotDev(_e); return {}; } };
const defOf = (sid) => { db.prepare('INSERT OR IGNORE INTO city_defense (settlement_id) VALUES (?)').run(sid); return db.prepare('SELECT * FROM city_defense WHERE settlement_id = ?').get(sid); };
function logCity(sid, day, icon, title) { db.prepare('INSERT INTO city_log (settlement_id, day, icon, title) VALUES (?,?,?,?)').run(sid, day, icon || '', title); db.prepare('DELETE FROM city_log WHERE settlement_id = ? AND id NOT IN (SELECT id FROM city_log WHERE settlement_id = ? ORDER BY id DESC LIMIT 60)').run(sid, sid); }
const kingdomGold = (kid) => (db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid) || { gold: 0 }).gold;
const chargeKingdom = (kid, n) => { if (kingdomGold(kid) < n) throw new Error(`Isto custa ${n} de ouro do tesouro do reino (há ${Math.floor(kingdomGold(kid))}).`); if (n > 0) GE().applyEffectToKingdom(kid, { gold: -n }); };
function isBorder(ctx) { return !!db.prepare('SELECT 1 x FROM territories WHERE owner_ai_kingdom_id IS NOT NULL AND ABS(row - ?) <= 3 AND ABS(col - ?) <= 3 LIMIT 1').get(ctx.row, ctx.col); }
function distCapital(ctx) { const c = db.prepare('SELECT t.row, t.col FROM settlements s JOIN territories t ON t.id = s.territory_id WHERE s.kingdom_id = ? AND s.is_capital = 1').get(ctx.kingdom_id); return c ? Math.max(Math.abs(c.row - ctx.row), Math.abs(c.col - ctx.col)) : 0; }
function difficultyMult(kid) { try { const C = require('./campaignCatalog'); const d = require('./campaignEngine').ensureState(kid).difficulty; return (C.DIFFICULTIES[d] || C.DIFFICULTIES.normal).crisisMult; } catch (_e) { __kotDev(_e); return 1; } }
const ACTIVE = ['leal', 'inquieta', 'insubmissa']; const LOST = ['independente', 'ocupada']; const FREE = ['livre']; const INERT = (s) => LOST.includes(s) || FREE.includes(s); /* INERT: a cidade não aceita ordens nem sofre o sistema político (perdida ou livre) */ const STATUS_LABEL = { leal: 'Leal à coroa', inquieta: 'Inquieta', insubmissa: 'Insubmissa', independente: 'Independente', ocupada: 'Ocupada por um reino rival', vassala: 'Vassala', livre: 'Cidade livre aliada' };

// Produção e consumo POR DIA que o sistema de profundidade soma por cima da economia normal da cidade (vocação, obras e guarnição). Usada no tick e na vista de fluxos, para os dois nunca divergirem.
const GARRISON_GOLD = 0.4, GARRISON_FOOD = 0.15;
function extraNet(cs, pop, def) { const vm = vocMods(cs), pk = perksOf(cs); const r = (v) => Math.round(v * 100) / 100; return { gold: r((vm.gold + (pk.gold || 0)) * pop - def.garrison * GARRISON_GOLD), food: r(vm.food * pop - def.garrison * GARRISON_FOOD), iron: r(vm.iron * pop), stone: r(vm.stone * pop), crystals: r(vm.crystals * pop) }; }

// ----------------------------------------------------------------- MODIFICADORES
function vocMods(cs) { const o = { hap: 0, stab: 0, sec: 0, hlt: 0, pros: 0, gold: 0, food: 0, iron: 0, stone: 0, crystals: 0, loyalty: 0, garrisonMult: 1 }; const add = (v, w) => { if (!v) return; for (const k of ['hap', 'stab', 'sec', 'hlt', 'pros']) o[k] += ((v.mods && v.mods[k]) || 0) * w; o.gold += (v.gold || 0) * w; o.food += (v.food || 0) * w; o.iron += (v.iron || 0) * w; o.stone += (v.stone || 0) * w; o.crystals += (v.crystals || 0) * w; o.loyalty += (v.loyalty || 0) * w; if (v.garrisonMult) o.garrisonMult = Math.max(o.garrisonMult, 1 + (v.garrisonMult - 1) * w); }; add(VOCATIONS[cs.vocation], DEPTH_MULT[clamp(cs.vocation_depth || 1, 1, 2)]); add(VOCATIONS[cs.vocation2], SECOND_WEIGHT); return o; }
const garrisonMax = (pop, def, vm) => Math.max(2, Math.floor(pop / 20 * (1 + 0.25 * def.walls) * vm.garrisonMult));
const defStrength = (def) => def.garrison * (1 + 0.25 * def.walls) + def.walls * 6;
const defSecurity = (def, pop) => clamp(defStrength(def) / Math.max(8, pop / 35) * 7, 0, 14);
function modifiers(sid, cs, ctx, pop) {
  const out = { hap: 0, stab: 0, sec: 0, hlt: 0, pros: 0 }; const items = []; const K5 = Object.keys(out);
  const push = (label, m) => { let any = false; const it = { label }; for (const k of K5) if (m[k]) { out[k] += m[k]; it[k] = Math.round(m[k] * 10) / 10; any = true; } if (any) items.push(it); };
  const vm = vocMods(cs); if (cs.vocation) push('Vocação', vm); const pk = perksOf(cs); push('Obras e escolhas', pk); const gov = governorOf(sid); if (gov) push('Governador', gov.eff);
  if (cs.charter === 'foral') push('Foral', { hap: 3, stab: 2 }); if (cs.status === 'inquieta') push('Cidade inquieta', { hap: -2 }); if (cs.status === 'insubmissa') push('Cidade insubmissa', { hap: -5, stab: -4 });
  const def = defOf(sid); push('Guarnição e muralhas', { sec: defSecurity(def, pop) + def.walls * 2 });
  return { ...out, items, vm, gov, def };
}

// ----------------------------------------------------------------- LEALDADE E ESTADO POLÍTICO
function loyaltyTarget(sid, cs, ctx, gov, vm, pk) {
  const f = []; const add = (l, v) => { if (Math.abs(v) >= 0.5) f.push({ label: l, value: Math.round(v * 10) / 10 }); return v; }; let t = 0;
  t += add('Base', 62);
  if (gov) { let sk = 0; try { const c = db.prepare('SELECT attributes_json FROM characters WHERE id = ?').get(gov.id); const a = JSON.parse(c.attributes_json); sk = clamp(((a.administracao || 40) + (a.lideranca || 40)) / 200, 0, 1); } catch (_e) { __kotDev(_e); sk = 0.4; } t += add('Governador', sk * 10 + gov.eff.loyalty); } else t += add('Sem governador', -6);
  if (cs.festival_until > ctx.day) t += add('Festival', 5); if (cs.charter === 'foral') t += add('Foral', 12); t += add('Vocação', vm.loyalty); t += add('Obras e escolhas', pk.loyalty || 0);
  t += add('Tributo à capital', -cs.tribute_pct * 0.7); t += add('Distância da capital', -Math.min(18, distCapital(ctx) * 0.9));
  const pend = db.prepare("SELECT COUNT(*) c FROM city_decisions WHERE settlement_id = ? AND status = 'pendente'").get(sid).c; const pc = db.prepare("SELECT COUNT(*) c FROM city_choices WHERE settlement_id = ? AND status = 'pendente'").get(sid).c; t += add('Negligência (pendências)', -Math.min(10, pend * 2 + pc * 1.5));
  if (cs.happiness < 45) t += add('Povo infeliz', -(45 - cs.happiness) * 0.35); if (cs.tax_rate > 14) t += add('Imposto local alto', -(cs.tax_rate - 14) * 0.8);
  return { target: clamp(t, 5, 98), factors: f };
}
function setStatus(sid, cs, ctx, status, notifications, text, icon) { db.prepare('UPDATE city_state SET status = ?, status_day = ? WHERE settlement_id = ?').run(status, ctx.day, sid); logCity(sid, ctx.day, icon, text); notifications.push({ icon, category: LOST.includes(status) ? 'alert' : status === 'leal' ? 'success' : 'warning', message: `${ctx.name}: ${text}` }); }
function updateLoyalty(sid, cs, ctx, pop, notifications) {
  const gov = governorOf(sid); const vm = vocMods(cs); const pk = perksOf(cs);
  if (INERT(cs.status)) return;
  const { target } = loyaltyTarget(sid, cs, ctx, gov, vm, pk); const loy = clamp(cs.loyalty + (target - cs.loyalty) * 0.05, 0, 100); let unrest = cs.unrest_days;
  let st = cs.status; if (st === 'vassala') { /* vassala não se revolta */ } else { const nst = loy >= 45 ? 'leal' : loy >= 30 ? 'inquieta' : 'insubmissa'; if (nst !== st) { st = nst; const T = { leal: 'a lealdade à coroa se restabeleceu.', inquieta: 'o povo está inquieto com a coroa (lealdade baixa).', insubmissa: 'a cidade se recusa a pagar tributo e ameaça se rebelar!' }; setStatus(sid, cs, ctx, st, notifications, T[st], st === 'leal' ? '🤝' : '⚠️'); } }
  if (st === 'insubmissa' && loy < 22) unrest++; else unrest = Math.max(0, unrest - 1);
  db.prepare('UPDATE city_state SET loyalty = ?, unrest_days = ? WHERE settlement_id = ?').run(loy, unrest, sid);
  if (st === 'inquieta' && (ctx.day - cs.status_day) % 40 === 0 && ctx.day !== cs.status_day) petition(sid, ctx, notifications);
  if (st === 'inquieta' && cs.status !== 'inquieta') petition(sid, ctx, notifications);
  if (st === 'insubmissa' && unrest >= 20) revolt(sid, cs, ctx, pop, notifications);
}
function petition(sid, ctx, notifications) { if (db.prepare("SELECT 1 x FROM city_decisions WHERE settlement_id = ? AND kind = 'peticao' AND status = 'pendente'").get(sid)) return; db.prepare('INSERT INTO city_decisions (settlement_id, kind, day, deadline_day) VALUES (?,?,?,?)').run(sid, 'peticao', ctx.day, ctx.day + 20); logCity(sid, ctx.day, '📜', 'Os moradores enviam uma petição à coroa.'); notifications.push({ icon: '📜', category: 'alert', message: `${ctx.name}: uma petição do povo chegou ao trono (aba Cidades). Ignorá-la custa lealdade.` }); }
function revolt(sid, cs, ctx, pop, notifications) {
  const def = defOf(sid); const gov = governorOf(sid); const R = (25 + pop / 40) * (gov ? gov.eff.revolt : 1) * (0.8 + rnd() * 0.4); const D = defStrength(def) + cs.security / 4 + cs.level * 3;
  if (D >= R) { def.garrison = Math.floor(def.garrison * 0.7); db.prepare('UPDATE city_defense SET garrison = ? WHERE settlement_id = ?').run(def.garrison, sid); db.prepare('UPDATE city_state SET loyalty = 38, unrest_days = 0, status = ?, status_day = ? WHERE settlement_id = ?').run('inquieta', ctx.day, sid); logCity(sid, ctx.day, '🛡️', 'A guarnição sufocou um motim.'); notifications.push({ icon: '🛡️', category: 'warning', message: `${ctx.name}: um motim foi sufocado pela guarnição (a lealdade segue baixa).` }); return; }
  db.prepare('UPDATE city_state SET status = ?, status_day = ?, unrest_days = 0 WHERE settlement_id = ?').run('independente', ctx.day, sid); logCity(sid, ctx.day, '🏴', 'A cidade declarou independência da coroa!'); try { require('./dominion').onIndependence(ctx.kingdom_id, sid, ctx.day); } catch (_e) { __kotDev(_e); /* sem rebelião registrada */ } notifications.push({ icon: '🏴', category: 'alert', message: `${ctx.name} declarou independência! Reconquiste, compre de volta ou aceite a vassalagem (aba Cidades).` });
}

// ----------------------------------------------------------------- AMEAÇAS
function runThreat(sid, cs, ctx, pop, notifications, forceNow = false) {
  if ((process.env.KOT_TENSION === '0' && !forceNow) || INERT(cs.status)) return; try { if (!forceNow && require('./adminFlags').flag(ctx.kingdom_id, 'no_city_threats')) return; } catch (_e) { __kotDev(_e); /* sem admin */ } const forced = forceNow || process.env.KOT_CITY_RAID === 'sempre'; const day = ctx.day; const era = eraOf(day); if (!forced && day < 120) return;
  const def = defOf(sid); if (!forced && day - def.last_raid_day < 20) return; const gov = governorOf(sid); const luck = gov ? gov.eff.luck : 0;
  const p = forced ? 1 : clamp(0.0007 * [0.5, 0.8, 1.2, 1.8, 2.4][era - 1] * Math.sqrt(Math.max(200, pop) / 1000) * difficultyMult(ctx.kingdom_id) * (1 - luck), 0, 0.02); if (rnd() >= p) return;
  const ai = db.prepare('SELECT a.name n, a.id i FROM ai_kingdoms a JOIN territories t ON t.owner_ai_kingdom_id = a.id ORDER BY (ABS(t.row - ?) + ABS(t.col - ?)) ASC LIMIT 1').get(ctx.row, ctx.col); const who = ai ? ai.n : 'bandoleiros';
  const S = (14 + 12 * era) * Math.sqrt(Math.max(200, pop) / 1000) * (0.7 + 0.6 * rnd()); const D = defStrength(def) + cs.security * 0.25 + cs.level * 3; const st = stockOf(sid); db.prepare('UPDATE city_defense SET last_raid_day = ? WHERE settlement_id = ?').run(day, sid);
  if (D >= S) { const lost = Math.min(def.garrison, Math.ceil(def.garrison * 0.08)); db.prepare('UPDATE city_defense SET garrison = garrison - ?, repelled = repelled + 1 WHERE settlement_id = ?').run(lost, sid); logCity(sid, day, '🛡️', `Assalto de ${who} repelido pela guarnição.`); notifications.push({ icon: '🛡️', category: 'success', message: `${ctx.name}: assalto de ${who} repelido!` }); return; }
  const ratio = clamp((S - D) / S, 0.1, 1); const gold = Math.floor(st.gold * 0.25 * ratio); const dead = Math.ceil(def.garrison * 0.35 * ratio); const popLoss = Math.floor(pop * 0.02 * ratio);
  db.prepare('UPDATE settlement_resources SET gold = MAX(0, gold - ?) WHERE settlement_id = ?').run(gold, sid); db.prepare('UPDATE settlement_population SET total = MAX(20, total - ?) WHERE settlement_id = ?').run(popLoss, sid); db.prepare('UPDATE city_state SET prosperity = MAX(0, prosperity - ?) WHERE settlement_id = ?').run(8 * ratio, sid); db.prepare('UPDATE city_defense SET garrison = MAX(0, garrison - ?), suffered = suffered + 1 WHERE settlement_id = ?').run(dead, sid);
  logCity(sid, day, '🔥', `${who} saqueou a cidade: −${gold} de ouro, −${popLoss} habitantes.`); notifications.push({ icon: '🔥', category: 'warning', message: `${ctx.name}: ${who} saqueou a cidade (−${gold} de ouro, −${popLoss} habitantes). Guarnição e muralhas reduzem o estrago.` });
  const conq = process.env.KOT_CITY_CONQUEST === 'sempre' || (era >= 3 && def.garrison === 0 && ratio >= 0.6 && rnd() < 0.25);
  if (conq && ai) { db.prepare('UPDATE city_state SET status = ?, status_day = ?, occupier_ai = ? WHERE settlement_id = ?').run('ocupada', day, ai.i, sid); logCity(sid, day, '🏴', `${ai.n} ocupou a cidade!`); notifications.push({ icon: '🏴', category: 'alert', message: `${ctx.name} foi OCUPADA por ${ai.n}! Reconquiste ou pague o resgate (aba Cidades).` }); }
}

// ----------------------------------------------------------------- CARTÕES DE ESCOLHA
function ensureCards(sid, cs, ctx, notifications) {
  if (INERT(cs.status) || cs.level < 2) return;
  for (let lvl = 2; lvl <= Math.min(5, cs.level); lvl++) {
    if (db.prepare('SELECT 1 x FROM city_choices WHERE settlement_id = ? AND level = ?').get(sid, lvl)) continue;
    if (lvl < cs.level) { db.prepare("INSERT INTO city_choices (settlement_id, level, kind, options_json, status, day) VALUES (?,?,?,?,?,?)").run(sid, lvl, 'pulada', '[]', 'pulada', ctx.day); continue; }
    const card = (lvl >= 3 && !cs.vocation) ? buildCard(2, { terrain: ctx.terrain, border: isBorder(ctx), voc: '' }) : buildCard(lvl, { terrain: ctx.terrain, border: isBorder(ctx), voc: cs.vocation });
    if (!card) continue; db.prepare('INSERT INTO city_choices (settlement_id, level, kind, options_json, status, day) VALUES (?,?,?,?,?,?)').run(sid, lvl, card.kind, JSON.stringify(card), 'pendente', ctx.day);
    logCity(sid, ctx.day, '🗳️', `${card.title}: a cidade espera uma escolha da coroa.`); notifications.push({ icon: '🗳️', category: 'alert', message: `${ctx.name} cresceu! ${card.title} (aba Cidades).` });
  }
}
function pendingChoice(sid) { const r = db.prepare("SELECT * FROM city_choices WHERE settlement_id = ? AND status = 'pendente' ORDER BY id DESC LIMIT 1").get(sid); if (!r) return null; let card = {}; try { card = JSON.parse(r.options_json); } catch (_e) { __kotDev(_e); card = {}; } return { id: r.id, level: r.level, ...card }; }
function chooseOption(kid, sid, choiceId, key) {
  const ctx = ctxOf(sid); if (!ctx || ctx.kingdom_id !== kid || ctx.is_capital) throw new Error('Cidade não encontrada.'); assertControl(sid);
  const row = db.prepare("SELECT * FROM city_choices WHERE id = ? AND settlement_id = ? AND status = 'pendente'").get(choiceId, sid); if (!row) throw new Error('Escolha não encontrada ou já feita.'); let card = {}; try { card = JSON.parse(row.options_json); } catch (_e) { __kotDev(_e); /* noop */ }
  const opt = (card.options || []).find((o) => o.key === key); if (!opt) throw new Error('Opção inválida.'); const cs = csOf(sid); const pk = perksOf(cs); const merge = (add) => { for (const [a, v] of Object.entries(add)) pk[a] = Math.round(((pk[a] || 0) + v) * 1000) / 1000; db.prepare('UPDATE city_state SET perks_json = ? WHERE settlement_id = ?').run(JSON.stringify(pk), sid); };
  if (opt.cost) chargeKingdom(kid, opt.cost); const def = defOf(sid); let msg = opt.label;
  if (key.startsWith('v:')) { const k = key.slice(2); if (!VOCATIONS[k]) throw new Error('Vocação inválida.'); db.prepare('UPDATE city_state SET vocation = ?, vocation_depth = 1 WHERE settlement_id = ?').run(k, sid); msg = `${ctx.name} agora é ${VOCATIONS[k].name}.`; }
  else if (key === 'depth') { db.prepare('UPDATE city_state SET vocation_depth = 2 WHERE settlement_id = ?').run(sid); msg = `${ctx.name} aprofundou a vocação (${(VOCATIONS[cs.vocation] || {}).name}).`; }
  else if (key.startsWith('v2:')) { const k = key.slice(3); db.prepare('UPDATE city_state SET vocation2 = ? WHERE settlement_id = ?').run(k, sid); msg = `${ctx.name} abriu uma segunda frente: ${VOCATIONS[k].name}.`; }
  else if (key === 'walls') { db.prepare('UPDATE city_defense SET walls = walls + 1, garrison = garrison + 8 WHERE settlement_id = ?').run(sid); msg = `${ctx.name} ergueu muralhas e arregimentou 8 soldados.`; }
  else if (key === 'market') { merge(PERKS_BY_OPTION.market); msg = `${ctx.name} abriu o mercado franco.`; }
  else if (key === 'landmark') { merge(PERKS_BY_OPTION.landmark); const nm = MARCOS[cs.vocation] || 'Grande Marco'; db.prepare('INSERT INTO landmarks (kingdom_id, settlement_id, lm_key, name, built_day, fame, tier, history_json) VALUES (?,?,?,?,?,?,?,?)').run(kid, sid, 'cidade_' + (cs.vocation || 'marco'), nm, ctx.day, 40, 2, '[]'); msg = `${ctx.name} concluiu o seu marco: ${nm}.`; }
  else if (key === 'foral') { grantCharter(kid, sid, true); msg = `${ctx.name} recebeu o Foral de cidade livre.`; }
  else if (key === 'palace') { merge(PERKS_BY_OPTION.palace); msg = `${ctx.name} ergueu o Palácio do Governador.`; }
  else if (key === 'ambition') { merge(PERKS_BY_OPTION.ambition); msg = `${ctx.name} sonha em ser capital: prospera, mas é menos leal.`; }
  db.prepare("UPDATE city_choices SET status = 'resolvida', chosen = ? WHERE id = ?").run(key, choiceId); logCity(sid, ctx.day, '🗳️', msg); return { message: msg };
}

// ----------------------------------------------------------------- GOVERNADOR PROPÕE PROJETOS
const PROJECT_BY_TRAIT = [['devoto', 'projeto_templo'], ['estudioso', 'projeto_escola'], ['racional', 'projeto_escola'], ['curioso', 'projeto_escola'], ['corajoso', 'projeto_muralha'], ['protetor', 'projeto_muralha'], ['desconfiado', 'projeto_muralha'], ['mercenario', 'projeto_muralha'], ['curandeiro_nato', 'projeto_hospital'], ['trabalhador', 'projeto_mercado'], ['avarento', 'projeto_mercado'], ['ambicioso', 'projeto_mercado']];
function governorProposal(sid, cs, ctx, notifications) {
  if (INERT(cs.status) || cs.level < 2 || ctx.day - cs.last_proposal_day < 45) return; const gov = governorOf(sid); if (!gov) return;
  if (db.prepare("SELECT 1 x FROM city_decisions WHERE settlement_id = ? AND status = 'pendente' AND kind LIKE 'projeto_%'").get(sid)) return;
  const keys = gov.traits.map((x) => x.key); let kind = 'projeto_aqueduto'; for (const [tk, pk] of PROJECT_BY_TRAIT) if (keys.includes(tk)) { kind = pk; break; }
  db.prepare('INSERT INTO city_decisions (settlement_id, kind, day, deadline_day) VALUES (?,?,?,?)').run(sid, kind, ctx.day, ctx.day + 25); db.prepare('UPDATE city_state SET last_proposal_day = ? WHERE settlement_id = ?').run(ctx.day, sid);
  logCity(sid, ctx.day, '📋', `${gov.name} propõe um projeto para a cidade.`); notifications.push({ icon: '📋', category: 'info', message: `${ctx.name}: o governador ${gov.name} propõe um projeto (aba Cidades).` });
}

// ----------------------------------------------------------------- TRIBUTO, EXTRAS DE DESFECHO, CONTROLE
function tributeAdjust(sid, cs) { const gov = governorOf(sid); let take = require('./cityProtests').striking(sid) ? 0 : 1; /* greve: a cidade não paga tributo */ if (cs.status === 'inquieta') take = 0.5; if (cs.status === 'insubmissa' || INERT(cs.status)) take = 0; const pct = cs.charter === 'foral' ? Math.min(10, cs.tribute_pct) : cs.tribute_pct; return { take, pct, skim: gov && !LOST.includes(cs.status) ? gov.eff.skim : 0, governor: gov ? gov.name : null }; }
function assertControl(sid) { const cs = db.prepare('SELECT status FROM city_state WHERE settlement_id = ?').get(sid); if (!cs) return; if (cs.status === 'ocupada') throw new Error('A cidade está ocupada por um reino rival: reconquiste-a ou pague o resgate.'); if (cs.status === 'independente') throw new Error('A cidade é independente: reconquiste-a, compre-a de volta ou aceite a vassalagem.'); if (cs.status === 'livre') throw new Error('A cidade é livre e aliada: ela se governa sozinha. Só dá para reintegrá-la ao reino (aba Governo).'); }
function applyExtras(c, o) {
  const sid = c.sid, kid = c.kid; if (!sid) return;
  if (o.prosperity || o.health) db.prepare('UPDATE city_state SET prosperity = MIN(100, MAX(0, prosperity + ?)), health = MIN(100, MAX(0, health + ?)) WHERE settlement_id = ?').run(o.prosperity || 0, o.health || 0, sid);
  if (o.loyalty) db.prepare('UPDATE city_state SET loyalty = MIN(100, MAX(0, loyalty + ?)) WHERE settlement_id = ?').run(o.loyalty, sid);
  if (o.tribute) db.prepare('UPDATE city_state SET tribute_pct = MIN(40, MAX(0, tribute_pct + ?)) WHERE settlement_id = ?').run(o.tribute, sid);
  if (o.kgold) GE().applyEffectToKingdom(kid, { gold: o.kgold });
  if (o.perk) { const cs = csOf(sid); const pk = perksOf(cs); for (const [a, v] of Object.entries(o.perk)) pk[a] = Math.round(((pk[a] || 0) + v) * 1000) / 1000; db.prepare('UPDATE city_state SET perks_json = ? WHERE settlement_id = ?').run(JSON.stringify(pk), sid); }
  if (o.govLoyalty) { const cs = csOf(sid); if (cs.governor_id) db.prepare('UPDATE characters SET loyalty = MIN(100, MAX(0, loyalty + ?)) WHERE id = ?').run(o.govLoyalty, cs.governor_id); }
  if (o.foral) { try { grantCharter(kid, sid, true); } catch (_e) { __kotDev(_e); /* já tinha */ } }
  if (o.fireGovernor) db.prepare('UPDATE city_state SET governor_id = NULL WHERE settlement_id = ?').run(sid);
  if (o.garrison) { defOf(sid); db.prepare('UPDATE city_defense SET garrison = MAX(0, garrison + ?) WHERE settlement_id = ?').run(o.garrison, sid); }
  if (o.vassal) require('./vassalRulers').applyEffect(sid, o.vassal, (ctxOf(sid) || {}).day || 0); /* Etapa 109 */
  if (o.protest) require('./cityProtests').respond(sid, o.protest, (ctxOf(sid) || {}).day || 0); /* Etapa 101: a resposta ao protesto */
  if (o.next) { const day = (ctxOf(sid) || {}).day || 0; db.prepare("INSERT INTO city_decisions (settlement_id, kind, day, deadline_day, status) VALUES (?,?,?,?, 'agendada')").run(sid, o.next, day + (o.delay || 20), day + (o.delay || 20) + 20); }
}

// ----------------------------------------------------------------- DEFESA, FORAL, RECUPERAÇÃO
function defenseAction(kid, sid, action, count) {
  const ctx = ctxOf(sid); if (!ctx || ctx.kingdom_id !== kid || ctx.is_capital) throw new Error('Cidade não encontrada.'); assertControl(sid); const cs = csOf(sid); const pop = popOf(sid); const def = defOf(sid); const vm = vocMods(cs); const st = stockOf(sid); const max = garrisonMax(pop, def, vm); const n = Math.max(1, Math.floor(Number(count) || 1));
  if (action === 'recruit') { const room = max - def.garrison; if (room <= 0) throw new Error(`A guarnição já está no máximo (${max}). Muralhas e população maiores aumentam o limite.`); const q = Math.min(n, room); const gold = q * 40, food = q * 8; if (st.gold < gold || st.food < food) throw new Error(`Recrutar ${q} soldado(s) custa ${gold} de ouro e ${food} de comida da cidade (tem ${Math.floor(st.gold)} e ${Math.floor(st.food)}). Envie recursos da capital na aba Estoque.`); db.prepare('UPDATE settlement_resources SET gold = gold - ?, food = food - ? WHERE settlement_id = ?').run(gold, food, sid); db.prepare('UPDATE city_defense SET garrison = garrison + ? WHERE settlement_id = ?').run(q, sid); logCity(sid, ctx.day, '🛡️', `${q} soldado(s) alistado(s) na guarnição.`); return { message: `${q} soldado(s) alistado(s): guarnição de ${def.garrison + q}/${max}.` }; }
  if (action === 'dismiss') { const q = Math.min(n, def.garrison); if (q <= 0) throw new Error('Não há guarnição para dispensar.'); db.prepare('UPDATE city_defense SET garrison = garrison - ? WHERE settlement_id = ?').run(q, sid); return { message: `${q} soldado(s) dispensado(s) (a manutenção cai).` }; }
  if (action === 'walls') { if (def.walls >= 3) throw new Error('As muralhas já estão no nível máximo (3).'); const cost = 400 * (def.walls + 1) * (def.walls + 1); if (st.gold < cost) throw new Error(`Muralhas nível ${def.walls + 1} custam ${cost} de ouro da cidade (tem ${Math.floor(st.gold)}).`); db.prepare('UPDATE settlement_resources SET gold = gold - ? WHERE settlement_id = ?').run(cost, sid); db.prepare('UPDATE city_defense SET walls = walls + 1 WHERE settlement_id = ?').run(sid); logCity(sid, ctx.day, '🧱', `Muralhas ampliadas para o nível ${def.walls + 1}.`); return { message: `Muralhas no nível ${def.walls + 1} (−${cost} de ouro).` }; }
  throw new Error('Ação de defesa inválida.');
}
function grantCharter(kid, sid, grant) {
  const ctx = ctxOf(sid); if (!ctx || ctx.kingdom_id !== kid || ctx.is_capital) throw new Error('Cidade não encontrada.'); assertControl(sid); const cs = csOf(sid);
  if (grant) { if (cs.charter === 'foral') throw new Error('A cidade já tem o Foral.'); db.prepare("UPDATE city_state SET charter = 'foral', tribute_pct = MIN(tribute_pct, 10), tax_rate = MIN(tax_rate, 14), loyalty = MIN(100, loyalty + 8) WHERE settlement_id = ?").run(sid); logCity(sid, ctx.day, '📜', 'A coroa concedeu o Foral de cidade livre.'); return { message: 'Foral concedido: tributo limitado a 10%, imposto local a 14% e mais lealdade.' }; }
  if (cs.charter !== 'foral') throw new Error('A cidade não tem Foral.'); db.prepare("UPDATE city_state SET charter = 'padrao', loyalty = MAX(0, loyalty - 15) WHERE settlement_id = ?").run(sid); logCity(sid, ctx.day, '📜', 'A coroa revogou o Foral. O povo se sente traído.'); return { message: 'Foral revogado. A lealdade caiu 15 pontos.' };
}
function grantFreedom(kid, sid) {
  const ctx = ctxOf(sid); if (!ctx || ctx.kingdom_id !== kid || ctx.is_capital) throw new Error('Cidade não encontrada.'); const cs = csOf(sid);
  if (INERT(cs.status)) throw new Error('Esta cidade já não está sob o seu comando.'); if (cs.level < 3) throw new Error('Só uma cidade de nível 3 (Cidade) ou mais pode ser declarada livre.');
  db.prepare("UPDATE city_state SET status = 'livre', status_day = ?, loyalty = 85, unrest_days = 0, tribute_pct = 0 WHERE settlement_id = ?").run(ctx.day, sid); GE().applyEffectToKingdom(kid, { stability: 1 });
  logCity(sid, ctx.day, '🕊️', 'A coroa declarou a cidade livre e aliada.'); return { message: `${ctx.name} agora é uma cidade livre e aliada: não paga tributo, não se rebela e envia 2% do seu ouro ao reino a cada 30 dias. Você perde o controle dela.` };
}
// ----------------------------------------------------------------- AUTONOMIA DO VASSALO (Etapa 98)
// Quanto mais autonomia, MENOS tributo (30% com 0, 5% com 100) e, pelo fator "Tributo à capital" que já existe, MAIS lealdade. Mudar tem custo: depois de uma mudança, 30 dias de espera; cortar a autonomia em mais de 20 pontos de uma vez ofende o vassalo (−10 de lealdade).
const AUTONOMY_COOLDOWN = 30; const vassalTribute = (a) => clamp(Math.round(30 - a * 0.25), 5, 30);
function autonomyInfo(cs, day) { if (cs.status !== 'vassala') return null; return { value: cs.autonomy, tribute: cs.tribute_pct, cooldown: AUTONOMY_COOLDOWN, canChangeIn: Math.max(0, AUTONOMY_COOLDOWN - (day - cs.autonomy_day)), scale: [{ at: 0, tribute: vassalTribute(0) }, { at: 50, tribute: vassalTribute(50) }, { at: 100, tribute: vassalTribute(100) }] }; }
function setAutonomy(kid, sid, value) {
  const ctx = ctxOf(sid); if (!ctx || ctx.kingdom_id !== kid || ctx.is_capital) throw new Error('Cidade não encontrada.'); const cs = csOf(sid); if (cs.status !== 'vassala') throw new Error('Só uma cidade vassala tem autonomia para ajustar.');
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') throw new Error('A autonomia vai de 0 a 100.'); /* Number(null) é 0: sem isto, null virava autonomia 0 */ const v = Math.round(Number(value)); if (!Number.isFinite(v) || v < 0 || v > 100) throw new Error('A autonomia vai de 0 a 100.'); const wait = AUTONOMY_COOLDOWN - (ctx.day - cs.autonomy_day); if (wait > 0) throw new Error(`O vassalo ainda digere a última mudança: espere ${wait} dia(s).`); if (v === cs.autonomy) throw new Error('A autonomia já é essa.');
  const cut = cs.autonomy - v; const ofensa = cut > 20; db.prepare('UPDATE city_state SET autonomy = ?, autonomy_day = ?, tribute_pct = ?, loyalty = MAX(0, loyalty - ?) WHERE settlement_id = ?').run(v, ctx.day, vassalTribute(v), ofensa ? 10 : 0, sid);
  logCity(sid, ctx.day, '🤝', `A autonomia do vassalo passou de ${cs.autonomy} para ${v} (tributo ${vassalTribute(v)}%).${ofensa ? ' O corte foi brusco e ofendeu a cidade.' : ''}`);
  return { message: `Autonomia de ${ctx.name}: ${v} (tributo de ${vassalTribute(v)}%).${ofensa ? ' O corte foi brusco: a lealdade caiu 10 pontos.' : ''}`, autonomy: v, tribute: vassalTribute(v) };
}
function recoverOptions(sid, cs, pop) { const def = defOf(sid); const army = (db.prepare('SELECT COALESCE(SUM(quantity),0) q FROM army_units WHERE kingdom_id = (SELECT kingdom_id FROM settlements WHERE id = ?)').get(sid) || { q: 0 }).q; let backing = 0; try { backing = require('./dominion').backing((db.prepare('SELECT kingdom_id k FROM settlements WHERE id = ?').get(sid) || {}).k, 'city', sid); } catch (_e) { __kotDev(_e); /* sem apoio */ } const D = defStrength(def) + cs.level * 8 + cs.security / 4 + backing; const A = army * 1.2; const chance = A <= 0 ? 0 : clamp(A / (A + D), 0.1, 0.9); const opts = [];
  if (LOST.includes(cs.status)) { opts.push({ key: 'reconquistar', label: 'Reconquistar pela força', cost: 200 * cs.level, chance: Math.round(chance * 100), desc: army > 0 ? `Tropas do reino: ${army}. Resistência da cidade: ${Math.round(D)}.` : 'Você não tem tropas.' }); opts.push({ key: 'comprar', label: cs.status === 'ocupada' ? 'Pagar o resgate' : 'Comprar a lealdade de volta', cost: Math.round(500 * cs.level * (1 + pop / 2000) * (cs.status === 'ocupada' ? 1.3 : 1)), chance: 100, desc: 'Ouro do tesouro do reino. Sempre funciona.' }); if (cs.status === 'independente') opts.push({ key: 'vassalagem', label: 'Aceitar a vassalagem', cost: 0, chance: 100, desc: 'A cidade volta a pagar 20% de tributo, mas governa a si mesma.' }); }
  if (cs.status === 'vassala' || cs.status === 'livre') opts.push({ key: 'integrar', label: 'Reintegrar ao reino', cost: 300 * cs.level, chance: 100, desc: cs.status === 'livre' ? 'A cidade abre mão da liberdade e volta a ser governada por você (a lealdade começa em 50).' : 'A cidade volta a ser governada por você.' }); return opts; }
function recover(kid, sid, action) {
  const ctx = ctxOf(sid); if (!ctx || ctx.kingdom_id !== kid || ctx.is_capital) throw new Error('Cidade não encontrada.'); const cs = csOf(sid); const pop = popOf(sid); const opt = recoverOptions(sid, cs, pop).find((o) => o.key === action); if (!opt) throw new Error('Esta ação não está disponível para a cidade neste estado.');
  const back = (loy) => db.prepare("UPDATE city_state SET status = 'leal', status_day = ?, loyalty = ?, unrest_days = 0, occupier_ai = 0 WHERE settlement_id = ?").run(ctx.day, loy, sid);
  if (action === 'reconquistar') { chargeKingdom(kid, opt.cost); if (opt.chance <= 0) throw new Error('Você não tem tropas para reconquistar a cidade.'); const win = rnd() < opt.chance / 100; const tot = db.prepare('SELECT COALESCE(SUM(quantity),0) q FROM army_units WHERE kingdom_id = ?').get(kid).q; const lose = Math.ceil(tot * (win ? 0.08 : 0.2)); let left = lose; for (const r of db.prepare('SELECT id, quantity FROM army_units WHERE kingdom_id = ? ORDER BY quantity DESC').all(kid)) { if (left <= 0) break; const q = Math.min(r.quantity, left); db.prepare('UPDATE army_units SET quantity = quantity - ? WHERE id = ?').run(q, r.id); left -= q; }
    if (win) { back(40); db.prepare('UPDATE city_defense SET garrison = CAST(garrison / 2 AS INTEGER) WHERE settlement_id = ?').run(sid); db.prepare('UPDATE city_state SET prosperity = MAX(0, prosperity - 5) WHERE settlement_id = ?').run(sid); logCity(sid, ctx.day, '⚔️', 'A coroa reconquistou a cidade.'); return { message: `${ctx.name} foi reconquistada (−${lose} soldados).` }; } logCity(sid, ctx.day, '⚔️', 'A tentativa de reconquista fracassou.'); return { message: `A reconquista fracassou (−${lose} soldados, −${opt.cost} de ouro).`, failed: true }; }
  if (action === 'comprar') { chargeKingdom(kid, opt.cost); back(45); logCity(sid, ctx.day, '💰', 'A coroa comprou de volta a lealdade da cidade.'); return { message: `${ctx.name} voltou ao reino (−${opt.cost} de ouro).` }; }
  if (action === 'vassalagem') { db.prepare("UPDATE city_state SET status = 'vassala', status_day = ?, tribute_pct = ?, autonomy = 50, autonomy_day = ?, loyalty = 55, unrest_days = 0 WHERE settlement_id = ?").run(ctx.day, vassalTribute(50), ctx.day, sid); logCity(sid, ctx.day, '🤝', 'A cidade aceitou a vassalagem.'); return { message: `${ctx.name} é agora uma cidade vassala (20% de tributo).` }; }
  if (action === 'integrar') { chargeKingdom(kid, opt.cost); back(50); logCity(sid, ctx.day, '🤝', 'A cidade foi reintegrada ao reino.'); return { message: `${ctx.name} foi reintegrada (−${opt.cost} de ouro).` }; }
  throw new Error('Ação inválida.');
}

// ----------------------------------------------------------------- ARCOS DE CIDADE (decisões encadeadas)
function activateScheduled(sid, ctx, notifications) {
  for (const d of db.prepare("SELECT * FROM city_decisions WHERE settlement_id = ? AND status = 'agendada' AND day <= ?").all(sid, ctx.day)) {
    db.prepare("UPDATE city_decisions SET status = 'pendente', deadline_day = ? WHERE id = ?").run(ctx.day + 20, d.id); const def = CE().DECISIONS[d.kind]; if (!def) continue;
    logCity(sid, ctx.day, def.icon, `${def.title}: exige uma decisão.`); notifications.push({ icon: def.icon, category: 'alert', message: `${ctx.name}: ${def.title}. Decida em 20 dias (aba Cidades).` });
  }
}
function startArcs(sid, cs, ctx, notifications) {
  if (INERT(cs.status)) return; const had = (pref) => db.prepare("SELECT 1 x FROM city_decisions WHERE settlement_id = ? AND kind LIKE ?").get(sid, pref + '%');
  const force = process.env.KOT_CITY_ARCS === 'sempre';
  if (cs.level >= 4 && !had('arco_capital') && (force || rnd() < 0.003)) { db.prepare("INSERT INTO city_decisions (settlement_id, kind, day, deadline_day, status) VALUES (?,?,?,?, 'pendente')").run(sid, 'arco_capital_1', ctx.day, ctx.day + 20); logCity(sid, ctx.day, '👑', 'Os notáveis da cidade sonham em ser a capital.'); notifications.push({ icon: '👑', category: 'alert', message: `${ctx.name}: os notáveis querem a capital! (aba Cidades)` }); }
  const gov = governorOf(sid); if (gov && !had('arco_governador') && gov.loyalty < 50 && gov.traits.some((x) => ['avarento', 'mentiroso', 'mercenario', 'ambicioso'].includes(x.key)) && (force || rnd() < 0.003)) { db.prepare("INSERT INTO city_decisions (settlement_id, kind, day, deadline_day, status) VALUES (?,?,?,?, 'pendente')").run(sid, 'arco_governador_1', ctx.day, ctx.day + 20); logCity(sid, ctx.day, '🪙', 'Correm rumores sobre o tesouro da cidade.'); notifications.push({ icon: '🪙', category: 'alert', message: `${ctx.name}: rumores sobre o tesouro e o governador. (aba Cidades)` }); }
  // Etapa 95: arcos por vocação (tabela em cityContent.ARC_STARTS). Um arco por vez por cidade; cada um começa uma única vez.
  if (!db.prepare("SELECT 1 x FROM city_decisions WHERE settlement_id = ? AND kind LIKE 'arco_%' AND status IN ('pendente','agendada')").get(sid)) {
    const info = { voc: cs.vocation, voc2: cs.vocation2, terrain: ctx.terrain, level: cs.level };
    for (const a of require('./cityContent').ARC_STARTS) { if (!a.when(info) || had(a.prefix) || !(force || rnd() < 0.003)) continue;
      db.prepare("INSERT INTO city_decisions (settlement_id, kind, day, deadline_day, status) VALUES (?,?,?,?, 'pendente')").run(sid, a.first, ctx.day, ctx.day + 20); logCity(sid, ctx.day, a.icon, a.log); notifications.push({ icon: a.icon, category: 'alert', message: `${ctx.name}: ${a.log} (aba Cidades)` }); break; }
  }
}

// ----------------------------------------------------------------- TICK DIÁRIO
function daily(sid, notifications) {
  const ctx = ctxOf(sid); if (!ctx || ctx.is_capital) return; const cs = csOf(sid); const pop = popOf(sid); updateLoyalty(sid, cs, ctx, pop, notifications); const cs2 = csOf(sid); if (!INERT(cs2.status)) require('./cityProtests').tick({ sid, cs: cs2, ctx, pop, notifications, log: (icon, txt) => logCity(sid, ctx.day, icon, txt) }); require('./vassalRulers').tick(sid, ctx, notifications); /* Etapa 109: o governante do vassalo pensa, convoca-se tropas, devolvem-se */ const vm = vocMods(cs2), pk = perksOf(cs2);
  if (FREE.includes(cs2.status) && ctx.day % 30 === 0) { const st0 = stockOf(sid); const div = Math.floor(st0.gold * 0.02); if (div > 0) { db.prepare('UPDATE settlement_resources SET gold = gold - ? WHERE settlement_id = ?').run(div, sid); GE().applyEffectToKingdom(ctx.kingdom_id, { gold: div }); logCity(sid, ctx.day, '🪙', `A cidade livre enviou ${div} de ouro ao reino (dividendo voluntário).`); notifications.push({ icon: '🪙', category: 'info', message: `${ctx.name} (cidade livre) enviou ${div} de ouro ao tesouro do reino.` }); } }
  { const q = (v) => Math.round(v * 10) / 10; const pf = require('./cityProtests').productionFactor(sid); /* greve: metade da produção */ const prod = { gold: q((vm.gold + (pk.gold || 0)) * pop * pf), food: q(vm.food * pop * pf), iron: q(vm.iron * pop * pf), stone: q(vm.stone * pop * pf), crystals: q(vm.crystals * pop * pf) };
    if (Object.values(prod).some((v) => v > 0)) db.prepare('UPDATE settlement_resources SET gold = gold + ?, food = food + ?, iron = iron + ?, stone = stone + ?, crystals = crystals + ? WHERE settlement_id = ?').run(prod.gold, prod.food, prod.iron, prod.stone, prod.crystals, sid); }
  const def = defOf(sid); if (def.garrison > 0) { const upG = def.garrison * GARRISON_GOLD, upF = def.garrison * GARRISON_FOOD; const st1 = stockOf(sid);
    if (st1.gold >= upG && st1.food >= upF) db.prepare('UPDATE settlement_resources SET gold = gold - ?, food = food - ? WHERE settlement_id = ?').run(upG, upF, sid);
    else { const d = Math.max(1, Math.floor(def.garrison * 0.1)); db.prepare('UPDATE city_defense SET garrison = MAX(0, garrison - ?) WHERE settlement_id = ?').run(d, sid); if (ctx.day % 10 === 0) notifications.push({ icon: '🛡️', category: 'warning', message: `${ctx.name}: sem ${st1.gold < upG ? 'ouro para o soldo' : 'comida para a guarnição'}, soldados desertam.` }); } }
  activateScheduled(sid, ctx, notifications); startArcs(sid, cs2, ctx, notifications);
  ensureCards(sid, cs2, ctx, notifications); governorProposal(sid, cs2, ctx, notifications); runThreat(sid, cs2, ctx, pop, notifications);
}

// ----------------------------------------------------------------- VISÃO PARA A JANELA DA CIDADE
const vocView = (k) => (VOCATIONS[k] ? { key: k, name: VOCATIONS[k].name, icon: VOCATIONS[k].icon, desc: VOCATIONS[k].desc, perk: VOCATIONS[k].perk } : null);
function overview(kid, sid) {
  const ctx = ctxOf(sid); if (!ctx || ctx.kingdom_id !== kid) throw new Error('Cidade não encontrada.'); if (ctx.is_capital) return null;
  const cs = csOf(sid); const pop = popOf(sid); const mods = modifiers(sid, cs, ctx, pop); const gov = mods.gov; const vm = mods.vm; const pk = perksOf(cs); const lt = loyaltyTarget(sid, cs, ctx, gov, vm, pk); const def = mods.def; const max = garrisonMax(pop, def, vm); const era = eraOf(ctx.day);
  const choice = pendingChoice(sid); const kg = kingdomGold(kid); if (choice) choice.options = choice.options.map((o) => ({ ...o, affordable: !o.cost || kg >= o.cost }));
  const history = db.prepare("SELECT level, kind, chosen, day FROM city_choices WHERE settlement_id = ? AND status = 'resolvida' ORDER BY id DESC LIMIT 8").all(sid);
  const lm = db.prepare('SELECT name, fame, tier, built_day FROM landmarks WHERE settlement_id = ? ORDER BY id DESC LIMIT 1').get(sid) || null;
  const occ = cs.occupier_ai ? (db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(cs.occupier_ai) || {}).name : null;
  const chancePorAno = process.env.KOT_TENSION === '0' || ctx.day < 120 ? 0 : Math.round(clamp(0.0007 * [0.5, 0.8, 1.2, 1.8, 2.4][era - 1] * Math.sqrt(Math.max(200, pop) / 1000) * difficultyMult(kid), 0, 0.02) * 365 * 10) / 10;
  const proposals = db.prepare("SELECT id, kind, deadline_day FROM city_decisions WHERE settlement_id = ? AND status = 'pendente' AND kind LIKE 'projeto_%'").all(sid);
  return {
    status: { key: cs.status, label: STATUS_LABEL[cs.status] || cs.status, since: cs.status_day, occupier: occ, lost: LOST.includes(cs.status), free: FREE.includes(cs.status), unrestDays: cs.unrest_days },
    loyalty: { value: Math.round(cs.loyalty), target: Math.round(lt.target), factors: lt.factors, band: cs.loyalty >= 45 ? 'boa' : cs.loyalty >= 30 ? 'baixa' : 'critica' },
    charter: { key: cs.charter, active: cs.charter === 'foral', tributeCap: 10, taxCap: 14 },
    vocation: { first: vocView(cs.vocation), second: vocView(cs.vocation2), depth: cs.vocation_depth, options: Object.keys(VOCATIONS).map((k) => ({ ...vocView(k), needsCoast: !!VOCATIONS[k].needs })) },
    choice, choiceHistory: history, perks: pk, modifiers: (() => { const nb = networkBonus(kid, sid); const it = [...mods.items]; if (nb.pros || nb.sec) it.push({ label: 'Rede de cidades', ...(nb.pros ? { pros: nb.pros } : {}), ...(nb.sec ? { sec: nb.sec } : {}) }); return it; })(),
    governor: gov ? { id: gov.id, name: gov.name, role: gov.role, icon: gov.icon, loyalty: gov.loyalty, traits: gov.traits, skim: gov.eff.skim } : null, proposals,
    defense: { garrison: def.garrison, max, walls: def.walls, wallsCost: def.walls >= 3 ? null : 400 * (def.walls + 1) * (def.walls + 1), recruitCost: { gold: 40, food: 8 }, upkeep: Math.round(def.garrison * 0.4 * 10) / 10, strength: Math.round(defStrength(def) * 10) / 10, repelled: def.repelled, suffered: def.suffered, lastRaid: def.last_raid_day, raidsPerYear: chancePorAno, era },
    landmark: lm, recovery: recoverOptions(sid, cs, pop), autonomy: autonomyInfo(cs, ctx.day), protest: require('./cityProtests').view(sid, ctx.day), vassal: cs.status === 'vassala' ? require('./vassalRulers').view(sid, ctx.day) : null, capitalMove: (() => { try { return require('./capitalMove').plan(kid, sid); } catch (e) { return { ok: false, reasons: ['Indisponível: ' + e.message], cost: 0 }; } })(), terrain: ctx.terrain, coastal: isCoastal(ctx.terrain), border: isBorder(ctx), distance: distCapital(ctx),
  };
}
// Rede de cidades: sinergias entre vocações (proposta 7). Quem tem a vocação X ajuda quem tem a Y.
const SYNERGIES = [
  { from: 'celeiro', to: 'fronteira', text: 'o celeiro sustenta a guarnição da fronteira', eff: 'fronteira: guarnição +10%' },
  { from: 'forja', to: 'fronteira', text: 'a forja arma a fronteira', eff: 'fronteira: segurança +2' },
  { from: 'porto', to: '*', text: 'o porto escoa a produção de todas as cidades', eff: 'todas: prosperidade +1' },
  { from: 'universitaria', to: '*', text: 'a universidade forma administradores', eff: 'todas: prosperidade +1' },
  { from: 'santa', to: '*', text: 'a cidade santa irradia fé pelo reino', eff: 'todas: lealdade +0,02/dia' },
];
function network(kid) {
  const rows = db.prepare('SELECT s.id, s.name, s.is_capital, c.vocation, c.vocation2, c.level, c.status, c.loyalty, c.happiness, c.prosperity, t.row, t.col FROM settlements s JOIN city_state c ON c.settlement_id = s.id JOIN territories t ON t.id = s.territory_id WHERE s.kingdom_id = ?').all(kid);
  const has = (k) => rows.filter((r) => !r.is_capital && (r.vocation === k || r.vocation2 === k) && !LOST.includes(r.status));
  const active = []; for (const sy of SYNERGIES) { const src = has(sy.from); if (!src.length) continue; const dst = sy.to === '*' ? rows.filter((r) => !r.is_capital && !LOST.includes(r.status)) : has(sy.to); if (!dst.length) continue; active.push({ from: src.map((r) => r.name), to: sy.to === '*' ? 'todas as cidades' : dst.map((r) => r.name), text: sy.text, eff: sy.eff }); }
  const routes = db.prepare("SELECT * FROM city_trade_routes WHERE kingdom_id = ?").all(kid).map((r) => ({ from: r.from_id, to: r.to_id, resource: r.resource, qty: r.qty, status: r.status, total: r.total_qty, loss: r.last_loss }));
  return { nodes: rows.map((r) => ({ id: r.id, name: r.name, capital: !!r.is_capital, vocation: r.vocation, icon: (VOCATIONS[r.vocation] || {}).icon || (r.is_capital ? '👑' : '🏘️'), level: r.level, status: r.status, row: r.row, col: r.col, loyalty: Math.round(r.loyalty) })), routes, synergies: active, all: SYNERGIES, flows: flows(kid) };
}
// ----------------------------------------------------------------- FLUXOS DA REDE (proposta 7): quem produz, quem falta e que rota resolve
const FLOW_RES = ['food', 'gold', 'iron', 'stone', 'wood', 'crystals']; const FLOW_LABEL = { food: 'comida', gold: 'ouro', iron: 'ferro', stone: 'pedra', wood: 'madeira', crystals: 'cristais' };
function flows(kid) {
  const rows = db.prepare('SELECT s.id, s.name, s.is_capital, t.row, t.col FROM settlements s JOIN territories t ON t.id = s.territory_id WHERE s.kingdom_id = ?').all(kid); const routes = db.prepare("SELECT from_id, to_id, resource, qty FROM city_trade_routes WHERE kingdom_id = ? AND status = 'ativa'").all(kid); const cities = []; const byId = {};
  for (const c of rows) {
    const out = { id: c.id, name: c.name, capital: !!c.is_capital, row: c.row, col: c.col, items: [], status: 'leal' }; byId[c.id] = out; cities.push(out); if (c.is_capital) continue;
    const cs = csOf(c.id); out.status = cs.status; const pop = popOf(c.id); const def = defOf(c.id); let net = {}; try { net = CE().getOverview(kid, c.id).net || {}; } catch (_e) { __kotDev(_e); net = {}; } const ex = extraNet(cs, pop, def); const st = stockOf(c.id);
    for (const r of FLOW_RES) { const n = Math.round(((net[r] || 0) + (ex[r] || 0)) * 10) / 10; const rin = routes.filter((x) => x.to_id === c.id && x.resource === r).reduce((a, x) => a + x.qty / 5, 0), rout = routes.filter((x) => x.from_id === c.id && x.resource === r).reduce((a, x) => a + x.qty / 5, 0); const bal = Math.round((n + rin - rout) * 10) / 10;
      if (Math.abs(n) < 0.5 && !rin && !rout) continue; out.items.push({ res: r, label: FLOW_LABEL[r], net: n, in: Math.round(rin * 10) / 10, out: Math.round(rout * 10) / 10, balance: bal, stock: Math.round(st[r] || 0), daysLeft: bal < -0.5 ? Math.round((st[r] || 0) / -bal) : null }); }
  }
  const mover = (c) => !INERT(c.status) && !c.capital; const deficits = [], suggestions = [];
  for (const c of cities) for (const it of c.items) if (it.balance < -1 && it.daysLeft !== null && it.daysLeft < 90) deficits.push({ cityId: c.id, city: c.name, res: it.res, label: it.label, balance: it.balance, daysLeft: it.daysLeft, severity: it.daysLeft < 20 ? 'alta' : 'media' });
  deficits.sort((a, b) => a.daysLeft - b.daysLeft);
  for (const d of deficits) { if (suggestions.length >= 6) break; const dst = byId[d.cityId]; if (!mover(dst)) continue; const need = -d.balance;
    const cand = cities.filter((s) => s.id !== d.cityId && mover(s)).map((s) => ({ s, it: s.items.find((x) => x.res === d.res) })).filter((x) => x.it && x.it.balance > Math.max(5, need * 0.5) && !routes.some((r) => r.from_id === x.s.id && r.to_id === d.cityId && r.resource === d.res)).sort((x, y) => (Math.max(Math.abs(x.s.row - dst.row), Math.abs(x.s.col - dst.col)) - Math.max(Math.abs(y.s.row - dst.row), Math.abs(y.s.col - dst.col))) || (y.it.balance - x.it.balance))[0];
    if (!cand) continue; const qty = clamp(Math.round(Math.min(need, cand.it.balance) * 5 / 10) * 10, 10, 500); suggestions.push({ fromId: cand.s.id, from: cand.s.name, toId: d.cityId, to: d.city, resource: d.res, label: d.label, qty, why: `${d.city} gasta ${Math.round(need)} de ${d.label} por dia a mais do que produz (acaba em ~${d.daysLeft} dias); ${cand.s.name} tem sobra de ${Math.round(cand.it.balance)} por dia.` }); }
  return { cities: cities.filter((c) => !c.capital), deficits, suggestions };
}
// pequenos bônus de rede aplicados nos indicadores (leitura barata, usada em modifiers via cityEngine)
function networkBonus(kid, sid) { const rows = db.prepare('SELECT s.id, c.vocation, c.vocation2, c.status FROM settlements s JOIN city_state c ON c.settlement_id = s.id WHERE s.kingdom_id = ? AND s.is_capital = 0').all(kid); const ok = rows.filter((r) => !LOST.includes(r.status)); const has = (k) => ok.some((r) => r.vocation === k || r.vocation2 === k); const me = rows.find((r) => r.id === sid); const out = { pros: 0, sec: 0, loyalty: 0 }; if (has('porto')) out.pros += 1; if (has('universitaria')) out.pros += 1; if (has('santa')) out.loyalty += 0.4; if (me && (me.vocation === 'fronteira' || me.vocation2 === 'fronteira') && has('forja')) out.sec += 2; return out; }

// ----------------------------------------------------------------- ASSISTENTE DE FUNDAÇÃO (previsão do terreno)
const RES_NAME = { food: 'comida', gold: 'ouro', wood: 'madeira', stone: 'pedra', iron: 'ferro', coal: 'carvão', copper: 'cobre', silver: 'prata', marble: 'mármore', crystals: 'cristais', mana: 'mana' };
const NAME_BANK = { costa: ['Porto Alvorada', 'Baía do Sal', 'Enseada Prata', 'Ancoradouro'], recife: ['Recife Azul', 'Ponta dos Navios', 'Farolim', 'Enseada Perdida'], planicie: ['Campo Largo', 'Vila Trigal', 'Altos Verdes', 'Terra Boa'], vale: ['Vale Manso', 'Várzea Clara', 'Ribeirão', 'Vale Dourado'], colina: ['Monte Claro', 'Colina Ferro', 'Alto da Forja', 'Pedra Alta'], montanha: ['Penha Forte', 'Pico Antigo', 'Rocha Funda', 'Fortaleza do Vento'], floresta: ['Bosque Fundo', 'Cedral', 'Clareira', 'Sombra Verde'], default: ['Nova Esperança', 'Vila Nova', 'Ponte Velha', 'Marco Zero'] };
function foundPreview(kid, tid) {
  const t = db.prepare('SELECT * FROM territories WHERE id = ?').get(tid); if (!t) throw new Error('Território não encontrado.'); if (t.terrain === 'oceano') throw new Error('Não dá para fundar uma cidade no oceano.');
  let res = []; try { res = JSON.parse(t.resources_json || '[]'); } catch (_e) { __kotDev(_e); res = []; } const border = !!db.prepare('SELECT 1 x FROM territories WHERE owner_ai_kingdom_id IS NOT NULL AND ABS(row - ?) <= 3 AND ABS(col - ?) <= 3 LIMIT 1').get(t.row, t.col); const coastal = isCoastal(t.terrain);
  const lines = []; if (t.fertility >= 60) lines.push({ good: true, text: `Terra fértil (fertilidade ${t.fertility}): ótima para fazendas.` }); else if (t.fertility < 20) lines.push({ good: false, text: `Terra pobre (fertilidade ${t.fertility}): a comida será um desafio.` });
  for (const r of res) lines.push({ good: true, text: `Recurso próximo: ${RES_NAME[r] || r}.` }); if (t.river) lines.push({ good: true, text: 'Junto a um rio: água, pesca e comércio fluvial.' }); if (coastal) lines.push({ good: true, text: 'Litoral: possibilita o Porto Livre e o comércio marítimo.' }); if (border) lines.push({ good: null, text: 'Perto de um reino rival: o lugar certo para uma Fortaleza de Fronteira, mas haverá ameaças.' });
  if (t.strategic_value >= 60) lines.push({ good: true, text: `Posição estratégica (valor ${t.strategic_value}).` });
  const score = t.fertility * 0.4 + t.strategic_value * 0.3 + res.length * 8 + (t.river ? 8 : 0) + (coastal ? 8 : 0); const verdict = score >= 60 ? 'Excelente localização' : score >= 45 ? 'Boa localização' : score >= 30 ? 'Localização comum' : 'Localização difícil';
  const sugg = rankVocations(t.terrain, border).slice(0, 3).map((k) => ({ key: k, name: VOCATIONS[k].name, icon: VOCATIONS[k].icon })); const bank = NAME_BANK[t.terrain] || NAME_BANK.default; const names = [bank[t.id % bank.length], bank[(t.id + 1) % bank.length], NAME_BANK.default[t.id % 4]].filter((x, i, a) => a.indexOf(x) === i);
  const NOTE = { planicie: 'Planície: terra aberta, boa para fazendas e para crescer depressa.', vale: 'Vale: terra fértil e protegida, ótima para comida.', colina: 'Colina: boa para pedra e minério, defesa natural.', montanha: 'Montanha: pedra e ferro de sobra, mas pouca comida.', floresta: 'Floresta: madeira em abundância, caça e pouca terra de plantio.', costa: 'Costa: pesca, comércio marítimo e possibilidade de porto.', recife: 'Recife: águas rasas, pesca e navegação difícil.', savana: 'Savana: terra seca, razoável para pasto.', selva: 'Selva: madeira e doenças.', pantano: 'Pântano: pouca terra firme e risco de doenças.', deserto: 'Deserto: comida difícil; só vale por algo muito especial.', tundra: 'Tundra: frio duro e pouca comida.', congelada: 'Terra congelada: sobreviver é a primeira tarefa.', vulcanica: 'Vulcânica: terra rica e perigosa, minério raro.', magico: 'Mágico: cristais e energia, e muito mistério.', ruinas: 'Ruínas: restos de uma civilização antiga, com segredos.', antigas: 'Terras antigas: história e relíquias por toda parte.' };
  const viz = db.prepare('SELECT terrain, owner_kingdom_id o, owner_ai_kingdom_id a FROM territories WHERE ABS(row - ?) <= 1 AND ABS(col - ?) <= 1 AND id != ?').all(t.row, t.col, t.id); const neighbors = { total: viz.length, free: viz.filter((x) => !x.o && !x.a && x.terrain !== 'oceano').length, ocean: viz.filter((x) => x.terrain === 'oceano').length, rival: viz.filter((x) => x.a).length };
  const dist = (() => { try { return distCapital({ kingdom_id: kid, row: t.row, col: t.col }); } catch (_e) { __kotDev(_e); return 0; } })();
  return { territoryId: t.id, terrain: t.terrain, fertility: t.fertility, strategic: t.strategic_value, river: !!t.river, coastal, border, resources: res, verdict, score: Math.round(score), lines, suggested: sugg, names, mine: t.owner_kingdom_id === kid, taken: !!db.prepare('SELECT 1 x FROM settlements WHERE territory_id = ?').get(t.id), foreign: !!t.owner_ai_kingdom_id || (!!t.owner_kingdom_id && t.owner_kingdom_id !== kid), distance: dist, terrainNote: NOTE[t.terrain] || '', neighbors };
}

module.exports = { VOCATIONS, SECOND_WEIGHT, DEPTH_MULT, MARCOS, GOV_TRAITS, PERKS_BY_OPTION, ERA_DAYS, eraOf, isCoastal, rankVocations, buildCard, governorOf, clamp, rnd, ri, CE, GE, ctxOf, popOf, stockOf, csOf, perksOf, defOf, logCity, kingdomGold, chargeKingdom, isBorder, distCapital, difficultyMult, vocMods, garrisonMax, defStrength, defSecurity, modifiers, loyaltyTarget, updateLoyalty, setStatus, petition, revolt, runThreat, flows, setAutonomy, vassalTribute, extraNet, GARRISON_GOLD, GARRISON_FOOD, ACTIVE, LOST, FREE, INERT, grantFreedom, STATUS_LABEL, ensureCards, pendingChoice, chooseOption, governorProposal, tributeAdjust, assertControl, applyExtras, defenseAction, grantCharter, recoverOptions, recover, daily, overview, network, networkBonus, SYNERGIES, foundPreview };
