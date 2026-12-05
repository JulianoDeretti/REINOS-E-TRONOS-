require('../database/dev');
// game/lifeEngine.js — a VIDA dos personagens (Etapa 29):
// tracos, historia, familia, vinculos entre personagens, eventos de vida
// com sorteio, humor/saude e interacoes do jogador.

const db = require('../database/db');
const L = require('./lifeCatalog');

const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr, r = rnd) => arr[Math.floor(r() * arr.length)];
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const kingdomDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const gender = (txt, sex) => txt.replace(/o\{a\}/g, sex === 'F' ? 'a' : 'o').replace(/o\(a\)/g, sex === 'F' ? 'a' : 'o').replace(/\{pron\}/g, sex === 'F' ? 'ela' : 'ele');
const attrs = (c) => { try { return JSON.parse(c.attributes_json || '{}'); } catch (_e) { __kotDev(_e); return {}; } };

function histAdd(cid, day, icon, title) { db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?,?,?,?)').run(cid, day, icon, title); }
function kingdomHist(kid, day, icon, title) { db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)').run(kid, E().getYear(day), icon, title, 'personagens'); }
const addRel = (cid, o) => db.prepare('INSERT INTO character_relatives (character_id, relation, name, sex, age, status, occupation, note, born_day, died_day) VALUES (?,?,?,?,?,?,?,?,?,?)')
  .run(cid, o.relation, o.name, o.sex, o.age, o.status || 'vivo', o.occupation || null, o.note || null, o.born_day || null, o.died_day || null);

// ------------------------------------------------------------------
// Geracao da vida (deterministica por personagem)
// ------------------------------------------------------------------
function generateLife(c) {
  const r = mulberry32(c.id * 7919 + c.kingdom_id * 104729);
  const sex = c.sex === 'M' ? 'M' : 'F';
  const surname = (c.name.split(' ').slice(-1)[0]) || 'Anônimo';
  // tracos
  const pref = L.PERSONALITY_TRAITS[c.personality] || Object.keys(L.TRAITS).slice(0, 3);
  const traits = [pick(pref, r)];
  const all = Object.keys(L.TRAITS);
  while (traits.length < 3) { const t = rnd() < 0.5 ? pick(pref, r) : pick(all, r); if (!traits.includes(t)) traits.push(t); }
  // familia
  const rel = [];
  const occPool = L.PARENT_OCC[c.role] || L.GENERIC_OCC;
  const first = c.name.split(' ')[0];
  let fn = pick(L.MALE, r); if (fn === first) fn = L.MALE[(L.MALE.indexOf(fn) + 1) % L.MALE.length];
  let mn = pick(L.FEMALE, r); if (mn === first) mn = L.FEMALE[(L.FEMALE.indexOf(mn) + 1) % L.FEMALE.length];
  const fatherName = fn + ' ' + surname, motherName = mn + ' ' + surname;
  const fAge = c.age + 20 + Math.floor(r() * 14), mAge = c.age + 18 + Math.floor(r() * 12);
  const fAlive = fAge < 78 ? r() < 0.75 : r() < 0.15, mAlive = mAge < 80 ? r() < 0.8 : r() < 0.2;
  rel.push({ relation: 'pai', name: fatherName, sex: 'M', age: fAge, status: fAlive ? 'vivo' : 'falecido', occupation: pick(occPool, r), note: fAlive ? 'ainda trabalha, ao seu modo' : 'faleceu antes de ver o filho prosperar' });
  rel.push({ relation: 'mãe', name: motherName, sex: 'F', age: mAge, status: mAlive ? 'vivo' : 'falecido', occupation: pick(L.GENERIC_OCC, r), note: mAlive ? 'orgulha-se do que o filho se tornou' : 'sua lembrança é guardada com carinho' });
  const sibs = Math.floor(r() * 4);
  for (let i = 0; i < sibs; i++) { const s = r() < 0.5 ? 'M' : 'F'; rel.push({ relation: s === 'M' ? 'irmão' : 'irmã', name: pick(s === 'M' ? L.MALE : L.FEMALE, r) + ' ' + surname, sex: s, age: Math.max(8, c.age + Math.floor(r() * 14) - 7), status: r() < 0.9 ? 'vivo' : 'falecido', occupation: pick(L.GENERIC_OCC, r), note: pick(['mora na terra natal', 'tem família própria', 'trabalha numa cidade vizinha', 'vive de bicos e de histórias'], r) }); }
  let marital = 'solteiro';
  if (c.age >= 20) {
    const roll = r();
    if (roll < 0.55) marital = 'casado'; else if (roll < 0.65 && c.age > 40) marital = 'viúvo';
  }
  let kids = 0;
  if (marital !== 'solteiro') {
    const sName = pick(sex === 'M' ? L.FEMALE : L.MALE, r) + ' ' + (sex === 'M' ? surname : pick(['Vale', 'Cruz', 'Moreau', 'Braga', 'Duarte'], r));
    rel.push({ relation: sex === 'M' ? 'esposa' : 'marido', name: sName, sex: sex === 'M' ? 'F' : 'M', age: Math.max(18, c.age + Math.floor(r() * 9) - 4), status: marital === 'viúvo' ? 'falecido' : 'vivo', occupation: pick(L.SPOUSE_OCC, r), note: marital === 'viúvo' ? 'partiu cedo demais' : 'seu maior apoio' });
    kids = Math.floor(r() * (c.age > 32 ? 4 : 3));
    for (let i = 0; i < kids; i++) { const s = r() < 0.5 ? 'M' : 'F'; const age = Math.max(0, Math.min(c.age - 18, Math.floor(r() * 20))); rel.push({ relation: s === 'M' ? 'filho' : 'filha', name: pick(s === 'M' ? L.MALE : L.FEMALE, r) + ' ' + surname, sex: s, age, status: 'vivo', occupation: age < 12 ? 'criança' : pick(L.GENERIC_OCC, r), note: age < 14 ? pick(L.CHILD_NOTES, r) : 'ajuda a manter a casa' }); }
  }
  // narrativa
  const birthplace = c.birthplace || 'uma pequena vila do reino';
  const childhood = gender(pick(L.CHILDHOOD, r), sex);
  const youth = gender(L.ROLE_YOUTH[c.role] || 'Aprendeu o ofício aos poucos, errando muito e acertando mais ainda.', sex);
  const arrival = gender(pick(L.ARRIVAL, r), sex);
  const motto = pick(L.MOTTOS, r), hobby = pick(L.HOBBIES, r), fear = gender(pick(L.FEARS, r), sex), ambition = gender(pick(L.AMBITIONS, r), sex);
  const secretKey = pick(Object.keys(L.SECRET_KINDS), r); const secret = gender(L.SECRET_KINDS[secretKey].text, sex);
  const pr = rel.find(x => x.relation === 'pai'), mr = rel.find(x => x.relation === 'mãe'), sp = rel.find(x => x.relation === 'esposa' || x.relation === 'marido');
  const familyLine = sp ? (marital === 'viúvo' ? ` Viúv${sex === 'F' ? 'a' : 'o'} de ${sp.name}, ` : ` Casad${sex === 'F' ? 'a' : 'o'} com ${sp.name}, `) + (kids ? `criou ${kids} filho(s) e carrega a família no centro das suas decisões.` : 'ainda sonha com herdeiros.') : ' Ainda não constituiu família e dedica o tempo ao trabalho.';
  const p1 = `${c.name} nasceu em ${birthplace}, ${sex === 'F' ? 'filha' : 'filho'} de ${pr.name} (${pr.occupation.toLowerCase()}) e ${mr.name}. ${childhood}`;
  const p2 = youth;
  const p3 = `${arrival}${familyLine}`;
  const t0 = L.TRAITS[traits[0]], t1 = L.TRAITS[traits[1]];
  const p4 = `Hoje, ${c.role.toLowerCase()} do reino, é conhecid${sex === 'F' ? 'a' : 'o'} por ser ${t0.name.toLowerCase()} e ${t1.name.toLowerCase()}. ${c.name.split(' ')[0]} ${ambition}, ${fear}. Seu lema: «${motto}»`;
  return { traits, rel, marital, backstory: [p1, p2, p3, p4].join('\n\n'), hobby, fear, ambition, motto, secret, secretKey, birthOffset: Math.floor(r() * 365) };
}
function ensureLife(cid) {
  if (db.prepare('SELECT 1 FROM character_life WHERE character_id = ?').get(cid)) return;
  const c = db.prepare('SELECT * FROM characters WHERE id = ?').get(cid); if (!c) return;
  const g = generateLife(c);
  db.transaction(() => {
    db.prepare('INSERT INTO character_life (character_id, traits_json, backstory, hobby, fear, ambition, motto, secret, secret_key, marital, health, mood, birth_offset) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(cid, JSON.stringify(g.traits), g.backstory, g.hobby, g.fear, g.ambition, g.motto, g.secret, g.secretKey, g.marital, ri(65, 95) + (g.traits.includes('saudavel') ? 5 : 0) - (g.traits.includes('fragil') ? 10 : 0), ri(50, 75), g.birthOffset);
    for (const x of g.rel) addRel(cid, x);
  })();
}
function ensureAll(kid) { for (const c of db.prepare("SELECT id FROM characters WHERE kingdom_id = ?").all(kid)) ensureLife(c.id); }

// ------------------------------------------------------------------
// Consulta
// ------------------------------------------------------------------
function traitEff(traits, key) { return traits.reduce((s, t) => s + ((L.TRAITS[t] || { eff: {} }).eff[key] || 0), 0); }
function special(c) {
  const out = [];
  const pr = db.prepare("SELECT * FROM priests WHERE character_id = ?").get(c.id); if (pr) out.push({ icon: '⛪', label: 'Sacerdote', text: `fé ${pr.faith}, carisma ${pr.charisma}, experiência ${pr.experience}` });
  const mg = db.prepare("SELECT * FROM mages WHERE character_id = ?").get(c.id); if (mg) out.push({ icon: '🔮', label: 'Mago', text: `escola ${mg.school}, poder ${mg.power}, controle ${mg.control}` });
  const mc = db.prepare("SELECT * FROM merchants WHERE character_id = ?").get(c.id); if (mc) out.push({ icon: '💰', label: 'Mercador', text: `${mc.specialty}, habilidade ${mc.skill}, ${mc.trips_done} viagens` });
  const gn = db.prepare("SELECT * FROM generals WHERE character_id = ?").get(c.id); if (gn) out.push({ icon: '⚔️', label: 'General', text: `liderança ${gn.leadership}, estratégia ${gn.strategy}, ${gn.victories}V/${gn.defeats}D` });
  const gov = db.prepare("SELECT s.name FROM city_state cs JOIN settlements s ON s.id = cs.settlement_id WHERE cs.governor_id = ?").get(c.id); if (gov) out.push({ icon: '🏘️', label: 'Governador', text: `governa ${gov.name}` });
  return out;
}
function getProfile(kid, cid) {
  const c = db.prepare('SELECT * FROM characters WHERE id = ? AND kingdom_id = ?').get(cid, kid);
  if (!c) throw new Error('Personagem não encontrado.');
  ensureLife(c.id); require('./lifeExtra').ensureSecret(c.id);
  const l = db.prepare('SELECT * FROM character_life WHERE character_id = ?').get(c.id);
  const traits = JSON.parse(l.traits_json);
  const rels = db.prepare('SELECT * FROM character_relatives WHERE character_id = ? ORDER BY id').all(c.id);
  const bonds = db.prepare('SELECT * FROM character_bonds WHERE a_id = ? OR b_id = ? ORDER BY strength DESC').all(c.id, c.id).map(b => {
    const oid = b.a_id === c.id ? b.b_id : b.a_id; const o = db.prepare('SELECT id, name, role, icon, status FROM characters WHERE id = ?').get(oid);
    return o ? { id: o.id, name: o.name, role: o.role, icon: o.icon, status: o.status, kind: b.kind, strength: b.strength, since: b.since_day } : null;
  }).filter(Boolean);
  const hist = db.prepare('SELECT * FROM character_history WHERE character_id = ? ORDER BY id DESC LIMIT 60').all(c.id);
  const res = l.residence_id ? db.prepare('SELECT name FROM settlements WHERE id = ?').get(l.residence_id) : null;
  const cityRows = db.prepare('SELECT id, name, is_capital FROM settlements WHERE kingdom_id = ? ORDER BY is_capital DESC, id').all(kid);
  const a = attrs(c);
  const labels = require('./charactersCatalog').ATTRIBUTE_LABELS;
  const day = kingdomDay(kid);
  return {
    id: c.id, name: c.name, role: c.role, icon: c.icon, age: c.age, sex: c.sex, personality: c.personality, status: c.status, birthplace: c.birthplace,
    loyalty: Math.round(c.loyalty), reputation: Math.round(c.reputation), wealth: Math.round(c.wealth), influence: Math.round(c.influence), health: Math.round(l.health), mood: Math.round(l.mood), marital: l.marital,
    traits: traits.map(t => ({ key: t, ...L.TRAITS[t] })), backstory: l.backstory, hobby: l.hobby, fear: l.fear, ambition: l.ambition, motto: l.motto,
    secret: l.secret_known ? l.secret : null, secretKnown: !!l.secret_known, secretInfo: require('./lifeExtra').secretView(c, l),
    death: l.died_day ? { day: l.died_day, cause: l.death_cause, heir: l.heir_id ? (db.prepare('SELECT id, name FROM characters WHERE id = ?').get(l.heir_id) || null) : null } : null,
    conspiracy: require('./lifeExtra').membership(c.id),
    predecessor: l.predecessor_id ? (db.prepare('SELECT id, name FROM characters WHERE id = ?').get(l.predecessor_id) || null) : null,
    attributes: Object.entries(a).map(([key, value]) => ({ key, label: labels[key] || key, value })).sort((x, y) => y.value - x.value),
    relatives: rels.map(r => ({ id: r.id, relation: r.relation, name: r.name, sex: r.sex, age: r.age, status: r.status, occupation: r.occupation, note: r.note, diedDay: r.died_day })),
    bonds, history: hist.map(h => ({ id: h.id, day: h.day, icon: h.icon, title: h.title })), special: special(c),
    residence: res ? { id: l.residence_id, name: res.name } : null, residences: cityRows.map(r => ({ id: r.id, name: r.name, isCapital: !!r.is_capital })),
    canTalk: l.talked_day + 5 <= day, talkWait: Math.max(0, l.talked_day + 5 - day),
  };
}
function listExtras(kid) {
  // nobres da dinastia que nao estao na tabela de personagens
  const names = new Set(db.prepare('SELECT name FROM characters WHERE kingdom_id = ?').all(kid).map(x => x.name));
  return db.prepare("SELECT id, name, role, age, sex, title, status FROM dynasty_members WHERE kingdom_id = ? AND status = 'vivo'").all(kid).filter(m => !names.has(m.name)).map(m => ({ id: m.id, name: m.name, role: m.role, age: m.age, sex: m.sex, icon: m.sex === 'F' ? '👸' : '🤴', kind: 'dinastia' }));
}
function listEnriched(kid) {
  ensureAll(kid);
  const rows = db.prepare(`SELECT c.*, l.traits_json, l.marital, l.mood, l.health, l.residence_id FROM characters c LEFT JOIN character_life l ON l.character_id = c.id WHERE c.kingdom_id = ? ORDER BY (c.status = 'ativo') DESC, c.id`).all(kid);
  const kids = db.prepare('SELECT character_id, COUNT(*) c FROM character_relatives WHERE relation IN (\'filho\',\'filha\') AND status = \'vivo\' GROUP BY character_id').all();
  const kmap = new Map(kids.map(k => [k.character_id, k.c]));
  return rows.map(c => {
    const traits = JSON.parse(c.traits_json || '[]');
    return { id: c.id, name: c.name, role: c.role, icon: c.icon, age: c.age, sex: c.sex, personality: c.personality, loyalty: Math.round(c.loyalty), reputation: Math.round(c.reputation), status: c.status, mood: Math.round(c.mood), health: Math.round(c.health), marital: c.marital,
      children: kmap.get(c.id) || 0, traits: traits.map(t => ({ icon: L.TRAITS[t].icon, name: L.TRAITS[t].name })), };
  });
}

// ------------------------------------------------------------------
// Acoes do jogador
// ------------------------------------------------------------------
function act(kid, cid, kind, amount) {
  const c = db.prepare("SELECT * FROM characters WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(cid, kid);
  if (!c) throw new Error('Personagem indisponível.');
  ensureLife(c.id); const l = db.prepare('SELECT * FROM character_life WHERE character_id = ?').get(c.id);
  const traits = JSON.parse(l.traits_json); const day = kingdomDay(kid);
  const setC = (loy, rep) => db.prepare('UPDATE characters SET loyalty = MAX(0, MIN(100, loyalty + ?)), reputation = MAX(0, MIN(100, reputation + ?)) WHERE id = ?').run(loy, rep, c.id);
  const setL = (mood) => db.prepare('UPDATE character_life SET mood = MAX(0, MIN(100, mood + ?)) WHERE character_id = ?').run(mood, c.id);
  if (kind === 'conversar') {
    if (l.talked_day + 5 > day) throw new Error(`${c.name.split(' ')[0]} acabou de conversar com você. Volte em ${l.talked_day + 5 - day} dia(s).`);
    const chance = clamp(55 + traitEff(traits, 'bond') * 5 + (c.loyalty - 50) * 0.3, 20, 90), roll = ri(1, 100);
    db.prepare('UPDATE character_life SET talked_day = ? WHERE character_id = ?').run(day, c.id);
    if (roll <= chance) { const g = ri(2, 5); setC(g, 0); setL(ri(3, 8)); histAdd(c.id, day, '💬', 'Teve uma conversa franca com o governante.'); return { message: `💬 A conversa com ${c.name} foi proveitosa (sorteio ${roll} ≤ ${Math.round(chance)}%): lealdade +${g}.` }; }
    setC(-1, 0); setL(-3); histAdd(c.id, day, '💬', 'Saiu insatisfeito de uma conversa com o governante.'); return { message: `😕 A conversa com ${c.name} azedou (sorteio ${roll} > ${Math.round(chance)}%): lealdade −1.` };
  }
  if (kind === 'presentear') {
    const amt = clamp(Math.round(Number(amount) || 50), 10, 2000);
    const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold;
    if (gold < amt) throw new Error(`Presente de 💰 ${amt}: faltam ${Math.ceil(amt - gold)}.`);
    E().applyEffectToKingdom(kid, { gold: -amt });
    const mult = 1 + traitEff(traits, 'gift') * 0.3; const g = Math.max(1, Math.round(Math.min(12, amt / 40) * mult));
    const roll = ri(1, 100);
    if (traits.includes('honesto') && amt > 300 && roll <= 35) { setC(-2, 0); histAdd(c.id, day, '🎁', 'Recusou, ofendido, um presente que parecia suborno.'); return { message: `🎁 ${c.name} viu o presente como suborno (sorteio ${roll}): lealdade −2.` }; }
    setC(g, 0); setL(Math.round(g / 2)); db.prepare('UPDATE characters SET wealth = wealth + ? WHERE id = ?').run(Math.round(amt * 0.8), c.id); histAdd(c.id, day, '🎁', `Recebeu um presente de ${amt} moedas do governante.`);
    return { message: `🎁 ${c.name} gostou do presente de 💰 ${amt}: lealdade +${g}.` };
  }
  if (kind === 'consultar') {
    if (l.talked_day + 5 > day) throw new Error('Aguarde alguns dias para pedir outro conselho.');
    const a = attrs(c); const top = Object.entries(a).sort((x, y) => y[1] - x[1])[0]; const skill = top ? top[1] : 50;
    const chance = clamp(35 + skill * 0.5, 30, 88), roll = ri(1, 100);
    db.prepare('UPDATE character_life SET talked_day = ? WHERE character_id = ?').run(day, c.id);
    if (roll <= chance) { const gold = ri(30, 120); E().applyEffectToKingdom(kid, { gold }); histAdd(c.id, day, '🧠', 'Deu um conselho valioso ao governante.'); setC(0, 1); return { message: `🧠 O conselho de ${c.name} rendeu 💰 ${gold} (sorteio ${roll} ≤ ${Math.round(chance)}%).` }; }
    histAdd(c.id, day, '🧠', 'Deu um conselho que não ajudou em nada.'); return { message: `🤷 O conselho de ${c.name} não serviu (sorteio ${roll} > ${Math.round(chance)}%).` };
  }
  if (kind === 'investigar') {
    if (l.secret_known) throw new Error('Você já conhece o segredo desta pessoa.');
    const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (gold < 100) throw new Error('Investigar custa 💰 100 (para informantes).');
    E().applyEffectToKingdom(kid, { gold: -100 });
    const chance = clamp(45 + traitEff(traits, 'secrets') * -8 + 5, 15, 80), roll = ri(1, 100);
    if (roll <= chance) { db.prepare('UPDATE character_life SET secret_known = 1 WHERE character_id = ?').run(c.id); histAdd(c.id, day, '🕵️', 'Teve um segredo descoberto pelos informantes do governante.'); const extra = require('./lifeExtra').onSecretKnown(kid, c.id); return { message: `🕵️ Seus informantes descobriram um segredo de ${c.name} (sorteio ${roll} ≤ ${Math.round(chance)}%). Veja na aba Perfil.${extra}` }; }
    const caught = rnd() < 0.4; if (caught) { setC(-4, 0); histAdd(c.id, day, '🕵️', 'Descobriu que o governante o investigava.'); }
    return { message: `❌ A investigação não achou nada (sorteio ${roll} > ${Math.round(chance)}%)${caught ? ' e ' + c.name + ' ficou sabendo: lealdade −4.' : '.'}` };
  }
  if (kind === 'segredo') return require('./lifeExtra').secretAct(kid, c, amount);
  if (kind === 'residencia') {
    const sid = amount ? Number(amount) : null;
    if (sid) { const s = db.prepare('SELECT * FROM settlements WHERE id = ? AND kingdom_id = ?').get(sid, kid); if (!s) throw new Error('Cidade inválida.'); }
    db.prepare('UPDATE character_life SET residence_id = ? WHERE character_id = ?').run(sid, c.id);
    const nm = sid ? db.prepare('SELECT name FROM settlements WHERE id = ?').get(sid).name : 'a capital';
    histAdd(c.id, day, '🏠', `Mudou-se para ${nm}.`); return { message: `🏠 ${c.name} agora mora em ${nm}.` };
  }
  throw new Error('Ação inválida.');
}

// ------------------------------------------------------------------
// Simulacao: aniversarios, humor, eventos de vida (a cada 10 dias)
// ------------------------------------------------------------------
function advanceDay(kid, day) {
  const notifications = [];
  if (day % 10 !== 0) return notifications;
  ensureAll(kid);
  try { require('./lifeExtra').tick(kid, day, notifications); } catch (e) { console.error('lifeExtra.tick', e.message); }
  const kingdom = db.prepare('SELECT happiness FROM kingdoms WHERE id = ?').get(kid);
  const chars = db.prepare("SELECT * FROM characters WHERE kingdom_id = ? AND status = 'ativo'").all(kid);
  let notified = 0;
  for (const c of chars) {
    const l = db.prepare('SELECT * FROM character_life WHERE character_id = ?').get(c.id);
    const traits = JSON.parse(l.traits_json);
    // aniversario
    const doy = day % require('./calendar').YEAR_DAYS; // aniversário a cada ANO DE CALENDÁRIO (400 dias)
    if (doy >= l.birth_offset && doy < l.birth_offset + 10 && l.last_event_day !== -day) {
      db.prepare('UPDATE characters SET age = age + 1 WHERE id = ?').run(c.id); c.age++;
      db.prepare('UPDATE character_relatives SET age = age + 1 WHERE character_id = ? AND status = \'vivo\'').run(c.id);
      histAdd(c.id, day, '🎂', `Completou ${c.age} anos.`);
    }
    // humor e saude
    const moodTarget = clamp(50 + (kingdom.happiness - 50) * 0.35 + traitEff(traits, 'mood') + (c.loyalty - 50) * 0.1, 15, 90);
    const health = clamp(l.health + (l.health < 80 ? 2 : 0) + (rnd() < 0.05 * Math.max(0.2, 1 - traitEff(traits, 'health') * 0.2) ? -6 : 0) - (c.age > 65 ? 0.4 : 0), 5, 100);
    db.prepare('UPDATE character_life SET mood = ?, health = ? WHERE character_id = ?').run(Math.round(l.mood + (moodTarget - l.mood) * 0.2), health, c.id);
    // lealdade: deriva dos tracos e do humor
    const drift = traitEff(traits, 'loyalty') * 0.3 + (l.mood - 50) * 0.01;
    if (Math.abs(drift) > 0.05) db.prepare('UPDATE characters SET loyalty = MAX(0, MIN(100, loyalty + ?)) WHERE id = ?').run(Math.round(drift * 10) / 10, c.id);
    // evento de vida (sorteio)
    if (rnd() >= 0.045) continue;
    const kidsN = db.prepare("SELECT COUNT(*) c FROM character_relatives WHERE character_id = ? AND relation IN ('filho','filha') AND status = 'vivo'").get(c.id).c;
    const parentsN = db.prepare("SELECT COUNT(*) c FROM character_relatives WHERE character_id = ? AND relation IN ('pai','mãe') AND status = 'vivo'").get(c.id).c;
    const pool = L.LIFE_EVENTS.filter(ev => ev.ok(c, l, kidsN, parentsN));
    const weights = pool.map(ev => { let w = ev.weight; const b = ev.bias; if (b === 'lucky_neg') w *= Math.max(0.2, 1 - traitEff(traits, 'lucky') * 0.3); else if (b !== 'none') w *= Math.max(0.2, 1 + traitEff(traits, b) * 0.35); return w; });
    let x = rnd() * weights.reduce((a, b) => a + b, 0), ev = pool[0]; for (let i = 0; i < pool.length; i++) { x -= weights[i]; if (x <= 0) { ev = pool[i]; break; } }
    const text = resolveEvent(kid, c, l, traits, ev, day);
    if (text) { histAdd(c.id, day, ev.icon, text); if (c.influence >= 40 && notified < 2 && ['casamento', 'filho', 'promocao', 'escandalo', 'luto'].includes(ev.key)) { notifications.push({ icon: ev.icon, category: 'info', message: `${c.name}: ${text}` }); notified++; } }
    db.prepare('UPDATE character_life SET last_event_day = ? WHERE character_id = ?').run(day, c.id);
  }
  return notifications;
}
function resolveEvent(kid, c, l, traits, ev, day) {
  const cid = c.id; const first = c.name.split(' ')[0];
  const adj = (loy, rep, wealth, mood, health) => {
    db.prepare('UPDATE characters SET loyalty = MAX(0, MIN(100, loyalty + ?)), reputation = MAX(0, MIN(100, reputation + ?)), wealth = MAX(0, wealth + ?) WHERE id = ?').run(loy || 0, rep || 0, wealth || 0, cid);
    db.prepare('UPDATE character_life SET mood = MAX(0, MIN(100, mood + ?)), health = MAX(5, MIN(100, health + ?)) WHERE character_id = ?').run(mood || 0, health || 0, cid);
  };
  const sex = c.sex;
  switch (ev.key) {
    case 'casamento': {
      const sp = { relation: sex === 'M' ? 'esposa' : 'marido', name: (rnd() < 0.5 ? pick(sex === 'M' ? L.FEMALE : L.MALE) : pick(sex === 'M' ? L.FEMALE : L.MALE)) + ' ' + pick(['Vale', 'Cruz', 'Moreau', 'Braga', 'Duarte', 'Lorne']), sex: sex === 'M' ? 'F' : 'M', age: Math.max(18, c.age + ri(-4, 5)), occupation: pick(L.SPOUSE_OCC), note: 'casaram-se numa cerimônia simples' };
      addRel(cid, sp); db.prepare("UPDATE character_life SET marital = 'casado' WHERE character_id = ?").run(cid); adj(2, 1, 0, 12, 0); return `Casou-se com ${sp.name}.`;
    }
    case 'filho': {
      const s = rnd() < 0.5 ? 'M' : 'F'; const nm = pick(s === 'M' ? L.MALE : L.FEMALE) + ' ' + c.name.split(' ').slice(-1)[0];
      addRel(cid, { relation: s === 'M' ? 'filho' : 'filha', name: nm, sex: s, age: 0, occupation: 'bebê', note: 'nasceu saudável', born_day: day }); adj(1, 0, -20, 10, 0); return `Teve ${s === 'M' ? 'um filho' : 'uma filha'}: ${nm}.`;
    }
    case 'promocao': { const g = ri(2, 6); db.prepare('UPDATE characters SET influence = MIN(100, influence + ?) WHERE id = ?').run(Math.ceil(g / 2), cid); adj(0, g, 15 + g * 5, 6, 0); return `Foi reconhecid${sex === 'F' ? 'a' : 'o'} pelo trabalho e ganhou prestígio (reputação +${g}).`; }
    case 'conquista': { const lucky = traitEff(traits, 'lucky'); if (rnd() < 0.7 + lucky * 0.05) { adj(0, ri(1, 4), 10, 5, 0); return pick(['Concluiu um trabalho de grande orgulho para o reino.', 'Venceu uma disputa local e ganhou fama na região.', 'Foi homenageado numa festa popular.']); } adj(0, -1, -10, -4, 0); return 'Tentou uma façanha, mas o resultado ficou aquém do esperado.'; }
    case 'heranca': { const g = ri(60, 300); adj(0, 0, g, 6, 0); return `Recebeu uma herança de ${g} moedas de um parente distante.`; }
    case 'doenca': { const d = ri(8, 28) * (1 + (traits.includes('fragil') ? 0.4 : 0)); adj(0, 0, -10, -8, -Math.round(d)); return pick(['Caiu de cama com febre alta.', 'Sofreu um acidente e precisa de repouso.', 'Contraiu uma doença estranha que o abateu por semanas.']); }
    case 'escandalo': { const d = ri(3, 9); adj(-1, -d, 0, -6, 0); return pick(['Envolveu-se numa briga de taverna que virou assunto na capital.', 'Foi flagrado em intriga com pessoa comprometida.', 'Teve o nome ligado a uma dívida mal explicada.']); }
    case 'amizade': case 'rivalidade': {
      const others = db.prepare("SELECT * FROM characters WHERE kingdom_id = ? AND status = 'ativo' AND id != ?").all(kid, cid); if (!others.length) return null;
      const o = pick(others); const a = Math.min(cid, o.id), b = Math.max(cid, o.id); const kind = ev.key === 'amizade' ? 'amizade' : 'rivalidade';
      const ex = db.prepare('SELECT * FROM character_bonds WHERE a_id = ? AND b_id = ?').get(a, b);
      if (ex && ex.kind !== kind) { db.prepare('DELETE FROM character_bonds WHERE id = ?').run(ex.id); }
      if (ex && ex.kind === kind) db.prepare('UPDATE character_bonds SET strength = MIN(100, strength + 10) WHERE id = ?').run(ex.id);
      else db.prepare('INSERT OR REPLACE INTO character_bonds (kingdom_id, a_id, b_id, kind, strength, since_day) VALUES (?,?,?,?,?,?)').run(kid, a, b, kind, ri(35, 65), day);
      const msg = kind === 'amizade' ? `Estreitou laços de amizade com ${o.name}.` : `Entrou em atrito com ${o.name}; os dois já não se falam.`;
      histAdd(o.id, day, kind === 'amizade' ? '🤝' : '⚔️', kind === 'amizade' ? `Estreitou laços de amizade com ${c.name}.` : `Entrou em atrito com ${c.name}.`);
      adj(0, 0, 0, kind === 'amizade' ? 6 : -6, 0); return msg;
    }
    case 'luto': {
      const par = db.prepare("SELECT * FROM character_relatives WHERE character_id = ? AND relation IN ('pai','mãe') AND status = 'vivo' ORDER BY age DESC").get(cid); if (!par) return null;
      if (par.age < 60 && rnd() < 0.7) return null;
      db.prepare("UPDATE character_relatives SET status = 'falecido', died_day = ? WHERE id = ?").run(day, par.id); adj(0, 0, 0, -18, 0);
      return `Perdeu ${par.relation === 'pai' ? 'o pai' : 'a mãe'}, ${par.name}, aos ${par.age} anos.`;
    }
    case 'viagem': { adj(0, 1, -15, 7, 0); return pick(['Fez uma peregrinação a um templo distante.', 'Viajou para visitar parentes e voltou renovado.', 'Passou uma temporada em outra região, cheia de histórias.']); }
    case 'crise_financeira': { adj(-1, 0, -ri(30, 90), -7, 0); return pick(['Sofreu um golpe financeiro e perdeu economias.', 'Teve uma colheita ruim na propriedade da família.', 'Precisou pagar uma dívida inesperada.']); }
    case 'festa_familia': { adj(1, 0, -10, 9, 0); return pick(['Reuniu a família numa festa animada.', 'Celebrou o aniversário de um parente querido.']); }
    default: return null;
  }
}

module.exports = { ensureLife, ensureAll, getProfile, listEnriched, listExtras, act, advanceDay };
