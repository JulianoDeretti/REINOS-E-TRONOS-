// middleware/auth.js
// Protege rotas privadas exigindo uma sessão válida: cookie HttpOnly (navegador) ou "Authorization: Bearer" (ferramentas/testes).
// O dono dos dados é SEMPRE req.userId, extraído do token — nunca de IDs vindos do corpo/URL.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('../database/db');
const { parseCookies, SESSION_COOKIE } = require('./security');

// Segredo do token: variável de ambiente (obrigatória em produção); em desenvolvimento, um segredo aleatório gerado e guardado em arquivo.
function resolveSecret() {
  const env = process.env.JWT_SECRET;
  if (env) { if (env.length < 32) throw new Error('JWT_SECRET precisa ter pelo menos 32 caracteres.'); return env; }
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET é obrigatório em produção (mínimo 32 caracteres). Gere um com: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
  const dir = require('../database/dataDir').DATA_DIR; const file = path.join(dir, '.jwt_secret');
  try { if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim(); } catch { /* gera novo */ }
  const secret = crypto.randomBytes(48).toString('hex'); try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, secret, { mode: 0o600 }); } catch { /* sem disco: vale só nesta execução */ }
  return secret;
}
const JWT_SECRET = resolveSecret();
const getUser = db.prepare('SELECT id, token_version FROM users WHERE id = ?');

function tokenFrom(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  return parseCookies(req)[SESSION_COOKIE] || null;
}
function verifyToken(token) {
  const payload = jwt.verify(token, JWT_SECRET); const u = getUser.get(payload.userId);
  if (!u || (u.token_version || 0) !== (payload.v || 0)) throw new Error('sessão revogada');
  return payload;
}
// Etapa 97: só o administrador (checado NO SERVIDOR a cada chamada, nunca pelo cliente). Com KOT_ENABLE_ADMIN=0 a rota nem existe (404).
function requireAdmin(req, res, next) { const A = require('../game/adminSetup'); if (!A.enabled()) return res.status(404).json({ error: 'Não encontrado.' }); if (!A.isAdmin(req.userId)) return res.status(403).json({ error: 'Acesso restrito ao administrador.' }); return next(); }
function requireAuth(req, res, next) {
  const token = tokenFrom(req);
  if (!token) return res.status(401).json({ error: 'Sessão ausente. Entre novamente.' });
  try { const payload = verifyToken(token); req.userId = payload.userId; next(); }
  catch (err) { return res.status(401).json({ error: 'Sessão inválida ou expirada. Entre novamente.' }); }
}
module.exports = { requireAuth, verifyToken, tokenFrom, JWT_SECRET, requireAdmin };
