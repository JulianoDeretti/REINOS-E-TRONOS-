require('../database/dev');
// game/totp.js — Etapa 103: verificação em DUAS ETAPAS (TOTP, RFC 6238 / HOTP RFC 4226) sem dependências. PURO (só crypto do Node).
// O segredo vai para o banco CRIPTOGRAFADO (AES-256-GCM, chave derivada do segredo da sessão); os códigos de recuperação só existem como hash (SHA-256).
const crypto = require('crypto'); const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32encode(buf) { let bits = 0, val = 0, out = ''; for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) out += B32[(val << (5 - bits)) & 31]; return out; }
function b32decode(s) { const clean = String(s).toUpperCase().replace(/[^A-Z2-7]/g, ''); let bits = 0, val = 0; const out = []; for (const c of clean) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); }
const generateSecret = () => b32encode(crypto.randomBytes(20)); // 160 bits, como pede a RFC
function hotp(key, counter, digits = 6) { const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter)); const h = crypto.createHmac('sha1', key).update(msg).digest(); const o = h[h.length - 1] & 15; const bin = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]; return String(bin % 10 ** digits).padStart(digits, '0'); }
const stepOf = (nowMs, period = 30) => Math.floor(nowMs / 1000 / period);
const code = (secretB32, nowMs = Date.now(), { digits = 6, period = 30 } = {}) => hotp(b32decode(secretB32), stepOf(nowMs, period), digits);
// confere o código na janela de ±1 passo (relógios um pouco fora); devolve o passo que casou ou null. lastStep impede REUSO do mesmo código (e de anteriores).
function verify(secretB32, input, { now = Date.now(), window = 1, lastStep = 0, digits = 6, period = 30 } = {}) {
  const s = String(input || '').replace(/\s+/g, ''); if (!new RegExp(`^\\d{${digits}}$`).test(s)) return null; const key = b32decode(secretB32); const cur = stepOf(now, period); let hit = null;
  for (let d = -window; d <= window; d++) { const step = cur + d; const exp = hotp(key, step, digits); if (exp.length === s.length && crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(s)) && step > lastStep) hit = step; } return hit;
}
const otpauthUri = ({ issuer = 'Kings or Thrones', account, secret }) => `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
const keyFrom = (appSecret) => crypto.createHash('sha256').update('kot-2fa|' + appSecret).digest(); // 32 bytes
function seal(plain, appSecret) { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', keyFrom(appSecret), iv); const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]); return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.'); }
function open(sealed, appSecret) { try { const [iv, tag, enc] = String(sealed).split('.').map((x) => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', keyFrom(appSecret), iv); d.setAuthTag(tag); return Buffer.concat([d.update(enc), d.final()]).toString('utf8'); } catch (_e) { __kotDev(_e); return null; } }
const hashCode = (c) => crypto.createHash('sha256').update(String(c).toLowerCase().replace(/[^a-z0-9]/g, '')).digest('hex');
function recoveryCodes(n = 8) { const out = []; while (out.length < n) { const raw = b32encode(crypto.randomBytes(7)).toLowerCase().slice(0, 10); const c = raw.slice(0, 5) + '-' + raw.slice(5); if (!out.includes(c)) out.push(c); } return out; }
module.exports = { generateSecret, code, verify, hotp, b32encode, b32decode, otpauthUri, seal, open, hashCode, recoveryCodes, stepOf };
