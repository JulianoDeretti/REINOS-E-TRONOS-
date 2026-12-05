require('../database/dev');
// game/cultureEngine.js
// Motor de religiao, cultura e entretenimento: fundacao de religiao,
// tolerancia, sacerdotes, artistas e obras, festivais com risco real,
// consagracao de reliquias (reaproveitando os artefatos da Fase 11) e
// monumentos comemorativos. Segue o mesmo padrao de sorteio das demais
// fases.

const db = require('../database/db');
const C = require('./cultureCatalog');
const Characters = require('./charactersCatalog');

const E = () => require('./gameEngine');
const Exploration = () => require('./explorationEngine');
const Trade = () => require('./tradeEngine');
const Diplomacy = () => require('./diplomacyEngine');
const War = () => require('./militaryEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

function hist(kingdomId, day, icon, title) {
  db.prepare('INSERT INTO history_events (kingdom_id, year, icon, title, category) VALUES (?, ?, ?, ?, ?)')
    .run(kingdomId, E().getYear(day), icon, title, 'cultura');
}
const notif = (list, icon, category, message) => list.push({ icon, category, message });
const kingdomDay = (kingdomId) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kingdomId).current_day;

function ensureState(kingdomId) {
  if (!db.prepare('SELECT 1 FROM culture_state WHERE kingdom_id = ?').get(kingdomId)) {
    db.prepare('INSERT INTO culture_state (kingdom_id) VALUES (?)').run(kingdomId);
  }
  ensureLanguage(kingdomId);
}
function religionOf(kingdomId) {
  const st = db.prepare('SELECT religion_key FROM culture_state WHERE kingdom_id = ?').get(kingdomId);
  return st && st.religion_key ? C.RELIGIONS.find(r => r.key === st.religion_key) : null;
}

// ------------------------------------------------------------------
// Fundar religiao
// ------------------------------------------------------------------
function foundReligion(kingdomId, religionKey, deityName) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM culture_state WHERE kingdom_id = ?').get(kingdomId);
  if (st.religion_key) throw new Error('Seu reino já fundou uma religião.');
  const def = C.RELIGIONS.find(r => r.key === religionKey);
  if (!def) throw new Error('Religião desconhecida.');
  const day = kingdomDay(kingdomId);
  db.prepare('UPDATE culture_state SET religion_key = ?, deity_name = ?, founded_day = ?, faith_pct = 15 WHERE kingdom_id = ?')
    .run(religionKey, (deityName || '').trim() || def.deity, day, kingdomId);
  hist(kingdomId, day, def.icon, `${def.name} foi fundada, venerando ${(deityName || '').trim() || def.deity}.`);
  return { message: `${def.name} fundada! O culto a ${(deityName || '').trim() || def.deity} começa a se espalhar pelo reino.` };
}
function setTolerance(kingdomId, level) {
  ensureState(kingdomId);
  if (!C.TOLERANCE_LEVELS[level]) throw new Error('Nível de tolerância inválido.');
  db.prepare('UPDATE culture_state SET tolerance = ? WHERE kingdom_id = ?').run(level, kingdomId);
  return { message: `Política religiosa alterada para "${C.TOLERANCE_LEVELS[level].name}".` };
}

// ------------------------------------------------------------------
// Sacerdotes
// ------------------------------------------------------------------
function priestRank(experience) {
  let r = C.PRIEST_RANKS[0];
  for (const p of C.PRIEST_RANKS) if (experience >= p.min) r = p;
  return r;
}
function createPriest(kingdomId, day, origin) {
  const c = Characters.generateCitizen();
  const character = db.prepare(`INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, c.name, 'Sacerdote', '🙏', ri(25, 65), c.sex, c.personality, JSON.stringify(c.attributes),
    `${c.name} serve a fé do reino.`, ri(20, 150), ri(5, 25), 'ativo', c.birthplace, ri(45, 85), ri(30, 65));
  const cid = character.lastInsertRowid;
  const p = db.prepare('INSERT INTO priests (kingdom_id, character_id, name, age, sex, faith, charisma, joined_day) VALUES (?,?,?,?,?,?,?,?)')
    .run(kingdomId, cid, c.name, ri(25, 65), c.sex, ri(30, 70), ri(30, 70), day);
  db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(cid, day, '🙏', `Tornou-se sacerdote(isa) do reino (${origin}).`);
  return { id: p.lastInsertRowid, name: c.name };
}
function maxPriests(kingdomId) {
  const n = E().getActiveWithStats(kingdomId).filter(b => b.def.category === 'religiao').length;
  return 1 + n * 2;
}
function hirePriest(kingdomId) {
  ensureState(kingdomId);
  const n = db.prepare("SELECT COUNT(*) c FROM priests WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  if (n >= maxPriests(kingdomId)) throw new Error(`Limite de ${maxPriests(kingdomId)} sacerdotes. Construa mais templos, capelas ou catedrais.`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 110) throw new Error('Formar um sacerdote custa 110 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 110 WHERE kingdom_id = ?').run(kingdomId);
  const r = createPriest(kingdomId, kingdomDay(kingdomId), 'formado no templo');
  return { message: `${r.name} agora serve como sacerdote(isa) (também na aba Personagens).` };
}

// ------------------------------------------------------------------
// Artistas e obras
// ------------------------------------------------------------------
function createArtist(kingdomId, day, specialty, origin) {
  const spec = C.ARTIST_SPECIALTIES[specialty];
  const c = Characters.generateCitizen();
  const character = db.prepare(`INSERT INTO characters (kingdom_id, name, role, icon, age, sex, personality, attributes_json, bio, wealth, influence, status, birthplace, loyalty, reputation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kingdomId, c.name, spec.name, spec.icon, ri(20, 60), c.sex, c.personality, JSON.stringify(c.attributes),
    `${c.name} dedica a vida à arte como ${spec.name.toLowerCase()}.`, ri(20, 200), ri(3, 20), 'ativo', c.birthplace, ri(45, 85), ri(30, 65));
  const cid = character.lastInsertRowid;
  const a = db.prepare('INSERT INTO artists (kingdom_id, character_id, name, age, sex, specialty, skill, joined_day) VALUES (?,?,?,?,?,?,?,?)')
    .run(kingdomId, cid, c.name, ri(20, 60), c.sex, specialty, ri(25, 65), day);
  db.prepare('INSERT INTO character_history (character_id, day, icon, title) VALUES (?, ?, ?, ?)').run(cid, day, spec.icon, `Tornou-se ${spec.name.toLowerCase()} do reino (${origin}).`);
  return { id: a.lastInsertRowid, name: c.name };
}
function maxArtists(kingdomId) {
  const n = E().getActiveWithStats(kingdomId).filter(b => ['cultura', 'turismo'].includes(b.def.category)).length;
  return 1 + Math.floor(n * 1.5);
}
function hireArtist(kingdomId, specialty) {
  ensureState(kingdomId);
  if (!C.ARTIST_SPECIALTIES[specialty]) throw new Error('Especialidade inválida.');
  const n = db.prepare("SELECT COUNT(*) c FROM artists WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c;
  if (n >= maxArtists(kingdomId)) throw new Error(`Limite de ${maxArtists(kingdomId)} artistas. Construa mais espaços culturais e de entretenimento.`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 120) throw new Error('Patrocinar um artista custa 120 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 120 WHERE kingdom_id = ?').run(kingdomId);
  const r = createArtist(kingdomId, kingdomDay(kingdomId), specialty, 'patrocinado');
  return { message: `${r.name} agora produz arte para o reino (também na aba Personagens).` };
}
function commissionArtwork(kingdomId, artistId) {
  ensureState(kingdomId);
  const artist = db.prepare("SELECT * FROM artists WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(artistId, kingdomId);
  if (!artist) throw new Error('Artista não encontrado.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < 80) throw new Error('Encomendar uma obra custa 80 de ouro.');
  db.prepare('UPDATE resources SET gold = gold - 80 WHERE kingdom_id = ?').run(kingdomId);
  const day = kingdomDay(kingdomId);
  const spec = C.ARTIST_SPECIALTIES[artist.specialty];
  const roll = rnd(); let acc = 0, quality = C.ARTWORK_QUALITY[0];
  for (const q of C.ARTWORK_QUALITY) { acc += q.chance * (1 + artist.skill / 200); if (roll < acc) { quality = q; break; } }
  const value = Math.round(60 * quality.mult * (0.7 + artist.skill / 100));
  const name = `${pick(spec.works)} de ${artist.name.split(' ')[0]}`;
  db.prepare('INSERT INTO artworks (kingdom_id, artist_id, name, category, quality, value, day) VALUES (?,?,?,?,?,?,?)')
    .run(kingdomId, artistId, name, artist.specialty, quality.key, value, day);
  db.prepare('UPDATE artists SET experience = experience + 6, works_count = works_count + 1 WHERE id = ?').run(artistId);
  db.prepare('UPDATE culture_state SET cultural_prestige = cultural_prestige + ? WHERE kingdom_id = ?').run((value / 20) * Orig().artMult(tradOf(kingdomId)), kingdomId);
  const text = `${artist.name} concluiu "${name}" (qualidade: ${quality.name}).`;
  hist(kingdomId, day, spec.icon, text);
  if (quality.key === 'obra_prima') hist(kingdomId, day, '⭐', `"${name}" é considerada uma obra-prima!`);
  return { message: `${text} Valor cultural: ${value}.` };
}

// ------------------------------------------------------------------
// Reliquias: consagrar um artefato ja descoberto (Fase 11) num templo
// ------------------------------------------------------------------
function enshrineRelic(kingdomId, artifactId) {
  ensureState(kingdomId);
  const hasTemple = E().getActiveWithStats(kingdomId).some(b => b.def.category === 'religiao');
  if (!hasTemple) throw new Error('É preciso ter um templo, capela ou catedral ativo para consagrar relíquias.');
  const db2 = db.prepare("SELECT * FROM exp_artifacts WHERE id = ? AND kingdom_id = ? AND status IN ('guardado','exibido','estudado')").get(artifactId, kingdomId);
  if (!db2) throw new Error('Artefato não encontrado ou indisponível.');
  db.prepare("UPDATE exp_artifacts SET status = 'consagrado' WHERE id = ?").run(artifactId);
  db.prepare('UPDATE culture_state SET religious_prestige = religious_prestige + 3, relics_enshrined = relics_enshrined + 1 WHERE kingdom_id = ?').run(kingdomId);
  const day = kingdomDay(kingdomId);
  hist(kingdomId, day, '✨', `Uma relíquia foi consagrada em um templo do reino.`);
  return { message: 'Relíquia consagrada! Ela agora atrai peregrinos e aumenta o prestígio religioso.' };
}

// ------------------------------------------------------------------
// Festivais
// ------------------------------------------------------------------
const tradOf = (kid) => { try { const r = db.prepare('SELECT tradition FROM kingdoms WHERE id = ?').get(kid); return r ? r.tradition : ''; } catch (_e) { __kotDev(_e); return ''; } }; // Etapa 98
const Orig = () => require('./originCatalog');
function holdFestival(kingdomId, type) {
  ensureState(kingdomId);
  const def = C.FESTIVAL_TYPES[type];
  if (!def) throw new Error('Tipo de festival inválido.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < def.cost) throw new Error(`Custo do festival: ${def.cost} de ouro.`);
  E().applyEffectToKingdom(kingdomId, { gold: -def.cost });
  const day = kingdomDay(kingdomId);
  const roll = rnd(); let acc = 0, risk = C.FESTIVAL_RISKS[1];
  for (const r of C.FESTIVAL_RISKS) { acc += r.chance; if (roll < acc) { risk = r; break; } }
  const tm = Orig().festMult(tradOf(kingdomId), type); const mult = risk.mult > 0 ? risk.mult * tm : risk.mult; /* tradição: só amplia o que deu certo */ const eff = {};
  for (const [k, v] of Object.entries(def.base)) {
    if (['happiness', 'stability', 'gold', 'growth'].includes(k)) eff[k] = Math.round(v * mult * 10) / 10;
  }
  if (eff.gold) E().applyEffectToKingdom(kingdomId, { gold: Math.round(eff.gold) });
  if (eff.happiness) E().applyEffectToKingdom(kingdomId, { happiness: eff.happiness });
  if (eff.stability) E().applyEffectToKingdom(kingdomId, { stability: eff.stability });
  if (def.base.faith) db.prepare('UPDATE culture_state SET faith_pct = MIN(100, faith_pct + ?) WHERE kingdom_id = ?').run(def.base.faith * Math.max(0, mult), kingdomId);
  if (def.base.influence) { try { db.prepare('UPDATE diplomacy_state SET influence = influence + ? WHERE kingdom_id = ?').run(def.base.influence * Math.max(0, mult), kingdomId); } catch (_e) { __kotDev(_e); /* noop */ } }
  const success = risk.mult > 0;
  db.prepare(`UPDATE culture_state SET festivals_held = festivals_held + 1, festivals_failed = festivals_failed + ?, cultural_prestige = cultural_prestige + ? WHERE kingdom_id = ?`)
    .run(success ? 0 : 1, success ? mult * 2 : 0, kingdomId);
  const text = `${def.name}: ${risk.text}`;
  hist(kingdomId, day, def.icon, text);
  return { message: text, risk: risk.key, success };
}

// ------------------------------------------------------------------
// Monumentos comemorativos
// ------------------------------------------------------------------
function dedicateMonument(kingdomId, eventKey) {
  ensureState(kingdomId);
  const hasMonumentBuilding = E().getActiveWithStats(kingdomId).some(b => ['monumento', 'estatua'].includes(b.def.key));
  if (!hasMonumentBuilding) throw new Error('É preciso ter um Monumento ou Estátua Heroica ativo para dedicar uma comemoração.');
  const snapshot = E().buildSnapshot ? E().buildSnapshot(kingdomId) : {};
  const opts = C.achievementOptions(snapshot);
  const opt = opts.find(o => o.key === eventKey);
  if (!opt) throw new Error('Feito inválido ou ainda não alcançado.');
  const day = kingdomDay(kingdomId);
  const eff = {};
  for (const [k, v] of Object.entries(opt.effect)) {
    if (k === 'influence') { try { db.prepare('UPDATE diplomacy_state SET influence = influence + ? WHERE kingdom_id = ?').run(v, kingdomId); } catch (_e) { __kotDev(_e); /* noop */ } }
    else if (k === 'knowledgePct') { try { db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(v * 5, kingdomId); } catch (_e) { __kotDev(_e); /* noop */ } }
    else eff[k] = v;
  }
  if (Object.keys(eff).length) E().applyEffectToKingdom(kingdomId, eff);
  db.prepare('INSERT INTO monuments (kingdom_id, event_key, label, day) VALUES (?,?,?,?)').run(kingdomId, eventKey, opt.label, day);
  db.prepare('UPDATE culture_state SET monuments_dedicated = monuments_dedicated + 1, cultural_prestige = cultural_prestige + ? WHERE kingdom_id = ?').run(Orig().monumentPrestige(tradOf(kingdomId)), kingdomId);
  hist(kingdomId, day, opt.icon, `Um monumento foi dedicado a: ${opt.label}.`);
  return { message: `Monumento dedicado a "${opt.label}"! Prestígio cultural aumentado.` };
}

// ------------------------------------------------------------------
// Modificadores agregados (religiao + tolerancia + prestigio -> tick)
// ------------------------------------------------------------------
function getModifiers(kingdomId) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM culture_state WHERE kingdom_id = ?').get(kingdomId);
  const m = { happiness: 0, stability: 0, corruption: 0, goldPct: 0, knowledgePct: 0, manaPct: 0, foodPct: 0, woodPct: 0 };
  const tol = C.TOLERANCE_LEVELS[st.tolerance] || C.TOLERANCE_LEVELS.parcial;
  m.happiness += tol.happiness; m.stability += tol.stability; m.corruption += tol.corruption;
  const rel = religionOf(kingdomId);
  if (rel) {
    const faithScale = clamp(st.faith_pct, 0, 100) / 100;
    for (const dk of rel.domains) {
      const d = C.DOMAINS[dk];
      for (const [k, v] of Object.entries(d.effect)) {
        if (k === 'aggressionShield') continue; // aplicado direto na guerra
        m[k] = (m[k] || 0) + v * faithScale * 0.6;
      }
    }
  }
  for (const b of db.prepare('SELECT effect_json FROM local_beliefs WHERE kingdom_id = ?').all(kingdomId)) {
    const eff = JSON.parse(b.effect_json);
    for (const [k, v] of Object.entries(eff)) m[k] = (m[k] || 0) + v;
  }
  m.goldPct += Math.min(3, (st.cultural_prestige + st.religious_prestige) * 0.02); // turismo
  return m;
}
function tourismIncome(kingdomId) {
  const st = db.prepare('SELECT * FROM culture_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st) return 0;
  let base = (st.cultural_prestige + st.religious_prestige) * 0.6;
  try { const pen = require('./securityEngine').getModifiers(kingdomId).tourismPenaltyPct || 0; base *= 1 - Math.min(0.8, pen / 100); } catch (_e) { __kotDev(_e); /* noop */ }
  return Math.round(base);
}

// ------------------------------------------------------------------
// Tick diario
// ------------------------------------------------------------------

// ------------------------------------------------------------------
// Idiomas (Etapa 17): cada reino (jogador e IA) tem um idioma proprio,
// aprendido pelos outros aos poucos via contato diplomatico/comercial.
// ------------------------------------------------------------------
function ensureLanguage(kingdomId) {
  if (!db.prepare('SELECT 1 FROM kingdom_languages WHERE kingdom_id = ?').get(kingdomId)) {
    const lang = C.LANGUAGES[kingdomId % C.LANGUAGES.length];
    db.prepare('INSERT INTO kingdom_languages (kingdom_id, language_key) VALUES (?,?)').run(kingdomId, lang.key);
  }
}
function aiLanguage(aiKingdomId) { return C.LANGUAGES[(aiKingdomId + 3) % C.LANGUAGES.length]; }
function knownLanguages(kingdomId) { return new Set(db.prepare('SELECT language_key FROM known_languages WHERE kingdom_id = ?').all(kingdomId).map(r => r.language_key)); }
function languageBonusWith(kingdomId, aiKingdomId) {
  const lang = aiLanguage(aiKingdomId);
  return knownLanguages(kingdomId).has(lang.key) ? C.LANGUAGE_BONUS : { negotiationBonus: 0, tariffDelta: 0 };
}
function tryLearnLanguages(kingdomId, day, notifications) {
  const known = knownLanguages(kingdomId);
  for (const rel of db.prepare('SELECT * FROM diplomacy_relations WHERE kingdom_id = ? AND embassy_level >= 2').all(kingdomId)) {
    const lang = aiLanguage(rel.ai_kingdom_id);
    if (known.has(lang.key)) continue;
    if (rnd() < 0.006) {
      db.prepare('INSERT OR IGNORE INTO known_languages (kingdom_id, language_key, learned_day) VALUES (?,?,?)').run(kingdomId, lang.key, day);
      const text = `Estudiosos do reino aprenderam ${lang.name} através do contato diplomático.`;
      hist(kingdomId, day, '🗣️', text); notif(notifications, '🗣️', 'success', text);
    }
  }
}

// ------------------------------------------------------------------
// Sincretismo religioso (Etapa 17)
// ------------------------------------------------------------------
function trySyncretism(kingdomId, day, notifications) {
  const st = db.prepare('SELECT * FROM culture_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st.religion_key) return;
  const tol = C.TOLERANCE_LEVELS[st.tolerance] || C.TOLERANCE_LEVELS.parcial;
  const contactCount = db.prepare("SELECT COUNT(*) c FROM diplomacy_relations WHERE kingdom_id = ? AND trust >= 55").get(kingdomId).c;
  if (contactCount < 2) return;
  const chance = 0.0015 * (tol.followerGrowth) * Math.min(4, contactCount);
  if (rnd() >= chance) return;
  const existingNames = new Set(db.prepare('SELECT name FROM local_beliefs WHERE kingdom_id = ?').all(kingdomId).map(r => r.name));
  const cands = C.SYNCRETIC_NAMES.filter(n => !existingNames.has(n));
  if (!cands.length) return;
  const name = pick(cands);
  const eff = pick(C.SYNCRETIC_EFFECTS);
  db.prepare('INSERT INTO local_beliefs (kingdom_id, name, day, effect_json) VALUES (?,?,?,?)').run(kingdomId, name, day, JSON.stringify(eff));
  db.prepare('UPDATE culture_state SET cultural_prestige = cultural_prestige + 2 WHERE kingdom_id = ?').run(kingdomId);
  const text = `Do contato entre povos, uma nova crença local surgiu: "${name}".`;
  hist(kingdomId, day, '🕯️', text); notif(notifications, '🕯️', 'success', text);
}

// ------------------------------------------------------------------
// Missionarios: enviar um sacerdote a um reino de IA (roll de conversao)
// ------------------------------------------------------------------
function sendMissionary(kingdomId, priestId, aiKingdomId) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM culture_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st.religion_key) throw new Error('Funde uma religião antes de enviar missionários.');
  const priest = db.prepare("SELECT * FROM priests WHERE id = ? AND kingdom_id = ? AND status = 'ativo'").get(priestId, kingdomId);
  if (!priest) throw new Error('Sacerdote indisponível.');
  const ai = db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  const rel = db.prepare('SELECT trust FROM diplomacy_relations WHERE kingdom_id = ? AND ai_kingdom_id = ?').get(kingdomId, aiKingdomId);
  const trust = rel ? rel.trust : 50;
  const chance = clamp(C.MISSIONARY_BASE_CHANCE + (priest.faith + priest.charisma) / 4 + (trust - 50) * 0.3, 10, 85);
  const roll = ri(1, 100);
  const day = kingdomDay(kingdomId);
  db.prepare('INSERT INTO missions_culture (kingdom_id, kind, priest_id, ai_kingdom_id, day, status) VALUES (?,?,?,?,?,?)').run(kingdomId, 'missionario', priestId, aiKingdomId, day, 'concluida');
  db.prepare('UPDATE priests SET experience = experience + 5 WHERE id = ?').run(priestId);
  if (roll <= chance) {
    db.prepare('UPDATE culture_state SET religious_prestige = religious_prestige + 3, conversions = conversions + 1 WHERE kingdom_id = ?').run(kingdomId);
    db.prepare('UPDATE diplomacy_relations SET trust = MIN(100, trust + 3) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(kingdomId, aiKingdomId);
    db.prepare('UPDATE ai_kingdoms SET relation = MIN(100, relation + 3) WHERE id = ?').run(aiKingdomId);
    hist(kingdomId, day, '⛪', `Uma missão religiosa a ${ai.name} teve sucesso (sorteio ${roll} ≤ ${Math.round(chance)}%).`);
    return { message: `Missão bem-sucedida (sorteio ${roll} ≤ ${Math.round(chance)}%)! A fé se espalhou e o prestígio religioso aumentou.` };
  }
  hist(kingdomId, day, '⛪', `Uma missão religiosa a ${ai.name} não teve sucesso (sorteio ${roll} > ${Math.round(chance)}%).`);
  return { message: `Missão sem sucesso (sorteio ${roll} > ${Math.round(chance)}%) — o povo local não se converteu desta vez.` };
}

// ------------------------------------------------------------------
// Peregrinacao: viagem simulada (alguns dias) ate uma relíquia/templo
// consagrado do proprio reino
// ------------------------------------------------------------------
function sendPilgrimage(kingdomId) {
  ensureState(kingdomId);
  const hasTemple = E().getActiveWithStats(kingdomId).some(b => b.def.category === 'religiao');
  if (!hasTemple) throw new Error('É preciso ter um templo, capela ou catedral ativo para organizar uma peregrinação.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < C.PILGRIMAGE_COST) throw new Error(`A peregrinação custa 💰 ${C.PILGRIMAGE_COST}.`);
  const active = db.prepare("SELECT COUNT(*) c FROM missions_culture WHERE kingdom_id = ? AND kind = 'peregrinacao' AND status = 'em_curso'").get(kingdomId).c;
  if (active > 0) throw new Error('Já existe uma peregrinação em andamento.');
  E().applyEffectToKingdom(kingdomId, { gold: -C.PILGRIMAGE_COST });
  const day = kingdomDay(kingdomId);
  db.prepare('INSERT INTO missions_culture (kingdom_id, kind, day, day_complete, status) VALUES (?,?,?,?,?)').run(kingdomId, 'peregrinacao', day, day + C.PILGRIMAGE_DAYS, 'em_curso');
  return { message: `Peregrinos partiram rumo aos locais sagrados do reino. Retornam em ${C.PILGRIMAGE_DAYS} dias.` };
}
function runPilgrimages(kingdomId, day, notifications) {
  for (const m of db.prepare("SELECT * FROM missions_culture WHERE kingdom_id = ? AND kind = 'peregrinacao' AND status = 'em_curso'").all(kingdomId)) {
    if (day < m.day_complete) continue;
    const roll = rnd();
    let text, eff = {};
    if (roll < 0.6) { text = 'Os peregrinos retornaram em paz, fortalecidos na fé.'; eff = { happiness: 1.5 }; db.prepare('UPDATE culture_state SET faith_pct = MIN(100, faith_pct + 3) WHERE kingdom_id = ?').run(kingdomId); }
    else if (roll < 0.85) { text = 'A peregrinação foi tranquila, sem grandes acontecimentos.'; eff = { happiness: 0.5 }; }
    else if (roll < 0.95) { text = 'Os peregrinos enfrentaram dificuldades no caminho, mas retornaram.'; eff = { happiness: -0.5 }; }
    else { text = 'Alguns peregrinos se perderam no caminho e não retornaram.'; eff = { happiness: -1, population: -ri(2, 6) }; }
    if (Object.keys(eff).length) E().applyEffectToKingdom(kingdomId, eff);
    db.prepare("UPDATE missions_culture SET status = 'concluida' WHERE id = ?").run(m.id);
    hist(kingdomId, day, '🚶', `Peregrinação: ${text}`);
    notif(notifications, '🚶', roll < 0.85 ? 'success' : 'warning', `Peregrinação: ${text}`);
  }
}

// ------------------------------------------------------------------
// Espionagem cultural dedicada (Etapa 17)
// ------------------------------------------------------------------
function culturalSpy(kingdomId, aiKingdomId, missionKey) {
  ensureState(kingdomId);
  const mission = C.CULTURAL_SPY_MISSIONS[missionKey];
  if (!mission) throw new Error('Missão inválida.');
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kingdomId).gold;
  if (gold < mission.cost) throw new Error(`Custo da missão: 💰 ${mission.cost}.`);
  const ai = db.prepare('SELECT * FROM ai_kingdoms WHERE id = ?').get(aiKingdomId);
  if (!ai) throw new Error('Reino não encontrado.');
  E().applyEffectToKingdom(kingdomId, { gold: -mission.cost });
  const day = kingdomDay(kingdomId);
  const roll = ri(1, 100), chance = 50;
  if (roll > chance) {
    hist(kingdomId, day, mission.icon, `Missão cultural contra ${ai.name} fracassou.`);
    return { message: `${mission.icon} Missão FRACASSADA (sorteio ${roll} > ${chance}).` };
  }
  if (missionKey === 'inspirar') {
    const r = createArtist(kingdomId, day, pick(Object.keys(C.ARTIST_SPECIALTIES)), `atraído da corte de ${ai.name}`);
    hist(kingdomId, day, mission.icon, `${r.name} deixou ${ai.name} para servir seu reino.`);
    return { message: `${mission.icon} Sucesso! ${r.name}, antes servindo ${ai.name}, agora trabalha para seu reino.` };
  }
  if (missionKey === 'propaganda') {
    db.prepare('UPDATE culture_state SET cultural_prestige = cultural_prestige + 3 WHERE kingdom_id = ?').run(kingdomId);
    return { message: `${mission.icon} A propaganda funcionou: prestígio cultural aumentado.` };
  }
  if (missionKey === 'furtar_obra') {
    const value = ri(80, 220);
    db.prepare('INSERT INTO artworks (kingdom_id, artist_id, name, category, quality, value, day) VALUES (?,?,?,?,?,?,?)')
      .run(kingdomId, null, `Obra furtada de ${ai.name}`, 'escultor', 'notavel', value, day);
    return { message: `${mission.icon} Uma obra de arte de ${ai.name} foi furtada e agora integra seu acervo (valor ${value}).` };
  }
  return { message: 'Missão concluída.' };
}

// ------------------------------------------------------------------
// Culturas regionais (Etapa 17): identidade por bioma de cada cidade
// ------------------------------------------------------------------
function regionalCultures(kingdomId) {
  return db.prepare(`SELECT s.id, s.name, t.terrain FROM settlements s JOIN territories t ON t.id = s.territory_id WHERE s.kingdom_id = ?`).all(kingdomId)
    .map(s => ({ settlementId: s.id, settlementName: s.name, terrain: s.terrain, ...C.regionalCultureOf(s.terrain) }));
}

function advanceDay(kingdomId, day) {
  const notifications = [];
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM culture_state WHERE kingdom_id = ?').get(kingdomId);
  const tol = C.TOLERANCE_LEVELS[st.tolerance] || C.TOLERANCE_LEVELS.parcial;
  const temples = E().getActiveWithStats(kingdomId).filter(b => b.def.category === 'religiao').length;
  if (st.religion_key) {
    const target = clamp(20 + temples * 8 + (db.prepare("SELECT COUNT(*) c FROM priests WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c) * 4);
    const delta = (target - st.faith_pct) * 0.02 * tol.followerGrowth;
    if (Math.abs(delta) > 0.05) {
      db.prepare('UPDATE culture_state SET faith_pct = MIN(100, MAX(0, faith_pct + ?)) WHERE kingdom_id = ?').run(delta, kingdomId);
      if (delta > 0.3 && rnd() < 0.05) db.prepare('UPDATE culture_state SET conversions = conversions + 1 WHERE kingdom_id = ?').run(kingdomId);
    }
  }
  // turismo: renda passiva do prestigio cultural/religioso
  const income = tourismIncome(kingdomId);
  if (income > 0) E().applyEffectToKingdom(kingdomId, { gold: income });

  tryLearnLanguages(kingdomId, day, notifications);
  trySyncretism(kingdomId, day, notifications);
  runPilgrimages(kingdomId, day, notifications);

  // eventos culturais aleatorios (raros)
  if (rnd() < 0.008) {
    const events = [
      { icon: '🎭', text: 'Um artista visitante impressionou a corte com sua performance.', eff: { happiness: 1.5 } },
      { icon: '📜', text: 'Uma lenda popular sobre um herói do reino se espalhou.', eff: { happiness: 1 } },
      { icon: '⛪', text: 'Um pregador itinerante gerou debates sobre fé na capital.', eff: {} },
      { icon: '🎨', text: 'Uma obra de arte antiga foi redescoberta nos arquivos.', eff: {} },
    ];
    const ev = pick(events);
    if (ev.eff.happiness) E().applyEffectToKingdom(kingdomId, ev.eff);
    hist(kingdomId, day, ev.icon, ev.text);
    notif(notifications, ev.icon, 'info', ev.text);
  }
  // conflito religioso raro se tolerancia baixa e ha minoria de fe
  if (st.religion_key && st.tolerance === 'perseguicao' && rnd() < 0.01) {
    E().applyEffectToKingdom(kingdomId, { stability: -3, happiness: -2 });
    const text = 'Tensões religiosas explodiram em protestos pela perseguição a minorias.';
    hist(kingdomId, day, '🔥', text);
    notif(notifications, '🔥', 'alert', text);
  }
  return notifications;
}

// ------------------------------------------------------------------
// Visao para a interface
// ------------------------------------------------------------------
function getOverview(kingdomId) {
  ensureState(kingdomId);
  const st = db.prepare('SELECT * FROM culture_state WHERE kingdom_id = ?').get(kingdomId);
  const rel = religionOf(kingdomId);
  const priests = db.prepare("SELECT * FROM priests WHERE kingdom_id = ? AND status = 'ativo' ORDER BY experience DESC").all(kingdomId).map(p => {
    const rank = priestRank(p.experience);
    return { id: p.id, characterId: p.character_id, name: p.name, age: p.age, sex: p.sex, rankKey: rank.key, rankName: rank.name, rankIcon: rank.icon, faith: p.faith, charisma: p.charisma, experience: p.experience };
  });
  const artists = db.prepare("SELECT * FROM artists WHERE kingdom_id = ? AND status = 'ativo' ORDER BY skill DESC").all(kingdomId).map(a => ({
    id: a.id, characterId: a.character_id, name: a.name, age: a.age, sex: a.sex, specialty: a.specialty, specialtyName: C.ARTIST_SPECIALTIES[a.specialty].name, icon: C.ARTIST_SPECIALTIES[a.specialty].icon,
    skill: a.skill, experience: a.experience, worksCount: a.works_count }));
  const artworks = db.prepare('SELECT * FROM artworks WHERE kingdom_id = ? ORDER BY id DESC LIMIT 30').all(kingdomId);
  const monuments = db.prepare('SELECT * FROM monuments WHERE kingdom_id = ? ORDER BY id DESC').all(kingdomId);
  let snapshot = {};
  try { snapshot = E().buildSnapshot ? E().buildSnapshot(kingdomId) : {}; } catch (_e) { __kotDev(_e); snapshot = {}; }
  const relicsAvailable = db.prepare("SELECT id, art_key FROM exp_artifacts WHERE kingdom_id = ? AND status IN ('guardado','exibido','estudado')").all(kingdomId);
  const ExplCat = require('./explorationCatalog');
  const myLang = C.LANGUAGES.find(l => l.key === db.prepare('SELECT language_key FROM kingdom_languages WHERE kingdom_id = ?').get(kingdomId).language_key);
  const known = db.prepare('SELECT language_key, learned_day FROM known_languages WHERE kingdom_id = ?').all(kingdomId).map(r => ({ ...C.LANGUAGES.find(l => l.key === r.language_key), learnedDay: r.learned_day }));
  const localBeliefs = db.prepare('SELECT * FROM local_beliefs WHERE kingdom_id = ? ORDER BY id DESC').all(kingdomId).map(b => ({ name: b.name, day: b.day, effect: JSON.parse(b.effect_json) }));
  const enshrinedRelics = db.prepare("SELECT id, art_key, day FROM exp_artifacts WHERE kingdom_id = ? AND status = 'consagrado'").all(kingdomId).map(r => ({ id: r.id, name: ExplCat.ARTIFACTS.find(a => a.key === r.art_key).name, icon: ExplCat.ARTIFACTS.find(a => a.key === r.art_key).icon, day: r.day }));
  const museum = [
    ...db.prepare("SELECT * FROM artworks WHERE kingdom_id = ? AND status != 'vendido'").all(kingdomId).map(w => ({ kind: 'obra', name: w.name, icon: '🖼️', detail: w.quality, day: w.day })),
    ...enshrinedRelics.map(r => ({ kind: 'reliquia', name: r.name, icon: r.icon, detail: 'consagrada', day: r.day })),
  ].sort((a, b) => b.day - a.day);
  const pilgrimageActive = db.prepare("SELECT * FROM missions_culture WHERE kingdom_id = ? AND kind = 'peregrinacao' AND status = 'em_curso'").get(kingdomId);
  const priestsAvailableForMission = db.prepare("SELECT id, name FROM priests WHERE kingdom_id = ? AND status = 'ativo'").all(kingdomId);
  return {
    religion: rel ? { key: rel.key, name: rel.name, icon: rel.icon, deity: st.deity_name, domains: rel.domains.map(d => ({ key: d, ...C.DOMAINS[d] })), stance: rel.stance, foundedDay: st.founded_day } : null,
    religionCatalog: C.RELIGIONS.map(r => ({ key: r.key, name: r.name, icon: r.icon, deity: r.deity, domains: r.domains.map(d => C.DOMAINS[d].name), stance: r.stance })),
    tradition: Orig().traditionInfo(tradOf(kingdomId)), faithPct: Math.round(st.faith_pct * 10) / 10, tolerance: st.tolerance, toleranceCatalog: Object.entries(C.TOLERANCE_LEVELS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    religiousPrestige: Math.round(st.religious_prestige * 10) / 10, culturalPrestige: Math.round(st.cultural_prestige * 10) / 10, tourismIncome: tourismIncome(kingdomId),
    counters: { conversions: st.conversions, festivalsHeld: st.festivals_held, festivalsFailed: st.festivals_failed, monumentsDedicated: st.monuments_dedicated, relicsEnshrined: st.relics_enshrined },
    priests, maxPriests: maxPriests(kingdomId), artists, maxArtists: maxArtists(kingdomId), artworks, monuments,
    artistSpecialties: Object.entries(C.ARTIST_SPECIALTIES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon })),
    festivalCatalog: Object.entries(C.FESTIVAL_TYPES).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, cost: v.cost, base: v.base })),
    achievementOptions: C.achievementOptions(snapshot),
    relicsAvailable: relicsAvailable.map(r => ({ id: r.id, name: ExplCat.ARTIFACTS.find(a => a.key === r.art_key).name, icon: ExplCat.ARTIFACTS.find(a => a.key === r.art_key).icon })),
    myLanguage: myLang, knownLanguages: known, allLanguages: C.LANGUAGES,
    localBeliefs, museum, regionalCultures: regionalCultures(kingdomId),
    pilgrimageActive: pilgrimageActive ? { dayComplete: pilgrimageActive.day_complete } : null, priestsAvailableForMission,
    culturalSpyMissions: Object.entries(C.CULTURAL_SPY_MISSIONS).map(([k, v]) => ({ key: k, name: v.name, icon: v.icon, cost: v.cost, desc: v.desc })),
    modifiers: getModifiers(kingdomId),
    history: db.prepare("SELECT * FROM history_events WHERE kingdom_id = ? AND category = 'cultura' ORDER BY id DESC LIMIT 40").all(kingdomId),
  };
}
function getSnapshotFields(kingdomId) {
  const st = db.prepare('SELECT * FROM culture_state WHERE kingdom_id = ?').get(kingdomId);
  if (!st) return { hasReligion: 0, faithPct: 0, culturalPrestige: 0, religiousPrestige: 0, festivalsHeld: 0, artworksCount: 0, monumentsDedicated: 0, priestsCount: 0, artistsCount: 0, languagesKnown: 0, localBeliefsCount: 0, missionariesSent: 0, pilgrimagesDone: 0 };
  return {
    hasReligion: st.religion_key ? 1 : 0, faithPct: Math.round(st.faith_pct), culturalPrestige: Math.floor(st.cultural_prestige), religiousPrestige: Math.floor(st.religious_prestige),
    festivalsHeld: st.festivals_held, artworksCount: db.prepare('SELECT COUNT(*) c FROM artworks WHERE kingdom_id = ?').get(kingdomId).c, monumentsDedicated: st.monuments_dedicated,
    priestsCount: db.prepare("SELECT COUNT(*) c FROM priests WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c,
    artistsCount: db.prepare("SELECT COUNT(*) c FROM artists WHERE kingdom_id = ? AND status = 'ativo'").get(kingdomId).c,
    languagesKnown: db.prepare('SELECT COUNT(*) c FROM known_languages WHERE kingdom_id = ?').get(kingdomId).c,
    localBeliefsCount: db.prepare('SELECT COUNT(*) c FROM local_beliefs WHERE kingdom_id = ?').get(kingdomId).c,
    missionariesSent: db.prepare("SELECT COUNT(*) c FROM missions_culture WHERE kingdom_id = ? AND kind = 'missionario'").get(kingdomId).c,
    pilgrimagesDone: db.prepare("SELECT COUNT(*) c FROM missions_culture WHERE kingdom_id = ? AND kind = 'peregrinacao' AND status = 'concluida'").get(kingdomId).c,
  };
}

module.exports = {
  ensureState, advanceDay, getModifiers, getOverview, getSnapshotFields,
  foundReligion, setTolerance, hirePriest, hireArtist, commissionArtwork, enshrineRelic, holdFestival, dedicateMonument,
  sendMissionary, sendPilgrimage, culturalSpy, languageBonusWith,
};
