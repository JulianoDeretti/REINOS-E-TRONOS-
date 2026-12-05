// game/festivals.js — Etapa 42: calendário de festas (1 ano = 80 dias = 4 estações de 20). Cada festa aparece no dia certo, todo ano, e cria TRADIÇÃO.
const db = require('../database/db');
const Cal = require('./calendar'); const YEAR = Cal.YEAR_DAYS; const SEASON = ['primavera', 'verão', 'outono', 'inverno'];
const FESTIVALS = [
  { key: 'bobo', name: 'Dia do Bobo', icon: '🃏', season: 0, day: 34, game: 'tribunal', color: '#8e5ea2', desc: 'Todo 1º de Abril o bobo da corte preside o tribunal, e os casos mais absurdos viram diversão.' },
  { key: 'flores', name: 'Festival das Flores', icon: '🌸', season: 0, day: 70, game: 'banquete', color: '#d98ab0', desc: 'Guirlandas nas ruas e um grande banquete sob as árvores em flor: quem senta com quem é assunto sério.' },
  { key: 'solsticio', name: 'Festa do Solstício', icon: '☀️', season: 1, day: 15, game: 'bardos', color: '#e0a526', desc: 'Na noite mais curta do ano, o povo acende fogueiras e os menestréis disputam a melhor rima.' },
  { key: 'torneio', name: 'Grande Torneio de Verão', icon: '🏇', season: 1, day: 50, game: 'duelo', color: '#c0392b', desc: 'Cavaleiros de todo o reino disputam a honra do trono em duelos de esgrima.' },
  { key: 'mare', name: 'Festa da Maré', icon: '🌊', season: 1, day: 85, game: 'tesouro', color: '#2a7fb0', desc: 'Com a maré baixa, o povo vasculha a praia atrás de tesouros trazidos pelo mar.' },
  { key: 'vindima', name: 'Festa da Vindima', icon: '🍇', season: 2, day: 12, game: 'banquete', color: '#7a3a8a', desc: 'As uvas são pisadas ao som de música, e a mesa da vindima reúne famílias que se estimam e outras que nem tanto.' },
  { key: 'colheita', name: 'Festa da Colheita', icon: '🎃', season: 2, day: 45, game: 'tesouro', color: '#d98a2b', desc: 'Entre os campos, esconde-se a abóbora dourada: quem a achar leva a sorte do ano.' },
  { key: 'lanternas', name: 'Noite das Lanternas', icon: '🏮', season: 2, day: 85, game: 'bardos', color: '#e0a526', desc: 'Lanternas no rio, poesia na praça e menestréis disputando a melhor rima.' },
  { key: 'fogueira', name: 'Fogueira de Inverno', icon: '🔥', season: 3, day: 15, game: 'tribunal', color: '#c8641e', desc: 'Em volta do fogo contam-se enigmas e crimes de mentira, e a corte se diverte desvendando.' },
  { key: 'feira', name: 'Grande Feira de Inverno', icon: '🛍️', season: 3, day: 45, game: 'banquete', color: '#6b4f9a', desc: 'Barracas aquecidas por braseiros enchem a praça, e os mercadores oferecem um banquete aos fregueses.' },
  { key: 'neve', name: 'Festival da Neve', icon: '⛄', season: 3, day: 75, game: 'tesouro', color: '#5a8fb0', desc: 'As crianças escondem tesouros na neve fresca, e todo o reino entra na brincadeira.' },
  { key: 'aniversario', name: 'Aniversário do Reino', icon: '🎂', season: 3, day: 98, game: 'duelo', color: '#b3262f', desc: 'O reino celebra mais um ano de existência com desfiles, brindes e um duelo de honra.' },
];
const dayOfYear = (day) => ((day - 1) % YEAR) + 1; const yearOf = (day) => Math.floor((day - 1) / YEAR) + 1; const offsetOf = (f) => f.season * Cal.SEASON_DAYS + f.day;
const stars = (kid, key) => db.prepare("SELECT COUNT(*) c FROM festival_log WHERE kingdom_id = ? AND festival = ? AND mode IS NOT NULL").get(kid, key).c;
function tick(kid, day, notes) {
  const d = dayOfYear(day), y = yearOf(day);
  for (const f of FESTIVALS) {
    if (offsetOf(f) !== d) continue; const key = `fest_${f.key}`; if (db.prepare('SELECT 1 x FROM festival_log WHERE kingdom_id = ? AND festival = ? AND year = ?').get(kid, f.key, y)) continue;
    if (db.prepare("SELECT 1 x FROM kingdom_events WHERE kingdom_id = ? AND event_key = ? AND status = 'pending'").get(kid, key)) continue;
    const def = require('./eventsCatalog').getEventDef(key); db.prepare("INSERT INTO kingdom_events (kingdom_id, event_key, day, status, deadline_day) VALUES (?, ?, ?, 'pending', ?)").run(kid, key, day, day + ((def && def.deadlineDays) || 8)); // com prazo: se ninguém celebrar, o motor expira a festa (antes ela ficava pendente para sempre)
    db.prepare('INSERT INTO festival_log (kingdom_id, festival, year, mode, tier) VALUES (?, ?, ?, NULL, NULL)').run(kid, f.key, y); // marca o ano: a festa aparece UMA vez por ano
    if (notes) notes.push({ icon: f.icon, category: 'success', message: `🎪 ${f.name}! A cidade se prepara para a festa: decida como celebrar (aba Eventos). Tradição: ${'★'.repeat(stars(kid, f.key))}${'☆'.repeat(5 - Math.min(5, stars(kid, f.key)))}` });
  }
}
// chamado quando o jogador resolve o evento da festa: registra a celebração e aplica o bônus de TRADIÇÃO (cresce a cada ano celebrado)
function celebrate(kid, def, option, resolved) {
  const f = FESTIVALS.find(x => x.key === def.festivalKey); if (!f) return ''; const day = db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d; const y = yearOf(Math.max(1, day));
  db.prepare("INSERT INTO festival_log (kingdom_id, festival, year, mode, tier) VALUES (?, ?, ?, ?, ?) ON CONFLICT(kingdom_id, festival, year) DO UPDATE SET mode = excluded.mode, tier = excluded.tier").run(kid, f.key, y, option.key, resolved.tier || null);
  const n = Math.min(5, stars(kid, f.key)); const E = require('./gameEngine'); if (n > 0) E.applyEffectToKingdom(kid, { happiness: +(n * 0.3).toFixed(1), stability: +(n * 0.1).toFixed(1) });
  return `🎪 Tradição ${'★'.repeat(n)}${'☆'.repeat(5 - n)}: ${n > 0 ? `+${(n * 0.3).toFixed(1)} de felicidade pelo costume do povo.` : 'o povo começa um novo costume.'}`;
}
function overview(kid) {
  const day = db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d; const d = dayOfYear(day); const Core = require('../../frontend/js/minigamesCore.js'); const Mini = require('./minigameEngine');
  const festivals = FESTIVALS.map(f => { const off = offsetOf(f); const until = ((off - d) % YEAR + YEAR) % YEAR; const rows = db.prepare('SELECT year, mode, tier FROM festival_log WHERE kingdom_id = ? AND festival = ? AND mode IS NOT NULL ORDER BY year DESC').all(kid, f.key); return { key: f.key, name: f.name, icon: f.icon, season: SEASON[f.season], dayInSeason: f.day, desc: f.desc, color: f.color, game: f.game, gameName: Core.GAMES[f.game].name, gameIcon: Core.GAMES[f.game].icon, daysUntil: until, today: until === 0, stars: Math.min(5, rows.length), celebrated: rows.length, last: rows[0] || null, bestTier: rows.some(r => r.tier === 'mestre') ? 'mestre' : rows.some(r => r.tier === 'bom') ? 'bom' : rows.some(r => r.tier) ? 'fraco' : null }; }).sort((a, b) => a.daysUntil - b.daysUntil);
  return { day, year: yearOf(day), festivals, records: Mini.records(kid), pending: db.prepare("SELECT id, event_key k FROM kingdom_events WHERE kingdom_id = ? AND status = 'pending' AND event_key LIKE 'fest_%'").all(kid).map(r => ({ id: r.id, key: r.k })) };
}
module.exports = { FESTIVALS, tick, celebrate, overview, stars, dayOfYear, yearOf, offsetOf };
