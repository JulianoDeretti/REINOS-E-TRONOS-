// game/annexes.js — Etapa 131: PRÉDIOS COM FUNÇÕES ANEXÁVEIS. Cada prédio pronto aceita até 2 anexos (oficina, celeiro, guarita, capela, taverna).
// Cada anexo só combina com certas categorias, custa ouro e dá um pequeno efeito contínuo e um custo (ouro por dia, via % de ouro). Para não virar exploração,
// só os 6 primeiros anexos de cada tipo contam. Salvos antigos não mudam: sem anexos, nada muda.
const db = require('../database/db'); const B = require('./buildingsCatalog');
db.exec(`CREATE TABLE IF NOT EXISTS building_annexes (id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, building_id INTEGER NOT NULL REFERENCES buildings(id) ON DELETE CASCADE, key TEXT NOT NULL, UNIQUE (building_id, key))`);
const MAX_PER_BUILDING = 2, CAP_EACH = 6;
const CAT = {
  celeiro: { icon: '🌾', name: 'Celeiro anexo', cost: 500, hosts: ['agricultura', 'armazenamento', 'moradia'], gain: { foodPct: 1 }, price: { goldPct: -0.2 }, desc: 'Guarda parte da colheita: menos desperdício.' },
  oficina: { icon: '🔧', name: 'Oficina anexa', cost: 500, hosts: ['industria', 'extracao', 'comercio'], gain: { goldPct: 1 }, price: { happiness: -0.2 }, desc: 'Conserta e fabrica no próprio prédio: mais ouro, mais barulho.' },
  guarita: { icon: '🛡️', name: 'Guarita anexa', cost: 500, hosts: ['militar', 'policia', 'governo', 'infraestrutura'], gain: { stability: 0.5 }, price: { goldPct: -0.2 }, desc: 'Um posto de guarda: ordem na vizinhança.' },
  capela: { icon: '🙏', name: 'Capela anexa', cost: 500, hosts: ['religiao', 'moradia', 'saude', 'conhecimento', 'cultura'], gain: { happiness: 0.5 }, price: { goldPct: -0.2 }, desc: 'Um canto de oração: o povo se sente acolhido.' },
  taverna: { icon: '🍺', name: 'Taverna anexa', cost: 500, hosts: ['comercio', 'moradia', 'turismo', 'cultura'], gain: { happiness: 0.8 }, price: { stability: -0.3 }, desc: 'Cerveja e conversa: mais alegria, mais confusão.' },
};
const LBL = { goldPct: '% de ouro', foodPct: '% de comida', happiness: ' de felicidade', stability: ' de estabilidade' };
const fmt = (o) => Object.entries(o).map(([k, v]) => `${v > 0 ? '+' : '−'}${String(Math.abs(v)).replace('.', ',')}${LBL[k]}`).join(', ');
let BC = null; const catOf = (k) => { if (!BC) { BC = {}; for (const d of Object.values(B.BUILDINGS)) BC[d.key] = { c: d.category, n: d.name }; } return BC[k]; };
function effects(kid) { const m = { goldPct: 0, foodPct: 0, happiness: 0, stability: 0 }; try { for (const [k, a] of Object.entries(CAT)) { const n = Math.min(CAP_EACH, db.prepare('SELECT COUNT(*) c FROM building_annexes WHERE kingdom_id = ? AND key = ?').get(kid, k).c); for (const part of [a.gain, a.price]) for (const [x, v] of Object.entries(part)) m[x] += v * n; } } catch (_e) { __kotDev(_e); } return m; }
const bust = (kid) => { try { require('./campaignEngine').clearModCache(kid); } catch (_e) { __kotDev(_e); } };
function view(kid, message) {
  const gold = db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid).g; const bs = db.prepare('SELECT id, building_key, level FROM buildings WHERE kingdom_id = ? AND level > 0 AND status = \'active\' ORDER BY id').all(kid);
  const an = db.prepare('SELECT building_id, key FROM building_annexes WHERE kingdom_id = ?').all(kid); const by = {}; for (const a of an) (by[a.building_id] = by[a.building_id] || []).push(a.key);
  const total = {}; for (const a of an) total[a.key] = (total[a.key] || 0) + 1;
  return { message: message || null, gold, maxPerBuilding: MAX_PER_BUILDING, capEach: CAP_EACH, why: `Cada prédio pronto aceita até ${MAX_PER_BUILDING} anexos. Cada anexo combina só com certos tipos de prédio, custa ouro uma vez e dá um pequeno ganho com um pequeno custo. Só os ${CAP_EACH} primeiros anexos de cada tipo contam, para ninguém empilhar sem limite.`,
    catalog: Object.entries(CAT).map(([k, a]) => ({ key: k, icon: a.icon, name: a.name, cost: a.cost, desc: a.desc, gain: fmt(a.gain), price: fmt(a.price), hosts: a.hosts, count: total[k] || 0, counting: Math.min(CAP_EACH, total[k] || 0) })),
    buildings: bs.map((b) => { const i = catOf(b.building_key) || { c: '', n: b.building_key }; return { id: b.id, name: i.n, category: i.c, level: b.level, annexes: by[b.id] || [] }; }) };
}
function attach(kid, buildingId, key) {
  const a = CAT[key]; if (!a) throw new Error('Anexo desconhecido.'); const b = db.prepare("SELECT id, building_key, level, status FROM buildings WHERE id = ? AND kingdom_id = ?").get(buildingId, kid); if (!b || b.level < 1 || b.status !== 'active') throw new Error('Só prédios prontos aceitam anexos.');
  const i = catOf(b.building_key); if (!i || !a.hosts.includes(i.c)) throw new Error(`${a.name} não combina com este tipo de prédio (combina com: ${a.hosts.join(', ')}).`);
  const n = db.prepare('SELECT COUNT(*) c FROM building_annexes WHERE building_id = ?').get(b.id).c; if (n >= MAX_PER_BUILDING) throw new Error(`Este prédio já tem ${MAX_PER_BUILDING} anexos. Remova um antes.`); if (db.prepare('SELECT 1 FROM building_annexes WHERE building_id = ? AND key = ?').get(b.id, key)) throw new Error('Este prédio já tem esse anexo.');
  const g = db.prepare('SELECT gold g FROM resources WHERE kingdom_id = ?').get(kid).g; if (g < a.cost) throw new Error(`Ouro insuficiente: o anexo custa ${a.cost}.`);
  db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(a.cost, kid); db.prepare('INSERT INTO building_annexes (kingdom_id, building_id, key) VALUES (?,?,?)').run(kid, b.id, key); bust(kid);
  return view(kid, `${a.icon} ${a.name} instalado em ${i.n}: ${fmt(a.gain)} e, em troca, ${fmt(a.price)}.`);
}
function detach(kid, buildingId, key) { const r = db.prepare('DELETE FROM building_annexes WHERE kingdom_id = ? AND building_id = ? AND key = ?').run(kid, buildingId, key); if (!r.changes) throw new Error('Esse anexo não existe.'); bust(kid); return view(kid, 'Anexo removido (o ouro gasto não volta).'); }
module.exports = { view, attach, detach, effects, CAT, MAX_PER_BUILDING, CAP_EACH };
