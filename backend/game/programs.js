require('../database/dev');
// game/programs.js — Etapa 55: PROGRAMAS DO REINO. Escoadouros de ouro RECORRENTES e proporcionais à renda (a simulação de 30 anos mostrou +10 a +20 mil de ouro por dia contra um cofre de 15 mil:
// gastos pontuais — uma maravilha, uma festa — não absorvem isso; só um gasto diário que cresce com o reino absorve). Cada programa desvia uma % da RENDA BRUTA DIÁRIA em troca de um benefício limitado.
const db = require('../database/db');
const MAX_EACH = 40, MAX_TOTAL = 70, STEP = 5;
const PROGRAMS = {
  festas: { name: 'Mecenato das Festas', icon: '🎪', desc: 'Patrocina festas e espetáculos o ano inteiro: o povo vive mais contente e o reino mais unido.', per: { happiness: 0.15, stability: 0.03 }, text: (p) => `+${(p * 0.15).toFixed(1)} felicidade, +${(p * 0.03).toFixed(1)} estabilidade` },
  exercito: { name: 'Fundo Militar', icon: '⚔️', desc: 'Soldo, armamento e guarnições permanentes: a ordem se mantém nas fronteiras e nas ruas.', per: { stability: 0.08 }, text: (p) => `+${(p * 0.08).toFixed(1)} estabilidade` },
  obras: { name: 'Fundo de Obras Públicas', icon: '🏛️', desc: 'Financia casas, aquedutos e monumentos em ritmo contínuo: cabe mais gente no reino.', per: { housingPct: 0.4 }, text: (p) => `+${(p * 0.4).toFixed(0)}% de capacidade de moradia` },
};
const get = (kid) => { const m = Object.fromEntries(Object.keys(PROGRAMS).map((k) => [k, 0])); for (const r of db.prepare('SELECT key, pct FROM kingdom_programs WHERE kingdom_id = ?').all(kid)) if (PROGRAMS[r.key]) m[r.key] = r.pct; return m; };
const total = (m) => Object.values(m).reduce((a, b) => a + b, 0);
function list(kid) { const m = get(kid); return { programs: Object.entries(PROGRAMS).map(([key, d]) => ({ key, name: d.name, icon: d.icon, desc: d.desc, pct: m[key], max: MAX_EACH, effect: d.text(m[key]) })), total: total(m), maxTotal: MAX_TOTAL, step: STEP }; }
function set(kid, key, pct) {
  if (!PROGRAMS[key]) throw new Error('Programa desconhecido.'); const n = Number(pct); if (!Number.isFinite(n) || n < 0 || n > MAX_EACH || n % STEP !== 0) throw new Error(`Use de 0 a ${MAX_EACH}% em passos de ${STEP}.`);
  const m = get(kid); m[key] = n; if (total(m) > MAX_TOTAL) throw new Error(`No total, os programas podem consumir no máximo ${MAX_TOTAL}% da renda.`);
  db.prepare('INSERT INTO kingdom_programs (kingdom_id, key, pct) VALUES (?, ?, ?) ON CONFLICT(kingdom_id, key) DO UPDATE SET pct = excluded.pct').run(kid, key, n); return list(kid);
}
// SÓ A SOBRA: os programas NUNCA levam o reino ao déficit. A simulação mostrou o que acontece quando gastam uma fração da renda BRUTA (só 25–45% dela sobra depois das outras despesas):
// o ouro ia a zero em 26 de 30 anos e a população estagnava. Agora cada dia gasta-se no máximo a SOBRA (renda − outras despesas); com o cofre abaixo de 15 dias de despesas, os programas pausam;
// e o benefício é proporcional ao que foi de fato pago (financiamento parcial = benefício parcial).
const RATIO = new Map(); const RESERVE_DAYS = 15;
// Etapa 129: a razão paga do último dia fica no banco (antes só em RAM: ao reiniciar o servidor os programas pausados voltavam a dar 100% do bônus)
const ratioOf = (kid) => { if (RATIO.has(kid)) return RATIO.get(kid); let r = 1; try { const row = db.prepare('SELECT ratio FROM program_ratio WHERE kingdom_id = ?').get(kid); if (row) r = row.ratio; } catch (_e) { __kotDev(_e); /* tabela ausente em banco antigo antes da migração */ } RATIO.set(kid, r); return r; };
const saveRatio = (kid, r) => { RATIO.set(kid, r); try { db.prepare('INSERT INTO program_ratio (kingdom_id, ratio) VALUES (?, ?) ON CONFLICT(kingdom_id) DO UPDATE SET ratio = excluded.ratio').run(kid, r); } catch (_e) { __kotDev(_e); /* idem */ } };
// regra pura (testável sem banco): quanto se paga e que fração do benefício vale
// A RESERVA é limitada pelo teto do cofre: 15 dias de despesas no fim do jogo (~150 mil) passam do cofre inteiro (15 mil) e os programas ficariam pausados para sempre (defeito achado na simulação de 30 anos).
function settleAmounts(planned, grossIncome, otherExpenses, goldStock, goldCap = Infinity) { if (planned <= 0) return { planned: 0, cost: 0, ratio: 1, paused: false }; const surplus = Math.max(0, grossIncome - otherExpenses); const reserve = Math.min(otherExpenses * RESERVE_DAYS, goldCap * 0.4); const paused = goldStock < reserve; const cost = paused ? 0 : Math.min(planned, surplus); return { planned, cost, ratio: cost / planned, paused }; }
function settle(kid, grossIncome, otherExpenses, goldStock, goldCap) {
  const planned = process.env.KOT_PROGRAMS === '0' ? 0 : Math.max(0, grossIncome) * total(get(kid)) / 100; const r = settleAmounts(planned, grossIncome, otherExpenses, goldStock, goldCap); saveRatio(kid, r.ratio); return r;
}
const effects = (kid) => { const m = get(kid); const r = ratioOf(kid); const e = { happiness: 0, stability: 0, housingPct: 0 }; for (const [k, p] of Object.entries(m)) for (const [f, v] of Object.entries(PROGRAMS[k].per)) e[f] += v * p * r; return e; };
const costItems = (kid, grossIncome, ratio = 1) => Object.entries(get(kid)).filter(([, p]) => p > 0).map(([k, p]) => ({ label: `${PROGRAMS[k].icon} ${PROGRAMS[k].name} (${p}% da renda${ratio < 0.995 ? `, financiado ${Math.round(ratio * 100)}%` : ''})`, value: Math.round(Math.max(0, grossIncome) * p / 100 * ratio) }));
module.exports = { PROGRAMS, MAX_EACH, MAX_TOTAL, STEP, RESERVE_DAYS, settleAmounts, get, list, set, effects, settle, costItems };
