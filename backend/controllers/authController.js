require('../database/dev');
// controllers/authController.js — cadastro, login, sessão e conta (Etapa 39: endurecido)
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../database/db');
const { JWT_SECRET, verifyToken, tokenFrom } = require('../middleware/auth');
const S = require('../middleware/security');

const ROUNDS = Math.min(14, Math.max(4, Number(process.env.KOT_BCRYPT_ROUNDS || 12)));
const DUMMY_HASH = bcrypt.hashSync('senha-falsa-para-igualar-o-tempo', ROUNDS); // evita revelar se o usuário existe pelo tempo de resposta
const MAX_FAILS = 8;
const USERNAME_RE = /^[A-Za-z0-9_.-]{3,24}$/;
const EMAIL_RE = /^[^\s@<>"'`]+@[^\s@<>"'`]+\.[^\s@<>"'`]{2,}$/;
const GENERIC_LOGIN_ERROR = 'Usuário/e-mail ou senha incorretos.';

const signToken = (u) => jwt.sign({ userId: u.id, v: u.token_version || 0 }, JWT_SECRET, { expiresIn: `${S.SESSION_DAYS}d` });
const maskIp = (ip) => String(ip || '').replace(/(\d+\.\d+\.\d+)\.\d+$/, '$1.x').replace(/(:[0-9a-f]*){2}$/i, ':x:x');
function audit(req, userId, kind) { try { db.prepare('INSERT INTO auth_events (user_id, kind, ip, user_agent) VALUES (?, ?, ?, ?)').run(userId, kind, maskIp(req.ip), String(req.headers['user-agent'] || '').slice(0, 120)); } catch (_e) { __kotDev(_e); /* auditoria não pode derrubar o login */ } }
const fail = (res, status, error, extra) => res.status(status).json({ error, ...extra });
const publicUser = (u) => ({ id: u.id, username: u.username, email: u.email, displayName: u.display_name || '', avatar: u.avatar || '', onboardingDone: !!u.onboarding_done });
const TOTP = require('../game/totp'); const AVATARS = require('../game/accountCatalog').AVATARS;

// Etapa 138: o cadastro checa AO VIVO se o nome e o e-mail estão livres (antes o ✓ só olhava o formato)
function availability(req, res) {
  const u = String(req.query.username || '').trim(), e = String(req.query.email || '').trim().toLowerCase(); const out = {};
  if (u) out.username = USERNAME_RE.test(u) ? !db.prepare('SELECT 1 FROM users WHERE username = ? COLLATE NOCASE').get(u) : null;
  if (e) out.email = EMAIL_RE.test(e) && e.length <= 120 ? !db.prepare('SELECT 1 FROM users WHERE email = ?').get(e) : null;
  return res.json(out);
}

async function register(req, res) {
  const { username, email, password, confirmPassword } = req.body || {};
  if (typeof username !== 'string' || !USERNAME_RE.test(username.trim())) return fail(res, 400, 'Usuário: 3 a 24 caracteres, apenas letras, números, ponto, hífen e sublinhado.');
  if (typeof email !== 'string' || email.length > 120 || !EMAIL_RE.test(email.trim())) return fail(res, 400, 'Informe um e-mail válido.');
  const pwErr = S.checkPassword(password, { username: username.trim(), email: email.trim() }); if (pwErr) return fail(res, 400, pwErr);
  if (password !== confirmPassword) return fail(res, 400, 'As senhas não conferem.');
  // Etapa 138: diz EXATAMENTE o que está em uso (antes "usuário ou e-mail" fazia parecer que o e-mail novo já existia)
  const uTaken = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username.trim());
  if (uTaken) return fail(res, 409, `O nome de usuário "${username.trim()}" já está em uso (o seu e-mail está livre). Escolha outro nome.`);
  const eTaken = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (eTaken) return fail(res, 409, 'Este e-mail já tem uma conta. Entre com ele em "Entrar" ou use outro e-mail.');
  const hash = await bcrypt.hash(password, ROUNDS);
  let info; try { info = db.prepare('INSERT INTO users (username, email, password_hash, password_changed_at, last_login_at) VALUES (?, ?, ?, datetime(\'now\'), datetime(\'now\'))').run(username.trim(), email.trim().toLowerCase(), hash); } catch (_e) { __kotDev(_e); return fail(res, 409, 'Usuário ou e-mail já cadastrado.'); }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid); audit(req, user.id, 'cadastro');
  const token = signToken(user); S.setSessionCookie(req, res, token);
  return res.status(201).json({ message: 'Cadastro realizado com sucesso.', token, user: publicUser(user) });
}

async function login(req, res) {
  const { identifier, password } = req.body || {};
  if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier || !password || identifier.length > 120 || password.length > 128) return fail(res, 400, 'Informe e-mail/usuário e senha.');
  const id = identifier.trim(); const user = db.prepare('SELECT * FROM users WHERE email = ? OR username = ? COLLATE NOCASE').get(id.toLowerCase(), id);
  const now = Date.now();
  if (user && user.locked_until > now) { const secs = Math.ceil((user.locked_until - now) / 1000); audit(req, user.id, 'login_bloqueado'); res.setHeader('Retry-After', String(secs)); return fail(res, 429, `Conta temporariamente bloqueada por excesso de tentativas. Tente de novo em ${Math.ceil(secs / 60)} minuto(s).`, { retryAfter: secs }); }
  const valid = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !valid) {
    if (user) {
      const n = (user.failed_logins || 0) + 1; let lock = 0;
      if (n >= MAX_FAILS) { const mins = Math.min(24 * 60, 15 * Math.pow(2, Math.floor((n - MAX_FAILS) / 1))); lock = now + mins * 60000; S.logSecurity('conta_bloqueada', { userId: user.id, ip: req.ip, minutos: mins }); audit(req, user.id, 'bloqueio'); }
      db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(n, lock, user.id); audit(req, user.id, 'login_falhou');
    } else S.logSecurity('login_usuario_inexistente', { ip: req.ip });
    return fail(res, 401, GENERIC_LOGIN_ERROR);
  }
  // Etapa 139: a conta de administrador só entra pela porta do Guardião (provações). No formulário comum ela responde como senha errada.
  if (user.is_admin === 1 && !req._portaDoGuardiao && require('../game/guardiao').portaLigada()) { audit(req, user.id, 'admin_fora_da_porta'); return fail(res, 401, GENERIC_LOGIN_ERROR); }
  if (user.totp_enabled) { // Etapa 103: senha certa, mas a conta exige o 2º fator
    const cod = String((req.body && req.body.totp) || '').trim();
    if (!cod) { audit(req, user.id, 'login_pediu_2fa'); return fail(res, 401, 'Informe o código de verificação em duas etapas.', { needs2fa: true }); }
    const segredo = TOTP.open(user.totp_secret_enc, JWT_SECRET); let okCodigo = false, usouRecuperacao = false;
    if (segredo) { const passo = TOTP.verify(segredo, cod, { lastStep: user.totp_last_step || 0 }); if (passo) { okCodigo = true; db.prepare('UPDATE users SET totp_last_step = ? WHERE id = ?').run(passo, user.id); } }
    if (!okCodigo) { let lista = []; try { lista = JSON.parse(user.recovery_json || '[]'); } catch (_e) { __kotDev(_e); lista = []; } const h = TOTP.hashCode(cod); const i = lista.indexOf(h); if (i >= 0) { lista.splice(i, 1); db.prepare('UPDATE users SET recovery_json = ? WHERE id = ?').run(JSON.stringify(lista), user.id); okCodigo = true; usouRecuperacao = true; } }
    if (!okCodigo) { const n = (user.failed_logins || 0) + 1; let lock = 0; if (n >= MAX_FAILS) { const mins = Math.min(24 * 60, 15 * Math.pow(2, n - MAX_FAILS)); lock = now + mins * 60000; S.logSecurity('conta_bloqueada', { userId: user.id, ip: req.ip, minutos: mins }); audit(req, user.id, 'bloqueio'); } db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(n, lock, user.id); audit(req, user.id, 'login_2fa_falhou'); return fail(res, 401, 'Código de verificação incorreto.', { needs2fa: true }); }
    if (usouRecuperacao) audit(req, user.id, 'login_codigo_recuperacao');
  }
  db.prepare("UPDATE users SET failed_logins = 0, locked_until = 0, last_login_at = datetime('now') WHERE id = ?").run(user.id); audit(req, user.id, 'login_ok');
  const token = signToken(user); S.setSessionCookie(req, res, token);
  const kingdom = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(user.id);
  return res.json({ message: 'Login realizado com sucesso.', token, user: publicUser(user), hasKingdom: !!kingdom });
}

// Etapa 128: telemetria do guia. Lista fechada de tipos; a aba é só um id curto. Nunca derruba a chamada principal.
const GUIDE_KINDS = new Set(['tutorial_aba', 'tutorial_pulado', 'tutorial_concluido', 'guia_visivel', 'guia_aviso_clicado', 'guia_aba', 'guia_ir']);
function recordGuideEvent(userId, kind, tab) {
  try {
    if (!GUIDE_KINDS.has(kind)) return false;
    const u = db.prepare('SELECT created_at FROM users WHERE id = ?').get(userId); const k = db.prepare('SELECT current_day FROM kingdoms WHERE user_id = ?').get(userId);
    const secs = u ? Math.max(0, Math.round((Date.now() - new Date(String(u.created_at).replace(' ', 'T') + 'Z').getTime()) / 1000)) : null;
    db.prepare('INSERT INTO guide_events (user_id, kind, tab, game_day, secs_since_signup) VALUES (?, ?, ?, ?, ?)').run(userId, kind, String(tab || '').replace(/[^\w.:-]/g, '').slice(0, 40), k ? k.current_day : null, Number.isFinite(secs) ? secs : null);
    return true;
  } catch (_e) { __kotDev(_e); return false; }
}
function guideEvent(req, res) { const b = req.body || {}; return res.json({ ok: recordGuideEvent(req.userId, String(b.kind || ''), b.tab) }); }

// Etapa 124/128: o jogador terminou o tutorial OU pulou ("Jogar agora"). Pular é permitido desde a primeira aba; o Guia do jogo segue no painel Hoje.
function completeOnboarding(req, res) {
  const b = req.body || {}; const skipped = b.skipped === true;
  const prev = db.prepare('SELECT onboarding_done FROM users WHERE id = ?').get(req.userId);
  db.prepare('UPDATE users SET onboarding_done = 1 WHERE id = ?').run(req.userId); audit(req, req.userId, skipped ? 'onboarding_pulado' : 'onboarding_concluido');
  if (prev && !prev.onboarding_done) recordGuideEvent(req.userId, skipped ? 'tutorial_pulado' : 'tutorial_concluido', b.tab);
  return res.json({ ok: true, onboardingDone: true, skipped });
}

function logout(req, res) {
  const token = tokenFrom(req);
  if (token) { try { const p = verifyToken(token); audit(req, p.userId, 'logout'); if (req.body && req.body.all === true) { db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(p.userId); audit(req, p.userId, 'logout_todos'); } } catch (_e) { __kotDev(_e); /* já inválido */ } }
  S.clearSessionCookie(req, res); return res.json({ message: 'Sessão encerrada.' });
}

function me(req, res) {
  const user = db.prepare('SELECT id, username, email, created_at, last_login_at, password_changed_at, display_name, avatar, bio, totp_enabled, onboarding_done FROM users WHERE id = ?').get(req.userId);
  if (!user) return fail(res, 404, 'Usuário não encontrado.');
  const kingdom = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(req.userId);
  const adm = require('../game/adminSetup').isAdmin(req.userId); // Etapa 97: o que este usuário pode ver (o servidor decide; o cliente só obedece)
  return res.json({ user: { ...user, displayName: user.display_name || '', twoFactor: !!user.totp_enabled, onboardingDone: !!user.onboarding_done }, hasKingdom: !!kingdom, isAdmin: adm, features: { unlockAll: adm || process.env.KOT_ALLOW_UNLOCK_ALL === '1', testShortcuts: process.env.KOT_TEST_SHORTCUTS === '1' } });
}

async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body || {}; const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  if (typeof currentPassword !== 'string' || !(await bcrypt.compare(currentPassword, user.password_hash))) { audit(req, user.id, 'troca_senha_falhou'); return fail(res, 403, 'Senha atual incorreta.'); }
  const pwErr = S.checkPassword(newPassword, { username: user.username, email: user.email }); if (pwErr) return fail(res, 400, pwErr);
  if (newPassword === currentPassword) return fail(res, 400, 'A nova senha precisa ser diferente da atual.');
  const hash = await bcrypt.hash(newPassword, ROUNDS);
  db.prepare("UPDATE users SET password_hash = ?, token_version = token_version + 1, password_changed_at = datetime('now'), failed_logins = 0, locked_until = 0 WHERE id = ?").run(hash, user.id); audit(req, user.id, 'senha_alterada');
  const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id); const token = signToken(fresh); S.setSessionCookie(req, res, token);
  return res.json({ message: 'Senha alterada. Os outros dispositivos foram desconectados.', token });
}

let kingdomTables = null;
function purgeKingdom(kid) { // apaga TODAS as linhas do reino, inclusive em tabelas sem ON DELETE CASCADE
  if (!kingdomTables) kingdomTables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(t => t.name).filter(t => t !== 'kingdoms' && db.prepare(`PRAGMA table_info("${t}")`).all().some(c => c.name === 'kingdom_id'));
  db.pragma('defer_foreign_keys = ON'); for (const t of kingdomTables) db.prepare(`DELETE FROM "${t}" WHERE kingdom_id = ?`).run(kid); db.prepare('DELETE FROM kingdoms WHERE id = ?').run(kid);
}
async function deleteAccount(req, res) {
  const { password, confirm } = req.body || {}; const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  if (confirm !== user.username) return fail(res, 400, 'Para excluir, digite seu nome de usuário exatamente como confirmação.');
  if (typeof password !== 'string' || !(await bcrypt.compare(password, user.password_hash))) { audit(req, user.id, 'exclusao_falhou'); return fail(res, 403, 'Senha incorreta.'); }
  db.transaction(() => { const k = db.prepare('SELECT id FROM kingdoms WHERE user_id = ?').get(user.id); if (k) purgeKingdom(k.id); db.prepare('DELETE FROM auth_events WHERE user_id = ?').run(user.id); db.prepare('DELETE FROM users WHERE id = ?').run(user.id); })();
  S.logSecurity('conta_excluida', { userId: user.id, ip: req.ip }); S.clearSessionCookie(req, res); return res.json({ message: 'Conta e reino excluídos definitivamente.' });
}

function activity(req, res) {
  const rows = db.prepare('SELECT kind, ip, user_agent, at FROM auth_events WHERE user_id = ? ORDER BY id DESC LIMIT 25').all(req.userId);
  const LABEL = { cadastro: 'Conta criada', login_ok: 'Entrada realizada', login_falhou: 'Tentativa de entrada com senha errada', bloqueio: 'Conta bloqueada por excesso de tentativas', login_bloqueado: 'Tentativa durante o bloqueio', logout: 'Saída', logout_todos: 'Saída de todos os dispositivos', senha_alterada: 'Senha alterada', troca_senha_falhou: 'Troca de senha recusada (senha atual errada)', exclusao_falhou: 'Exclusão recusada (senha errada)' };
  return res.json({ events: rows.map(r => ({ ...r, label: LABEL[r.kind] || r.kind, suspicious: ['login_falhou', 'bloqueio', 'login_bloqueado', 'troca_senha_falhou', 'exclusao_falhou'].includes(r.kind) })) });
}
// Etapa 103: perfil, e-mail, usuário e verificação em duas etapas. Tudo que muda a identidade ou a segurança exige a SENHA e é registrado em auth_events.
const needPassword = async (req, res, user) => { const pw = (req.body || {}).password; if (typeof pw !== 'string' || !pw || pw.length > 128 || !(await bcrypt.compare(pw, user.password_hash))) { audit(req, user.id, 'conta_senha_incorreta'); fail(res, 403, 'Senha incorreta.'); return false; } return true; };
function getProfile(req, res) { const u = db.prepare('SELECT username, email, display_name, avatar, bio, totp_enabled, created_at, username_changed_at, email_changed_at, recovery_json FROM users WHERE id = ?').get(req.userId); if (!u) return fail(res, 404, 'Usuário não encontrado.'); let rec = 0; try { rec = JSON.parse(u.recovery_json || '[]').length; } catch (_e) { __kotDev(_e); rec = 0; } return res.json({ username: u.username, email: u.email, displayName: u.display_name, avatar: u.avatar, bio: u.bio, twoFactor: !!u.totp_enabled, recoveryCodesLeft: rec, createdAt: u.created_at, usernameChangedAt: u.username_changed_at || null, avatars: AVATARS }); }
function putProfile(req, res) {
  const b = req.body || {}; let displayName, bio, avatar; try { displayName = b.displayName === '' || b.displayName === undefined ? '' : S.sanitizeText(b.displayName, { label: 'Nome de exibição', min: 2, max: 30 }); bio = b.bio === '' || b.bio === undefined ? '' : S.sanitizeText(b.bio, { label: 'Frase', min: 2, max: 140 }); } catch (e) { return fail(res, e.status || 400, e.message); }
  avatar = b.avatar === undefined ? undefined : String(b.avatar); if (avatar !== undefined && avatar !== '' && !AVATARS.some((a) => a.emoji === avatar)) return fail(res, 400, 'Escolha um avatar da lista.');
  const cur = db.prepare('SELECT avatar FROM users WHERE id = ?').get(req.userId); db.prepare('UPDATE users SET display_name = ?, bio = ?, avatar = ? WHERE id = ?').run(displayName, bio, avatar === undefined ? cur.avatar : avatar, req.userId); audit(req, req.userId, 'perfil_alterado'); return getProfile(req, res);
}
async function changeEmail(req, res) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId); if (!(await needPassword(req, res, user))) return; const novo = String((req.body || {}).newEmail || '').trim().toLowerCase();
  if (novo.length > 120 || !EMAIL_RE.test(novo)) return fail(res, 400, 'Informe um e-mail válido.'); if (novo === user.email) return fail(res, 400, 'Este já é o seu e-mail.'); if (db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(novo, user.id)) return fail(res, 409, 'Este e-mail já está em uso.');
  const pwErr = S.checkPassword((req.body || {}).password, { username: user.username, email: novo }); if (pwErr && /e-mail|usu/i.test(pwErr)) return fail(res, 400, 'A senha não pode conter o e-mail.');
  db.prepare("UPDATE users SET email = ?, email_changed_at = datetime('now') WHERE id = ?").run(novo, user.id); audit(req, user.id, 'email_alterado'); return res.json({ message: 'E-mail alterado.', email: novo, note: 'O jogo não envia e-mails: nada foi enviado ao endereço novo.' });
}
async function changeUsername(req, res) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId); if (!(await needPassword(req, res, user))) return; const novo = String((req.body || {}).newUsername || '').trim();
  if (!USERNAME_RE.test(novo)) return fail(res, 400, 'Usuário: 3 a 24 caracteres, apenas letras, números, ponto, hífen e sublinhado.'); if (novo.toLowerCase() === user.username.toLowerCase() && novo === user.username) return fail(res, 400, 'Este já é o seu usuário.');
  if (user.username_changed_at) { const dias = (Date.now() - new Date(user.username_changed_at.replace(' ', 'T') + 'Z').getTime()) / 86400000; if (dias < 30) return fail(res, 429, `O usuário só pode mudar a cada 30 dias (faltam ${Math.ceil(30 - dias)}).`); }
  if (db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id != ?').get(novo, user.id)) return fail(res, 409, 'Este usuário já está em uso.'); if (/^admin$/i.test(novo) && !require('../game/adminSetup').isAdmin(user.id)) return fail(res, 400, 'Este nome é reservado.');
  db.prepare("UPDATE users SET username = ?, username_changed_at = datetime('now') WHERE id = ?").run(novo, user.id); audit(req, user.id, 'usuario_alterado'); return res.json({ message: 'Usuário alterado.', username: novo });
}
async function twoFaSetup(req, res) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId); if (user.totp_enabled) return fail(res, 409, 'A verificação em duas etapas já está ligada.'); if (!(await needPassword(req, res, user))) return;
  const secret = TOTP.generateSecret(); db.prepare('UPDATE users SET totp_pending_enc = ? WHERE id = ?').run(TOTP.seal(secret, JWT_SECRET), user.id); audit(req, user.id, '2fa_configurando');
  return res.json({ secret, uri: TOTP.otpauthUri({ account: user.email, secret }), issuer: 'Kings or Thrones', note: 'Adicione a chave ao seu aplicativo autenticador (por exemplo, Google Authenticator, Aegis ou 1Password) e confirme com o primeiro código.' });
}
function twoFaEnable(req, res) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId); if (user.totp_enabled) return fail(res, 409, 'A verificação em duas etapas já está ligada.'); const secret = user.totp_pending_enc ? TOTP.open(user.totp_pending_enc, JWT_SECRET) : null; if (!secret) return fail(res, 400, 'Comece pela configuração (peça a chave primeiro).');
  const passo = TOTP.verify(secret, (req.body || {}).code); if (!passo) { audit(req, user.id, '2fa_codigo_errado'); return fail(res, 400, 'Código incorreto. Confira a hora do seu aparelho e tente de novo.'); }
  const codes = TOTP.recoveryCodes(8); db.prepare("UPDATE users SET totp_enabled = 1, totp_secret_enc = ?, totp_pending_enc = '', totp_last_step = ?, recovery_json = ? WHERE id = ?").run(TOTP.seal(secret, JWT_SECRET), passo, JSON.stringify(codes.map(TOTP.hashCode)), user.id); audit(req, user.id, '2fa_ativado');
  return res.json({ message: 'Verificação em duas etapas ligada.', recoveryCodes: codes, note: 'Guarde estes códigos em lugar seguro: cada um vale uma única vez e NÃO serão mostrados de novo.' });
}
async function twoFaDisable(req, res) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId); if (!user.totp_enabled) return fail(res, 409, 'A verificação em duas etapas não está ligada.'); if (!(await needPassword(req, res, user))) return;
  const cod = String((req.body || {}).code || '').trim(); const segredo = TOTP.open(user.totp_secret_enc, JWT_SECRET); let ok = !!(segredo && TOTP.verify(segredo, cod, { lastStep: user.totp_last_step || 0 }));
  if (!ok) { let lista = []; try { lista = JSON.parse(user.recovery_json || '[]'); } catch (_e) { __kotDev(_e); lista = []; } ok = lista.includes(TOTP.hashCode(cod)); }
  if (!ok) { audit(req, user.id, '2fa_desativar_falhou'); return fail(res, 403, 'Código incorreto.'); } db.prepare("UPDATE users SET totp_enabled = 0, totp_secret_enc = '', totp_pending_enc = '', recovery_json = '[]', totp_last_step = 0 WHERE id = ?").run(user.id); audit(req, user.id, '2fa_desativado'); return res.json({ message: 'Verificação em duas etapas desligada.' });
}
async function twoFaNewCodes(req, res) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId); if (!user.totp_enabled) return fail(res, 409, 'A verificação em duas etapas não está ligada.'); if (!(await needPassword(req, res, user))) return;
  const segredo = TOTP.open(user.totp_secret_enc, JWT_SECRET); const passo = segredo ? TOTP.verify(segredo, (req.body || {}).code, { lastStep: user.totp_last_step || 0 }) : null; if (!passo) return fail(res, 403, 'Código incorreto.'); const codes = TOTP.recoveryCodes(8);
  db.prepare('UPDATE users SET recovery_json = ?, totp_last_step = ? WHERE id = ?').run(JSON.stringify(codes.map(TOTP.hashCode)), passo, user.id); audit(req, user.id, '2fa_novos_codigos'); return res.json({ recoveryCodes: codes, note: 'Os códigos antigos deixaram de valer.' });
}
// Etapa 99 (LGPD, portabilidade): devolve TUDO o que o jogo guarda sobre quem pediu, em JSON, sem o hash da senha nem dados de outras pessoas. Só o próprio usuário (a sessão decide quem é).
function exportData(req, res) {
  try {
    const user = db.prepare('SELECT id, username, email, created_at, last_login_at FROM users WHERE id = ?').get(req.userId); if (!user) return res.status(404).json({ error: 'Conta não encontrada.' });
    const kingdom = db.prepare('SELECT * FROM kingdoms WHERE user_id = ?').get(req.userId); const tables = {}; let linhas = 0;
    if (kingdom) for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) { const cols = db.prepare(`PRAGMA table_info("${name}")`).all().map((c) => c.name); if (!cols.includes('kingdom_id') || name === 'admin_log') continue; const rows = db.prepare(`SELECT * FROM "${name}" WHERE kingdom_id = ?`).all(kingdom.id); if (rows.length) { tables[name] = rows; linhas += rows.length; } }
    let auth = []; try { auth = db.prepare('SELECT * FROM auth_events WHERE user_id = ? ORDER BY id DESC LIMIT 500').all(req.userId); } catch (_e) { __kotDev(_e); auth = []; }
    res.setHeader('Content-Disposition', 'attachment; filename="meus-dados-kings-or-thrones.json"'); res.setHeader('Cache-Control', 'no-store');
    return res.json({ exportedAt: new Date().toISOString(), note: 'Todos os dados do jogo ligados à sua conta. A senha (hash) e dados de outras pessoas não são incluídos.', user, kingdom: kingdom || null, tables, totalRows: linhas, authEvents: auth.map(({ ip, ...r }) => r) });
  } catch (err) { console.error('exportData:', err); return res.status(500).json({ error: 'Não foi possível exportar agora.' }); }
}
module.exports = { availability, getProfile, putProfile, changeEmail, changeUsername, twoFaSetup, twoFaEnable, twoFaDisable, twoFaNewCodes, exportData, register, login, logout, me, completeOnboarding, guideEvent, recordGuideEvent, changePassword, deleteAccount, activity, purgeKingdom };
