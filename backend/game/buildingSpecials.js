require('../database/dev');
// game/buildingSpecials.js — Etapa 45: bônus ÚNICOS das construções de tier V, somados aos modificadores de tecnologia (techEngine.getModifiers).
// Regras anti-abuso: cada construção conta UMA vez (a de maior nível), o bônus cresce com o nível (40% no 1 → 100% no máximo) e há TETO por efeito.
const db = require('../database/db'); const Buildings = require('./buildingsCatalog');
const CAP = { foodPct: 25, woodPct: 20, stonePct: 25, ironPct: 25, coalPct: 15, copperPct: 15, silverPct: 20, crystalsPct: 25, manaPct: 40, goldPct: 30, buildSpeed: 20, maintenancePct: -15, happiness: 3, stability: 2.5, growth: 0.6, knowledgePct: 40, health: 20, corruption: -4 };
const factor = (level, max) => 0.4 + 0.6 * Math.max(0, Math.min(1, (level - 1) / Math.max(1, max - 1)));
function getModifiers(kingdomId) {
  const out = {}; let rows = []; try { rows = db.prepare("SELECT building_key k, MAX(level) lvl FROM buildings WHERE kingdom_id = ? AND status = 'active' AND level >= 1 AND settlement_id IS NULL GROUP BY building_key").all(kingdomId); } catch (_e) { __kotDev(_e); return out; }
  for (const r of rows) { let def; try { def = Buildings.getDef(r.k); } catch (_e) { __kotDev(_e); continue; } if (!def || !def.special) continue; const f = factor(r.lvl, def.maxLevel); for (const [k, v] of Object.entries(def.special.effects)) out[k] = (out[k] || 0) + v * f; }
  for (const [k, v] of Object.entries(out)) { const c = CAP[k]; out[k] = c < 0 ? Math.max(c, v) : Math.min(c, v); out[k] = Math.round(out[k] * 100) / 100; } return out;
}
module.exports = { getModifiers, CAP, factor };
