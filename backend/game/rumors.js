require('../database/dev');
// game/rumors.js — Etapa 129: REDE DE RUMORES NA TAVERNA. Pague informantes para saber o que os rivais andam fazendo (ligação do Submundo com a Diplomacia).
// Todo rumor vem de um FATO do jogo (força militar, inquietação, guerras e pactos entre as IAs, a crônica delas). Nada é inventado; o informante só não conta o futuro.
const db = require('../database/db');
const TIERS = { taverna: { name: 'Ouvir a taverna', icon: '🍺', cost: 150, count: 2, desc: 'Dois rumores de bêbados e mascates.' }, informante: { name: 'Pagar um informante', icon: '🕵️', cost: 400, count: 4, desc: 'Até quatro informações de quem circula nas cortes, com números.' } };
const DAILY_LIMIT = 3, FRESH_DAYS = 25;
const dayOf = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
const E = () => require('./gameEngine');
const hash = (a, b) => { let h = (a * 2654435761 + b * 40503) >>> 0; h ^= h >>> 15; return h >>> 0; };

// monta a lista de fatos (com prioridade) conhecidos sobre os reinos que o jogador conhece
function facts(kid, day, detailed) {
  const out = []; const ais = db.prepare('SELECT k.id, k.name FROM ai_kingdoms k WHERE k.fallen = 0 AND EXISTS (SELECT 1 FROM diplomacy_relations r WHERE r.kingdom_id = ? AND r.ai_kingdom_id = k.id)').all(kid); const name = (id) => (db.prepare('SELECT name FROM ai_kingdoms WHERE id = ?').get(id) || { name: 'um reino distante' }).name;
  for (const a of ais) {
    const st = db.prepare('SELECT * FROM ai_state WHERE kingdom_id = ? AND ai_id = ?').get(kid, a.id); const rel = db.prepare('SELECT trust, at_war FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kid, a.id);
    if (rel && rel.at_war) out.push({ pri: 100, ai: a.id, kind: 'guerra_voce', text: `${a.name} está EM GUERRA com você.${detailed && st ? ` Seu poder militar anda em ${Math.round(st.military)}/100.` : ''}` });
    else if (st && rel && rel.trust < 35 && st.military >= 60) out.push({ pri: 90, ai: a.id, kind: 'ameaca', text: `${a.name} reúne tropas e desconfia de você${detailed ? ` (poder militar ${Math.round(st.military)}/100, confiança ${Math.round(rel.trust)}/100)` : ''}. Fique de olho na fronteira.` });
    if (st && st.unrest >= 60) out.push({ pri: 60, ai: a.id, kind: 'revolta', text: `Em ${a.name} o povo anda inquieto${detailed ? ` (inquietação ${Math.round(st.unrest)}/100)` : ''}: dá para ouvir panelas nas ruas.` });
    if (st && st.wealth >= 80) out.push({ pri: 40, ai: a.id, kind: 'rico', text: `${a.name} nada em ouro${detailed ? ` (riqueza ${Math.round(st.wealth)}/100)` : ''}: bom cliente, ou alvo cobiçado.` });
    if (st && st.wealth <= 20) out.push({ pri: 45, ai: a.id, kind: 'pobre', text: `Os cofres de ${a.name} estão no fundo${detailed ? ` (riqueza ${Math.round(st.wealth)}/100)` : ''}: a corte já deve a mercadores.` });
    const ch = db.prepare('SELECT day, text FROM ai_chronicle WHERE kingdom_id = ? AND ai_id = ? AND day >= ? ORDER BY id DESC LIMIT 1').get(kid, a.id, day - FRESH_DAYS); if (ch) out.push({ pri: 50, ai: a.id, kind: 'cronica', text: `Dizem que ${ch.text.replace(/^[A-ZÀ-Ý]/, (c) => c.toLowerCase())}${detailed ? ` (no dia ${ch.day})` : ''}` });
  }
  try { for (const w of db.prepare("SELECT a_id, b_id, since_day FROM ai_wars WHERE kingdom_id = ? AND status = 'ativa'").all(kid)) out.push({ pri: 70, ai: w.a_id, kind: 'guerra_ias', text: `${name(w.a_id)} e ${name(w.b_id)} estão em guerra${detailed ? ` desde o dia ${w.since_day}` : ''}: ambos se desgastam.` }); } catch (_e) { __kotDev(_e); /* sem tabela/coluna antiga */ }
  try { for (const p of db.prepare("SELECT kind, members_json, target_player FROM ai_pacts WHERE kingdom_id = ? AND status = 'ativo' AND until_day >= ?").all(kid, day)) { const mem = JSON.parse(p.members_json).map(name).join(' e '); out.push({ pri: p.target_player ? 95 : 55, ai: JSON.parse(p.members_json)[0], kind: 'pacto', text: p.target_player ? `${mem} fecharam um pacto CONTRA VOCÊ (${p.kind}).` : `${mem} firmaram um pacto (${p.kind}).` }); } } catch (_e) { __kotDev(_e); /* idem */ }
  return out;
}
function view(kid) {
  const day = dayOf(kid); const today = db.prepare('SELECT COUNT(*) c FROM rumors WHERE kingdom_id = ? AND day = ? AND batch = 1').get(kid, day).c; const hist = db.prepare('SELECT day, text, tier FROM rumors WHERE kingdom_id = ? ORDER BY id DESC LIMIT 20').all(kid);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; const left = Math.max(0, DAILY_LIMIT - db.prepare('SELECT COUNT(DISTINCT batch_id) c FROM rumors WHERE kingdom_id = ? AND day = ?').get(kid, day).c);
  return { day, tiers: Object.entries(TIERS).map(([key, t]) => ({ key, name: t.name, icon: t.icon, cost: t.cost, desc: t.desc, canAfford: gold >= t.cost })), buysLeftToday: left, history: hist, today };
}
function buy(kid, tierKey) {
  const t = TIERS[tierKey]; if (!t) throw new Error('Tipo de informante desconhecido.'); const day = dayOf(kid); const v = view(kid); if (v.buysLeftToday <= 0) throw new Error('Os informantes já falaram demais hoje. Volte amanhã.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (gold < t.cost) throw new Error(`Faltam ouro: ${t.name} custa ${t.cost}.`);
  const known = new Set(db.prepare('SELECT text FROM rumors WHERE kingdom_id = ? AND day >= ?').all(kid, day - 10).map((r) => r.text)); const all = facts(kid, day, tierKey === 'informante').sort((a, b) => b.pri - a.pri || hash(kid + day, a.ai) - hash(kid + day, b.ai));
  const fresh = all.filter((f) => !known.has(f.text)); const chosen = (fresh.length ? fresh : all).slice(0, t.count); let batchId = 0;
  db.transaction(() => { db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(t.cost, kid); batchId = (db.prepare('SELECT COALESCE(MAX(batch_id), 0) + 1 b FROM rumors WHERE kingdom_id = ?').get(kid).b); chosen.forEach((f, i) => db.prepare('INSERT INTO rumors (kingdom_id, day, ai_id, kind, text, tier, batch, batch_id) VALUES (?,?,?,?,?,?,?,?)').run(kid, day, f.ai, f.kind, f.text, tierKey, i === 0 ? 1 : 0, batchId));
    if (!chosen.length) db.prepare('INSERT INTO rumors (kingdom_id, day, ai_id, kind, text, tier, batch, batch_id) VALUES (?,?,?,?,?,?,?,?)').run(kid, day, 0, 'nada', 'Nada de novo nas cortes: os informantes voltam de mãos vazias (você ainda não tem contato com nenhum reino?).', tierKey, 1, batchId); })();
  return { message: chosen.length ? `${t.name}: ${chosen.length} rumor(es) chegaram.` : 'Nada de novo nas cortes.', rumors: chosen.map((f) => ({ kind: f.kind, text: f.text })), ...view(kid) };
}
module.exports = { view, buy, facts, TIERS, DAILY_LIMIT };
