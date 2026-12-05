// game/reputation.js — Etapa 132: REPUTAÇÃO. O mundo REAGE ao que o jogador faz: a janela das últimas ações (60 dias) vira fama, e a fama muda números de verdade
// (felicidade, estabilidade, ouro, agressividade dos rivais, mercadores) e gera "ecos" que o jogador lê. Para de fazer algo -> a fama some sozinha.
const db = require('../database/db'); const L = require('./ledger');
const WINDOW = 60;
const day = (kid) => (db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid) || { d: 1 }).d;
const FAMES = [
  { key: 'temido', icon: '🗡️', name: 'Temido', tag: 'guerra', at: 15, effect: 'Rivais atacam 20% menos (têm medo), mas o povo vive tenso: −1 de felicidade.', echo: 'Os reinos vizinhos falam em voz baixa quando seu nome é citado.' },
  { key: 'pacifista', icon: '🕊️', name: 'Pacificador', tag: 'diplomacia', at: 15, effect: 'Rivais atacam 15% menos e o povo se sente seguro: +1 de estabilidade.', echo: 'Embaixadores elogiam a sua palavra; o povo dorme tranquilo.' },
  { key: 'mercantil', icon: '🪙', name: 'Mercantil', tag: 'comercio', at: 20, effect: 'Mercadores vêm com mais frequência e pagam melhor; +1% de ouro.', echo: 'Caravanas dizem que o seu mercado é o melhor da estrada.' },
  { key: 'devoto', icon: '🙏', name: 'Devoto', tag: 'fe', at: 12, effect: '+1 de felicidade (o povo confia nos templos).', echo: 'Peregrinos cantam nas ruas e acendem velas em seu nome.' },
  { key: 'sabio', icon: '📚', name: 'Sábio', tag: 'saber', at: 12, effect: '+1 de estabilidade (conselheiros respeitados).', echo: 'Estudiosos de longe pedem para visitar a sua corte.' },
  { key: 'sombrio', icon: '🕶️', name: 'Sombrio', tag: 'sombras', at: 10, effect: '+1% de ouro (contrabando), mas −1 de estabilidade (corrupção).', echo: 'Há quem jure que as sombras da cidade trabalham para você.' },
  { key: 'jogador', icon: '🎲', name: 'Apostador', tag: 'jogo', at: 25, effect: '+1 de felicidade (diversão), mas −1% de ouro (vícios).', echo: 'As tavernas vivem cheias e o povo comenta as suas apostas.' },
  { key: 'construtor', icon: '🏗️', name: 'Construtor', tag: 'construcao', at: 40, effect: '+1 de estabilidade (obras dão emprego e orgulho).', echo: 'O som de martelos nunca para no seu reino.' },
  { key: 'governante', icon: '📜', name: 'Legislador', tag: 'leis', at: 8, effect: '+1 de estabilidade (leis claras).', echo: 'Escribas copiam os seus editos como exemplo.' },
];
function profile(kid) { const d = day(kid); const rec = L.counts(kid, Math.max(0, d - WINDOW)); const all = L.counts(kid, 0); return { recent: rec, all, fames: FAMES.filter((f) => (rec[f.tag] || 0) >= f.at).map((f) => ({ key: f.key, icon: f.icon, name: f.name, effect: f.effect, echo: f.echo, count: rec[f.tag] || 0, at: f.at })), window: WINDOW }; }
function effects(kid) {
  const m = { goldPct: 0, foodPct: 0, happiness: 0, stability: 0 }; try { const has = new Set(profile(kid).fames.map((f) => f.key));
    if (has.has('temido')) m.happiness -= 1; if (has.has('pacifista')) m.stability += 1; if (has.has('mercantil')) m.goldPct += 1; if (has.has('devoto')) m.happiness += 1; if (has.has('sabio')) m.stability += 1;
    if (has.has('sombrio')) { m.goldPct += 1; m.stability -= 1; } if (has.has('jogador')) { m.happiness += 1; m.goldPct -= 1; } if (has.has('construtor')) m.stability += 1; if (has.has('governante')) m.stability += 1; } catch (_e) { __kotDev(_e); }
  return m;
}
// multiplicador de agressividade dos rivais (1 = normal)
function aggressionMult(kid) { try { const has = new Set(profile(kid).fames.map((f) => f.key)); return (has.has('temido') ? 0.8 : 1) * (has.has('pacifista') ? 0.85 : 1); } catch (_e) { __kotDev(_e); return 1; } }
const merchantBoost = (kid) => { try { return profile(kid).fames.some((f) => f.key === 'mercantil'); } catch (_e) { __kotDev(_e); return false; } };
function view(kid) { const p = profile(kid); return { fames: p.fames, window: p.window, ecos: p.fames.map((f) => `${f.icon} ${f.echo}`), all: FAMES.map((f) => ({ key: f.key, icon: f.icon, name: f.name, tag: f.tag, at: f.at, effect: f.effect, have: (p.recent[f.tag] || 0), on: (p.recent[f.tag] || 0) >= f.at })),
  why: `O mundo repara no que você faz. As ações dos últimos ${p.window} dias viram FAMA; cada fama muda números do jogo (felicidade, estabilidade, ouro, rivais, mercadores). Se você para de fazer algo, a fama some.` }; }
module.exports = { profile, effects, aggressionMult, merchantBoost, view, FAMES, WINDOW };
