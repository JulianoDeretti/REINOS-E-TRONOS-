// game/mysteries.js — Caderno do Detetive. Motor dos casos criminais (pistas, acusações, recompensas).
// Fase 2 (Etapa 146): além dos 10 casos ABERTOS (abrem por dia), há CASOS OCULTOS — mesmos whodunit, mas
// ESCONDIDOS: primeiro você DESCOBRE o caso (achando o dossiê num cantinho de uma tela ou num evento do jogo),
// e só então suas pistas aparecem para caçar e acusar. Sem charadas/cifras: é detetive puro. Solução só no servidor.
const db = require('../database/db'); const { CASES } = require('./mysteriesCatalog'); const { HIDDEN_CASES } = require('./mysteriesHidden');
db.exec(`CREATE TABLE IF NOT EXISTS mystery_clues (kingdom_id INTEGER NOT NULL, clue_id TEXT NOT NULL, day INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, clue_id));
CREATE TABLE IF NOT EXISTS mystery_cases (kingdom_id INTEGER NOT NULL, case_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'aberto', wrong INTEGER NOT NULL DEFAULT 0, cold_until INTEGER NOT NULL DEFAULT 0, solved_day INTEGER, PRIMARY KEY (kingdom_id, case_id));
CREATE TABLE IF NOT EXISTS mystery_found (kingdom_id INTEGER NOT NULL, mid TEXT NOT NULL, day INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kingdom_id, mid));`);

// n (número do caso) para exibição: abertos 1..10; ocultos continuam a numeração na ordem do catálogo oculto.
const HN = new Map(HIDDEN_CASES.map((c, i) => [c.id, CASES.length + i + 1]));
const ALL = CASES.concat(HIDDEN_CASES);
const CASE = new Map(ALL.map((c) => [c.id, c]));
const isHidden = (c) => !!c.hidden;

const RES = { gold: 'ouro 💰', food: 'comida 🌾', wood: 'madeira 🌳', stone: 'pedra 🧱', iron: 'ferro ⛏️', crystals: 'cristais 💎', mana: 'mana 🔮' };
const label = (r) => Object.entries(r || {}).map(([k, v]) => `+${v} ${RES[k] || k}`).join(' ');
const PANEL_NAME = { painel: 'Meu Reino', construcoes: 'Construções', populacao: 'População', economia: 'Economia', tecnologia: 'Tecnologia', exploracao: 'Exploração', diplomacia: 'Diplomacia', exercito: 'Exército', cultura: 'Religião e Cultura', seguranca: 'Segurança e Justiça', magia: 'Magia e Arcano', dinastia: 'Dinastia', religiao: 'Fé e Religiões', infra: 'Infraestrutura', mapa: 'Mapa', eventos: 'Eventos', objetivos: 'Objetivos', historico: 'História', festas: 'Festas', governo: 'Governo', campanha: 'Campanha', mundo: 'Mundo', personagens: 'Personagens', comerciointl: 'Comércio Internacional', politica: 'Política' };
const MAX_WRONG = 3, COLD_DAYS = 20;
const dayOf = (kid) => (db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid) || {}).d || 1;
const allClues = () => ALL.flatMap((c) => c.clues.map((cl) => ({ ...cl, caseId: c.id })));
const foundSet = (kid) => new Set(db.prepare('SELECT mid FROM mystery_found WHERE kingdom_id = ?').all(kid).map((r) => r.mid));
// um caso está "disponível" (pistas e acusação liberadas): aberto já chegou o dia; oculto já foi descoberto
const available = (c, day, fnd) => isHidden(c) ? fnd.has(c.id) : day >= c.day;
const whereHint = (cl) => cl.spot.landing ? 'Na recepção do castelo (antes de entrar no jogo)' : cl.spot.evento ? 'Num evento do jogo (mina, mar, cassino, festa, minigame…)' : `Em algum cantinho da tela ${PANEL_NAME[cl.spot.panel] || cl.spot.panel}`;

function caseView(c, { day, found, st, fnd }) {
  const avail = available(c, day, fnd); const s = st.get(c.id) || { status: 'aberto', wrong: 0, cold_until: 0 };
  const cold = s.status !== 'resolvido' && s.cold_until > day;
  const n = isHidden(c) ? HN.get(c.id) : c.n;
  const base = { id: c.id, n, icon: c.icon, title: c.title, oculto: isHidden(c), open: avail };
  if (!avail) return { ...base, status: 'trancado' }; // só acontece com abertos ainda não iniciados; ocultos não-descobertos nem entram na lista
  const clues = c.clues.map((cl) => found.has(cl.id) ? { id: cl.id, found: true, text: cl.text } : { id: cl.id, found: false, where: whereHint(cl) });
  const got = clues.filter((x) => x.found).length;
  const out = { ...base, intro: c.intro, suspects: c.suspects, motives: c.motives, clues, found: got, total: clues.length, status: s.status === 'resolvido' ? 'resolvido' : cold ? 'frio' : 'aberto', wrongLeft: MAX_WRONG - (s.wrong || 0), coldUntil: cold ? s.cold_until : null, reward: c.reward, rewardLabel: label(c.reward), canAccuse: got >= 2 };
  if (s.status === 'resolvido') { out.epilogue = c.epilogue; out.solution = c.solution; }
  return out;
}

function view(kid) {
  const day = dayOf(kid); const fnd = foundSet(kid);
  const found = new Set(db.prepare('SELECT clue_id FROM mystery_clues WHERE kingdom_id = ?').all(kid).map((r) => r.clue_id));
  const st = new Map(db.prepare('SELECT * FROM mystery_cases WHERE kingdom_id = ?').all(kid).map((r) => [r.case_id, r]));
  // casos abertos (sempre listados; trancados até o dia) + casos ocultos JÁ descobertos
  const abertos = CASES.map((c) => caseView(c, { day, found, st, fnd }));
  const ocultosDesc = HIDDEN_CASES.filter((c) => fnd.has(c.id)).map((c) => caseView(c, { day, found, st, fnd }));
  const cases = abertos.concat(ocultosDesc);
  // pontos clicáveis: pistas de casos disponíveis e não resolvidos
  const solved = (id) => (st.get(id) || {}).status === 'resolvido';
  const spotsPista = allClues().filter((cl) => cl.spot.panel && !found.has(cl.id) && available(CASE.get(cl.caseId), day, fnd) && !solved(cl.caseId)).map((cl) => ({ kind: 'caso', clue: cl.id, caseId: cl.caseId, panel: cl.spot.panel, glyph: cl.spot.glyph, how: cl.spot.how }));
  // pontos de DESCOBERTA: dossiê de um caso oculto ainda não descoberto, escondido num cantinho de tela
  const spotsDesc = HIDDEN_CASES.filter((c) => c.onde && c.onde.panel && !fnd.has(c.id)).map((c) => ({ kind: 'descobrir', caseId: c.id, panel: c.onde.panel, glyph: c.onde.glyph, how: c.onde.how }));
  const resolvOcul = HIDDEN_CASES.filter((c) => fnd.has(c.id) && solved(c.id)).length;
  return {
    day, cases, spots: spotsPista.concat(spotsDesc),
    solved: cases.filter((c) => c.status === 'resolvido').length, total: CASES.length,
    ocultos: { total: HIDDEN_CASES.length, descobertos: HIDDEN_CASES.filter((c) => fnd.has(c.id)).length, resolvidos: resolvOcul },
  };
}

function addClue(kid, clueId) {
  const cl = allClues().find((x) => x.id === clueId); if (!cl) throw new Error('Pista desconhecida.');
  const c = CASE.get(cl.caseId); const day = dayOf(kid); const fnd = foundSet(kid);
  if (!cl.spot.landing && !available(c, day, fnd)) throw new Error(isHidden(c) ? 'Você ainda não descobriu este caso.' : 'Este caso ainda não começou.');
  const r = db.prepare('INSERT OR IGNORE INTO mystery_clues (kingdom_id, clue_id, day) VALUES (?, ?, ?)').run(kid, clueId, day);
  const got = db.prepare(`SELECT COUNT(*) n FROM mystery_clues WHERE kingdom_id = ? AND clue_id IN (${c.clues.map(() => '?').join(',')})`).get(kid, ...c.clues.map((x) => x.id)).n;
  return { novo: r.changes > 0, caseId: c.id, caseTitle: c.title, icon: c.icon, oculto: isHidden(c), text: cl.text, found: got, total: c.clues.length };
}

function addLanding(kid, ids) {
  const set = new Set((Array.isArray(ids) ? ids : []).map(String)); const got = [];
  for (const cl of allClues()) if (cl.spot.landing && set.has(cl.spot.landing)) { const r = db.prepare('INSERT OR IGNORE INTO mystery_clues (kingdom_id, clue_id, day) VALUES (?, ?, ?)').run(kid, cl.id, dayOf(kid)); if (r.changes) got.push(cl.id); }
  return { novas: got.length };
}

function accuse(kid, caseId, culprit, motive) {
  const c = CASE.get(caseId); if (!c) throw new Error('Caso desconhecido.'); const day = dayOf(kid); const fnd = foundSet(kid);
  if (!available(c, day, fnd)) throw new Error(isHidden(c) ? 'Você ainda não descobriu este caso.' : 'Este caso ainda não começou.');
  let s = db.prepare('SELECT * FROM mystery_cases WHERE kingdom_id = ? AND case_id = ?').get(kid, caseId);
  if (!s) { db.prepare('INSERT INTO mystery_cases (kingdom_id, case_id) VALUES (?, ?)').run(kid, caseId); s = { status: 'aberto', wrong: 0, cold_until: 0 }; }
  if (s.status === 'resolvido') throw new Error('Este caso já foi resolvido.');
  if (s.cold_until > day) throw new Error(`O caso esfriou. As testemunhas só voltam a falar no dia ${s.cold_until}.`);
  const n = db.prepare(`SELECT COUNT(*) n FROM mystery_clues WHERE kingdom_id = ? AND clue_id IN (${c.clues.map(() => '?').join(',')})`).get(kid, ...c.clues.map((x) => x.id)).n;
  if (n < 2) throw new Error('Junte pelo menos 2 pistas antes de acusar alguém.');
  if (!c.suspects.some((x) => x.id === culprit) || !c.motives.some((x) => x.id === motive)) throw new Error('Escolha um suspeito e um motivo.');
  const E = require('./gameEngine');
  if (culprit === c.solution.culprit && motive === c.solution.motive) {
    const lost = E.grantResources(kid, c.reward);
    db.prepare("UPDATE mystery_cases SET status = 'resolvido', solved_day = ? WHERE kingdom_id = ? AND case_id = ?").run(day, kid, caseId);
    E.addNotification(kid, day, '🔎', 'success', `CASO RESOLVIDO: ${c.title}! ${label(c.reward)}.`);
    try { db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, Math.floor((day - 1) / 400) + 1, '🔎', `Caso resolvido: ${c.title}`, 'cultura'); } catch (_e) { /* história é extra */ }
    return { certo: true, epilogue: c.epilogue, reward: c.reward, rewardLabel: label(c.reward), lost };
  }
  const meioCerto = culprit === c.solution.culprit ? 'O culpado parece certo, mas o motivo não convence o juiz.' : motive === c.solution.motive ? 'O motivo faz sentido… mas aponta para outra pessoa.' : 'O juiz não se convence. As pistas não sustentam essa acusação.';
  const wrong = (s.wrong || 0) + 1; const cold = wrong >= MAX_WRONG ? day + COLD_DAYS : 0;
  db.prepare('UPDATE mystery_cases SET wrong = ?, cold_until = ? WHERE kingdom_id = ? AND case_id = ?').run(cold ? 0 : wrong, cold, kid, caseId);
  return { certo: false, msg: meioCerto + (cold ? ` O caso esfriou: tente de novo a partir do dia ${cold}.` : ` Restam ${MAX_WRONG - wrong} acusação(ões).`), wrongLeft: cold ? 0 : MAX_WRONG - wrong, coldUntil: cold || null };
}

// avisos de caso ABERTO novo (chamado no avanço do tempo). Ocultos são avisados ao serem descobertos.
function announce(kid) {
  const day = dayOf(kid); const add = db.prepare('INSERT OR IGNORE INTO objective_announced (kingdom_id, objective_key) VALUES (?, ?)'); const out = [];
  for (const c of CASES) if (day >= c.day && add.run(kid, 'caso:' + c.id).changes) { require('./gameEngine').addNotification(kid, day, '🔎', 'info', `NOVO MISTÉRIO: ${c.title}. Abra a aba 🔎 Mistérios (Caderno do Detetive) e procure as pistas escondidas pelas telas do jogo.`); out.push(c.id); }
  return out;
}

// ===================== DESCOBERTA DE CASOS OCULTOS =====================
function registrarDescoberta(kid, c) {
  const day = dayOf(kid); const novo = db.prepare('INSERT OR IGNORE INTO mystery_found (kingdom_id, mid, day) VALUES (?, ?, ?)').run(kid, c.id, day).changes > 0;
  if (novo) require('./gameEngine').addNotification(kid, day, c.icon, 'info', `NOVO MISTÉRIO DESCOBERTO: ${c.title}. Abra o 🔎 Caderno do Detetive — agora dá para caçar as pistas e acusar o culpado.`);
  return { novo, repetido: !novo, caseId: c.id, icon: c.icon, title: c.title, intro: c.intro };
}
// clicar no dossiê escondido numa tela
function discover(kid, caseId) { const c = CASE.get(String(caseId || '')); if (!c || !isHidden(c)) throw new Error('Caso desconhecido.'); if (!c.onde || !c.onde.panel) throw new Error('Este caso não é descoberto aqui.'); return registrarDescoberta(kid, c); }
// um evento (garrafa, mina, cassino, festa, minigame, exploracao) entrega o próximo caso oculto daquela fonte
function drop(kid, fonte) {
  const f = String(fonte || ''); const fnd = foundSet(kid);
  const c = HIDDEN_CASES.find((x) => x.onde && x.onde.evento === f && !fnd.has(x.id)); if (!c) return { nada: true };
  return registrarDescoberta(kid, c);
}

module.exports = { view, addClue, addLanding, accuse, announce, discover, drop, CASES, HIDDEN_CASES };
