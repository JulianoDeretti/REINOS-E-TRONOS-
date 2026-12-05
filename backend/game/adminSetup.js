require('../database/dev');
// game/adminSetup.js — Etapa 97: conta de ADMINISTRADOR para testes. Criada automaticamente na subida do servidor (a menos que KOT_ENABLE_ADMIN=0).
// Senha: KOT_ADMIN_PASSWORD, ou uma senha aleatória gerada UMA vez e guardada em data/ADMIN-LOGIN.txt (e impressa no console). Nunca vai em pacote: a pasta data/ fica de fora dos zips.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const bcrypt = require('bcryptjs'); const db = require('../database/db');
// Padrão seguro: desligado com KOT_ENABLE_ADMIN=0; em produção (NODE_ENV=production) só liga se pedirem explicitamente (KOT_ENABLE_ADMIN=1); em desenvolvimento/testes liga sozinho.
const enabled = () => { const v = process.env.KOT_ENABLE_ADMIN; if (v === '0') return false; if (process.env.NODE_ENV === 'production') return v === '1'; return true; };
const dataDir = () => require('../database/dataDir').DATA_DIR; // Etapa 143: a mesma pasta fixa do progresso
const rounds = () => { const n = parseInt(process.env.KOT_BCRYPT_ROUNDS || '', 10); return Number.isFinite(n) && n >= 4 ? n : 12; };
function randomPassword() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', a = 'abcdefghijkmnopqrstuvwxyz', d = '23456789', s = '#$%&*+?'; const pick = (x) => x[crypto.randomInt(x.length)]; const arr = [pick(A), pick(A), pick(a), pick(a), pick(a), pick(a), pick(d), pick(d), pick(s), pick(a), pick(A), pick(a), pick(d), pick(a), pick(s), pick(a)]; for (let i = arr.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr.join(''); }
function isAdmin(userId) { if (!enabled() || !userId) return false; const r = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(userId); return !!(r && r.is_admin === 1); }
function ensureAdmin() {
  if (!enabled()) return { enabled: false };
  const username = (process.env.KOT_ADMIN_USER || 'admin').trim() || 'admin'; const email = `${username.toLowerCase()}@kingsorthrones.local`; let row = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(username); const envPass = process.env.KOT_ADMIN_PASSWORD; const out = { enabled: true, username, created: false, passwordSource: envPass ? 'env' : 'arquivo' };
  if (envPass && envPass.length < 8) throw new Error('KOT_ADMIN_PASSWORD precisa ter pelo menos 8 caracteres.');
  if (!row) { const password = envPass || randomPassword(); const hash = bcrypt.hashSync(password, rounds()); const r = db.prepare("INSERT INTO users (username, email, password_hash, is_admin, password_changed_at) VALUES (?, ?, ?, 1, datetime('now'))").run(username, email, hash); row = { id: r.lastInsertRowid }; out.created = true; out.userId = row.id;
    if (!envPass) { out.password = password; try { fs.mkdirSync(dataDir(), { recursive: true }); const file = path.join(dataDir(), 'ADMIN-LOGIN.txt'); fs.writeFileSync(file, `Kings or Thrones — conta de administrador (so para testes)\nUsuario: ${username}\nSenha:   ${password}\n\nTroque pela sua com a variavel KOT_ADMIN_PASSWORD (ou apague este arquivo e a conta para gerar outra).\n`, { mode: 0o600 }); out.file = file; } catch (_e) { __kotDev(_e); /* sem disco: a senha só vale impressa agora */ } } }
  else { db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(row.id); out.userId = row.id; if (envPass && !bcrypt.compareSync(envPass, row.password_hash)) { db.prepare("UPDATE users SET password_hash = ?, token_version = COALESCE(token_version, 0) + 1, password_changed_at = datetime('now') WHERE id = ?").run(bcrypt.hashSync(envPass, rounds()), row.id); out.passwordChanged = true; } }
  for (const u of String(process.env.KOT_ADMIN_USERS || '').split(',').map((x) => x.trim()).filter(Boolean)) db.prepare('UPDATE users SET is_admin = 1 WHERE username = ? COLLATE NOCASE').run(u);
  return out;
}
module.exports = { enabled, isAdmin, ensureAdmin, randomPassword, dataDir };
