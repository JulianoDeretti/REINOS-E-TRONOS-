require('../database/dev');
// game/tradeEngine.js
// Motor de comercio internacional: rotas recorrentes com reinos de IA,
// caravanas/navios com risco (mesmo padrao de sorteio das expedicoes),
// mercadores, empresas com risco de falencia, contratos de longo prazo,
// mercado negro e historico de precos. Usa require preguicoso dos outros
// motores para evitar dependencia circular.

const db = require('../database/db');
const C = require('./tradeCatalog');
const T = require('./techCatalog');
const Market = require('./marketCatalog');
const PolCat = require('./politicsCatalog');
const Diplomacy = () => require('./diplomacyEngine');
const Culture = () => require('./cultureEngine');
const Security = () => require('./securityEngine');
const Characters = require('./charactersCatalog');

const E = () => require('./gameEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'comercio');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const kingdomDay = (kingdomId) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;
const aiRow = (id) => db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(id);

function ensureState(kingdomId) {
  if (!db.prepare('SELECT 1 FROM trade_state WHERE kingdom_id = ?').get(kingdomId)) {
    db.prepare('INSERT INTO trade_state (kingdom_id) VALUES (?)').run(kingdomId);
    const day = kingdomDay(kingdomId);
    for (let i = 0; i < 2; i++) createMerchant(kingdomId, day, pick(Object.keys(C.MERCHANT_SPECIALTIES)), 'inicial');
  }
}

function aiProfile(ai) { return C.AI_PROFILE[ai.personality] || C.AI_PROFILE.mercantil; }
function aiPrice(ai, resource, direction) {
  const base = Market.BASE_PRICES[resource] || 3;
  const prof = aiProfile(ai);
  let mult = 1;
  if (direction === 'export') mult = prof.deficit.includes(resource) ? 1.5 : (prof.surplus.includes(resource) ? 0.7 : 1);
  else mult = prof.surplus.includes(resource) ? 0.65 : (prof.deficit.includes(resource) ? 1.4 : 1);
  return { base, mult, tariff: prof.tariff };
}

function createMerchant(kingdomId, day, specialty, origin) {
  const spec = C.MERCHANT_SPECIALTIES[specialty];
  const c = Characters.generateCitizen();
  const skill = ri(30, 70);
  const character = db.prepare(`INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, c.name, spec.name, spec.icon, ri(22, 58), c.sex, c.personality, JSON.stringify(c.attributes),
    `${c.name} negocia pelo reino como ${spec.name.toLowerCase()}.`, ri(20, 200), ri(2, 20), 'ativo', c.birthplace, ri(45, 85), ri(20, 60));
  const cid = character.lastInsertRowid;
  const m = db.prepare('INSERT INTO merchants (kingdom_id, character_id, name, age, sex, specialty, skill, joined_day) VALUES (?,?,?,?,?,?,?,?)')
    .run(kingdomId, cid, c.name, ri(22, 58), c.sex, specialty, skill, day);
  db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(cid, day, spec.icon, `Entrou para o reino como ${spec.name.toLowerCase()} (${origin}).`);
  return { id: m.lastInsertRowid, name: c.name };
}
function maxMerchants(kingdomId) {
  const n = E().getActiveWithStats(kingdomId).filter(b => ['mercado', 'mercado_central', 'guilda_mercadores', 'companhia_mercantil', 'porto_comercial', 'grande_porto'].includes(b.def.key)).length;
  return 3 + n * 2;
}
function hireMerchant(kingdomId, specialty) {
  ensureState(kingdomId);
  if (!C.MERCHANT_SPECIALTIES[specialty]) throw new Error('Especialidade inválida.');
  const n = db.prepare("SELECT COUNT(*) c FROM merchants WHERE kingdom_id = ? AND status IN ('ativo','em_viagem')").get(kingdomId).c;
  if (n >= maxMerchants(kingdomId)) throw new Error(`Limite de ${maxMerchants(kingdomId)} mercadores. Construa mercados e guildas para contratar mais.`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 130) throw new Error('Contratar um mercador custa 130 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 130 WHERE kingdom_id = ?').run(kingdomId);
  const r = createMerchant(kingdomId, kingdomDay(kingdomId), specialty, 'contratado');
  return { message: `${r.name} agora negocia pelo reino (também aparece na aba Personagens).` };
}
function merchantBonus(merchantId, kind) {
  if (!merchantId) return 0;
  const m = db.prepare('SELECT * FROM merchants WHERE id = ?').get(merchantId);
  if (!m) return 0;
  const spec = C.MERCHANT_SPECIALTIES[m.specialty];
  return spec.bonus === kind ? m.skill * 0.01 : m.skill * 0.003;
}

function transportAvailable(kingdomId, key) {
  const t = C.TRANSPORTS[key];
  if (!t.tech) return { ok: true };
  const done = new Set(db.prepare("SELECT tech_key FROM tech_research WHERE kingdom_id = ? AND status = 'done'").all(kingdomId).map(r => r.tech_key));
  return done.has(t.tech) ? { ok: true } : { ok: false, tech: T.BY_KEY[t.tech].name };
}
function techDiscount(kingdomId) {
  const done = new Set(db.prepare("SELECT tech_key FROM tech_research WHERE kingdom_id = ? AND status = 'done'").all(kingdomId).map(r => r.tech_key));
  return T.TECHS.filter(t => ['comercio', 'economia', 'navegacao', 'transporte'].includes(t.category) && done.has(t.key)).length;
}

function lawTariffPct(kingdomId) {
  const t = db.prepare("SELECT option_key FROM laws WHERE kingdom_id = ? AND law_key = 'tarifas'").get(kingdomId);
  return { livre: -3, moderadas: 0, protecionista: 5 }[t ? t.option_key : 'moderadas'] || 0;
}
function lawComercialPct(kingdomId) {
  const t = db.prepare("SELECT option_key FROM laws WHERE kingdom_id = ? AND law_key = 'imposto_comercial'").get(kingdomId);
  return { baixo: -3, normal: 0, alto: 4 }[t ? t.option_key : 'normal'] || 0;
}

function proposeRoute(kingdomId, o) {
  ensureState(kingdomId);
  const ai = aiRow(o.aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  if (!C.TRADEABLE.includes(o.resource)) throw new Error('Recurso inválido.');
  if (!['export', 'import'].includes(o.direction)) throw new Error('Direção inválida.');
  const transport = C.TRANSPORTS[o.transport];
  if (!transport) throw new Error('Transporte inválido.');
  const av = transportAvailable(kingdomId, o.transport);
  if (!av.ok) throw new Error(`🔒 Este transporte requer a tecnologia "${av.tech}".`);
  const volume = Math.max(20, Math.min(transport.capacity, Math.round(Number(o.volume) || 0)));
  const cycle = clamp(Math.round(Number(o.cycleDays) || 10), 5, 30);
  const existing = db.prepare("SELECT COUNT(*) c FROM trade_routes WHERE kingdom_id = ? AND status = 'ativa'").get(kingdomId).c;
  if (existing >= 3 + techDiscount(kingdomId)) throw new Error('Limite de rotas ativas atingido — pesquise tecnologias de comércio/navegação para abrir mais.');
  if (Diplomacy().isAtWar(kingdomId, o.aiKingdomId)) throw new Error(`Você está em GUERRA com ${ai.name} — rotas comerciais ficam bloqueadas até haver paz ou cessar-fogo.`);
  const relation = ai.relation || 50;
  if (relation < 20) throw new Error(`${ai.name} não confia o suficiente no seu reino para uma rota estável (relação muito baixa).`);
  const day = kingdomDay(kingdomId);
  const r = db.prepare('INSERT INTO trade_routes (kingdom_id, ai_kingdom_id, resource, direction, transport, volume_per_cycle, cycle_days, merchant_id, established_day) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(kingdomId, o.aiKingdomId, o.resource, o.direction, o.transport, volume, cycle, o.merchantId || null, day);
  if (o.merchantId) db.prepare("UPDATE merchants SET status = 'em_viagem' WHERE id = ?").run(o.merchantId);
  db.prepare('UPDATE ai_kingdoms SET relation = MIN(100, relation + 2) WHERE id = ?').run(o.aiKingdomId);
  db.prepare('UPDATE trade_state SET routes_established = routes_established + 1 WHERE kingdom_id = ?').run(kingdomId);
  hist(kingdomId, day, '🧭', `Nova rota comercial estabelecida com ${ai.name} (${o.direction === 'export' ? 'exportando' : 'importando'} ${C.RES_NAME[o.resource]}).`);
  return { message: `Rota estabelecida com ${ai.name}! A cada ${cycle} dias, até ${volume} de ${C.RES_NAME[o.resource]} serão negociados.`, id: r.lastInsertRowid };
}
function cancelRoute(kingdomId, id) {
  const r = db.prepare("SELECT * FROM trade_routes WHERE id = ? AND kingdom_id = ? AND status = 'ativa'").get(id, kingdomId);
  if (!r) throw new Error('Rota não encontrada.');
  db.prepare("UPDATE trade_routes SET status = 'cancelada' WHERE id = ?").run(id);
  if (r.merchant_id) db.prepare("UPDATE merchants SET status = 'ativo' WHERE id = ?").run(r.merchant_id);
  return { message: 'Rota encerrada.' };
}
function runRoute(kingdomId, route, day, notifications) {
  const ai = aiRow(route.ai_kingdom_id);
  if (!ai) { db.prepare("UPDATE trade_routes SET status = 'cancelada' WHERE id = ?").run(route.id); return; }
  const p = aiPrice(ai, route.resource, route.direction);
  const negotiation = merchantBonus(route.merchant_id, 'price') + merchantBonus(route.merchant_id, 'negotiation');
  const tariffPct = clamp(p.tariff + lawTariffPct(kingdomId) + Diplomacy().tradeTariffDelta(kingdomId, route.ai_kingdom_id) + Culture().languageBonusWith(kingdomId, route.ai_kingdom_id).tariffDelta - negotiation * 30 + Security().getModifiers(kingdomId).tariffDelta, 0, 45);
  const priceMult = p.mult * (1 - tariffPct / 100) * (1 + negotiation * 0.5);
  const unitPrice = Math.round(p.base * priceMult * 100) / 100;
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  let volume = route.volume_per_cycle;
  let msg;
  if (route.direction === 'export') {
    volume = Math.min(volume, Math.floor(res[route.resource] || 0));
    if (volume <= 0) { notif(notifications, '🧭', 'warning', `Rota com ${ai.name}: sem ${C.RES_NAME[route.resource]} em estoque para exportar desta vez.`); return; }
    const gold = Math.round(volume * unitPrice);
    E().applyEffectToKingdom(kingdomId, { [route.resource]: -volume, gold });
    msg = `Rota com ${ai.name}: exportamos ${volume} ${C.RES_NAME[route.resource]} por 💰 ${gold}.`;
  } else {
    const gold = Math.round(volume * unitPrice);
    if (res.gold < gold) { notif(notifications, '🧭', 'warning', `Rota com ${ai.name}: ouro insuficiente para importar desta vez (precisaria de 💰 ${gold}).`); return; }
    E().applyEffectToKingdom(kingdomId, { [route.resource]: volume, gold: -gold });
    msg = `Rota com ${ai.name}: importamos ${volume} ${C.RES_NAME[route.resource]} por 💰 ${gold}.`;
  }
  db.prepare('UPDATE trade_routes SET last_run_day = ?, total_volume = total_volume + ?, total_gold = total_gold + ? WHERE id = ?').run(day, volume, volume * unitPrice, route.id);
  db.prepare('UPDATE trade_state SET trade_volume = trade_volume + ? WHERE kingdom_id = ?').run(volume, kingdomId);
  db.prepare('UPDATE ai_kingdoms SET relation = MIN(100, relation + 1) WHERE id = ?').run(ai.id);
  if (route.merchant_id) db.prepare('UPDATE merchants SET experience = experience + 2, trips_done = trips_done + 1 WHERE id = ?').run(route.merchant_id);
  notif(notifications, '🧭', 'info', msg);
}

function logCar(carId, day, icon, text) { db.prepare('INSERT INTO caravan_log (caravan_id, day, icon, text) VALUES (?,?,?,?)').run(carId, day, icon, text); }
function distanceToAi(kingdomId, ai) {
  const cap = db.prepare('SELECT t.row, t.col FROM kingdoms k JOIN territories t ON t.id = k.territory_id WHERE k.id = ?').get(kingdomId);
  const tiles = db.prepare('SELECT t.row, t.col FROM territories t WHERE t.owner_ai_kingdom_id = ?').all(ai.id);
  if (!cap || !tiles.length) return 20;
  return Math.min(...tiles.map(t => Math.max(Math.abs(t.row - cap.row), Math.abs(t.col - cap.col))));
}
function launchCaravan(kingdomId, o) {
  ensureState(kingdomId);
  const ai = aiRow(o.aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  if (!C.TRADEABLE.includes(o.resource)) throw new Error('Recurso inválido.');
  const transport = C.TRANSPORTS[o.transport];
  if (!transport) throw new Error('Transporte inválido.');
  const av = transportAvailable(kingdomId, o.transport);
  if (!av.ok) throw new Error(`🔒 Este transporte requer a tecnologia "${av.tech}".`);
  if (Diplomacy().isAtWar(kingdomId, o.aiKingdomId)) throw new Error(`Você está em GUERRA com ${ai.name} — caravanas não podem ser enviadas até haver paz ou cessar-fogo.`);
  try { if (require('./infraExtra').isBlocked(kingdomId, o.aiKingdomId)) throw new Error(`🚧 ${ai.name} BLOQUEOU as passagens para o seu comércio (disputa de rota). Resolva a disputa na aba Infraestrutura.`); } catch (e) { if (/BLOQUEOU/.test(e.message)) throw e; }
  const dist = distanceToAi(kingdomId, ai);
  if (transport.sea === false && dist > 40) throw new Error('Destino longe demais para transporte terrestre — use um navio.');
  const quantity = Math.max(10, Math.min(transport.capacity, Math.round(Number(o.quantity) || 0)));
  const guards = clamp(Math.round(Number(o.guards) || 0), 0, transport.guardsMax);
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  if ((res[o.resource] || 0) < quantity) throw new Error(`Você não tem ${quantity} de ${C.RES_NAME[o.resource]} em estoque.`);
  const guardCost = guards * 15;
  const cost = transport.gold + guardCost;
  if (res.gold < cost) throw new Error(`Custo da viagem: 💰 ${cost} (transporte + guardas).`);
  let merchant = null;
  if (o.merchantId) { merchant = db.prepare("SELECT * FROM merchants WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(o.merchantId, kingdomId); if (!merchant) throw new Error('Mercador indisponível.'); }
  const day = kingdomDay(kingdomId);
  let infraFactor = 1; try { infraFactor = require('./infraEngine').caravanSpeedFactor(kingdomId, !!transport.sea, o.aiKingdomId); } catch (_e) { __kotDev(_e); /* noop */ }
  const speed = transport.speed * (1 + techDiscount(kingdomId) * 0.03) * infraFactor;
  const travel = Math.max(1, Math.ceil(Math.max(1, dist) / speed));
  const name = (o.name || '').trim() || `Caravana a ${ai.name}`;
  const carId = db.transaction(() => {
    db.prepare(`UPDATE resources SET ${o.resource} = ${o.resource} - ?, gold = gold - ? WHERE kingdom_id = ?`).run(quantity, cost, kingdomId);
    if (merchant) db.prepare("UPDATE merchants SET status = 'em_viagem' WHERE id = ?").run(merchant.id);
    const r = db.prepare(`INSERT INTO caravans (kingdom_id, name, ai_kingdom_id, transport, resource, quantity, merchant_id, guards, day_start, travel_days, total_days)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, name, o.aiKingdomId, o.transport, o.resource, quantity, merchant ? merchant.id : null, guards, day, travel, travel * 2);
    return r.lastInsertRowid;
  })();
  logCar(carId, day, transport.sea ? '⛵' : '🐫', `Dia 1 — "${name}" partiu com ${quantity} de ${C.RES_NAME[o.resource]}, rumo a ${ai.name}. Viagem estimada: ${travel} dia(s).`);
  hist(kingdomId, day, transport.icon, `Partiu a caravana "${name}" rumo a ${ai.name}.`);
  return { message: `"${name}" partiu! Chegada em ~${travel} dias.`, id: carId };
}
function caravanRollChance(car, skill, base) {
  const mods = [{ label: 'Base', value: base }];
  if (car.merchant_id) { const m = db.prepare('SELECT skill, specialty FROM merchants WHERE id = ?').get(car.merchant_id); if (m) mods.push({ label: 'Mercador', value: Math.round(m.skill * 0.25) }); }
  if (car.guards) mods.push({ label: 'Guardas', value: car.guards * 5 });
  mods.push({ label: 'Transporte', value: Math.round((2 - C.TRANSPORTS[car.transport].risk) * 8) });
  try { const ib = require('./infraEngine').routeRiskBonus(car.kingdom_id, !!C.TRANSPORTS[car.transport].sea); if (ib) mods.push({ label: 'Infraestrutura', value: ib }); } catch (_e) { __kotDev(_e); /* noop */ }
  return { mods, chance: clamp(mods.reduce((s, m) => s + m.value, 0), 10, 90) };
}
function pendingCarDecision(car, sea, day) {
  const cands = C.DECISIONS.filter(d => d.sea === null || d.sea === sea);
  const d = pick(cands);
  car.pending_json = JSON.stringify({ key: d.key });
  logCar(car.id, day, d.icon, `⚠️ DECISÃO: ${d.title} — ${d.text}`);
}
function applyCarEffect(car, eff, day) {
  const parts = [];
  if (eff.days) { car.total_days += eff.days; parts.push(`${eff.days > 0 ? '+' : ''}${eff.days} dia(s)`); }
  if (eff.gold) { E().applyEffectToKingdom(car.kingdom_id, { gold: eff.gold }); parts.push(`ouro ${eff.gold > 0 ? '+' : ''}${eff.gold}`); }
  if (eff.cargoLoss) { const lost = Math.round(car.quantity * eff.cargoLoss); car.quantity = Math.max(0, car.quantity - lost); parts.push(`${lost} de carga perdida`); }
  if (eff.shipLoss && rnd() < eff.shipLoss) { car.status = 'perdida'; parts.push('a embarcação afundou'); }
  if (eff.priceBonus) { car.price_bonus = (car.price_bonus || 0) + eff.priceBonus; parts.push(`+${Math.round(eff.priceBonus * 100)}% no preço de venda`); }
  if (eff.corruption) db.prepare('UPDATE politics SET corruption = MIN(100, corruption + ?) WHERE kingdom_id = ?').run(eff.corruption, car.kingdom_id);
  return parts.join(', ');
}
function autoCarEvent(car, sea, day) {
  const ev = pick(C.AUTO_EVENTS.filter(e => (sea ? ['vento_favoravel', 'mare_ruim'].includes(e.key) : !['vento_favoravel', 'mare_ruim'].includes(e.key)) || e.key === 'mercador_amigo'));
  const { chance } = caravanRollChance(car, null, 45);
  const roll = Math.round(rnd() * 100); const good = roll < chance;
  const parts = applyCarEffect(car, good ? ev.good : ev.bad, day);
  logCar(car.id, day, ev.icon, `${ev.text} (sorteio ${roll} vs ${Math.round(chance)}%${parts ? ': ' + parts : ''}).`);
}
function decisionOptions(car) {
  if (!car.pending_json) return null;
  const p = JSON.parse(car.pending_json); const d = C.DECISIONS.find(x => x.key === p.key);
  return { ...d, options: d.options.map(o => { const { chance } = caravanRollChance(car, null, o.base); return { key: o.key, label: o.label, chance: Math.round(chance) }; }) };
}
function resolveCarDecision(car, optKey, day) {
  const p = JSON.parse(car.pending_json); const d = C.DECISIONS.find(x => x.key === p.key);
  const o = d.options.find(x => x.key === optKey) || d.options[0];
  const { chance } = caravanRollChance(car, null, o.base);
  const roll = Math.round(rnd() * 100); const good = roll < chance;
  const parts = applyCarEffect(car, good ? o.good : o.bad, day);
  logCar(car.id, day, good ? '✅' : '❌', `${d.title}: escolheu "${o.label}" — ${good ? o.goodText : o.badText} (sorteio ${roll} vs ${Math.round(chance)}%)${parts ? ': ' + parts : ''}.`);
  car.pending_json = null;
}
function saveCar(car) {
  db.prepare('UPDATE caravans SET quantity=?, guards=?, status=?, elapsed=?, total_days=?, pending_json=?, price_bonus=?, result_text=?, day_end=? WHERE id=?')
    .run(car.quantity, car.guards, car.status, car.elapsed, car.total_days, car.pending_json || null, car.price_bonus || 0, car.result_text || null, car.day_end || null, car.id);
}
function finishCaravan(car, day, notifications, lost) {
  const ai = aiRow(car.ai_kingdom_id);
  if (lost || car.status === 'perdida' || car.quantity <= 0) {
    car.status = 'perdida'; car.day_end = day; car.result_text = 'A carga se perdeu no caminho.';
    if (car.merchant_id) db.prepare("UPDATE merchants SET status = 'ativo' WHERE id = ?").run(car.merchant_id);
    db.prepare('UPDATE trade_state SET caravans_lost = caravans_lost + 1 WHERE kingdom_id = ?').run(car.kingdom_id);
    logCar(car.id, day, '💀', 'A caravana foi perdida.');
    hist(car.kingdom_id, day, '💀', `A caravana "${car.name}" foi perdida no caminho.`);
    notif(notifications, '💀', 'alert', `A caravana "${car.name}" foi perdida!`);
    saveCar(car); return;
  }
  const p = aiPrice(ai, car.resource, 'export');
  const negotiation = merchantBonus(car.merchant_id, 'price') + (car.price_bonus || 0);
  const tariffPct = clamp(p.tariff + lawTariffPct(car.kingdom_id) + Diplomacy().tradeTariffDelta(car.kingdom_id, car.ai_kingdom_id) + Culture().languageBonusWith(car.kingdom_id, car.ai_kingdom_id).tariffDelta + Security().getModifiers(car.kingdom_id).tariffDelta, 0, 45);
  const unitPrice = Math.round(p.base * p.mult * (1 - tariffPct / 100) * (1 + negotiation) * 100) / 100;
  const gold = Math.round(car.quantity * unitPrice);
  E().applyEffectToKingdom(car.kingdom_id, { gold });
  db.prepare('UPDATE ai_kingdoms SET relation = MIN(100, relation + 3) WHERE id = ?').run(ai.id);
  db.prepare('UPDATE trade_state SET caravans_done = caravans_done + 1, trade_volume = trade_volume + ?, prestige = prestige + 1 WHERE kingdom_id = ?').run(car.quantity, car.kingdom_id);
  if (car.merchant_id) db.prepare("UPDATE merchants SET status = 'ativo', experience = experience + 6, trips_done = trips_done + 1, reputation = MIN(100, reputation + 2) WHERE id = ?").run(car.merchant_id);
  car.status = 'concluida'; car.day_end = day;
  car.result_text = `Vendemos ${car.quantity} de ${C.RES_NAME[car.resource]} para ${ai.name} por 💰 ${gold}.`;
  logCar(car.id, day, '🏁', `Dia ${Math.ceil(car.elapsed)} — Chegada a ${ai.name}. ${car.result_text}`);
  hist(car.kingdom_id, day, '🏁', `A caravana "${car.name}" concluiu a viagem: ${car.result_text}`);
  notif(notifications, '🏁', 'success', `Caravana "${car.name}" concluída: ${car.result_text}`);
  saveCar(car);
}
function processCaravanDay(car, day, notifications) {
  const sea = C.TRANSPORTS[car.transport].sea;
  if (car.pending_json) { saveCar(car); return; }
  car.elapsed += 1;
  if (car.elapsed >= car.total_days) { finishCaravan(car, day, notifications, false); return; }
  const riskBase = 0.09 * C.TRANSPORTS[car.transport].risk;
  if (rnd() < riskBase) {
    if (rnd() < 0.45) { pendingCarDecision(car, sea, day); notif(notifications, '⚠️', 'alert', `A caravana "${car.name}" precisa de uma decisão!`); }
    else autoCarEvent(car, sea, day);
  }
  if (car.status === 'perdida' || car.quantity <= 0) { finishCaravan(car, day, notifications, true); return; }
  saveCar(car);
}
function decideCaravan(kingdomId, id, optKey) {
  const car = db.prepare("SELECT * FROM caravans WHERE id = ? AND kingdom_id = ? AND status = 'em_curso'").get(id, kingdomId);
  if (!car || !car.pending_json) throw new Error('Não há decisão pendente.');
  const day = kingdomDay(kingdomId);
  resolveCarDecision(car, optKey, day);
  if (car.status === 'perdida' || car.quantity <= 0) { const n = []; finishCaravan(car, day, n, true); for (const x of n) E().addNotification(kingdomId, day, x.icon, x.category, x.message); }
  else saveCar(car);
  const last = db.prepare('SELECT text FROM caravan_log WHERE caravan_id = ? ORDER BY id DESC LIMIT 1').get(id);
  return { message: last ? last.text : 'Decisão registrada.' };
}

function foundCompany(kingdomId, type, name) {
  ensureState(kingdomId);
  const def = C.COMPANY_TYPES[type];
  if (!def) throw new Error('Tipo de empresa inválido.');
  const n = db.prepare("SELECT COUNT(*) c FROM companies WHERE kingdom_id = ? AND status = 'ativa'").get(kingdomId).c;
  if (n >= 5) throw new Error('Limite de 5 empresas ativas.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < def.cost) throw new Error(`Fundar esta empresa custa ${def.cost} de ouro.`);
  const day = kingdomDay(kingdomId);
  db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(def.cost, kingdomId);
  const r = db.prepare('INSERT INTO companies (kingdom_id, name, type, capital, founded_day) VALUES (?,?,?,?,?)').run(kingdomId, (name || '').trim() || def.name, type, def.cost, day);
  db.prepare('UPDATE trade_state SET companies_founded = companies_founded + 1 WHERE kingdom_id = ?').run(kingdomId);
  hist(kingdomId, day, def.icon, `Fundada a empresa "${(name || '').trim() || def.name}".`);
  return { message: `${def.name} fundada com capital de ${def.cost}. Gera lucro diário, com algum risco de falência.`, id: r.lastInsertRowid };
}
function liquidateCompany(kingdomId, id) {
  const c = db.prepare("SELECT * FROM companies WHERE id = ? AND kingdom_id = ? AND status = 'ativa'").get(id, kingdomId);
  if (!c) throw new Error('Empresa não encontrada.');
  const refund = Math.round(c.capital * 0.4);
  E().applyEffectToKingdom(kingdomId, { gold: refund });
  db.prepare("UPDATE companies SET status = 'liquidada' WHERE id = ?").run(id);
  return { message: `Empresa liquidada: 💰 ${refund} recuperados (40% do capital).` };
}
function runCompanies(kingdomId, day, notifications) {
  const corr = (db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kingdomId) || { corruption: 15 }).corruption;
  const stab = (db.prepare('SELECT stability FROM kingdoms WHERE id = ?').get(kingdomId) || { stability: 50 }).stability;
  for (const c of db.prepare("SELECT * FROM companies WHERE kingdom_id = ? AND status = 'ativa'").all(kingdomId)) {
    const def = C.COMPANY_TYPES[c.type];
    const failChance = def.failChance * (1 + Math.max(0, (corr - 30)) * 0.01) * (1 + Math.max(0, (50 - stab)) * 0.01);
    if (rnd() < failChance) {
      db.prepare("UPDATE companies SET status = 'falida', failed_day = ? WHERE id = ?").run(day, c.id);
      db.prepare('UPDATE trade_state SET companies_failed = companies_failed + 1 WHERE kingdom_id = ?').run(kingdomId);
      hist(kingdomId, day, '📉', `A empresa "${c.name}" faliu.`);
      notif(notifications, '📉', 'warning', `A empresa "${c.name}" faliu.`);
      continue;
    }
    const rate = def.dailyReturn[0] + rnd() * (def.dailyReturn[1] - def.dailyReturn[0]);
    const profit = Math.round(c.capital * rate);
    E().applyEffectToKingdom(kingdomId, { gold: profit });
    db.prepare('UPDATE companies SET total_profit = total_profit + ? WHERE id = ?').run(profit, c.id);
  }
}

function signContract(kingdomId, o) {
  ensureState(kingdomId);
  const ai = aiRow(o.aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  if (!C.TRADEABLE.includes(o.resource)) throw new Error('Recurso inválido.');
  const dur = C.CONTRACT_DURATIONS[o.duration];
  if (!dur) throw new Error('Duração inválida.');
  if (Diplomacy().isAtWar(kingdomId, o.aiKingdomId)) throw new Error(`Você está em GUERRA com ${ai.name} — contratos não podem ser assinados.`);
  if (ai.relation < 35) throw new Error(`${ai.name} exige mais confiança para um contrato de longo prazo.`);
  const qty = Math.max(10, Math.round(Number(o.qtyPerCycle) || 0));
  const p = aiPrice(ai, o.resource, o.direction);
  const price = Math.round(p.base * p.mult * (1 + dur.priceBonus) * 100) / 100;
  const day = kingdomDay(kingdomId);
  const existing = db.prepare("SELECT COUNT(*) c FROM trade_contracts WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  if (existing >= 4) throw new Error('Limite de 4 contratos ativos.');
  const r = db.prepare('INSERT INTO trade_contracts (kingdom_id, ai_kingdom_id, resource, direction, qty_per_cycle, price, duration, started_day, deadline_day) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(kingdomId, o.aiKingdomId, o.resource, o.direction, qty, price, o.duration, day, day + dur.days);
  db.prepare('UPDATE trade_state SET contracts_signed = contracts_signed + 1 WHERE kingdom_id = ?').run(kingdomId);
  hist(kingdomId, day, '📜', `Contrato de ${dur.name.toLowerCase()} assinado com ${ai.name} (${o.direction === 'export' ? 'venda' : 'compra'} de ${C.RES_NAME[o.resource]}).`);
  return { message: `Contrato assinado: ${qty} de ${C.RES_NAME[o.resource]} a cada 10 dias, preço travado em ${price}, por ${dur.days} dias.`, id: r.lastInsertRowid };
}
function breakContract(kingdomId, id) {
  const c = db.prepare("SELECT * FROM trade_contracts WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(id, kingdomId);
  if (!c) throw new Error('Contrato não encontrado.');
  const dur = C.CONTRACT_DURATIONS[c.duration];
  const penalty = Math.round(c.qty_per_cycle * c.price * dur.penalty);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  E().applyEffectToKingdom(kingdomId, { gold: -Math.min(gold, penalty) });
  db.prepare("UPDATE trade_contracts SET status = 'quebrado' WHERE id = ?").run(id);
  db.prepare('UPDATE ai_kingdoms SET relation = MAX(0, relation - 15) WHERE id = ?').run(c.ai_kingdom_id);
  db.prepare('UPDATE politics SET reputation = MAX(0, reputation - 3) WHERE kingdom_id = ?').run(kingdomId);
  return { message: `Contrato quebrado: multa de 💰 ${Math.min(gold, penalty)} e queda de relação/reputação.` };
}
function runContracts(kingdomId, day, notifications) {
  for (const c of db.prepare("SELECT * FROM trade_contracts WHERE kingdom_id = ? AND status = 'ativo'").all(kingdomId)) {
    if (day > c.deadline_day) { db.prepare("UPDATE trade_contracts SET status = 'concluido' WHERE id = ?").run(c.id); hist(kingdomId, day, '📜', `Contrato com ${(aiRow(c.ai_kingdom_id) || {}).name || 'reino parceiro'} concluído com sucesso.`); continue; }
    if (day - c.last_run_day < 10) continue;
    const ai = aiRow(c.ai_kingdom_id);
    const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
    const gold = Math.round(c.qty_per_cycle * c.price);
    if (c.direction === 'export') {
      if (res[c.resource] < c.qty_per_cycle) { notif(notifications, '📜', 'warning', `Contrato com ${ai.name}: faltou ${C.RES_NAME[c.resource]} para entregar desta vez.`); db.prepare('UPDATE trade_contracts SET last_run_day = ? WHERE id = ?').run(day, c.id); continue; }
      E().applyEffectToKingdom(kingdomId, { [c.resource]: -c.qty_per_cycle, gold });
    } else {
      if (res.gold < gold) { notif(notifications, '📜', 'warning', `Contrato com ${ai.name}: ouro insuficiente para a compra programada.`); db.prepare('UPDATE trade_contracts SET last_run_day = ? WHERE id = ?').run(day, c.id); continue; }
      E().applyEffectToKingdom(kingdomId, { [c.resource]: c.qty_per_cycle, gold: -gold });
    }
    db.prepare('UPDATE trade_contracts SET last_run_day = ?, cycles_done = cycles_done + 1 WHERE id = ?').run(day, c.id);
    db.prepare('UPDATE trade_state SET trade_volume = trade_volume + ? WHERE kingdom_id = ?').run(c.qty_per_cycle, kingdomId);
  }
}

function blackMarketTrade(kingdomId, resource, action, quantity) {
  ensureState(kingdomId);
  if (!C.TRADEABLE.includes(resource)) throw new Error('Recurso inválido no mercado negro.');
  const qty = Math.max(1, Math.round(Number(quantity) || 0));
  const base = Market.BASE_PRICES[resource] || 3;
  const day = kingdomDay(kingdomId);
  const pol = db.prepare('SELECT corruption FROM politics WHERE kingdom_id = ?').get(kingdomId) || { corruption: 15 };
  const found = clamp(15 + pol.corruption * 0.3 - techDiscount(kingdomId) * 0.5, 5, 60);
  const roll = Math.round(rnd() * 100);
  db.prepare('UPDATE trade_state SET black_market_uses = black_market_uses + 1 WHERE kingdom_id = ?').run(kingdomId);
  if (action === 'sell') {
    const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
    if ((res[resource] || 0) < qty) throw new Error('Estoque insuficiente.');
    const price = base * 1.15;
    const gold = Math.round(qty * price);
    E().applyEffectToKingdom(kingdomId, { [resource]: -qty, gold });
    if (roll < found) {
      const fine = Math.round(gold * 0.6);
      E().applyEffectToKingdom(kingdomId, { gold: -Math.min(gold, fine) });
      db.prepare('UPDATE politics SET reputation = MAX(0, reputation - 4), corruption = MIN(100, corruption + 2) WHERE kingdom_id = ?').run(kingdomId);
      db.prepare('UPDATE trade_state SET black_market_caught = black_market_caught + 1 WHERE kingdom_id = ?').run(kingdomId);
      hist(kingdomId, day, '🕵️', 'O reino foi flagrado negociando no mercado negro.');
      return { message: `PEGO (sorteio ${roll} < ${Math.round(found)}%)! Ganhou 💰 ${gold} mas pagou multa de ${Math.min(gold, fine)} e perdeu reputação.` };
    }
    return { message: `Venda no mercado negro concluída sem ser notado: +💰 ${gold}.` };
  }
  if (action === 'buy') {
    const price = base * 0.85;
    const gold = Math.round(qty * price);
    const res = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId);
    if (res.gold < gold) throw new Error('Ouro insuficiente.');
    E().applyEffectToKingdom(kingdomId, { [resource]: qty, gold: -gold });
    if (roll < found) {
      db.prepare('UPDATE politics SET reputation = MAX(0, reputation - 3), corruption = MIN(100, corruption + 2) WHERE kingdom_id = ?').run(kingdomId);
      db.prepare('UPDATE trade_state SET black_market_caught = black_market_caught + 1 WHERE kingdom_id = ?').run(kingdomId);
      hist(kingdomId, day, '🕵️', 'O reino foi flagrado comprando no mercado negro.');
      return { message: `PEGO (sorteio ${roll} < ${Math.round(found)}%)! A compra saiu barata, mas a reputação caiu.` };
    }
    return { message: `Compra no mercado negro concluída sem ser notado: −💰 ${gold}.` };
  }
  throw new Error('Ação inválida.');
}

function logPriceHistory(kingdomId, day) {
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const caps = {};
  for (const k of C.TRADEABLE) caps[k] = 5000;
  const prices = Market.computeMarketPrices(resources, caps);
  const ins = db.prepare('INSERT OR REPLACE INTO market_price_history (kingdom_id, day, resource, price) VALUES (?,?,?,?)');
  for (const p of prices) ins.run(kingdomId, day, p.key, p.unitPrice);
  db.prepare('DELETE FROM market_price_history WHERE kingdom_id = ? AND day < ?').run(kingdomId, day - 90);
}

function advanceDay(kingdomId, day) {
  const notifications = [];
  ensureState(kingdomId);
  for (const r of db.prepare("SELECT * FROM trade_routes WHERE kingdom_id = ? AND status = 'ativa'").all(kingdomId)) {
    if (day - r.last_run_day >= r.cycle_days) runRoute(kingdomId, r, day, notifications);
  }
  for (const car of db.prepare("SELECT * FROM caravans WHERE kingdom_id = ? AND status = 'em_curso'").all(kingdomId)) processCaravanDay(car, day, notifications);
  runCompanies(kingdomId, day, notifications);
  runContracts(kingdomId, day, notifications);
  if (day % 3 === 0) logPriceHistory(kingdomId, day);
  const n = db.prepare("SELECT COUNT(*) c FROM merchants WHERE kingdom_id = ? AND status IN ('ativo','em_viagem')").get(kingdomId).c;
  if (n < maxMerchants(kingdomId) && rnd() < 0.001) {
    const r = createMerchant(kingdomId, day, pick(Object.keys(C.MERCHANT_SPECIALTIES)), 'atraído pelo comércio');
    notif(notifications, '🤝', 'info', `${r.name} se juntou ao reino como mercador.`);
  }
  if (day % 15 === 0) db.prepare('UPDATE ai_kingdoms SET relation = MAX(10, relation - 1)').run();
  return notifications;
}

function getModifiers(kingdomId) {
  const st = db.prepare('SELECT prestige FROM trade_state WHERE kingdom_id = ?').get(kingdomId);
  return { goldPct: st ? Math.min(2, st.prestige * 0.01) : 0 };
}

function getOverview(kingdomId) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM trade_state WHERE kingdom_id = ?').get(kingdomId);
  const day = kingdomDay(kingdomId);
  const ais = db.prepare('SELECT * FROM ai_kingdoms').all().map(ai => {
    const prof = aiProfile(ai);
    return { id: ai.id, name: ai.name, color: ai.color, symbol: ai.banner_symbol, personality: ai.personality, personalityLabel: prof.label, relation: ai.relation,
      surplus: prof.surplus.map(r => ({ key: r, name: C.RES_NAME[r], icon: C.RES_ICON[r] })), deficit: prof.deficit.map(r => ({ key: r, name: C.RES_NAME[r], icon: C.RES_ICON[r] })), tariff: prof.tariff };
  });
  const merchants = db.prepare("SELECT * FROM merchants WHERE kingdom_id = ? AND status IN ('ativo','em_viagem') ORDER BY skill DESC").all(kingdomId).map(m => ({
    id: m.id, characterId: m.character_id, name: m.name, age: m.age, sex: m.sex, specialty: m.specialty, specialtyName: C.MERCHANT_SPECIALTIES[m.specialty].name, icon: C.MERCHANT_SPECIALTIES[m.specialty].icon,
    skill: m.skill, experience: m.experience, reputation: m.reputation, status: m.status, tripsDone: m.trips_done }));
  const routes = db.prepare('SELECT * FROM trade_routes WHERE kingdom_id = ? ORDER BY (status = \'ativa\') DESC, id DESC').all(kingdomId).map(r => {
    const ai = aiRow(r.ai_kingdom_id);
    return { id: r.id, aiName: ai ? ai.name : '???', aiColor: ai ? ai.color : '#888', resource: r.resource, resourceName: C.RES_NAME[r.resource], resourceIcon: C.RES_ICON[r.resource],
      direction: r.direction, transport: C.TRANSPORTS[r.transport].name, volume: r.volume_per_cycle, cycleDays: r.cycle_days, status: r.status,
      nextRun: Math.max(0, r.cycle_days - (day - r.last_run_day)), totalVolume: Math.round(r.total_volume), totalGold: Math.round(r.total_gold) };
  });
  const caravans = db.prepare('SELECT * FROM caravans WHERE kingdom_id = ? ORDER BY (status = \'em_curso\') DESC, id DESC LIMIT 14').all(kingdomId).map(c => {
    const ai = aiRow(c.ai_kingdom_id);
    const log = db.prepare('SELECT day, icon, text FROM caravan_log WHERE caravan_id = ? ORDER BY id').all(c.id);
    return { id: c.id, name: c.name, aiName: ai ? ai.name : '???', transport: C.TRANSPORTS[c.transport].name, transportIcon: C.TRANSPORTS[c.transport].icon,
      resource: c.resource, resourceName: C.RES_NAME[c.resource], resourceIcon: C.RES_ICON[c.resource], quantity: c.quantity, guards: c.guards, status: c.status,
      progress: Math.min(100, Math.round((c.elapsed / c.total_days) * 100)), elapsed: Math.floor(c.elapsed), totalDays: c.total_days,
      decision: c.status === 'em_curso' ? decisionOptions(c) : null, result: c.result_text, log };
  });
  const companies = db.prepare('SELECT * FROM companies WHERE kingdom_id = ? ORDER BY (status = \'ativa\') DESC, id DESC').all(kingdomId).map(c => ({
    id: c.id, name: c.name, type: c.type, typeName: C.COMPANY_TYPES[c.type].name, icon: C.COMPANY_TYPES[c.type].icon, capital: c.capital, status: c.status, totalProfit: Math.round(c.total_profit),
    dailyReturn: C.COMPANY_TYPES[c.type].dailyReturn, failChance: Math.round(C.COMPANY_TYPES[c.type].failChance * 1000) / 10 }));
  const contracts = db.prepare('SELECT * FROM trade_contracts WHERE kingdom_id = ? ORDER BY (status = \'ativo\') DESC, id DESC').all(kingdomId).map(c => {
    const ai = aiRow(c.ai_kingdom_id);
    return { id: c.id, aiName: ai ? ai.name : '???', resource: c.resource, resourceName: C.RES_NAME[c.resource], resourceIcon: C.RES_ICON[c.resource], direction: c.direction,
      qtyPerCycle: c.qty_per_cycle, price: c.price, duration: c.duration, durationName: C.CONTRACT_DURATIONS[c.duration].name, status: c.status, cyclesDone: c.cycles_done,
      daysLeft: Math.max(0, c.deadline_day - day), penalty: Math.round(c.qty_per_cycle * c.price * C.CONTRACT_DURATIONS[c.duration].penalty) };
  });
  const priceHistory = {};
  for (const k of C.TRADEABLE) priceHistory[k] = db.prepare('SELECT day, price FROM market_price_history WHERE kingdom_id = ? AND resource = ? ORDER BY day').all(kingdomId, k);
  const transports = Object.entries(C.TRANSPORTS).map(([k, t]) => { const av = transportAvailable(kingdomId, k); return { key: k, name: t.name, icon: t.icon, sea: t.sea, capacity: t.capacity, speed: t.speed, gold: t.gold, guardsMax: t.guardsMax, available: av.ok, tech: av.tech || null }; });
  return {
    prestige: Math.round(st.prestige * 10) / 10,
    counters: { caravansDone: st.caravans_done, caravansLost: st.caravans_lost, routesEstablished: st.routes_established, contractsSigned: st.contracts_signed,
      companiesFounded: st.companies_founded, companiesFailed: st.companies_failed, tradeVolume: Math.round(st.trade_volume), blackMarketUses: st.black_market_uses, blackMarketCaught: st.black_market_caught },
    kingdoms: ais, merchants, maxMerchants: maxMerchants(kingdomId), routes, caravans, companies, contracts, priceHistory,
    tradeable: C.TRADEABLE.map(k => ({ key: k, name: C.RES_NAME[k], icon: C.RES_ICON[k] })), transports, specialties: Object.entries(C.MERCHANT_SPECIALTIES).map(([k, s]) => ({ key: k, name: s.name, icon: s.icon })),
    companyTypes: Object.entries(C.COMPANY_TYPES).map(([k, c]) => ({ key: k, name: c.name, icon: c.icon, cost: c.cost, dailyReturn: c.dailyReturn, failChance: Math.round(c.failChance * 1000) / 10 })),
    contractDurations: Object.entries(C.CONTRACT_DURATIONS).map(([k, d]) => ({ key: k, name: d.name, days: d.days, priceBonus: d.priceBonus })),
    laws: { tariff: lawTariffPct(kingdomId), comercial: lawComercialPct(kingdomId) },
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'comercio' ORDER BY id DESC LIMIT 40").all(kingdomId),
  };
}
function getSnapshotFields(kingdomId) {
  const st = db.prepare('SELECT * FROM trade_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st) return { caravansDone: 0, routesEstablished: 0, contractsSigned: 0, companiesFounded: 0, tradeVolume: 0, tradePrestige: 0, merchantsCount: 0, activeRoutes: 0, activeCompanies: 0, aiRelationMax: 0 };
  return {
    caravansDone: st.caravans_done, routesEstablished: st.routes_established, contractsSigned: st.contracts_signed, companiesFounded: st.companies_founded,
    tradeVolume: Math.round(st.trade_volume), tradePrestige: Math.floor(st.prestige),
    merchantsCount: db.prepare("SELECT COUNT(*) c FROM merchants WHERE kingdom_id = ? AND status IN ('ativo','em_viagem')").get(kingdomId).c,
    activeRoutes: db.prepare("SELECT COUNT(*) c FROM trade_routes WHERE kingdom_id = ? AND status = 'ativa'").get(kingdomId).c,
    activeCompanies: db.prepare("SELECT COUNT(*) c FROM companies WHERE kingdom_id = ? AND status = 'ativa'").get(kingdomId).c,
    aiRelationMax: db.prepare('SELECT COALESCE(MAX(relation),0) r FROM ai_kingdoms').get().r,
  };
}

module.exports = {
  ensureState, advanceDay, getModifiers, getOverview, getSnapshotFields,
  proposeRoute, cancelRoute, launchCaravan, decideCaravan, hireMerchant, foundCompany, liquidateCompany, signContract, breakContract, blackMarketTrade,
};
