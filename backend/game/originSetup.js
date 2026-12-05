// game/originSetup.js — Etapa 92: o que acontece DEPOIS que o reino é criado: vida do governante (traços, passado, lema), fé inicial como religião de Estado e o arco de abertura da origem.
// Cada parte é ISOLADA: se uma falhar, as outras seguem, o ouro é restaurado e o jogador recebe um AVISO em português (nunca um erro mudo no log).
const db = require('../database/db'); const O = require('./originCatalog');
const falhaSimulada = (parte) => { if (process.env.KOT_ORIGIN_FAIL === parte) throw new Error('falha simulada em ' + parte); }; // só para testes
function afterCreate(kid, extra, rulerName) {
  const avisos = []; const tentar = (rotulo, fn) => { try { fn(); } catch (err) { console.error(`criação do reino (${rotulo}):`, err && err.stack || err); avisos.push(`${rotulo}: não foi possível aplicar (${err && err.message ? err.message : 'erro inesperado'}). O reino foi fundado normalmente; dá para ajustar isso depois.`); } };
  // 1) governante: traços escolhidos, passado e lema
  tentar('Governante', () => {
    const ruler = db.prepare("SELECT id FROM characters WHERE kingdom_id = ? AND role = 'Governante' ORDER BY id LIMIT 1").get(kid);
    if (!ruler || !(extra.rulerTraits || extra.rulerPast || extra.tradition || extra.motto)) return; falhaSimulada('governante');
    require('./lifeEngine').ensureLife(ruler.id); const sets = []; const vals = [];
    if (extra.rulerTraits) { sets.push('traits_json = ?'); vals.push(JSON.stringify(extra.rulerTraits)); }
    const partes = []; if (O.PASTS[extra.rulerPast]) partes.push(`Antes da coroa: ${O.PASTS[extra.rulerPast].name.toLowerCase()}. ${O.PASTS[extra.rulerPast].text}`); if (O.TRADITIONS[extra.tradition]) partes.push(`O povo preza a ${O.TRADITIONS[extra.tradition].name.toLowerCase()}: ${O.TRADITIONS[extra.tradition].text}`); if (O.ORIGINS[extra.origin]) partes.push(`Origem do povo: ${O.ORIGINS[extra.origin].name}.`);
    if (partes.length) { sets.push('backstory = ?'); vals.push(partes.join(' ')); } if (extra.motto) { sets.push('motto = ?'); vals.push(extra.motto); }
    if (sets.length) db.prepare(`UPDATE character_life SET ${sets.join(', ')} WHERE character_id = ?`).run(...vals, ruler.id);
  });
  // 2) fé inicial: vira a religião de Estado, com a maior fatia de seguidores (um reino novo já nasce com 3 religiões do mundo)
  if (extra.faith) tentar('Fé inicial', () => {
    const RE = require('./religionEngine'); const R = require('./religionCatalog'); RE.ensureState(kid);
    const ouro0 = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; // se algo falhar, o ouro volta exatamente a este valor
    try {
      const doctrines = {}; for (const k of extra.faith.principles) Object.assign(doctrines, O.PRINCIPLES[k].doctrine);
      db.prepare('UPDATE resources SET gold = gold + ? WHERE kingdom_id = ?').run(R.CUSTOM_RELIGION_COST, kid); // a fé inicial não custa ouro: devolve o que a criação cobra
      falhaSimulada('fe');
      const r = RE.createReligion(kid, { name: extra.faith.name, type: 'popular', hierarchy: 'simples', domain: O.PRINCIPLES[extra.faith.principles[0]].domain, doctrines, symbol: O.PRINCIPLES[extra.faith.principles[0]].icon });
      const outros = db.prepare('SELECT COALESCE(SUM(share),0) s FROM religions WHERE kingdom_id = ? AND id != ?').get(kid, r.id).s; const fator = outros > 0 ? 42 / outros : 0;
      db.prepare('UPDATE religions SET share = ROUND(share * ?, 1) WHERE kingdom_id = ? AND id != ?').run(fator, kid, r.id); db.prepare('UPDATE religions SET share = 58, fervor = 72 WHERE id = ?').run(r.id); RE.setStateReligion(kid, r.id);
    } catch (err) { db.prepare('UPDATE resources SET gold = ? WHERE kingdom_id = ?').run(ouro0, kid); throw err; }
  });
  // 3) arco de abertura da origem (fora do sorteio comum): aparece no 8º dia
  if (extra.origin) tentar('História da origem', () => { falhaSimulada('arco'); db.prepare('INSERT INTO scheduled_events (kingdom_id, event_key, spawn_day) VALUES (?,?,?)').run(kid, `arc_${O.ORIGINS[extra.origin].arc}_a`, 8); });
  return avisos;
}
module.exports = { afterCreate };
