// game/workforce.js — Etapa 72: ALOCAÇÃO AUTOMÁTICA DE TRABALHADORES NA CAPITAL. As cidades já distribuíam sozinhas (city_state.auto_workers = 1), mas a capital NÃO: uma fazenda recém-construída ficava sem ninguém
// (0 de 4 trabalhadores) e não produzia, enquanto o povo ficava desempregado ao lado. Na revisão como novato, 19 fazendas prontas no dia 9 deram saldo de comida de −456 por dia até o jogador achar a realocação manual.
// Agora, a cada dia, os desempregados da capital preenchem as vagas abertas por prioridade de categoria (agricultura primeiro), como na realocação manual. O jogador continua podendo redistribuir à mão.
const db = require('../database/db'); const Buildings = require('./buildingsCatalog');
const CATEGORY_PRIORITY = { agricultura: 1, saude: 2, policia: 3, militar: 4, extracao: 5, industria: 5, comercio: 6, conhecimento: 7, governo: 7, infraestrutura: 8, moradia: 8, armazenamento: 9, religiao: 9, cultura: 10, turismo: 10, magia: 10, exploracao: 10 };
const priorityOf = (c) => (CATEGORY_PRIORITY[c] !== undefined ? CATEGORY_PRIORITY[c] : 8);
function autoAssignCapital(kingdomId) {
  if (process.env.KOT_AUTO_WORKERS === '0') return 0;
  // O contingente disponível é calculado NA HORA com a mesma conta do motor (população − trabalhadores alocados em todos os edifícios − exército), e não lido de population.unemployed, que é gravado no fim do tick anterior e pode estar defasado.
  const pop = db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kingdomId); if (!pop) return 0; const assigned = db.prepare('SELECT COALESCE(SUM(workers_assigned), 0) w FROM buildings WHERE kingdom_id = ?').get(kingdomId).w; const army = db.prepare('SELECT COALESCE(SUM(quantity), 0) q FROM army_units WHERE kingdom_id = ?').get(kingdomId).q;
  // trabalhadores tirados por eventos (greve, doença) seguem indisponíveis até o prazo; vencidos são descartados
  const dia = (db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kingdomId) || { d: 0 }).d; db.prepare('DELETE FROM workers_out WHERE kingdom_id = ? AND until_day <= ?').run(kingdomId, dia); const fora = db.prepare('SELECT COALESCE(SUM(count), 0) c FROM workers_out WHERE kingdom_id = ?').get(kingdomId).c;
  let available = Math.floor(Math.max(0, pop.total - assigned - army - fora)); if (available <= 0) return 0;
  const rows = db.prepare("SELECT * FROM buildings WHERE kingdom_id = ? AND settlement_id IS NULL AND status = 'active'").all(kingdomId);
  const vacancies = rows.map((row) => { const def = Buildings.getDef(row.building_key); const stats = Buildings.getStatsAtLevel(def, row.level); return { row, def, need: Math.max(0, stats.workersRequired - row.workers_assigned) }; }).filter((v) => v.need > 0).sort((a, b) => priorityOf(a.def.category) - priorityOf(b.def.category) || b.need - a.need);
  let moved = 0; for (const v of vacancies) { if (available <= 0) break; const take = Math.min(v.need, available); db.prepare('UPDATE buildings SET workers_assigned = workers_assigned + ? WHERE id = ?').run(take, v.row.id); available -= take; moved += take; }
  if (moved > 0) db.prepare('UPDATE population SET unemployed = MAX(0, unemployed - ?) WHERE kingdom_id = ?').run(moved, kingdomId);
  return moved;
}
module.exports = { autoAssignCapital, priorityOf };
