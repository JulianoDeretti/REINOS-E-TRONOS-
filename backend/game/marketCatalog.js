// game/marketCatalog.js
// Sistema de precos dinamicos (oferta e demanda). Em vez de guardar um
// historico de precos por recurso (que exigiria uma tabela nova e logica
// de tick adicional), o preco de cada recurso e calculado NA HORA a partir
// da proporcao entre o estoque atual e a capacidade de armazenamento:
// quanto mais escasso (perto de zero), mais caro; quanto mais abundante
// (perto do limite), mais barato. Isso e uma leitura direta de oferta,
// sempre consistente com o estado real do reino -- sem precisar de um job
// separado para "atualizar precos" nem risco de desincronizar do estoque.

const BASE_PRICES = {
  food: 2, wood: 1.5, stone: 1.5, iron: 4, crystals: 15,
  coal: 3, copper: 5, silver: 8, marble: 6, mana: 10,
};

const RESOURCE_LABELS = {
  food: 'Comida', wood: 'Madeira', stone: 'Pedra', iron: 'Ferro', crystals: 'Cristais',
  coal: 'Carvão', copper: 'Cobre', silver: 'Prata', marble: 'Mármore', mana: 'Mana',
};

const BUY_MARKUP = 1.12;   // comprar custa um pouco mais que o preco base
const SELL_MARKDOWN = 0.85; // vender rende um pouco menos que o preco base

/** Multiplicador de preco a partir da razao estoque/capacidade (0..1+). */
function priceMultiplier(stockRatio) {
  const ratio = Math.max(0, Math.min(1.3, stockRatio));
  const mult = 1.65 - ratio * 1.15; // ratio=0 -> 1.65x (escasso/caro) | ratio=1 -> 0.5x (abundante/barato)
  return Math.max(0.5, Math.min(1.8, mult));
}

/**
 * Calcula o preco atual de todos os recursos comerciaveis a partir do
 * estoque e capacidade de armazenamento informados.
 */
function computeMarketPrices(resources, storageCapacity, kingdomId) {
  const entries = Object.entries(BASE_PRICES).map(([key, base]) => {
    const stock = resources[key] || 0;
    const capacity = storageCapacity[key] || 1;
    const ratio = stock / capacity;
    const mult = priceMultiplier(ratio);
    const unitPrice = Math.round(base * mult * 100) / 100;
    return {
      key,
      label: RESOURCE_LABELS[key],
      stock: Math.round(stock),
      capacity,
      stockRatio: Math.round(ratio * 100),
      basePrice: base,
      unitPrice,
      buyPrice: Math.round(unitPrice * BUY_MARKUP * 100) / 100,
      sellPrice: Math.round(unitPrice * SELL_MARKDOWN * 100) / 100,
      trend: ratio < 0.25 ? 'alta' : (ratio > 0.75 ? 'baixa' : 'estavel'),
    };
  });
  if (kingdomId) { try { require('./worldChains').applyIdx(kingdomId, entries); } catch (e) { console.error('applyIdx', e.message); } }
  if (kingdomId) applySaturation(kingdomId, entries);
  return entries;
}

// ---- Etapa 130: SATURAÇÃO do mercado ------------------------------------------------------------
// Vender o excedente todo dia dava ouro sem limite (recursos não acabam e ninguém compra de graça). Agora o mercado tem
// "profundidade": cada recurso absorve DEPTH_PCT da capacidade de armazenamento por janela de SAT_WINDOW dias sem perder preço.
// O que se vende além disso derruba o preço de venda (fator 1/(1+vendido/profundidade)); a pressão some em ~10 dias.
// Dentro de UMA venda o preço também cai à medida que se vende (média da curva), então despejar tudo rende pouco.
const SAT_WINDOW = 10, DEPTH_PCT = 0.08, DEPTH_MIN = 150;
function depthOf(capacity) { return Math.max(DEPTH_MIN, Math.round((capacity || 0) * DEPTH_PCT)); }
function satFactor(sold, depth) { return 1 / (1 + Math.max(0, sold) / depth); }
/** Fator MÉDIO de preço ao vender `qty` unidades já tendo vendido `sold` recentemente (integral de 1/(1+x/d)). */
function satAvg(sold, qty, depth) { if (qty <= 0) return satFactor(sold, depth); return depth * Math.log((1 + (Math.max(0, sold) + qty) / depth) / (1 + Math.max(0, sold) / depth)) / qty; }
/** Volume líquido vendido (vendas − compras, mín. 0) por recurso nos últimos SAT_WINDOW dias. */
function recentSold(kingdomId) {
  try {
    const db = require('../database/db'); const k = db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kingdomId); if (!k) return {};
    const out = {}; for (const r of db.prepare("SELECT resource_key key, SUM(CASE WHEN action = 'sell' THEN quantity ELSE -quantity END) q FROM market_trades WHERE kingdom_id = ? AND day > ? GROUP BY resource_key").all(kingdomId, k.d - SAT_WINDOW)) out[r.key] = Math.max(0, r.q || 0);
    return out;
  } catch (_e) { return {}; }
}
function applySaturation(kingdomId, entries) {
  if (process.env.KOT_MARKET_SAT === '0') return entries; // comparar com o comportamento antigo
  const sold = recentSold(kingdomId);
  for (const e of entries) { const d = depthOf(e.capacity), x = sold[e.key] || 0, f = satFactor(x, d); e.depth = d; e.recentSold = Math.round(x); e.saturation = Math.round(f * 100); e.sellPriceBase = e.sellPrice; e.sellPrice = Math.round(e.sellPrice * f * 100) / 100; }
  return entries;
}

module.exports = { depthOf, satFactor, satAvg, recentSold, applySaturation, SAT_WINDOW, DEPTH_PCT, BASE_PRICES, RESOURCE_LABELS, computeMarketPrices, priceMultiplier, BUY_MARKUP, SELL_MARKDOWN };
