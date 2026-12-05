// controllers/marketController.js
const db = require('../database/db');
const Market = require('../game/marketCatalog');
const Buildings = require('../game/buildingsCatalog');
const Engine = require('../game/gameEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function getMarket(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const activeList = Engine.getActiveWithStats(kingdomId);
  const storageCapacity = Engine.computeStorageCapacity(activeList);
  const prices = Market.computeMarketPrices(resources, storageCapacity, kingdomId);

  const log = db.prepare('SELECT * FROM market_trades WHERE kingdom_id = ? ORDER BY id DESC LIMIT 30').all(kingdomId);

  return res.json({
    gold: resources.gold,
    prices,
    log: log.map(r => ({
      day: r.day, resource: r.resource_key, action: r.action,
      quantity: r.quantity, unitPrice: r.unit_price, totalGold: r.total_gold,
    })),
  });
}

/** Quais construções produzem/consomem um recurso, no nivel 1 (referencia). */
function getResourceDetail(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const resourceKey = req.params.key;
  if (!Market.BASE_PRICES[resourceKey] && resourceKey !== 'gold') {
    return res.status(404).json({ error: 'Recurso desconhecido.' });
  }

  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const activeList = Engine.getActiveWithStats(kingdomId);
  const storageCapacity = Engine.computeStorageCapacity(activeList);

  const producers = [];
  const consumers = [];
  let totalProduction = 0;
  let totalConsumption = 0;
  for (const b of activeList) {
    const prod = b.stats.production[resourceKey];
    const cons = b.stats.consumption[resourceKey];
    if (prod) {
      const amt = prod * b.efficiency;
      totalProduction += amt;
      producers.push({ name: b.def.name, icon: b.def.icon, amount: Math.round(amt * 10) / 10, level: b.row.level });
    }
    if (cons) {
      const amt = cons * b.efficiency;
      totalConsumption += amt;
      consumers.push({ name: b.def.name, icon: b.def.icon, amount: Math.round(amt * 10) / 10, level: b.row.level });
    }
  }

  // Consumo da POPULACAO (nao so das construcoes) -- hoje so a comida e
  // consumida diretamente pelos habitantes, mas a estrutura ja suporta
  // outros recursos no futuro (ex.: mana consumida por magos, etc).
  if (resourceKey === 'food') {
    const population = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
    const FOOD_PER_CAPITA = 0.45;
    const popConsumption = Math.round(population.total * FOOD_PER_CAPITA * 10) / 10;
    totalConsumption += popConsumption;
    consumers.push({ name: 'População do Reino', icon: '👥', amount: popConsumption, level: null });
  }

  // Consumo do EXERCITO (upkeep de unidades) -- afeta ouro, comida e mana
  const armyRows = db.prepare('SELECT * FROM army_units WHERE kingdom_id = ? AND quantity > 0').all(kingdomId);
  if (armyRows.length) {
    const Military = require('../game/militaryUnitsCatalog');
    let armyTotal = 0;
    for (const row of armyRows) {
      const unit = Military.getUnit(row.unit_key);
      const amt = (unit.upkeep[resourceKey] || 0) * row.quantity;
      if (amt > 0) armyTotal += amt;
    }
    if (armyTotal > 0) {
      totalConsumption += armyTotal;
      consumers.push({ name: 'Manutenção do Exército', icon: '⚔️', amount: Math.round(armyTotal * 10) / 10, level: null });
    }
  }

  // Painel financeiro do OURO: entradas x saidas detalhadas
  let goldBreakdown = null;
  if (resourceKey === 'gold') {
    const kingdomRow = db.prepare('SELECT tax_rate FROM kingdoms WHERE id = ?').get(kingdomId);
    const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId);
    const taxEstimate = Math.round(pop.total * (kingdomRow.tax_rate / 100) * 0.3);
    const maintenance = Math.round(activeList.reduce((sum, b) => sum + b.stats.maintenance, 0));
    const armyGold = consumers.filter(c => c.name.startsWith('Manuten')).reduce((sum, c) => sum + c.amount, 0);
    const entradas = [{ icon: '🏛️', label: `Impostos (${kingdomRow.tax_rate}% da população)`, amount: taxEstimate }];
    for (const p of producers) entradas.push({ icon: p.icon, label: `${p.name} Nv.${p.level}`, amount: p.amount });
    const saidas = [];
    if (maintenance) saidas.push({ icon: '🔧', label: 'Manutenção das construções', amount: maintenance });
    if (armyGold) saidas.push({ icon: '⚔️', label: 'Manutenção do exército', amount: Math.round(armyGold) });
    const totalIn = entradas.reduce((a, e) => a + e.amount, 0);
    const totalOut = saidas.reduce((a, e) => a + e.amount, 0);
    goldBreakdown = { entradas, saidas, totalIn: Math.round(totalIn), totalOut: Math.round(totalOut), balance: Math.round(totalIn - totalOut) };
    totalProduction += taxEstimate;
    totalConsumption += maintenance;
  }

  const catalogSources = Buildings.BUILDINGS
    .filter(def => (def.production && def.production[resourceKey]) || (def.consumption && def.consumption[resourceKey]))
    .map(def => ({
      key: def.key, name: def.name, icon: def.icon, category: def.category,
      role: def.production && def.production[resourceKey] ? 'produz' : 'consome',
    }));

  const priceInfo = resourceKey === 'gold' ? null : Market.computeMarketPrices(resources, storageCapacity, kingdomId).find(p => p.key === resourceKey);

  return res.json({
    key: resourceKey,
    label: Market.RESOURCE_LABELS[resourceKey] || resourceKey,
    stock: Math.round(resources[resourceKey] || 0),
    capacity: storageCapacity[resourceKey] || null,
    dailyProduction: Math.round(totalProduction * 10) / 10,
    dailyConsumption: Math.round(totalConsumption * 10) / 10,
    dailyBalance: Math.round((totalProduction - totalConsumption) * 10) / 10,
    price: priceInfo,
    producers,
    consumers,
    catalogSources,
    goldBreakdown,
  });
}

function trade(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const { resource, action, quantity } = req.body || {};
  const qty = Math.max(1, Math.round(Number(quantity) || 0));

  if (!Market.BASE_PRICES[resource]) return res.status(400).json({ error: 'Recurso não pode ser negociado no mercado.' });
  if (!['buy', 'sell'].includes(action)) return res.status(400).json({ error: 'Ação inválida.' });

  const resources = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kingdomId);
  const activeList = Engine.getActiveWithStats(kingdomId);
  const storageCapacity = Engine.computeStorageCapacity(activeList);
  const priceInfo = Market.computeMarketPrices(resources, storageCapacity, kingdomId).find(p => p.key === resource);

  const kingdom = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId);

  if (action === 'buy') {
    const totalCost = Math.round(priceInfo.buyPrice * qty * 100) / 100;
    if (resources.gold < totalCost) {
      return res.status(400).json({ error: `Ouro insuficiente. Custaria 💰 ${totalCost}.` });
    }
    const newStock = resources[resource] + qty;
    if (newStock > storageCapacity[resource]) {
      return res.status(400).json({ error: `Armazenamento insuficiente. Capacidade máxima: ${storageCapacity[resource]}.` });
    }
    db.transaction(() => {
      db.prepare(`UPDATE resources SET gold = gold - ?, ${resource} = ${resource} + ? WHERE kingdom_id = ?`).run(totalCost, qty, kingdomId);
      db.prepare('INSERT INTO market_trades (kingdom_id, day, resource_key, action, quantity, unit_price, total_gold) VALUES (?,?,?,?,?,?,?)')
        .run(kingdomId, kingdom.current_day, resource, 'buy', qty, priceInfo.buyPrice, -totalCost);
    })();
    return res.json({ message: `Comprado(a) ${qty}x ${priceInfo.label} por 💰 ${totalCost}.` });
  }

  if (resources[resource] < qty) {
    return res.status(400).json({ error: `Estoque insuficiente de ${priceInfo.label}.` });
  }
  // Etapa 130: o preço cai ao longo da própria venda (saturação); preço médio = base × média da curva
  const avgF = Market.satAvg(priceInfo.recentSold || 0, qty, priceInfo.depth || 1e9); const unitSold = Math.round((priceInfo.sellPriceBase || priceInfo.sellPrice) * avgF * 100) / 100;
  const totalGain = Math.round(unitSold * qty * 100) / 100;
  db.transaction(() => {
    db.prepare(`UPDATE resources SET gold = gold + ?, ${resource} = ${resource} - ? WHERE kingdom_id = ?`).run(totalGain, qty, kingdomId);
    db.prepare('INSERT INTO market_trades (kingdom_id, day, resource_key, action, quantity, unit_price, total_gold) VALUES (?,?,?,?,?,?,?)')
      .run(kingdomId, kingdom.current_day, resource, 'sell', qty, unitSold, totalGain);
  })();
  const satNote = avgF < 0.9 ? ` O mercado de ${priceInfo.label.toLowerCase()} está saturado: o preço médio foi ${Math.round(avgF * 100)}% do normal. Ele se recupera em cerca de ${Market.SAT_WINDOW} dias.` : '';
  return res.json({ message: `Vendido(a) ${qty}x ${priceInfo.label} por 💰 ${totalGain}.${satNote}` });
}

module.exports = { getMarket, getResourceDetail, trade };
