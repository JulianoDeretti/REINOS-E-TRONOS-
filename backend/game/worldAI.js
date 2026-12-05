require('../database/dev');
// game/worldAI.js — Etapa 37: IA dos reinos com OBJETIVOS de longo prazo, ALIANÇAS e COALIZÕES emergentes
// e PERSONAGENS NOMEADOS fora do seu reino (governantes, generais, embaixadores, espiões) que você pode influenciar.

const db = require('../database/db');
const PolCat = require('./politicsCatalog');
const Gov = () => require('./govEngine');
const Chains = () => require('./worldChains');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (l) => l[ri(0, l.length - 1)];
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const q1 = (sql, ...a) => { try { return db.prepare(sql).get(...a); } catch (_e) { __kotDev(_e); return null; } };
const qa = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (_e) { __kotDev(_e); return []; } };
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const YEAR = 80;

const GOALS = {
  hegemonia: { name: 'Hegemonia regional', icon: '👑', desc: 'Tornar-se a maior potência da região.' },
  expansao: { name: 'Expansão territorial', icon: '🗺️', desc: 'Anexar novas terras.' },
  vingar: { name: 'Vingança', icon: '⚔️', desc: 'Punir um rival por antigas ofensas.' },
  comercio: { name: 'Monopólio comercial', icon: '💰', desc: 'Dominar as rotas e os preços.' },
  fe: { name: 'Unificar a fé', icon: '⛪', desc: 'Espalhar a sua religião.' },
  ciencia: { name: 'Liderança tecnológica', icon: '🔬', desc: 'Ser o reino mais avançado.' },
  isolamento: { name: 'Fortaleza isolada', icon: '🏰', desc: 'Fechar-se e prosperar longe do mundo.' },
};
const GOAL_POOL = { militarista: ['hegemonia', 'vingar', 'expansao'], expansionista: ['expansao', 'hegemonia', 'vingar'], mercantil: ['comercio', 'ciencia', 'hegemonia'], diplomatico: ['ciencia', 'fe', 'comercio'], isolacionista: ['isolamento', 'fe', 'ciencia'] };
const TRAITS = { ambicioso: 'cobiça mais poder', prudente: 'evita riscos', devoto: 'guiado pela fé', cruel: 'sem piedade com rivais', generoso: 'recompensa quem o serve', astuto: 'prefere intrigas', vaidoso: 'adora presentes e elogios', leal: 'valoriza a palavra dada', pacifista: 'odeia a guerra', 'sedento de glória': 'quer vencer batalhas' };
const ROLES = [['governante', '👑'], ['general', '⚔️'], ['general', '⚔️'], ['embaixador', '🕊️'], ['espiao', '🗡️']];
const ROLE_NAME = { governante: 'Governante', general: 'General', embaixador: 'Embaixador', espiao: 'Chefe dos espiões' };

function makePerson(kid, ai, role, ageBase) {
  const p = PolCat.randomPerson ? PolCat.randomPerson() : { name: 'Estrangeiro' }; const tr = Object.keys(TRAITS); const t = [pick(tr), pick(tr)].filter((x, i, a) => a.indexOf(x) === i); const age = ageBase || ri(28, 58);
  const bio = `${p.name}, ${ROLE_NAME[role].toLowerCase()} de ${ai.name}, ${age} anos. ${t.map(x => `É ${x}: ${TRAITS[x]}.`).join(' ')}`;
  return { name: p.name, age, traits: t, bio, loyalty: ri(50, 95), opinion: ri(40, 58) };
}
function ensure(kid) {
  const day = kDay(kid);
  for (const ai of qa('SELECT id, name, personality FROM ai_kingdoms ORDER BY id')) {
    if (!q1('SELECT 1 x FROM ai_world WHERE kingdom_id = ? AND ai_id = ?', kid, ai.id)) { const goal = pick(GOAL_POOL[ai.personality] || ['hegemonia']); db.prepare('INSERT INTO ai_world (kingdom_id, ai_id, goal_key, goal_target, progress, goal_since) VALUES (?,?,?,?,?,?)').run(kid, ai.id, goal, null, ri(0, 40), day); }
    if (!q1('SELECT 1 x FROM ai_people WHERE kingdom_id = ? AND ai_id = ?', kid, ai.id)) for (const [role] of ROLES) { const p = makePerson(kid, ai, role, role === 'governante' ? ri(35, 58) : null); db.prepare('INSERT INTO ai_people (kingdom_id, ai_id, role, name, age, traits_json, opinion, loyalty, bio) VALUES (?,?,?,?,?,?,?,?,?)').run(kid, ai.id, role, p.name, p.age, JSON.stringify(p.traits), p.opinion, p.loyalty, p.bio); }
  }
}
const rulerOf = (kid, aiId) => q1("SELECT * FROM ai_people WHERE kingdom_id = ? AND ai_id = ? AND role = 'governante' AND status = 'ativo'", kid, aiId);
function playerPower(kid) { const pop = (q1('SELECT total t FROM population WHERE kingdom_id = ?', kid) || { t: 1000 }).t; const ts = (q1('SELECT discoveries_count d FROM tech_state WHERE kingdom_id = ?', kid) || { d: 0 }).d; const army = (q1('SELECT COALESCE(SUM(quantity),0) c FROM army_units WHERE kingdom_id = ?', kid) || { c: 0 }).c; return pop / 100 + ts * 2 + army * 0.6; }
function aiPower(ai) { return 60 + (ai.tech_level || 10) * 3 + ({ militarista: 30, expansionista: 20 }[ai.personality] || 5); }

// Etapa 71 — DOMÍNIO: quanto mais o jogador supera a IA mais forte, mais as IAs o veem como ameaça (×1,0 sem vantagem até ×1,5 com poder 3× maior).
const DOMINANCE_MAX = 1.5;
function dominanceMult(kid) { try { const top = Math.max(1, ...qa('SELECT * FROM ai_kingdoms').map(aiPower)); const ratio = playerPower(kid) / top; return 1 + (DOMINANCE_MAX - 1) * clamp((ratio - 1) / 2, 0, 1); } catch (_e) { __kotDev(_e); return 1; } }
function aggressionFactor(kid, aiId) {
  if ((process.env.KOT_DISABLE || '').split(',').includes('aggr')) return 1;
  try {
    ensure(kid); let f = 1; const w = q1('SELECT * FROM ai_world WHERE kingdom_id = ? AND ai_id = ?', kid, aiId); const day = kDay(kid); if (day < 160) return 1; // 2 anos de relativa paz para o reino se firmar
    for (const p of qa("SELECT * FROM ai_pacts WHERE kingdom_id = ? AND status = 'ativo' AND target_player = 1", kid)) if (jget(p.members_json, []).includes(aiId)) f *= 1.6;
    if (w && w.goal_key === 'vingar' && w.goal_target === -1) f *= 1.5; if (w && w.goal_key === 'hegemonia') f *= 1.1;
    const r = rulerOf(kid, aiId); if (r) { const t = jget(r.traits_json, []); if (t.includes('cruel') || t.includes('sedento de glória') || t.includes('ambicioso')) f *= 1.2; if (t.includes('pacifista') || t.includes('prudente')) f *= 0.75; f *= clamp(1.3 - r.opinion / 200, 0.7, 1.3); }
    f *= require('./pressureExtra').aggressionMult(kid, aiId); // Etapa 118: rebelião incitada (×0,4) ou trama descoberta (×1,5)
    f *= require('./rivals').aggressionMult(kid, aiId); // Etapa 60: o rancor (ou a gratidão) que o reino guarda de você
    return Math.min(f, 2.0); // teto: varios multiplicadores se acumulam e viravam guerra permanente
  } catch (_e) { __kotDev(_e); return 1; }
}

function tick(kid, day, notifications) {
  ensure(kid);
  if (day % 10 === 0) { // opinião do governante estrangeiro acompanha a confiança e a afinidade de regimes
    const G = require('./govWorld');
    for (const r of qa("SELECT p.*, a.id aid FROM ai_people p JOIN ai_kingdoms a ON a.id = p.ai_id WHERE p.kingdom_id = ? AND p.role = 'governante' AND p.status = 'ativo'", kid)) { const rel = q1('SELECT trust FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, r.aid); const pg = q1('SELECT government g FROM kingdoms WHERE id = ?', kid).g; const drift = ((rel ? rel.trust : 50) - 50) * 0.01 + G.compat(pg, G.aiGovernment(r.aid)) * 0.1; db.prepare('UPDATE ai_people SET opinion = MAX(0, MIN(100, opinion + ?)) WHERE id = ?').run(drift, r.id); if (rel) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, MIN(100, trust + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run((r.opinion - 50) * 0.004, kid, r.aid); }
  }
  if (day % YEAR !== 0) return;
  const ais = qa('SELECT id, name, personality, tech_level FROM ai_kingdoms ORDER BY id'); const flags = Chains().getFlags(kid);
  for (const ai of ais) {
    if (day % require('./calendar').YEAR_DAYS === 0) db.prepare('UPDATE ai_people SET age = age + 1 WHERE kingdom_id = ? AND ai_id = ? AND status = ?').run(kid, ai.id, 'ativo'); // idade segue o ano de calendário
    const r = rulerOf(kid, ai.id);
    if (r && r.age >= 58 && rnd() < (r.age - 56) * 0.045) { // morte do governante: sucessão muda o rumo do reino
      db.prepare("UPDATE ai_people SET status = 'falecido' WHERE id = ?").run(r.id); const np = makePerson(kid, ai, 'governante', ri(24, 40)); db.prepare('INSERT INTO ai_people (kingdom_id, ai_id, role, name, age, traits_json, opinion, loyalty, bio) VALUES (?,?,?,?,?,?,?,?,?)').run(kid, ai.id, 'governante', np.name, np.age, JSON.stringify(np.traits), clamp(r.opinion * 0.5 + 25, 15, 70), np.loyalty, np.bio);
      if (rnd() < 0.5) { const goal = pick(GOAL_POOL[ai.personality] || ['hegemonia']); db.prepare('UPDATE ai_world SET goal_key = ?, goal_target = NULL, progress = 0, goal_since = ?, revealed = 0 WHERE kingdom_id = ? AND ai_id = ?').run(goal, day, kid, ai.id); }
      notifications.push({ icon: '🕯️', category: 'info', message: `🕯️ ${r.name}, governante de ${ai.name}, morreu. ${np.name} (${np.age} anos, ${np.traits.join(' e ')}) assume e o rumo do reino pode mudar.` });
    }
    const w = q1('SELECT * FROM ai_world WHERE kingdom_id = ? AND ai_id = ?', kid, ai.id); if (!w) continue;
    let target = w.goal_target; if (['vingar', 'hegemonia'].includes(w.goal_key) && target === null) { const rel = q1('SELECT trust FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, ai.id); target = rel && rel.trust < 35 ? -1 : pick(ais.filter(x => x.id !== ai.id)).id; }
    const prog = w.progress + ri(7, 15) * (ai.personality === 'isolacionista' ? 0.7 : 1);
    if (prog >= 100) { const G = GOALS[w.goal_key]; const tName = target === -1 ? 'o seu reino' : (ais.find(x => x.id === target) || { name: 'um rival' }).name; let msg = `${G.icon} ${ai.name} concluiu o objetivo "${G.name}"`;
      if (w.goal_key === 'vingar') msg += ` contra ${tName}: a retaliação começou.`; else if (w.goal_key === 'comercio') { msg += ': controla as rotas e pressiona preços.'; try { db.prepare("UPDATE market_idx SET idx = MIN(2.4, idx * 1.06) WHERE kingdom_id = ?").run(kid); } catch (_e) { __kotDev(_e); /* noop */ } } else if (w.goal_key === 'fe') { msg += ': missionários chegam às suas fronteiras.'; try { db.prepare('UPDATE religion_state SET tension = MIN(100, tension + 4) WHERE kingdom_id = ?').run(kid); } catch (_e) { __kotDev(_e); /* noop */ } } else if (w.goal_key === 'hegemonia') { msg += `: agora exige respeito de todos.`; db.prepare('UPDATE diplomacy_relations SET fear = MIN(100, fear + 8) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, ai.id); } else msg += '.';
      notifications.push({ icon: G.icon, category: 'warning', message: msg }); db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?,?,?,?,?)').run(kid, Math.floor((day - 1) / YEAR) + 1, G.icon, msg, 'diplomacia');
      const next = pick((GOAL_POOL[ai.personality] || ['hegemonia']).filter(g => g !== w.goal_key)); db.prepare('UPDATE ai_world SET goal_key = ?, goal_target = NULL, progress = 0, goal_since = ?, revealed = 0 WHERE kingdom_id = ? AND ai_id = ?').run(next, day, kid, ai.id);
    } else db.prepare('UPDATE ai_world SET progress = ?, goal_target = ? WHERE kingdom_id = ? AND ai_id = ?').run(prog, target, kid, ai.id);
  }
  // alianças emergentes entre reinos afins
  const G = require('./govWorld'); const active = qa("SELECT * FROM ai_pacts WHERE kingdom_id = ? AND status = 'ativo'", kid);
  for (const p of active) if (day >= p.until_day) { db.prepare("UPDATE ai_pacts SET status = 'encerrado' WHERE id = ?").run(p.id); if (p.target_player) { flags.coalizao_contra = false; notifications.push({ icon: '🕊️', category: 'success', message: '🕊️ A coalizão contra o seu reino se desfez.' }); } }
  const inPact = new Set(qa("SELECT members_json m FROM ai_pacts WHERE kingdom_id = ? AND status = 'ativo' AND kind = 'alianca'", kid).flatMap(p => jget(p.m, [])));
  for (let i = 0; i < 2; i++) { const a = pick(ais), b = pick(ais); if (a.id === b.id || inPact.has(a.id) || inPact.has(b.id)) continue; const c = G.compat(G.aiGovernment(a.id), G.aiGovernment(b.id)); const friendly = ['diplomatico', 'mercantil'].includes(a.personality) || ['diplomatico', 'mercantil'].includes(b.personality); if ((c > 0 && rnd() < 0.5) || (c >= 0 && friendly && rnd() < 0.3)) { db.prepare("INSERT INTO ai_pacts (kingdom_id, kind, members_json, since_day, until_day) VALUES (?, 'alianca', ?, ?, ?)").run(kid, JSON.stringify([a.id, b.id]), day, day + 6 * YEAR); inPact.add(a.id); inPact.add(b.id); notifications.push({ icon: '🤝', category: 'info', message: `🤝 ${a.name} e ${b.name} firmaram uma aliança (${G.govInfo(G.aiGovernment(a.id)).name} + ${G.govInfo(G.aiGovernment(b.id)).name}).` }); } }
  // coalizão contra o mais forte (o jogador): reinos desconfiados se unem
  const pp = playerPower(kid); const pw = ais.map(aiPower).sort((x, y) => x - y); const med = pw[Math.floor(pw.length / 2)] || 100;
  const hostile = ais.filter(a => { const rel = q1('SELECT trust FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?', kid, a.id); return rel && rel.trust < 50; });
  const has = qa("SELECT 1 x FROM ai_pacts WHERE kingdom_id = ? AND status = 'ativo' AND target_player = 1", kid).length;
  if (!has && pp > med * 1.5 && hostile.length >= 3) { const members = hostile.slice(0, Math.min(5, hostile.length)).map(a => a.id); db.prepare("INSERT INTO ai_pacts (kingdom_id, kind, members_json, target_player, since_day, until_day) VALUES (?, 'coalizao', ?, 1, ?, ?)").run(kid, JSON.stringify(members), day, day + 5 * YEAR); flags.coalizao_contra = true; notifications.push({ icon: '🤝', category: 'alert', message: `🤝 COALIZÃO: ${members.length} reinos (${hostile.slice(0, members.length).map(a => a.name).join(', ')}) se uniram porque o seu poder (${Math.round(pp)}) ameaça o equilíbrio. Agressividade deles ×1,6.` }); }
  else if (has && pp < med * 1.1) { db.prepare("UPDATE ai_pacts SET status = 'encerrado' WHERE kingdom_id = ? AND target_player = 1 AND status = 'ativo'").run(kid); flags.coalizao_contra = false; notifications.push({ icon: '🕊️', category: 'success', message: '🕊️ Com o seu poder em queda, a coalizão contra você perdeu o sentido e se dissolveu.' }); }
  Chains().setFlags(kid, flags);
}

function act(kid, personId, action) {
  ensure(kid); const p = q1('SELECT p.*, a.name an FROM ai_people p JOIN ai_kingdoms a ON a.id = p.ai_id WHERE p.id = ? AND p.kingdom_id = ? AND p.status = ?', personId, kid, 'ativo'); if (!p) throw new Error('Pessoa não encontrada.');
  const day = kDay(kid); const gold = q1('SELECT gold g FROM resources WHERE kingdom_id = ?', kid).g; const pay = (n) => { if (gold < n) throw new Error(`Faltam 💰 ${Math.ceil(n - gold)}.`); db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(n, kid); };
  if (p.last_act_day && day - p.last_act_day < 15) throw new Error(`Espere ${15 - (day - p.last_act_day)} dia(s) antes de nova ação sobre ${p.name}.`);
  const touch = () => db.prepare('UPDATE ai_people SET last_act_day = ? WHERE id = ?').run(day, p.id); const traits = jget(p.traits_json, []); const w = q1('SELECT * FROM ai_world WHERE kingdom_id = ? AND ai_id = ?', kid, p.ai_id);
  if (action === 'presentear') { pay(300); const gain = ri(8, 12) + (traits.includes('vaidoso') ? 6 : 0) + (traits.includes('generoso') ? 3 : 0); db.prepare('UPDATE ai_people SET opinion = MIN(100, opinion + ?) WHERE id = ?').run(gain, p.id); touch(); return { ok: true, message: `🎁 ${p.name} apreciou o presente: opinião +${gain}.` }; }
  if (action === 'espionar') { pay(600); const ch = clamp(55 + (p.role === 'espiao' ? -15 : 0) - (traits.includes('astuto') ? 15 : 0), 20, 85); const roll = ri(1, 100); touch(); if (roll <= ch) { db.prepare('UPDATE ai_world SET revealed = 1 WHERE kingdom_id = ? AND ai_id = ?').run(kid, p.ai_id); return { ok: true, message: `🕵️ Seus espiões descobriram o objetivo de ${p.an}: ${GOALS[w.goal_key].name} (sorteio ${roll} ≤ ${ch}%).` }; } db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 5) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, p.ai_id); db.prepare('UPDATE ai_people SET opinion = MAX(0, opinion - 8) WHERE id = ?').run(p.id); return { ok: false, message: `🕵️ A espionagem foi descoberta (sorteio ${roll} > ${ch}%): confiança −5 e opinião −8.` }; }
  if (action === 'subornar') { pay(800); const ch = clamp(Math.round(20 + (100 - p.loyalty) * 0.4 + (50 - p.opinion) * 0.15 + (traits.includes('leal') ? -15 : 0)), 8, 80); const roll = ri(1, 100); touch(); if (roll <= ch) { db.prepare('UPDATE ai_world SET revealed = 1 WHERE kingdom_id = ? AND ai_id = ?').run(kid, p.ai_id); db.prepare('UPDATE ai_people SET loyalty = MAX(0, loyalty - 12) WHERE id = ?').run(p.id); return { ok: true, message: `💰 ${p.name} aceitou a propina e revelou segredos: o objetivo de ${p.an} é "${GOALS[w.goal_key].name}" (sorteio ${roll} ≤ ${ch}%). A lealdade dessa pessoa a ${p.an} caiu.` }; } db.prepare('UPDATE ai_people SET opinion = MAX(0, opinion - 15) WHERE id = ?').run(p.id); db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 3) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, p.ai_id); return { ok: false, message: `💰 ${p.name} recusou o suborno e denunciou o incidente (sorteio ${roll} > ${ch}%): opinião −15, confiança −3.` }; }
  if (action === 'recrutar') {
    if (!['general', 'espiao', 'embaixador'].includes(p.role)) throw new Error('Governantes não mudam de lado.'); if (!(p.loyalty < 45 || p.opinion >= 75)) throw new Error('Só aceita servir você quem é pouco leal ao próprio reino (lealdade < 45) ou admira muito o seu (opinião ≥ 75).');
    pay(2000); const ch = clamp(Math.round(30 + (50 - p.loyalty) * 0.5 + (p.opinion - 50) * 0.4), 10, 85); const roll = ri(1, 100); touch(); if (roll > ch) { db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 6) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, p.ai_id); return { ok: false, message: `🎖️ ${p.name} recusou e a tentativa vazou (sorteio ${roll} > ${ch}%): confiança −6.` }; }
    const attrs = { administracao: ri(30, 60), lideranca: ri(55, 90), comercio: ri(20, 50), construcao: ri(20, 50), agricultura: ri(20, 40), conhecimento: ri(30, 60), diplomacia: p.role === 'embaixador' ? ri(70, 95) : ri(30, 60), estrategia: p.role === 'general' ? ri(70, 95) : ri(40, 70), combate: p.role === 'general' ? ri(65, 95) : ri(30, 60), espionagem: p.role === 'espiao' ? ri(70, 95) : ri(20, 50), religiao: ri(10, 50), medicina: ri(10, 50), engenharia: ri(10, 50) };
    db.prepare("INSERT INTO characters (kingdom_id, name, role, icon, loyalty, reputation, age, sex, personality, attributes_json, bio, status) VALUES (?,?,?,?,?,?,?,?,?,?,?, 'ativo')").run(kid, p.name, `${ROLE_NAME[p.role]} (desertor de ${p.an})`, p.role === 'general' ? '⚔️' : p.role === 'espiao' ? '🗡️' : '🕊️', 60, 40, p.age, 'M', 'ambicioso', JSON.stringify(attrs), p.bio);
    db.prepare("UPDATE ai_people SET status = 'transferido' WHERE id = ?").run(p.id); db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust - 4) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kid, p.ai_id);
    return { ok: true, message: `🎖️ ${p.name}, ${ROLE_NAME[p.role].toLowerCase()} de ${p.an}, desertou e agora serve ao seu reino (sorteio ${roll} ≤ ${ch}%). Veja na aba Personagens. Confiança com ${p.an} −4.` };
  }
  throw new Error('Ação inválida.');
}
function view(kid) {
  ensure(kid); const G = require('./govWorld'); const day = kDay(kid); const pg = q1('SELECT government g FROM kingdoms WHERE id = ?', kid).g;
  const pacts = qa("SELECT * FROM ai_pacts WHERE kingdom_id = ? AND status = 'ativo'", kid).map(p => ({ id: p.id, kind: p.kind, members: jget(p.members_json, []), targetPlayer: !!p.target_player, daysLeft: Math.max(0, p.until_day - day) }));
  const nm = Object.fromEntries(qa('SELECT id, name FROM ai_kingdoms').map(a => [a.id, a.name]));
  const ais = qa('SELECT * FROM ai_kingdoms ORDER BY id').map(a => { const w = q1('SELECT * FROM ai_world WHERE kingdom_id = ? AND ai_id = ?', kid, a.id); const g = GOALS[w.goal_key]; const people = qa("SELECT * FROM ai_people WHERE kingdom_id = ? AND ai_id = ? AND status = 'ativo' ORDER BY id", kid, a.id).map(p => ({ id: p.id, role: p.role, roleName: ROLE_NAME[p.role], name: p.name, age: p.age, traits: jget(p.traits_json, []), opinion: Math.round(p.opinion), loyalty: Math.round(p.loyalty), bio: p.bio, cooldown: p.last_act_day && day - p.last_act_day < 15 ? 15 - (day - p.last_act_day) : 0 }));
    return { aggression: Math.round(aggressionFactor(kid, a.id) * 100) / 100, id: a.id, name: a.name, personality: a.personality, government: G.govInfo(G.aiGovernment(a.id)), power: Math.round(aiPower(a)), goal: w.revealed ? { key: w.goal_key, name: g.name, icon: g.icon, desc: g.desc, progress: Math.round(w.progress), target: w.goal_target === -1 ? 'o seu reino' : w.goal_target ? nm[w.goal_target] : null } : { hidden: true }, pacts: pacts.filter(p => p.members.includes(a.id)).map(p => ({ kind: p.kind, with: p.members.filter(x => x !== a.id).map(x => nm[x]).join(', ') || 'você', targetPlayer: p.targetPlayer })), people, aggression: Math.round(aggressionFactor(kid, a.id) * 100) / 100 }; });
  return { kingdoms: ais, pacts: pacts.map(p => ({ ...p, memberNames: p.members.map(x => nm[x]) })), yourPower: Math.round(playerPower(kid)), yourGovernment: pg, coalition: pacts.some(p => p.targetPlayer) };
}
module.exports = { makePerson, GOALS, ensure, tick, act, view, aggressionFactor, playerPower, dominanceMult, DOMINANCE_MAX };
