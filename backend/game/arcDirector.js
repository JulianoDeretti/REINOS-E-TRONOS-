// game/arcDirector.js — Etapa 63: DIRETOR DE ARCOS. Medição em jogo real (5 reinos, 8 anos, ~880 decisões cada): só ~0,7% das decisões eram de arco; 3,4 dos 15 arcos apareciam em 8 anos e um reino não viu nenhum.
// O diretor garante o RITMO: um arco por vez (nunca dois abertos), intervalo mínimo entre inícios, e o arco novo é escolhido entre os AINDA NÃO VISTOS. O sorteio comum continua existindo (os arcos seguem no pool).
const db = require('../database/db');
const GAP_DAYS = 200, FIRST_DAY = 40, REPRISE_GAP_DAYS = 600; // Etapa 64: depois de verem TODOS os arcos o ritmo desacelera (um a cada 600 dias) e o mais antigo volta primeiro
const NO_REPEAT = ['herdeira', 'dragao', 'nupcias', 'cavaleiro', 'tunel', 'espelho', 'medica'];
const arcId = (key) => (/^arc_(.+)_[a-z]$/.exec(key) || [])[1];
function state(kid) {
  const rows = db.prepare("SELECT event_key k, day d, status s FROM kingdom_events WHERE kingdom_id = ? AND event_key LIKE 'arc\\_%' ESCAPE '\\'").all(kid); const sched = db.prepare("SELECT event_key k FROM scheduled_events WHERE kingdom_id = ? AND event_key LIKE 'arc\\_%' ESCAPE '\\'").all(kid);
  const started = new Map(), lastByArc = new Map(); for (const r of rows) { const id = arcId(r.k); if (!id) continue; if (!started.has(id) || r.d < started.get(id)) started.set(id, r.d); if (/_a$/.test(r.k) && (!lastByArc.has(id) || r.d > lastByArc.get(id))) lastByArc.set(id, r.d); }
  const openPending = rows.filter((r) => r.s === 'pending').length; const scheduled = sched.length; const lastStart = lastByArc.size ? Math.max(...lastByArc.values()) : null; return { started, lastByArc, openPending, scheduled, lastStart };
}
function pick(kid, day) {
  if (process.env.KOT_ARC_DIRECTOR === '0' || day < FIRST_DAY) return null; const Cat = require('./eventsCatalog'); const st = state(kid);
  if (st.openPending > 0 || st.scheduled > 0) return null;                       // um arco por vez: só depois que o anterior termina (nenhum passo aberto nem agendado)
  const starts = Cat.EVENTS.filter((e) => e.arc && e.step === 'a' && !e.chainOnly); const unseen = starts.filter((e) => !st.started.has(e.arc));
  if (unseen.length) { if (st.lastStart !== null && day - st.lastStart < GAP_DAYS) return null; const idx = Math.abs((kid * 7919 + day * 104729) | 0) % unseen.length; return unseen[idx]; }
  // REPRISE: todos os arcos já foram vistos. Ritmo mais lento e volta o que está há MAIS tempo sem aparecer (a repetição ganha uma frase de abertura em contentEngine.narrate).
  if (process.env.KOT_ARC_REPRISE === '0') return null; if (st.lastStart !== null && day - st.lastStart < REPRISE_GAP_DAYS) return null;
  // Etapa 64: arcos de PREMISSA ÚNICA não voltam (a identidade da herdeira, o pacto com o dragão, o casamento, o voto do cavaleiro): a medição em 30 anos mostrou o dragão "voltando", o que soava errado.
  return [...starts].filter((e) => !NO_REPEAT.includes(e.arc)).sort((x, y) => (st.lastByArc.get(x.arc) || 0) - (st.lastByArc.get(y.arc) || 0) || x.arc.localeCompare(y.arc))[0];
}
const progress = (kid) => { const Cat = require('./eventsCatalog'); const total = new Set(Cat.EVENTS.filter((e) => e.arc).map((e) => e.arc)).size; const st = state(kid); return { total, started: st.started.size, active: st.openPending + st.scheduled > 0, lastStart: st.lastStart, reprise: st.started.size >= total }; };
module.exports = { GAP_DAYS, FIRST_DAY, REPRISE_GAP_DAYS, NO_REPEAT, pick, state, progress };
