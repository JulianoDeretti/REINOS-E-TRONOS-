// game/guardiao.js — a provação do Guardião. 5 perguntas de história do mundo real, cada uma mais difícil (níveis 1→5);
// é preciso acertar pelo menos 3. As perguntas vêm de um acervo CIFRADO (game/data/acervo.bin) e nunca vão inteiras ao navegador:
// o cliente recebe só o enunciado e as 4 alternativas embaralhadas da pergunta da vez; a resposta certa fica no servidor.
// Sorteio sem repetição: o servidor lembra as perguntas já feitas e só repete um nível quando ele inteiro já saiu.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const zlib = require('zlib');
const db = require('../database/db');
db.exec('CREATE TABLE IF NOT EXISTS guardian_seen (qid INTEGER PRIMARY KEY, at INTEGER NOT NULL)');

let ACERVO = null;
function acervo() {
  if (ACERVO) return ACERVO;
  const b = fs.readFileSync(path.join(__dirname, 'data', 'acervo.bin'));
  if (b.slice(0, 5).toString() !== 'KOTA1') throw new Error('acervo inválido');
  const salt = b.slice(5, 21), iv = b.slice(21, 33), tag = b.slice(33, 49), enc = b.slice(49);
  const d = crypto.createDecipheriv('aes-256-gcm', require('./guardiao-chave')(salt), iv); d.setAuthTag(tag);
  const qs = JSON.parse(zlib.inflateRawSync(Buffer.concat([d.update(enc), d.final()])).toString());
  ACERVO = { byLevel: { 1: [], 2: [], 3: [], 4: [], 5: [] }, byId: new Map() };
  for (const [id, lvl, q, ok, bad] of qs) { const o = { id, lvl, q, ok, bad }; ACERVO.byLevel[lvl].push(o); ACERVO.byId.set(id, o); }
  return ACERVO;
}
const total = () => acervo().byId.size;

const TRIALS = new Map(); const PASSES = new Map(); const TTL = 15 * 60 * 1000;
const tok = () => crypto.randomBytes(24).toString('hex');
function limpa() { const now = Date.now(); for (const [k, t] of TRIALS) if (now - t.at > TTL) TRIALS.delete(k); for (const [k, p] of PASSES) if (now > p.exp) PASSES.delete(k); }

function sorteia(lvl, evita) {
  const pool = acervo().byLevel[lvl];
  const vistos = new Set(db.prepare('SELECT qid FROM guardian_seen').all().map((r) => r.qid));
  let livres = pool.filter((q) => !vistos.has(q.id) && !evita.has(q.id));
  if (!livres.length) { const ids = pool.map((q) => q.id); db.prepare(`DELETE FROM guardian_seen WHERE qid IN (${ids.map(() => '?').join(',')})`).run(...ids); livres = pool.filter((q) => !evita.has(q.id)); }
  const q = livres[crypto.randomInt(livres.length)];
  db.prepare('INSERT OR REPLACE INTO guardian_seen (qid, at) VALUES (?, ?)').run(q.id, Date.now());
  return q;
}
function embaralha(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function pergunta(t) {
  const q = acervo().byId.get(t.qs[t.idx]); const ops = embaralha([q.ok, ...q.bad]); t.certa = ops.indexOf(q.ok);
  return { n: t.idx + 1, total: 5, nivel: q.lvl, texto: q.q, opcoes: ops };
}

function iniciar() {
  limpa(); const evita = new Set(); const qs = [];
  for (let l = 1; l <= 5; l++) { const q = sorteia(l, evita); evita.add(q.id); qs.push(q.id); }
  const t = { id: tok(), qs, idx: 0, acertos: 0, at: Date.now(), certa: -1, fim: false }; TRIALS.set(t.id, t);
  return { provacao: t.id, pergunta: pergunta(t), precisa: 3 };
}
function responder(id, escolha) {
  limpa(); const t = TRIALS.get(String(id || '')); if (!t || t.fim) throw new Error('A provação expirou. Bata na porta de novo.');
  const ok = Number(escolha) === t.certa; if (ok) t.acertos++; t.idx++;
  const out = { acertou: ok, acertos: t.acertos, respondidas: t.idx };
  const faltam = 5 - t.idx, impossivel = t.acertos + faltam < 3;
  if (t.idx >= 5 || impossivel) {
    t.fim = true; TRIALS.delete(t.id);
    if (t.acertos >= 3) { const p = tok(); PASSES.set(p, { exp: Date.now() + 10 * 60 * 1000, tentativas: 0 }); return { ...out, fim: true, passou: true, passe: p }; }
    return { ...out, fim: true, passou: false };
  }
  return { ...out, fim: false, pergunta: pergunta(t) };
}
// o passe vale 10 minutos e no máximo 3 tentativas de senha
function usarPasse(p) { limpa(); const x = PASSES.get(String(p || '')); if (!x) return false; x.tentativas++; if (x.tentativas > 3) { PASSES.delete(p); return false; } return true; }
function queimarPasse(p) { PASSES.delete(String(p || '')); }
const portaLigada = () => process.env.KOT_ADMIN_DOOR !== '0';

module.exports = { iniciar, responder, usarPasse, queimarPasse, total, portaLigada, _acervo: acervo };
