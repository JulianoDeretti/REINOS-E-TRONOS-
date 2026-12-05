require('../database/dev');
// game/legacy.js — Etapa 129: CRÔNICA ILUSTRADA DO REINADO. Um resumo compartilhável (brasão, mapa final, 5 marcos, o rei mais longevo e um título)
// montado só com dados reais do jogo. O título tem REGRAS claras e mostra por que foi dado.
const db = require('../database/db');
const q1 = (s, ...p) => db.prepare(s).get(...p); const qa = (s, ...p) => db.prepare(s).all(...p);
const safe = (fn, def) => { try { const v = fn(); return v === undefined || v === null ? def : v; } catch (_e) { __kotDev(_e); return def; } };
const KEY = [[/conquist|tomou|tomad|anex|capturou/i, 5], [/venceu|vitória|vitoria|derrotou|esmag/i, 4], [/fundou|fundad|cidade/i, 3], [/grande obra|maravilha|monument|catedral|muralhas/i, 4], [/guerra|invas|rebeli|crise/i, 3], [/objetivo alcançado|era|marco/i, 2], [/rei|rainha|governante|sucess|coroa|morreu|faleceu/i, 3], [/paz|tratado|alian|acordo/i, 2]];
const weight = (t) => KEY.reduce((w, [re, n]) => (re.test(t) ? Math.max(w, n) : w), 1);

function titleFor(m) {
  // cada regra pontua; ganha a maior pontuação (mínimo 3). Todas as razões aparecem na ficha.
  const R = [];
  const add = (title, score, why) => { if (score > 0) R.push({ title, score, why }); };
  add('O Conquistador', m.attacks >= 4 ? m.attacks + m.landGained * 2 : 0, `${m.attacks} ataques e ${m.landGained} regiões tomadas`);
  add('O Pacificador', m.attacks === 0 && m.years >= 2 ? 6 + Math.min(10, m.years) : 0, `${m.years} anos sem atacar ninguém`);
  add('O Tirano de Ferro', m.stability >= 60 && m.happiness <= 40 ? 8 + (40 - m.happiness) / 5 : 0, `estabilidade ${m.stability}% com felicidade só ${m.happiness}%`);
  add('O Arquiteto da Fome', m.famine >= 4 ? 5 + m.famine : 0, `${m.famine} avisos de fome na história`);
  add('O Grande Construtor', m.buildings >= 60 ? 4 + m.buildings / 15 : 0, `${m.buildings} construções ativas`);
  add('O Mercador Real', m.tradeRoutes >= 4 ? 4 + m.tradeRoutes : 0, `${m.tradeRoutes} rotas de comércio`);
  add('O Sábio Coroado', m.techs >= 40 ? 4 + m.techs / 10 : 0, `${m.techs} tecnologias estudadas`);
  add('O Fundador de Cidades', m.cities >= 4 ? 4 + m.cities : 0, `${m.cities} cidades sob o seu comando`);
  add('O Rei Longevo', m.longestAge >= 70 ? 6 : 0, `reinou até os ${m.longestAge} anos`);
  R.sort((a, b) => b.score - a.score); const top = R[0] && R[0].score >= 3 ? R[0] : { title: 'O Governante', score: 0, why: 'um reinado discreto, sem marcas fortes' };
  return { title: top.title, why: top.why, others: R.slice(1, 3).map((r) => ({ title: r.title, why: r.why })) };
}
function build(kid) {
  const k = q1('SELECT * FROM kingdoms WHERE id = ?', kid); const day = k.current_day; const Cal = require('./calendar'); const years = Cal.yearOf(day) - 1 + Math.floor(((day - 1) % Cal.YEAR_DAYS) / Cal.YEAR_DAYS * 10) / 10;
  const pop = safe(() => q1('SELECT total t FROM population WHERE kingdom_id = ?', kid).t, 0);
  const attacks = safe(() => q1("SELECT COUNT(*) c FROM battles WHERE kingdom_id = ? AND mode != 'defesa'", kid).c, 0); const wins = safe(() => q1("SELECT COUNT(*) c FROM battles WHERE kingdom_id = ? AND mode != 'defesa' AND result LIKE 'vitoria%'", kid).c, 0);
  const landGained = safe(() => q1('SELECT COALESCE(SUM(territory_captured), 0) c FROM battles WHERE kingdom_id = ?', kid).c, 0); const lands = safe(() => q1('SELECT COUNT(*) c FROM territories WHERE owner_kingdom_id = ?', kid).c, 0);
  const famine = safe(() => q1("SELECT COUNT(*) c FROM notifications WHERE kingdom_id = ? AND (message LIKE '%fome%' OR message LIKE '%famin%') AND category IN ('alert', 'warning')", kid).c, 0);
  const buildings = safe(() => q1("SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND status = 'active'", kid).c, 0); const techs = safe(() => q1("SELECT COUNT(*) c FROM tech_research WHERE kingdom_id = ? AND status = 'done'", kid).c, 0);
  const cities = safe(() => q1('SELECT COUNT(*) c FROM settlements WHERE kingdom_id = ? AND is_capital = 0', kid).c, 0); const tradeRoutes = safe(() => require('./campaignEngine').metrics(kid, day).tradeRoutes, 0);
  const rulers = safe(() => qa("SELECT name, age, status, death_day, birth_day FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante'", kid), []); const longest = rulers.slice().sort((a, b) => b.age - a.age)[0];
  const longestAge = longest ? longest.age : 0;
  const ev = qa('SELECT year, icon, title FROM history_events WHERE kingdom_id = ? ORDER BY id', kid);
  const marcos = ev.map((e, i) => ({ ...e, w: weight(e.title), i })).sort((a, b) => b.w - a.w || b.i - a.i).slice(0, 5).sort((a, b) => a.i - b.i).map(({ year, icon, title }) => ({ year, icon, title }));
  const m = { years: Math.max(0, Math.floor(years)), attacks, landGained, stability: Math.round(k.stability), happiness: Math.round(k.happiness), famine, buildings, techs, cities, tradeRoutes, longestAge };
  const title = titleFor(m);
  // mapa final: uma string por linha — 'm' meu, 'a' de outra IA, '.' terra livre, '~' oceano
  const rows = {}; for (const t of qa('SELECT row, col, terrain, owner_kingdom_id o, owner_ai_kingdom_id a FROM territories ORDER BY row, col')) { (rows[t.row] = rows[t.row] || []).push(t.terrain === 'oceano' ? '~' : t.o === kid ? 'm' : t.a ? 'a' : '.'); }
  const map = Object.keys(rows).map(Number).sort((a, b) => a - b).map((r) => rows[r].join(''));
  return { kingdom: { name: k.name, ruler: k.ruler_name, capital: k.capital_name, government: k.government, banner: { symbol: k.banner_symbol, background: k.banner_bg, background2: k.banner_bg2 || '', pattern: k.banner_pattern, color: k.color } },
    day, years: m.years, title: title.title, titleWhy: title.why, otherTitles: title.others,
    stats: { pop, lands, cities, buildings, techs, attacks, wins, landGained, famine, tradeRoutes, rulers: Math.max(1, rulers.length) }, longestRuler: longest ? { name: longest.name, age: longest.age, alive: longest.status === 'vivo' } : null, marcos, map };
}
const view = (kid) => build(kid);
module.exports = { view, build, titleFor, weight };
