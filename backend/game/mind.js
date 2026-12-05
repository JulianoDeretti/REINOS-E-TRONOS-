// game/mind.js — Etapa 101: a "MENTE" de decisão com RACIONALIDADE LIMITADA. PURA (sem banco): recebe opções com utilidade e escolhe, mas NEM SEMPRE a melhor:
// cada opção é percebida com ruído (a mente se engana um pouco) e, com probabilidade (1 − racionalidade), a mente se distrai e escolhe entre as melhores percebidas ao acaso.
// O mesmo motor serve a cidades, reinos de IA e (depois) pessoas; cada um muda só a personalidade e as utilidades.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rngOf = (seed) => { let a = hash(seed); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const gauss = (rng) => ((rng() + rng() + rng()) / 3 - 0.5) * 3.46; // ~ normal(0,1) (soma de 3 uniformes)
// options: [{ key, utility }] ; mind: { noise 0..1 (quanto se engana), rationality 0..1 (quanto NÃO se distrai), scale (unidade da utilidade) }
function decide(options, mind = {}, rng = Math.random) {
  if (!Array.isArray(options) || !options.length) return null; const noise = clamp(Number.isFinite(mind.noise) ? mind.noise : 0.35, 0, 1), rationality = clamp(Number.isFinite(mind.rationality) ? mind.rationality : 0.7, 0, 1), scale = Number.isFinite(mind.scale) ? mind.scale : 20;
  const scored = options.map((o) => ({ o, s: o.utility + gauss(rng) * noise * scale })).sort((a, b) => b.s - a.s);
  if (scored.length > 1 && rng() > rationality) return scored[Math.floor(rng() * Math.min(3, scored.length))].o; return scored[0].o;
}
// personalidade DETERMINÍSTICA (mesma semente = mesmo temperamento): ousadia (quão cedo age), paciência (quanto aguenta), ruído e racionalidade
function personality(seed, bias = {}) { const r = rngOf('mente|' + seed); return { boldness: clamp(0.3 + r() * 0.4 + (bias.boldness || 0), 0.05, 0.95), patience: clamp(0.3 + r() * 0.4 + (bias.patience || 0), 0.05, 0.95), noise: clamp(0.25 + r() * 0.25, 0, 1), rationality: clamp(0.55 + r() * 0.3, 0, 1) }; }
module.exports = { decide, personality, rngOf, clamp };
