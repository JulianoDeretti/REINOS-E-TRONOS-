// game/ledger.js — Etapa 132: LIVRO DE AÇÕES. Registra, por dia, tudo o que o jogador FEZ (cada chamada de ação que deu certo), agrupado por tema.
// Alimenta a reputação (game/reputation.js), os finais e o relatório (game/endings.js). Só guarda contagens por dia/rota: a tabela cresce devagar.
const db = require('../database/db');
db.exec(`CREATE TABLE IF NOT EXISTS player_actions (kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE, day INTEGER NOT NULL, path TEXT NOT NULL, tag TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (kingdom_id, day, path))`);
const TAGS = {
  guerra: { icon: '⚔️', label: 'Guerra' }, militar: { icon: '🛡️', label: 'Exército' }, diplomacia: { icon: '🕊️', label: 'Diplomacia' }, comercio: { icon: '🪙', label: 'Comércio' },
  construcao: { icon: '🏗️', label: 'Construção' }, fe: { icon: '⛪', label: 'Fé' }, saber: { icon: '📚', label: 'Saber' }, exploracao: { icon: '🧭', label: 'Exploração' },
  jogo: { icon: '🎲', label: 'Jogos e festas' }, sombras: { icon: '🕶️', label: 'Submundo' }, tributos: { icon: '💰', label: 'Impostos e economia' }, leis: { icon: '📜', label: 'Leis e trilhas' },
  governo: { icon: '👑', label: 'Governo e dinastia' }, decisoes: { icon: '🎭', label: 'Decisões e eventos' }, magia: { icon: '🔮', label: 'Magia' }, outros: { icon: '•', label: 'Outras ações' },
};
const RULES = [[/^\/api\/(war|tactical)/, 'guerra'], [/^\/api\/military/, 'militar'], [/^\/api\/diplomacy/, 'diplomacia'], [/^\/api\/(market|trade-intl)/, 'comercio'], [/^\/api\/throne\/merchant/, 'comercio'],
  [/^\/api\/(buildings|infrastructure|settlements)/, 'construcao'], [/^\/api\/religion/, 'fe'], [/^\/api\/(tech|culture)/, 'saber'], [/^\/api\/exploration/, 'exploracao'], [/^\/api\/(casino|minigames|festivals|arcade)/, 'jogo'],
  [/^\/api\/(underworld|secrets)/, 'sombras'], [/^\/api\/economy/, 'tributos'], [/^\/api\/throne\/(edicts|paths|annexes|custom)/, 'leis'], [/^\/api\/(politics|government|dynasty|characters|throne|dominion|world)/, 'governo'],
  [/^\/api\/(events|scenarios|campaign)/, 'decisoes'], [/^\/api\/magic/, 'magia']];
const tagOf = (p) => { for (const [re, t] of RULES) if (re.test(p)) return t; return 'outros'; };
const SKIP = /^\/api\/(auth|time|notifications|admin|test-shortcuts|guide|objectives)/;
// normaliza ids numéricos para a rota não explodir: /api/war/attack/12 -> /api/war/attack/:id
const norm = (p) => p.split('?')[0].replace(/\/\d+/g, '/:id').slice(0, 90);
function record(kid, path, tag) { const d = (db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid) || {}).d; if (!d) return; db.prepare('INSERT INTO player_actions (kingdom_id, day, path, tag, n) VALUES (?,?,?,?,1) ON CONFLICT(kingdom_id, day, path) DO UPDATE SET n = n + 1').run(kid, d, path, tag || tagOf(path)); }
function middleware(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  res.on('finish', () => { try { if (res.statusCode >= 400 || !req.userId) return; const url = (req.baseUrl || '') + (req.path || ''); if (SKIP.test(url)) return; const row = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(req.userId); if (row) record(row.id, norm(url)); } catch (_e) { __kotDev(_e); } });
  next();
}
// contagens por tema; since = dia mínimo (para a janela "recente")
function counts(kid, since) { const o = {}; for (const r of db.prepare('SELECT tag, SUM(n) c FROM player_actions WHERE kingdom_id = ? AND day >= ? GROUP BY tag').all(kid, since || 0)) o[r.tag] = r.c; return o; }
const total = (kid) => (db.prepare('SELECT COALESCE(SUM(n),0) c FROM player_actions WHERE kingdom_id = ?').get(kid)).c;
function firstDays(kid) { const o = {}; for (const r of db.prepare('SELECT tag, MIN(day) d FROM player_actions WHERE kingdom_id = ? GROUP BY tag').all(kid)) o[r.tag] = r.d; return o; }
// semana mais intensa por tema (para contar "quando você mais fez X")
function peaks(kid) { const o = {}; for (const r of db.prepare('SELECT tag, (day / 40) b, SUM(n) c FROM player_actions WHERE kingdom_id = ? GROUP BY tag, b').all(kid)) { if (!o[r.tag] || r.c > o[r.tag].c) o[r.tag] = { from: r.b * 40, to: r.b * 40 + 39, c: r.c }; } return o; }
module.exports = { middleware, record, counts, total, firstDays, peaks, TAGS, tagOf, norm };
