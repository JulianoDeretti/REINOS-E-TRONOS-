require('../database/dev');
// game/campaignEngine.js — Etapa 34: o RITMO e o FIM do jogo.
// Eras (o tempo muda o jogo), crises que crescem com a era e a dificuldade, marcos de era como direcao,
// caminhos de vitoria e de derrota (com sustentacao em dias), pontuacao e epilogo.

const db = require('../database/db');
const C = require('./campaignCatalog');

const E = () => require('./gameEngine');
const rnd = Math.random;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const YEAR_DAYS = require('./calendar').YEAR_DAYS; // Etapa 46: ano de 400 dias (4 estações de 100)
const victoriesOf = (kid) => { const g = db.prepare('SELECT government g FROM kingdoms WHERE id = ?').get(kid).g; return { ...C.VICTORIES, regime: require('./govWorld').victoryFor(g) }; };
const yearsOf = (day) => Math.floor((Math.max(1, day) - 1) / YEAR_DAYS);
const CHECK_EVERY = 5;

let landTotalCache = null;
const landTotal = () => (landTotalCache === null ? (landTotalCache = db.prepare("SELECT COUNT(*) c FROM territories WHERE terrain NOT IN ('oceano','recife')").get().c) : landTotalCache);

function ensureState(kid) {
  let st = db.prepare('SELECT * FROM campaign_state WHERE kingdom_id = ?').get(kid);
  if (!st) {
    const day = (db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid) || { current_day: 1 }).current_day;
    db.prepare('INSERT INTO campaign_state (kingdom_id, crisis_next_day, created_day, era_start_day) VALUES (?,?,?,?)').run(kid, day + 3 * YEAR_DAYS + ri(0, YEAR_DAYS), day, day);
    st = db.prepare('SELECT * FROM campaign_state WHERE kingdom_id = ?').get(kid);
  }
  return st;
}
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const clog = (kid, day, icon, title) => { db.prepare('INSERT INTO campaign_log (kingdom_id, day, icon, title) VALUES (?,?,?,?)').run(kid, day, icon, title); db.prepare('DELETE FROM campaign_log WHERE kingdom_id = ? AND id NOT IN (SELECT id FROM campaign_log WHERE kingdom_id = ? ORDER BY id DESC LIMIT 120)').run(kid, kid); };
const eraFor = (day) => { let e = C.ERAS[0]; for (const x of C.ERAS) if (yearsOf(day) >= x.fromYear) e = x; return e; };

// ------------------------------------------------------------------
// Metricas do reino (cada uma protegida: um erro numa nao derruba as outras)
// ------------------------------------------------------------------
function metrics(kid, day) {
  const m = { years: yearsOf(day) };
  const safe = (k, fn, def = 0) => { try { const v = fn(); m[k] = Number.isFinite(v) ? v : def; } catch (_e) { __kotDev(_e); m[k] = def; } };
  const kg = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kid);
  m.happiness = kg.happiness; m.stability = kg.stability;
  safe('pop', () => db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid).total);
  safe('gold', () => db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold);
  safe('food', () => db.prepare('SELECT food FROM resources WHERE kingdom_id = ?').get(kid).food);
  safe('cities', () => db.prepare('SELECT COUNT(*) c FROM settlements WHERE kingdom_id = ?').get(kid).c);
  safe('territories', () => db.prepare('SELECT COUNT(*) c FROM territories WHERE owner_kingdom_id = ?').get(kid).c);
  m.landShare = Math.round(m.territories / Math.max(1, landTotal()) * 1000) / 10;
  safe('buildings', () => db.prepare("SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND status = 'active'").get(kid).c);
  safe('techs', () => db.prepare("SELECT COUNT(*) c FROM tech_research WHERE kingdom_id = ? AND status = 'done'").get(kid).c);
  safe('knowledge', () => db.prepare('SELECT knowledge FROM tech_state WHERE kingdom_id = ?').get(kid).knowledge);
  safe('religionShare', () => { const r = db.prepare('SELECT share FROM religions WHERE kingdom_id = ? AND is_state = 1').get(kid); return r ? r.share : 0; });
  safe('armySize', () => db.prepare('SELECT COALESCE(SUM(quantity),0) c FROM army_units WHERE kingdom_id = ?').get(kid).c);
  safe('tradeRoutes', () => db.prepare('SELECT routes_established FROM trade_state WHERE kingdom_id = ?').get(kid).routes_established + db.prepare("SELECT COUNT(*) c FROM city_trade_routes WHERE kingdom_id = ? AND status = 'ativa'").get(kid).c);
  safe('rulers', () => 1 + db.prepare("SELECT COUNT(*) c FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status != 'vivo'").get(kid).c);
  safe('crisesSurvived', () => db.prepare("SELECT COUNT(*) c FROM campaign_crises WHERE kingdom_id = ? AND status = 'encerrada'").get(kid).c);
  safe('projectsBuilt', () => db.prepare('SELECT COUNT(*) c FROM campaign_projects WHERE kingdom_id = ?').get(kid).c);
  // Etapa 93: cidades como parte do fim de jogo (só cidades sob o seu comando; a capital não conta)
  safe('metropolises', () => db.prepare("SELECT COUNT(*) c FROM city_state c JOIN settlements s ON s.id = c.settlement_id WHERE s.kingdom_id = ? AND s.is_capital = 0 AND c.level >= 5 AND c.status IN ('leal','inquieta','insubmissa','vassala')").get(kid).c);
  safe('freeCities', () => db.prepare("SELECT COUNT(*) c FROM city_state c JOIN settlements s ON s.id = c.settlement_id WHERE s.kingdom_id = ? AND s.is_capital = 0 AND c.status = 'livre'").get(kid).c);
  safe('cityLoyalty', () => { const r = db.prepare("SELECT AVG(c.loyalty) a FROM city_state c JOIN settlements s ON s.id = c.settlement_id WHERE s.kingdom_id = ? AND s.is_capital = 0 AND c.status IN ('leal','inquieta','insubmissa','vassala')").get(kid); return r && r.a ? Math.round(r.a) : 0; });
  safe('wars', () => db.prepare('SELECT COUNT(*) c FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1').get(kid).c);
  safe('capitalLost', () => { const cap = db.prepare('SELECT t.owner_kingdom_id o FROM settlements s JOIN territories t ON t.id = s.territory_id WHERE s.kingdom_id = ? AND s.is_capital = 1').get(kid); return cap && cap.o !== kid ? 1 : 0; });
  try { Object.assign(m, require('./govEngine').extraMetrics(kid)); } catch (e) { console.error('extraMetrics', e.message); }
  return m;
}
function evalReqs(reqs, m) {
  const items = reqs.map(([label, key, target, op]) => {
    const v = m[key] === undefined ? 0 : m[key]; const lte = op === 'lte';
    const ok = lte ? v <= target : v >= target;
    const pct = lte ? (ok ? 100 : clamp(target / Math.max(v, 1e-9) * 100, 0, 99)) : clamp(v / Math.max(target, 1e-9) * 100, 0, 100);
    return { label, key, value: Math.round(v * 10) / 10, target, op: lte ? 'lte' : 'gte', ok, pct: Math.round(pct) };
  });
  return { items, met: items.every(i => i.ok), pct: Math.round(items.reduce((a, i) => a + i.pct, 0) / Math.max(1, items.length)) };
}

// ------------------------------------------------------------------
// Modificadores (dificuldade + crises ativas), com cache por dia
// ------------------------------------------------------------------
const modCache = new Map();
// Etapa 131: dificuldade escolhida × réguas individuais do jogador (game/custom.js)
function diffOf(st) { const b = C.DIFFICULTIES[st.difficulty] || C.DIFFICULTIES.normal; try { const Cu = require('./custom'); const kid = st.kingdom_id; return { ...b, crisisMult: b.crisisMult * Cu.mult(kid, 'crisis'), incomeMult: b.incomeMult * Cu.mult(kid, 'income') }; } catch (_e) { __kotDev(_e); return b; } }
function clearModCache(kid) { modCache.delete(kid); }
function computeModifiers(kid) {
  const st = ensureState(kid); const d = diffOf(st);
  const mods = { goldPct: (d.incomeMult - 1) * 100, foodPct: 0, happiness: 0, stability: 0 };
  for (const c of db.prepare("SELECT * FROM campaign_crises WHERE kingdom_id = ? AND status = 'ativa'").all(kid)) {
    const def = C.CRISES[c.kind]; if (!def) continue; const fx = def.effects(c.sev * d.crisisMult, { armySize: 0 });
    mods.goldPct += fx.goldPct || 0; mods.foodPct += fx.foodPct || 0; mods.happiness += fx.happiness || 0; mods.stability += fx.stability || 0;
  }
  for (const r of db.prepare('SELECT project_key FROM campaign_projects WHERE kingdom_id = ?').all(kid)) { const pj = C.PROJECTS[r.project_key]; if (!pj) continue; mods.happiness += pj.effects.happiness || 0; mods.stability += pj.effects.stability || 0; mods.goldPct += pj.effects.goldPct || 0; mods.foodPct += pj.effects.foodPct || 0; }
  try { const ed = require('./edicts').effects(kid); mods.goldPct += ed.goldPct; mods.foodPct += ed.foodPct; mods.happiness += ed.happiness; mods.stability += ed.stability; } catch (_e) { __kotDev(_e); }
  try { const pe = require('./paths').effects(kid); mods.goldPct += pe.goldPct; mods.foodPct += pe.foodPct; mods.happiness += pe.happiness; mods.stability += pe.stability; } catch (_e) { __kotDev(_e); }
  try { const rp = require('./reputation').effects(kid); mods.goldPct += rp.goldPct; mods.foodPct += rp.foodPct; mods.happiness += rp.happiness; mods.stability += rp.stability; } catch (_e) { __kotDev(_e); }
  try { const ax = require('./annexes').effects(kid); mods.goldPct += ax.goldPct; mods.foodPct += ax.foodPct; mods.happiness += ax.happiness; mods.stability += ax.stability; } catch (_e) { __kotDev(_e); }
  modCache.set(kid, mods); return mods;
}
const getModifiers = (kid) => modCache.get(kid) || computeModifiers(kid);
// Etapa 46: Era da Magia — a magia rende mais (somado aos modificadores de tecnologia por techEngine.getModifiers)
function eraModifiers(kid) { try { const st = ensureState(kid); const e = C.ERAS.find((x) => x.n === st.era); return e && e.magic ? { ...C.MAGIC_ERA_BONUS } : {}; } catch (_e) { __kotDev(_e); return {}; } }

// ------------------------------------------------------------------
// Crises
// ------------------------------------------------------------------
function spawnCrisis(kid, st, day, era, notifications) {
  const live = db.prepare("SELECT * FROM campaign_crises WHERE kingdom_id = ? AND status IN ('aviso','ativa')").all(kid);
  const d = diffOf(st);
  const interval = () => Math.max(120, Math.round(ri(700, 1100) / (1 + 0.2 * (era.n - 1)) / d.crisisMult));
  if (live.length >= 2) { db.prepare('UPDATE campaign_state SET crisis_next_day = ? WHERE kingdom_id = ?').run(day + 60, kid); return; }
  const kinds = Object.keys(C.CRISES).filter(k => C.CRISES[k].minEra <= era.n && !live.some(c => c.kind === k));
  if (!kinds.length) return;
  const kind = kinds[Math.floor(rnd() * kinds.length)]; const def = C.CRISES[kind];
  let sev = 1 + Math.floor(era.crisisLevel / 2.5) + (rnd() < 0.35 ? 1 : 0); if (d.crisisMult >= 1.4 && rnd() < 0.4) sev++; if (d.crisisMult < 1) sev = Math.max(1, sev - 1); sev = clamp(sev, 1, 5);
  const warn = ri(def.warn[0], def.warn[1]), dur = ri(def.dur[0], def.dur[1]);
  db.prepare('INSERT INTO campaign_crises (kingdom_id, kind, sev, status, start_day, active_day, dur) VALUES (?,?,?,?,?,?,?)').run(kid, kind, sev, 'aviso', day, day + warn, dur);
  db.prepare('UPDATE campaign_state SET crisis_next_day = ? WHERE kingdom_id = ?').run(day + interval(), kid);
  clog(kid, day, def.icon, `Sinais de ${def.name} (severidade ${sev}).`);
  notifications.push({ icon: def.icon, category: 'warning', message: `⚠️ ${def.name} se aproxima (severidade ${sev}, chega em ~${warn} dias). Veja a aba Campanha para se preparar.` });
}
function crisisDaily(kid, st, day, notifications) {
  const d = diffOf(st);
  const army = (() => { try { return db.prepare('SELECT COALESCE(SUM(quantity),0) c FROM army_units WHERE kingdom_id = ?').get(kid).c; } catch (_e) { __kotDev(_e); return 0; } })();
  for (const c of db.prepare("SELECT * FROM campaign_crises WHERE kingdom_id = ? AND status IN ('aviso','ativa')").all(kid)) {
    const def = C.CRISES[c.kind]; const s = c.sev * d.crisisMult;
    if (c.status === 'aviso' && day >= c.active_day) {
      db.prepare("UPDATE campaign_crises SET status = 'ativa', end_day = ? WHERE id = ?").run(day + c.dur, c.id);
      const on = def.onStart ? def.onStart(s) : null; if (on) applyInstant(kid, on);
      clog(kid, day, def.icon, `${def.name} começou (severidade ${c.sev}, ~${c.dur} dias).`);
      notifications.push({ icon: def.icon, category: 'alert', message: `${def.icon} ${def.name} ATINGIU o reino (severidade ${c.sev}, ~${c.dur} dias)${on ? ' — dano imediato aplicado' : ''}. Responda na aba Campanha.` });
      continue;
    }
    if (c.status === 'ativa') {
      applyDaily(kid, def.effects(s, { armySize: army }));
      if (day >= c.end_day) {
        db.prepare("UPDATE campaign_crises SET status = 'encerrada', outcome = ? WHERE id = ?").run(`Superada no dia ${day}.`, c.id);
        db.prepare('UPDATE campaign_state SET prestige = prestige + ? WHERE kingdom_id = ?').run(30 * c.sev, kid);
        clog(kid, day, '🛡️', `${def.name} foi superada (+${30 * c.sev} prestígio).`);
        notifications.push({ icon: '🛡️', category: 'success', message: `🛡️ ${def.name} foi superada! +${30 * c.sev} de prestígio.` });
      }
    }
  }
}
function applyInstant(kid, o) {
  if (o.goldStockPct) db.prepare('UPDATE resources SET gold = MAX(0, gold * (1 + ? / 100.0)) WHERE kingdom_id = ?').run(o.goldStockPct, kid);
  if (o.popPct) db.prepare('UPDATE population SET total = MAX(50, CAST(total * (1 + ? / 100.0) AS INTEGER)) WHERE kingdom_id = ?').run(o.popPct, kid);
  if (o.gold) db.prepare('UPDATE resources SET gold = MAX(0, gold + ?) WHERE kingdom_id = ?').run(o.gold, kid);
}
function applyDaily(kid, fx) {
  if (fx.goldStockPct) db.prepare('UPDATE resources SET gold = MAX(0, gold * (1 + ? / 100.0)) WHERE kingdom_id = ?').run(fx.goldStockPct, kid);
  if (fx.foodStockPct) db.prepare('UPDATE resources SET food = MAX(0, food * (1 + ? / 100.0)) WHERE kingdom_id = ?').run(fx.foodStockPct, kid);
  if (fx.popPctDay) db.prepare('UPDATE population SET total = MAX(50, CAST(total * (1 + ? / 100.0) AS INTEGER)) WHERE kingdom_id = ?').run(fx.popPctDay, kid);
  if (fx.gold) db.prepare('UPDATE resources SET gold = MAX(0, gold + ?) WHERE kingdom_id = ?').run(fx.gold, kid);
  if (fx.mana) db.prepare('UPDATE resources SET mana = MAX(0, mana + ?) WHERE kingdom_id = ?').run(fx.mana, kid);
  if (fx.aiTrust) db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, trust + ?) WHERE kingdom_id = ?').run(fx.aiTrust, kid);
  if (fx.tension) { try { db.prepare('UPDATE religion_state SET tension = MIN(100, tension + ?) WHERE kingdom_id = ?').run(fx.tension, kid); } catch (_e) { __kotDev(_e); /* noop */ } }
}
function crisisDecision(kid, id, optKey) {
  const st = ensureState(kid); const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
  const c = db.prepare("SELECT * FROM campaign_crises WHERE id = ? AND kingdom_id = ? AND status IN ('aviso','ativa')").get(id, kid); if (!c) throw new Error('Crise não encontrada ou já encerrada.');
  const phase = c.status === 'aviso' ? 'prep' : 'resp'; if ((phase === 'prep' ? c.prep_done : c.resp_done)) throw new Error('Você já respondeu a esta fase da crise.');
  const opt = C.RESPONSES[phase].find(o => o.key === optKey); if (!opt) throw new Error('Opção inválida.');
  const era = eraFor(day); const cost = Math.round(opt.costBase * (1 + era.n * 0.5) * c.sev);
  if (cost) { const g = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (g < cost) throw new Error(`Esta resposta custa 💰 ${cost} (faltam ${Math.ceil(cost - g)}).`); db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost, kid); }
  const roll = ri(1, 100), ok = opt.chance >= 100 || roll <= opt.chance; const o = ok ? opt.good : (opt.bad || opt.good);
  if (o.sev && c.sev + o.sev >= 1) db.prepare('UPDATE campaign_crises SET sev = sev + ? WHERE id = ?').run(o.sev, c.id);
  if (o.dur && c.end_day) { const left = Math.max(1, c.end_day - day); db.prepare('UPDATE campaign_crises SET end_day = ? WHERE id = ?').run(day + Math.max(1, Math.round(left * (1 + o.dur))), c.id); }
  if (o.happiness) db.prepare('UPDATE kingdoms SET happiness = MIN(100, MAX(0, happiness + ?)) WHERE id = ?').run(o.happiness, kid);
  if (o.stability) db.prepare('UPDATE kingdoms SET stability = MIN(100, MAX(0, stability + ?)) WHERE id = ?').run(o.stability, kid);
  db.prepare(`UPDATE campaign_crises SET ${phase === 'prep' ? 'prep_done' : 'resp_done'} = 1 WHERE id = ?`).run(c.id);
  modCache.delete(kid);
  const def = C.CRISES[c.kind]; const msg = `${def.name} — ${opt.label}${cost ? ' (💰' + cost + ')' : ''}: ${o.text}${opt.chance < 100 ? ` (sorteio ${roll} ${ok ? '≤' : '>'} ${opt.chance}%)` : ''}`;
  clog(kid, day, ok ? '✅' : '❌', msg); return { message: `${ok ? '✅' : '❌'} ${msg}` };
}

// ------------------------------------------------------------------
// Fim de jogo
// ------------------------------------------------------------------
function scoreOf(kid, m, st, victory) {
  const d = diffOf(st); const ms = jget(st.milestones_json, []);
  const base = m.pop / 20 + m.territories * 15 + m.cities * 60 + m.techs * 8 + ms.length * 120 + m.crisesSurvived * 100 + m.years * 25 + st.prestige;
  return Math.round(base * d.scoreMult * (st.ironman ? IRONMAN_SCORE_MULT : 1) * (victory ? 1.5 : 1));
}
function epilogue(kid, m, st, kind, key, day) {
  const def = (kind === 'vitoria' ? victoriesOf(kid) : C.DEFEATS)[key]; const kg = db.prepare('SELECT name, ruler_name FROM kingdoms WHERE id = ?').get(kid);
  let war = { battles_won: 0, territories_conquered: 0 }; try { war = db.prepare('SELECT battles_won, territories_conquered FROM war_state WHERE kingdom_id = ?').get(kid) || war; } catch (_e) { __kotDev(_e); /* noop */ }
  const lines = kind === 'vitoria'
    ? [`${def.icon} ${def.name.toUpperCase()}: o reino de ${kg.name} entrou para a história.`, `Em ${m.years} anos, governado por ${m.rulers} governante(s), chegou a ${Math.round(m.pop).toLocaleString('pt-BR')} habitantes, ${m.cities} assentamentos e ${m.territories} regiões (${m.landShare}% do mundo).`]
    : [`${def.icon} ${def.name.toUpperCase()}: o reino de ${kg.name} chegou ao fim.`, `Depois de ${m.years} anos e ${m.rulers} governante(s), ${def.desc.toLowerCase()}`];
  lines.push(`Descobriu ${m.techs} tecnologias, venceu ${war.battles_won} batalhas, conquistou ${war.territories_conquered} regiões e superou ${m.crisesSurvived} crises.`);
  return lines.join('\n');
}
function finish(kid, st, m, day, kind, key, notifications) {
  const score = scoreOf(kid, m, st, kind === 'vitoria'); const def = (kind === 'vitoria' ? victoriesOf(kid) : C.DEFEATS)[key];
  db.prepare('UPDATE campaign_state SET status = ?, end_type = ?, end_day = ?, end_score = ?, epilogue = ? WHERE kingdom_id = ?').run(kind, key, day, score, epilogue(kid, m, st, kind, key, day), kid);
  clog(kid, day, def.icon, `${kind === 'vitoria' ? 'VITÓRIA' : 'DERROTA'}: ${def.name} (pontuação ${score}).`);
  notifications.push({ icon: def.icon, category: kind === 'vitoria' ? 'success' : 'alert', message: `${def.icon} ${kind === 'vitoria' ? 'VITÓRIA' : 'DERROTA'} — ${def.name}! Pontuação final: ${score}. Veja a aba Campanha.` });
}

// ------------------------------------------------------------------
// Tick diario (chamado por gameEngine.advanceDay)
// ------------------------------------------------------------------
function advanceDay(kid, day) {
  const notifications = []; const st = ensureState(kid); const era = eraFor(day);
  if (day % 5 === 0) { try { require('./endings').check(kid); } catch (_e) { __kotDev(_e); } }
  // era
  if (era.n > st.era) {
    db.prepare('UPDATE campaign_state SET era = ?, era_start_day = ? WHERE kingdom_id = ?').run(era.n, day, kid);
    if (era.perk) { db.prepare('UPDATE resources SET gold = gold + ? WHERE kingdom_id = ?').run(era.perk.gold || 0, kid); if (era.perk.knowledge) { try { db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(era.perk.knowledge, kid); } catch (_e) { __kotDev(_e); /* noop */ } } }
    clog(kid, day, era.icon, `Nova era: ${era.name}.`);
    notifications.push({ icon: era.icon, category: 'success', message: `${era.icon} NOVA ERA: ${era.name}! ${era.desc} Recompensa: ${era.perk ? era.perk.label : ''}. Mais crises virão — e novos marcos.` });
  }
  const ended = st.status !== 'ativa' && !st.free_mode;
  if (!ended) {
    if (day >= st.crisis_next_day) spawnCrisis(kid, st, day, era, notifications);
    crisisDaily(kid, st, day, notifications);
  }
  modCache.delete(kid);
  if (day % CHECK_EVERY !== 0 || st.status !== 'ativa' || st.free_mode) return notifications;
  // marcos, vitoria, derrota (a cada 5 dias)
  const m = metrics(kid, day); if (m.pop > st.peak_pop) db.prepare('UPDATE campaign_state SET peak_pop = ? WHERE kingdom_id = ?').run(Math.round(m.pop), kid);
  m.popPeakPct = Math.round(m.pop / Math.max(1, Math.max(st.peak_pop, m.pop)) * 100);
  let done = jget(st.milestones_json, []);
  for (let n = 1; n <= era.n; n++) (C.MILESTONES[n] || []).forEach(([label, key, target], i) => {
    const id = `e${n}m${i}`; if (done.includes(id) || (m[key] || 0) < target) return;
    done.push(id); const reward = 25 * n;
    db.prepare('UPDATE campaign_state SET prestige = prestige + ? WHERE kingdom_id = ?').run(reward, kid); db.prepare('UPDATE resources SET gold = gold + ? WHERE kingdom_id = ?').run(100 * n, kid);
    clog(kid, day, '🎯', `Marco cumprido: ${label} (+${reward} prestígio, 💰 ${100 * n}).`);
    notifications.push({ icon: '🎯', category: 'success', message: `🎯 Marco de era cumprido: ${label}! +${reward} prestígio e 💰 ${100 * n}.` });
  });
  m.milestonesDone = done.length; db.prepare('UPDATE campaign_state SET milestones_json = ? WHERE kingdom_id = ?').run(JSON.stringify(done), kid);
  const hold = jget(st.hold_json, {}); hold.v = hold.v || {}; hold.d = hold.d || {};
  for (const [k, def] of Object.entries(victoriesOf(kid))) { const r = evalReqs(def.reqs, m); hold.v[k] = r.met ? (hold.v[k] || 0) + CHECK_EVERY : Math.max(0, (hold.v[k] || 0) - CHECK_EVERY * 2); if (r.met && hold.v[k] >= def.holdDays) { db.prepare('UPDATE campaign_state SET hold_json = ? WHERE kingdom_id = ?').run(JSON.stringify(hold), kid); finish(kid, db.prepare('SELECT * FROM campaign_state WHERE kingdom_id = ?').get(kid), m, day, 'vitoria', k, notifications); return notifications; } }
  for (const [k, def] of (st.difficulty === 'sandbox' ? [] : Object.entries(C.DEFEATS))) { // Etapa 49: no sandbox não existe derrota
    const r = evalReqs(def.reqs, m); hold.d[k] = r.met ? (hold.d[k] || 0) + CHECK_EVERY : Math.max(0, (hold.d[k] || 0) - CHECK_EVERY * 2);
    if (r.met && (def.immediate || hold.d[k] >= def.holdDays)) { db.prepare('UPDATE campaign_state SET hold_json = ? WHERE kingdom_id = ?').run(JSON.stringify(hold), kid); finish(kid, db.prepare('SELECT * FROM campaign_state WHERE kingdom_id = ?').get(kid), m, day, 'derrota', k, notifications); return notifications; }
    if (def.holdDays && hold.d[k] === CHECK_EVERY * 2) notifications.push({ icon: def.icon, category: 'alert', message: `${def.icon} PERIGO: o reino caminha para o fim (${def.name}). Reaja antes de ${def.holdDays} dias!` });
  }
  db.prepare('UPDATE campaign_state SET hold_json = ? WHERE kingdom_id = ?').run(JSON.stringify(hold), kid);
  return notifications;
}

// ------------------------------------------------------------------
// Visao para o jogador
// ------------------------------------------------------------------
function getView(kid) {
  const st = ensureState(kid); const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day; const era = eraFor(day);
  const m = metrics(kid, day); m.popPeakPct = Math.round(m.pop / Math.max(1, Math.max(st.peak_pop, m.pop)) * 100); const done = jget(st.milestones_json, []); m.milestonesDone = done.length;
  const hold = jget(st.hold_json, {}); hold.v = hold.v || {}; hold.d = hold.d || {};
  const nextEra = C.ERAS.find(e => e.n === era.n + 1) || null;
  const milestones = []; for (let n = 1; n <= era.n; n++) (C.MILESTONES[n] || []).forEach(([label, key, target], i) => { const v = m[key] || 0; milestones.push({ id: `e${n}m${i}`, era: n, label, value: Math.round(v), target, pct: clamp(Math.round(v / target * 100), 0, 100), done: done.includes(`e${n}m${i}`) }); });
  const victories = Object.entries(victoriesOf(kid)).map(([k, def]) => { const r = evalReqs(def.reqs, m); const h = hold.v[k] || 0; return { key: k, name: def.name, icon: def.icon, desc: def.desc, reqs: r.items, holdDays: def.holdDays, held: h, pct: Math.round((r.pct * 0.7) + (clamp(h / def.holdDays, 0, 1) * 30)), met: r.met }; });
  const defeats = Object.entries(C.DEFEATS).map(([k, def]) => { const r = evalReqs(def.reqs, m); const h = hold.d[k] || 0; const risk = def.immediate ? (r.met ? 100 : 0) : Math.round(clamp(h / def.holdDays, 0, 1) * 100); return { key: k, name: def.name, icon: def.icon, desc: def.desc, reqs: r.items, holdDays: def.holdDays, held: h, risk, danger: r.met }; });
  const d = diffOf(st);
  const crises = db.prepare("SELECT * FROM campaign_crises WHERE kingdom_id = ? ORDER BY id DESC LIMIT 12").all(kid).map(c => {
    const def = C.CRISES[c.kind]; const phase = c.status === 'aviso' ? 'prep' : c.status === 'ativa' ? 'resp' : null; const costBase = (o) => Math.round(o.costBase * (1 + era.n * 0.5) * c.sev);
    const answered = phase === 'prep' ? c.prep_done : c.resp_done;
    return { effects: describeEffects(def.effects(c.sev * (diffOf(st)).crisisMult, { armySize: 0 })), id: c.id, kind: c.kind, name: def.name, icon: def.icon, desc: def.desc, sev: c.sev, status: c.status, daysToStart: c.status === 'aviso' ? Math.max(0, c.active_day - day) : 0, daysLeft: c.status === 'ativa' ? Math.max(0, c.end_day - day) : 0, outcome: c.outcome,
      options: phase && !answered ? C.RESPONSES[phase].map(o => ({ key: o.key, label: o.label, cost: costBase(o), chance: o.chance, explain: describeResponse(o, costBase(o)) })) : [], answered: !!answered };
  });
  // diretrizes: o que fazer agora (marcos mais proximos + ameaca principal)
  const directives = milestones.filter(x => !x.done && x.era === era.n).sort((a, b) => b.pct - a.pct).slice(0, 3).map(x => ({ icon: '🎯', text: `${x.label} (${x.pct}%)` }));
  const topDef = defeats.filter(x => x.risk > 0 || x.danger).sort((a, b) => b.risk - a.risk)[0]; if (topDef) directives.unshift({ icon: '🚨', text: `Evite ${topDef.name}: ${topDef.reqs.filter(r => r.ok).map(r => r.label).join('; ') || 'risco crescente'} (risco ${topDef.risk}%)` });
  const bestVic = victories.slice().sort((a, b) => b.pct - a.pct)[0]; if (bestVic) directives.push({ icon: bestVic.icon, text: `Caminho mais próximo da vitória: ${bestVic.name} (${bestVic.pct}%)` });
  const next = db.prepare('SELECT crisis_next_day n FROM campaign_state WHERE kingdom_id = ?').get(kid).n;
  return { day, years: m.years, status: st.status, freeMode: !!st.free_mode, ironman: ironmanInfo(kid), difficulty: st.difficulty, difficulties: Object.entries(C.DIFFICULTIES).map(([k, v]) => ({ key: k, label: v.label, icon: v.icon, desc: v.desc })), difficultyInfo: d,
    era: { n: era.n, name: era.name, icon: era.icon, desc: era.desc, crisisLevel: era.crisisLevel, progressPct: nextEra ? clamp(Math.round((m.years - era.fromYear) / (nextEra.fromYear - era.fromYear) * 100), 0, 100) : 100, next: nextEra ? { name: nextEra.name, inYears: Math.max(0, nextEra.fromYear - m.years) } : null },
    eras: C.ERAS.map(e => ({ n: e.n, name: e.name, icon: e.icon, fromYear: e.fromYear, reached: e.n <= era.n })),
    projects: Object.entries(C.PROJECTS).map(([k, pj]) => { const built = db.prepare('SELECT built_day FROM campaign_projects WHERE kingdom_id = ? AND project_key = ?').get(kid, k); const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid); return { key: k, name: pj.name, icon: pj.icon, desc: pj.desc, era: pj.era, cost: pj.cost, effects: pj.effects, built: !!built, builtDay: built ? built.built_day : null, available: pj.era <= era.n, affordable: Object.entries(pj.cost).every(([r, n]) => (res[r] || 0) >= n) }; }),
    milestones, victories, defeats, crises, directives, prestige: st.prestige, score: scoreOf(kid, m, st, false), metrics: m, nextCrisisIn: Math.max(0, next - day),
    log: db.prepare('SELECT day, icon, title FROM campaign_log WHERE kingdom_id = ? ORDER BY id DESC LIMIT 30').all(kid),
    end: st.status !== 'ativa' ? { kind: st.status, type: st.end_type, name: (st.status === 'vitoria' ? victoriesOf(kid) : C.DEFEATS)[st.end_type].name, icon: (st.status === 'vitoria' ? victoriesOf(kid) : C.DEFEATS)[st.end_type].icon, day: st.end_day, score: st.end_score, epilogue: st.epilogue } : null };
}
function buildProject(kid, key) {
  const pj = C.PROJECTS[key]; if (!pj) throw new Error('Obra desconhecida.'); const st = ensureState(kid);
  const day = db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day; const era = eraFor(day);
  if (pj.era > era.n) throw new Error(`Esta obra só fica disponível na Era ${pj.era}.`);
  require('./govEngine').requireApproval(kid, 'obra', `a Grande Obra "${pj.name}"`);
  if (db.prepare('SELECT 1 FROM campaign_projects WHERE kingdom_id = ? AND project_key = ?').get(kid, key)) throw new Error('Esta obra já foi erguida.');
  const res = db.prepare('SELECT * FROM resources WHERE kingdom_id = ?').get(kid); const lack = Object.entries(pj.cost).filter(([r, n]) => (res[r] || 0) < n);
  if (lack.length) throw new Error('Faltam recursos: ' + lack.map(([r, n]) => `${r} (${Math.floor(res[r] || 0)}/${n})`).join(', ') + '.');
  db.transaction(() => {
    for (const [r, n] of Object.entries(pj.cost)) db.prepare(`UPDATE resources SET ${r} = ${r} - ? WHERE kingdom_id = ?`).run(n, kid);
    db.prepare('INSERT INTO campaign_projects (kingdom_id, project_key, built_day) VALUES (?,?,?)').run(kid, key, day);
    db.prepare('UPDATE campaign_state SET prestige = prestige + ? WHERE kingdom_id = ?').run(pj.effects.prestige || 0, kid);
    if (pj.effects.knowledge) { try { db.prepare('UPDATE tech_state SET knowledge = knowledge + ? WHERE kingdom_id = ?').run(pj.effects.knowledge, kid); } catch (_e) { __kotDev(_e); /* noop */ } }
  })();
  modCache.delete(kid); clog(kid, day, pj.icon, `Grande Obra concluída: ${pj.name}.`);
  return { message: `${pj.icon} ${pj.name} foi erguida! ${pj.desc}` };
}
// Etapa 65 — IRONMAN: opt-in, irreversível, só nos primeiros 60 dias e fora do sandbox. Trava a dificuldade (sem fugir da derrota virando sandbox), proíbe o modo livre depois do fim e dá +25% de pontuação.
const IRONMAN_WINDOW_DAYS = 60, IRONMAN_SCORE_MULT = 1.25;
function ironmanInfo(kid) { const st = ensureState(kid); const day = (db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid) || { d: 1 }).d; const on = !!st.ironman; const sandbox = st.difficulty === 'sandbox'; const daysLeft = Math.max(0, IRONMAN_WINDOW_DAYS - (day - 1)); /* o reino sempre começa no dia 1; created_day é lazy (criado na 1ª consulta da campanha) e não serve de referência */ const can = !on && !sandbox && st.status === 'ativa' && !st.free_mode && daysLeft > 0; return { on, since: st.ironman_day || null, can, daysLeft: on ? 0 : daysLeft, windowDays: IRONMAN_WINDOW_DAYS, scoreMult: IRONMAN_SCORE_MULT, why: on ? '' : sandbox ? 'O Sandbox não tem derrota: não combina com o Ironman.' : st.status !== 'ativa' || st.free_mode ? 'A campanha já terminou.' : daysLeft <= 0 ? `O Ironman só pode ser ativado nos primeiros ${IRONMAN_WINDOW_DAYS} dias do reino.` : '' }; }
function enableIronman(kid, confirm) { const info = ironmanInfo(kid); if (info.on) throw new Error('O Ironman já está ativo neste reino.'); if (!info.can) throw new Error(info.why || 'Não é possível ativar o Ironman agora.'); if (confirm !== true) throw new Error('Confirme: o Ironman é irreversível (dificuldade travada, sem modo livre).'); const day = db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d; db.prepare('UPDATE campaign_state SET ironman = 1, ironman_day = ? WHERE kingdom_id = ?').run(day, kid); modCache.delete(kid); return { message: '☠️ Ironman ativado: a dificuldade está travada, não há modo livre depois do fim e a pontuação final vale +25%. Não há volta.', ironman: ironmanInfo(kid) }; }
// Etapa 74 — o novato não via o que a crise FAZ nem o que cada resposta significa ("Preparar o reino (225) 72%" / "Ignorar o aviso"): textos gerados do próprio catálogo, sem inventar nada.
const EFFECT_LABELS = { happiness: (v) => `felicidade ${sgn(v)}`, stability: (v) => `estabilidade ${sgn(v)}`, foodPct: (v) => `produção de comida ${sgn(v)}%`, foodStockPct: (v) => `${sgn(v)}% do estoque de comida por dia`, popPctDay: (v) => `${sgn(v)}% da população por dia`, goldPct: (v) => `renda de ouro ${sgn(v)}%`, goldStockPct: (v) => `${sgn(v)}% do ouro em caixa por dia`, aiTrust: (v) => `confiança dos reinos ${sgn(v)}`, tension: (v) => `tensão ${sgn(v)}`, mana: (v) => `mana ${sgn(v)}` };
const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.abs(Math.round(v * 100) / 100)).replace('.', ',');
function describeEffects(fx) { return Object.entries(fx || {}).filter(([k, v]) => EFFECT_LABELS[k] && v).map(([k, v]) => EFFECT_LABELS[k](v)); }
function describeOutcome(o) { if (!o) return ''; const p = []; if (o.sev) p.push(`gravidade ${sgn(o.sev)}`); if (o.dur) p.push(`duração ${sgn(Math.round(o.dur * 100))}%`); if (o.happiness) p.push(`felicidade ${sgn(o.happiness)}`); if (o.stability) p.push(`estabilidade ${sgn(o.stability)}`); return p.length ? ` (${p.join(', ')})` : ''; }
function describeResponse(o, cost) { const good = o.good ? `${o.good.text}${describeOutcome(o.good)}` : ''; if (o.chance >= 100) return cost ? `Sempre funciona: ${good}` : (o.good && /não agir|resistir/.test(o.good.text) ? 'Sem custo e sem efeito: a crise segue com toda a força.' : good); return `${o.chance}% de chance: ${good} Se falhar: ${o.bad ? o.bad.text + describeOutcome(o.bad) : 'nada acontece'}${cost ? ` O custo (${cost}) é pago de qualquer forma.` : ''}`; }
function setDifficulty(kid, key) { if (!C.DIFFICULTIES[key]) throw new Error('Dificuldade inválida.'); const st = ensureState(kid); if (st.ironman && key !== st.difficulty) throw new Error('Ironman: a dificuldade está travada e não pode ser trocada.'); db.prepare('UPDATE campaign_state SET difficulty = ? WHERE kingdom_id = ?').run(key, kid); modCache.delete(kid); const d = C.DIFFICULTIES[key]; return { message: `${d.icon} Dificuldade: ${d.label}. ${d.desc}`, previous: st.difficulty }; }
function continueFree(kid) { const st = ensureState(kid); if (st.status === 'ativa') throw new Error('A campanha ainda está em andamento.'); if (st.ironman) throw new Error('Ironman: o reino encerrado não continua em modo livre. O fim é definitivo.'); db.prepare('UPDATE campaign_state SET free_mode = 1 WHERE kingdom_id = ?').run(kid); return { message: '♾️ Modo livre: o jogo continua sem vitória nem derrota (as crises seguem).' }; }

module.exports = { clearModCache, IRONMAN_WINDOW_DAYS, IRONMAN_SCORE_MULT, ironmanInfo, enableIronman, buildProject, ensureState, advanceDay, getModifiers, eraModifiers, getView, setDifficulty, crisisDecision, continueFree, metrics, evalReqs, scoreOf };
