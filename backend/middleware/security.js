// middleware/security.js — Etapa 39: cabeçalhos de segurança/CSP, limitação de taxa, guarda de origem (CSRF),
// cookie de sessão HttpOnly e validação/sanitização de textos digitados pelo jogador.

const MULT = Math.max(1, Number(process.env.KOT_RATE_MULT || 1)); // testes e simulações usam multiplicador alto
const SESSION_COOKIE = 'kot_session';
const SESSION_DAYS = 7;

// ---------------------------------------------------------------- cabeçalhos
const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "style-src-elem 'self'", "style-src-attr 'unsafe-inline'", /* Etapa 51: <style> injetável fechado; só atributos style=\"\" (usados em ~745 pontos da interface) continuam permitidos */ "img-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self'", "media-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "frame-src https://www.youtube-nocookie.com https://www.youtube.com", /* Etapa 141: só o player da playlist do jogador */ "worker-src 'self' blob:"].join('; ');
function isSecure(req) { return req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https'; }
function securityHeaders(req, res, next) {
  res.removeHeader('X-Powered-By');
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (isSecure(req)) res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store'); // respostas da API têm dados da conta
  next();
}

// ---------------------------------------------------------------- limitação de taxa (memória; janela fixa)
function limiter({ name, windowMs, max, key, message }) {
  const hits = new Map();
  const timer = setInterval(() => { const now = Date.now(); for (const [k, e] of hits) if (e.reset <= now) hits.delete(k); }, Math.min(windowMs, 60000)); timer.unref();
  return function rateLimit(req, res, next) {
    const k = (key ? key(req) : req.ip) || 'anon'; const now = Date.now(); let e = hits.get(k);
    if (!e || e.reset <= now) { e = { n: 0, reset: now + windowMs }; hits.set(k, e); }
    e.n++; const lim = max * MULT; res.setHeader('RateLimit-Limit', String(lim)); res.setHeader('RateLimit-Remaining', String(Math.max(0, lim - e.n)));
    if (e.n > lim) { const secs = Math.max(1, Math.ceil((e.reset - now) / 1000)); res.setHeader('Retry-After', String(secs)); logSecurity('rate_limit', { name, key: k, ip: req.ip, path: req.path }); return res.status(429).json({ error: message || 'Muitas requisições. Aguarde um pouco e tente de novo.', retryAfter: secs }); }
    next();
  };
}
function logSecurity(kind, data) { if (process.env.KOT_QUIET_SECURITY) return; try { console.warn('[seguranca]', JSON.stringify({ at: new Date().toISOString(), kind, ...data })); } catch { /* noop */ } }

// ---------------------------------------------------------------- cookie de sessão
function parseCookies(req) { const out = {}; const h = req.headers.cookie; if (!h) return out; for (const part of h.split(';')) { const i = part.indexOf('='); if (i < 0) continue; out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } return out; }
function setSessionCookie(req, res, token) { res.append('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}${isSecure(req) ? '; Secure' : ''}`); }
function clearSessionCookie(req, res) { res.append('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${isSecure(req) ? '; Secure' : ''}`); }

// ---------------------------------------------------------------- CSRF: pedidos que mudam estado, autenticados por cookie, precisam vir da mesma origem
function originGuard(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  if (req.headers.authorization) return next(); // Bearer não é enviado automaticamente por navegadores: não é vetor de CSRF
  if (!parseCookies(req)[SESSION_COOKIE]) return next(); // sem sessão por cookie (ex.: login/registro): nada a proteger
  const site = req.headers['sec-fetch-site']; if (site && site !== 'same-origin' && site !== 'none') { logSecurity('csrf_bloqueado', { ip: req.ip, path: req.path, site }); return res.status(403).json({ error: 'Origem não permitida.' }); }
  const origin = req.headers.origin; if (origin) { let host = ''; try { host = new URL(origin).host; } catch { /* noop */ } if (host !== req.headers.host) { logSecurity('csrf_bloqueado', { ip: req.ip, path: req.path, origin }); return res.status(403).json({ error: 'Origem não permitida.' }); } }
  next();
}

// ---------------------------------------------------------------- textos do jogador (nomes)
// Letras (qualquer idioma), números, espaço e pontuação simples. Recusa < > " ` \ { } ; e caracteres de controle.
const NAME_RE = /^[\p{L}\p{M}\p{N} .,'’\-_:!?&()·]+$/u;
function sanitizeText(value, { label = 'Nome', min = 1, max = 40 } = {}) {
  if (typeof value !== 'string') { const e = new Error(`${label}: texto inválido.`); e.status = 400; throw e; }
  const v = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (v.length < min) { const e = new Error(`${label}: informe pelo menos ${min} caractere(s).`); e.status = 400; throw e; }
  if (v.length > max) { const e = new Error(`${label}: no máximo ${max} caracteres.`); e.status = 400; throw e; }
  if (!NAME_RE.test(v)) { const e = new Error(`${label}: use apenas letras, números, espaço e . , ' - _ : ! ? & ( ) — sem símbolos como < > " ou barras.`); e.status = 400; throw e; }
  return v;
}

// bandeira: símbolo (emoji), cor de fundo e padrão não podem carregar marcação
function assertBanner(b = {}) { // Etapa 104: UMA validação para tudo (catálogo de frontend/js/bandeira.js): símbolo, segundo símbolo, cores #rrggbb, padrão, divisão, borda, base, tamanho e formato
  const Ban = require('../../frontend/js/bandeira.js'); const r = Ban.validate({ symbol: b.bannerSymbol, bg: b.bannerBg, bg2: b.bannerBg2, pattern: b.bannerPattern, division: b.bannerDivision, patternColor: b.bannerPatternColor, border: b.bannerBorder, borderColor: b.bannerBorderColor, base: b.bannerBase, symbol2: b.bannerSymbol2, size: b.bannerSize, shape: b.bannerShape });
  if (!r.ok) { const e = new Error('Bandeira inválida: ' + r.errors[0].replace(/\.$/, '') + '.'); e.status = 400; throw e; }
}

// ---------------------------------------------------------------- senha
const COMMON = new Set(['12345678', '123456789', '1234567890', 'password', 'password1', 'passw0rd', 'senha123', 'senha1234', 'senha12345', 'qwerty123', 'qwertyui', 'abc12345', 'abcd1234', '11111111', '00000000', 'iloveyou', 'iloveyou1', 'admin123', 'admin1234', 'letmein1', 'welcome1', 'monkey123', 'dragon123', 'kingsorthrones', 'kingsorthrones1', 'reino123', 'medieval1', 'brasil123', 'mudar123', 'teste123', 'teste1234']);
function checkPassword(password, { username = '', email = '' } = {}) {
  if (typeof password !== 'string') return 'Informe a senha.';
  if (password.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (password.length > 128) return 'A senha pode ter no máximo 128 caracteres.';
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'A senha precisa ter pelo menos uma letra e um número.';
  const low = password.toLowerCase(); if (COMMON.has(low)) return 'Essa senha é muito comum. Escolha outra.';
  if (/^(.)\1{5,}$/.test(password)) return 'A senha não pode ser um caractere repetido.';
  if (/(01234567|12345678|23456789|87654321|abcdefgh|qwertyui)/i.test(password)) return 'Evite sequências óbvias (12345678, abcdefgh…).';
  const local = String(email).split('@')[0].toLowerCase(); if ((username && low.includes(String(username).toLowerCase()) && username.length >= 4) || (local.length >= 4 && low.includes(local))) return 'A senha não deve conter seu usuário ou e-mail.';
  return null;
}
module.exports = { assertBanner, MULT, SESSION_COOKIE, SESSION_DAYS, securityHeaders, limiter, logSecurity, parseCookies, setSessionCookie, clearSessionCookie, originGuard, sanitizeText, checkPassword, isSecure };
