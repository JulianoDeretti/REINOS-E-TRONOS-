require('../database/dev');
// game/govPolitics.js — Etapa 36: partidos com candidatos, campanha eleitoral, promessas, negociação com cada partido,
// Constituição (artigos com alternativas) e propostas votadas com pesquisa de opinião.

const db = require('../database/db');
const Cat = require('./govCatalog');
const PolCat = require('./politicsCatalog');
const Gov = () => require('./govEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const rnd = Math.random; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.2; // ~N(0,1)
const YEAR_DAYS = 80; const CAMPAIGN_DAYS = 30;
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;

const PLANKS = { imposto_baixo: 'Impostos baixos', ordem: 'Ordem e segurança', liberdade: 'Liberdades civis', participacao: 'Participação popular', servicos: 'Serviços públicos', exercito: 'Forças armadas fortes', reformas: 'Reformas' };
const ARCH_PLANKS = { conservador: ['ordem', 'imposto_baixo', 'exercito'], liberal: ['liberdade', 'imposto_baixo', 'reformas'], popular: ['servicos', 'participacao', 'ordem'], reformista: ['reformas', 'liberdade', 'participacao'], nacionalista: ['exercito', 'ordem', 'servicos'], governo: [] };
// governos em que o EXECUTIVO vai para o partido vencedor (nos demais, o governo é a coalizão que tem maioria)
const EXEC_BY_WINNER = new Set(['presidencialismo', 'semipresidencialismo', 'republica', 'federacao']);

// ---------------------------------------------------------------- partidos
function fillParties(kid) {
  for (const p of db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ?').all(kid)) {
    if (p.candidate && jget(p.planks_json, []).length >= 0 && p.candidate !== '') continue;
    const person = PolCat.randomPerson ? PolCat.randomPerson() : { name: 'Candidato' };
    db.prepare('UPDATE gov_parties SET candidate = ?, charisma = ?, planks_json = ?, relation = ? WHERE id = ?').run(person.name, ri(30, 80), JSON.stringify(ARCH_PLANKS[p.arch] || []), p.is_player ? 70 : ri(40, 58), p.id);
  }
}
function planksMatch(kid, planks) {
  const k = db.prepare('SELECT tax_rate, stability, happiness FROM kingdoms WHERE id = ?').get(kid); const st = db.prepare('SELECT liberty, participation FROM gov_state WHERE kingdom_id = ?').get(kid) || { liberty: 50, participation: 50 }; const pil = Gov().pillars(kid);
  const t = { imposto_baixo: k.tax_rate <= 12 ? 1 : k.tax_rate > 20 ? -1 : 0, ordem: k.stability >= 55 ? 1 : k.stability < 35 ? -1 : 0, liberdade: st.liberty >= 55 ? 1 : st.liberty < 30 ? -1 : 0, participacao: st.participation >= 55 ? 1 : st.participation < 30 ? -1 : 0, servicos: k.happiness >= 60 ? 1 : k.happiness < 40 ? -1 : 0, exercito: pil.militares >= 55 ? 1 : pil.militares < 35 ? -1 : 0, reformas: Gov().ensureState(kid).legitimacy >= 55 ? 1 : 0 };
  return planks.reduce((a, p) => a + (t[p] || 0), 0);
}
function vacateParty(kid, partyId, notifications) {
  for (const m of db.prepare('SELECT * FROM gov_ministers WHERE kingdom_id = ? AND party_id = ?').all(kid, partyId)) { db.prepare('DELETE FROM gov_ministers WHERE kingdom_id = ? AND ministry_key = ?').run(kid, m.ministry_key); if (notifications) notifications.push({ icon: '🗂️', category: 'warning', message: `O cargo de ${m.ministry_key} ficou vago: o partido deixou a coalizão.` }); }
}
function tickParties(kid, day, notifications) {
  fillParties(kid);
  for (const p of db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ? AND is_player = 0').all(kid)) {
    const m = planksMatch(kid, jget(p.planks_json, [])); const drift = m * 0.8 + (p.in_coalition ? 0.2 : -0.1);
    const rel = clamp(p.relation + drift, 0, 100); db.prepare('UPDATE gov_parties SET relation = ? WHERE id = ?').run(rel, p.id);
    if (p.in_coalition && rel < 30) { db.prepare('UPDATE gov_parties SET in_coalition = 0 WHERE id = ?').run(p.id); vacateParty(kid, p.id, notifications); notifications.push({ icon: '🏛️', category: 'alert', message: `${p.name} rompeu com o governo: suas bandeiras (${jget(p.planks_json, []).map(x => PLANKS[x]).join(', ')}) foram ignoradas.` }); Gov().invalidateMods(kid); }
  }
}
function negotiate(kid, partyId, offer, ministry) {
  const G = Gov(); const st = G.ensureState(kid); const p = db.prepare('SELECT * FROM gov_parties WHERE id = ? AND kingdom_id = ? AND is_player = 0').get(partyId, kid);
  if (!p) throw new Error('Partido inválido.'); if (p.in_coalition) throw new Error('Este partido já está na sua coalizão.');
  const cost = { ministerio: { gold: 0, cap: 14 }, verba: { gold: 800, cap: 10 }, politica: { gold: 0, cap: 18 }, cargo: { gold: 300, cap: 12 } }[offer]; if (!cost) throw new Error('Oferta inválida.');
  if (st.capital < cost.cap) throw new Error(`Capital político insuficiente (${Math.floor(st.capital)}/${cost.cap}).`);
  const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (gold < cost.gold) throw new Error(`Faltam 💰 ${Math.ceil(cost.gold - gold)}.`);
  const B = require('./govBudget'); const cfg = B.cfgOf(db.prepare('SELECT government g FROM kingdoms WHERE id = ?').get(kid).g);
  if (offer === 'ministerio') { if (cfg.method !== 'coalizao') throw new Error('Neste regime os ministérios não são oferecidos a partidos.'); if (!cfg.ministries.includes(ministry)) throw new Error('Escolha o ministério oferecido.'); if (db.prepare('SELECT 1 FROM gov_ministers WHERE kingdom_id = ? AND ministry_key = ?').get(kid, ministry)) throw new Error('Este ministério já está ocupado: demita o ministro antes.'); }
  const pl = jget(p.planks_json, []); const shared = pl.length ? planksMatch(kid, pl) : 0; const bonus = { ministerio: 22, verba: 12, politica: 16, cargo: 8 }[offer];
  const pol = db.prepare('SELECT popularity FROM gov_parties WHERE kingdom_id = ? AND is_player = 1').get(kid); const rivalPenalty = p.popularity > (pol ? pol.popularity : 0) ? 8 : 0;
  const chance = clamp(Math.round(30 + p.relation * 0.35 + shared * 8 + bonus - rivalPenalty + (st.legitimacy - 50) * 0.15), 8, 92); const roll = ri(1, 100); const ok = roll <= chance;
  db.prepare('UPDATE gov_state SET capital = capital - ? WHERE kingdom_id = ?').run(cost.cap, kid); if (cost.gold) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost.gold, kid);
  if (!ok) { db.prepare('UPDATE gov_parties SET relation = MAX(0, relation - 6) WHERE id = ?').run(p.id); return { ok: false, message: `🤝 ${p.name} recusou a oferta (sorteio ${roll} > ${chance}%). Relação −6.` }; }
  db.prepare('UPDATE gov_parties SET in_coalition = 1, relation = MIN(100, relation + 12) WHERE id = ?').run(p.id); G.maybeClearOppositionPublic(kid);
  let extra = ''; if (offer === 'ministerio') { try { B.appoint(kid, ministry, { partyId: p.id }); extra = ` Eles ficaram com o ${B.MINISTRIES[ministry].name}.`; } catch (e) { extra = ' (' + e.message + ')'; } }
  if (offer === 'politica') { const pk = pl[0]; if (pk === 'imposto_baixo') G.applyFx(kid, { temp: { d: 80, goldPct: -3, label: 'Concessão: impostos' } }, kDay(kid)); else G.applyFx(kid, { legit: -1 }, kDay(kid)); extra = ` Concessão política: ${PLANKS[pk] || 'uma bandeira do partido'}.`; }
  G.invalidateMods(kid); return { ok: true, message: `🤝 ${p.name} entrou na coalizão (sorteio ${roll} ≤ ${chance}%).${extra} Cadeiras da coalizão: ${G.coalitionSeats(kid)}.` };
}

// ---------------------------------------------------------------- campanha e eleição
function campaignInfo(kid) {
  const st = Gov().ensureState(kid); const P = Cat.PROFILES[st.gov_key]; if (!P.election || P.election.kind !== 'partidos') return null; const day = kDay(kid); const ex = jget(st.extra_json, {});
  const due = st.last_election_day + P.election.term * YEAR_DAYS + (ex.termDelta || 0) * YEAR_DAYS; const left = due - day;
  return { active: left <= CAMPAIGN_DAYS && left > 0, daysToElection: Math.max(0, left), promises: ex.promises || [], campaignDays: CAMPAIGN_DAYS };
}
const CAMP = {
  comicio: { name: 'Comício', cost: { gold: 300, cap: 8 }, desc: 'Reforça a base do seu partido.' },
  propaganda: { name: 'Propaganda na imprensa', cost: { gold: 600, cap: 10 }, desc: 'Mais votos, mas a oposição pode expor exageros.' },
  debate: { name: 'Debate público', cost: { gold: 0, cap: 12 }, desc: 'Depende do carisma do seu candidato.' },
  ataque: { name: 'Ataque ao rival', cost: { gold: 400, cap: 10 }, desc: 'Derruba um rival, com risco de reação.' },
  financiar: { name: 'Caixa dois da campanha', cost: { gold: 1000, cap: 6 }, desc: 'Muito eficaz — e corrói as instituições.' },
};
function campaignAction(kid, action, targetPartyId) {
  const G = Gov(); const st = G.ensureState(kid); const info = campaignInfo(kid); if (!info) throw new Error('Seu regime não tem campanhas eleitorais por partidos.'); if (!info.active) throw new Error(`A campanha só começa ${CAMPAIGN_DAYS} dias antes da eleição (faltam ${info.daysToElection} dias).`);
  const a = CAMP[action]; if (!a) throw new Error('Ação inválida.'); const day = kDay(kid); const cds = jget(st.cooldowns_json, {}); if ((cds['camp_' + action] || 0) > day) throw new Error(`Disponível em ${cds['camp_' + action] - day} dia(s).`);
  if (st.capital < a.cost.cap) throw new Error(`Capital político insuficiente (${Math.floor(st.capital)}/${a.cost.cap}).`); const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (gold < a.cost.gold) throw new Error(`Faltam 💰 ${Math.ceil(a.cost.gold - gold)}.`);
  const me = db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ? AND is_player = 1').get(kid); let target = null;
  if (action === 'ataque') { target = db.prepare('SELECT * FROM gov_parties WHERE id = ? AND kingdom_id = ? AND is_player = 0').get(targetPartyId, kid); if (!target) throw new Error('Escolha o partido rival.'); }
  db.prepare('UPDATE gov_state SET capital = capital - ?, cooldowns_json = ? WHERE kingdom_id = ?').run(a.cost.cap, JSON.stringify({ ...cds, ['camp_' + action]: day + 5 }), kid); if (a.cost.gold) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(a.cost.gold, kid);
  const upd = (id, d) => db.prepare('UPDATE gov_parties SET campaign_bonus = MAX(-20, MIN(30, campaign_bonus + ?)) WHERE id = ?').run(d, id); let msg;
  if (action === 'comicio') { const d = 3 + me.charisma * 0.03; upd(me.id, d); msg = `📣 O comício animou a base (+${d.toFixed(1)} no seu partido).`; }
  else if (action === 'propaganda') { upd(me.id, 5); if (rnd() < 0.2) { db.prepare('UPDATE gov_parties SET scandal = 1 WHERE id = ?').run(me.id); msg = '📰 A propaganda rendeu votos (+5), mas a oposição expôs exageros: ESCÂNDALO pesa na urna.'; } else msg = '📰 A propaganda deu resultado (+5).'; }
  else if (action === 'debate') { const chance = clamp(Math.round(40 + me.charisma * 0.5 + (st.liberty - 50) * 0.1), 20, 90); const roll = ri(1, 100); if (roll <= chance) { upd(me.id, 7); const top = db.prepare('SELECT id FROM gov_parties WHERE kingdom_id = ? AND is_player = 0 ORDER BY popularity DESC LIMIT 1').get(kid); if (top) upd(top.id, -3); msg = `🎙️ ${me.candidate} venceu o debate (sorteio ${roll} ≤ ${chance}%): +7 para você, −3 para o principal rival.`; } else { upd(me.id, -4); msg = `🎙️ ${me.candidate} foi mal no debate (sorteio ${roll} > ${chance}%): −4.`; } }
  else if (action === 'ataque') { upd(target.id, -5); if (rnd() < 0.3) { upd(me.id, -4); msg = `🗡️ O ataque a ${target.name} (−5) provocou reação negativa: −4 para você.`; } else msg = `🗡️ O ataque a ${target.name} funcionou: −5 para eles.`; }
  else if (action === 'financiar') { upd(me.id, 9); G.applyFx(kid, { corr: 4, legit: -1 }, day); msg = '💼 O caixa dois turbinou a campanha (+9), mas a corrupção subiu.'; }
  G.invalidateMods(kid); return { message: msg };
}
const PROMISES = { imposto_baixo: { name: 'Manter o imposto em até 10%', check: (kid) => db.prepare('SELECT tax_rate FROM kingdoms WHERE id = ?').get(kid).tax_rate <= 10 }, estabilidade: { name: 'Estabilidade de 60 ou mais', check: (kid) => db.prepare('SELECT stability FROM kingdoms WHERE id = ?').get(kid).stability >= 60 }, paz: { name: 'Nenhuma guerra ativa', check: (kid) => { try { return !db.prepare('SELECT 1 FROM diplomacy_relations WHERE kingdom_id = ? AND at_war = 1').get(kid); } catch (_e) { __kotDev(_e); return true; } } } };
function promise(kid, type) {
  const G = Gov(); const st = G.ensureState(kid); const d = PROMISES[type]; if (!d) throw new Error('Promessa inválida.'); if (!campaignInfo(kid)) throw new Error('Seu regime não tem campanhas por partidos.');
  const ex = jget(st.extra_json, {}); ex.promises = ex.promises || []; if (ex.promises.includes(type)) throw new Error('Você já fez esta promessa.'); if (ex.promises.length >= 3) throw new Error('No máximo 3 promessas por mandato.');
  if (st.capital < 6) throw new Error('Capital político insuficiente (6).'); ex.promises.push(type); db.prepare('UPDATE gov_state SET capital = capital - 6, extra_json = ? WHERE kingdom_id = ?').run(JSON.stringify(ex), kid);
  db.prepare('UPDATE gov_parties SET campaign_bonus = MIN(30, campaign_bonus + 2.5) WHERE kingdom_id = ? AND is_player = 1').run(kid);
  return { message: `🤞 Promessa registrada: "${d.name}". Será cobrada na próxima eleição (cumprida +3 de popularidade; quebrada −6).` };
}
// chamada pelo politicsEngine no lugar do sorteio antigo; devolve null para regimes sem partidos
function partyElection(kid, day, notifications) {
  const G = Gov(); const st = G.ensureState(kid); const P = Cat.PROFILES[st.gov_key]; if (!Cat.PARTY_GOVS.has(st.gov_key)) return null; fillParties(kid);
  const ex = jget(st.extra_json, {}); const promises = ex.promises || []; const me0 = db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ? AND is_player = 1').get(kid); const pnotes = [];
  for (const t of promises) { const ok = PROMISES[t].check(kid); db.prepare('UPDATE gov_parties SET popularity = MAX(3, MIN(80, popularity + ?)) WHERE id = ?').run(ok ? 3 : -6, me0.id); if (!ok) G.applyFx(kid, { legit: -2 }, day); pnotes.push(`${ok ? '✅' : '❌'} ${PROMISES[t].name}`); }
  G.updatePartiesPublic(kid); const ps = db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ?').all(kid);
  const sc = ps.map(p => ({ p, s: Math.max(1, p.popularity * (0.6 + p.charisma / 250) + p.campaign_bonus - (p.scandal ? 8 : 0) + gauss() * 4) })); const tot = sc.reduce((a, x) => a + x.s, 0);
  sc.forEach(x => { x.pct = x.s / tot * 100; });
  // cadeiras proporcionais (maiores restos)
  const raw = sc.map(x => x.pct); const seats = raw.map(Math.floor); let left = 100 - seats.reduce((a, b) => a + b, 0); raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { seats[i]++; left--; } });
  sc.forEach((x, i) => { db.prepare('UPDATE gov_parties SET seats = ?, campaign_bonus = 0, scandal = 0 WHERE id = ?').run(seats[i], x.p.id); x.seats = seats[i]; });
  const winner = sc.reduce((a, b) => (b.s > a.s ? b : a)); const coalSeats = sc.filter(x => x.p.is_player || x.p.in_coalition).reduce((a, x) => a + x.seats, 0);
  const incumbentWon = EXEC_BY_WINNER.has(st.gov_key) ? !!winner.p.is_player : coalSeats >= 50;
  ex.promises = []; db.prepare('UPDATE gov_state SET extra_json = ?, last_election_day = ? WHERE kingdom_id = ?').run(JSON.stringify(ex), day, kid);
  if (!incumbentWon) { db.prepare('UPDATE gov_parties SET in_coalition = 0 WHERE kingdom_id = ? AND is_player = 0').run(kid); db.prepare('UPDATE gov_state SET opposition = 1, opposition_until = ? WHERE kingdom_id = ?').run(day + P.election.term * YEAR_DAYS, kid); G.applyFx(kid, { legit: -8 }, day); }
  else { db.prepare('UPDATE gov_state SET opposition = 0, opposition_until = 0 WHERE kingdom_id = ?').run(kid); G.applyFx(kid, { legit: 4 }, day); }
  try { require('./govBudget').ensureBudget(kid); } catch (_e) { __kotDev(_e); /* noop */ }
  const cands = sc.sort((a, b) => b.pct - a.pct).slice(0, 3).map(x => ({ name: x.p.candidate || x.p.leader, party: x.p.name, incumbent: !!x.p.is_player, pct: Math.round(x.pct), score: x.s }));
  const summary = sc.map(x => `${x.p.name.replace('Partido ', '')} ${Math.round(x.pct)}% (${x.seats} cad.)`).join(' · ') + (pnotes.length ? ` · Promessas: ${pnotes.join('; ')}` : '');
  G.invalidateMods(kid); return { candidates: cands, winnerName: winner.p.candidate || winner.p.leader, incumbentWon, summary, coalSeats };
}

// ---------------------------------------------------------------- Constituição
const ELECT_GOVS = new Set([...Cat.PARTY_GOVS, 'democracia_direta']);
const ART = {
  mandato: { name: 'Duração do mandato', icon: '📅', govs: ELECT_GOVS, def: 'medio', opts: { curto: { label: '3 anos', term: 3, fx: { part: 3 }, likes: { povo: 8, elites: -4 }, tags: ['participacao'] }, medio: { label: '4 anos', term: 4, fx: {}, likes: {}, tags: [] }, longo: { label: '6 anos', term: 6, fx: { centr: 4 }, likes: { elites: 6, povo: -6 }, tags: ['ordem'] } } },
  reeleicao: { name: 'Reeleição', icon: '🔁', govs: ELECT_GOVS, def: 'uma_vez', opts: { livre: { label: 'Sem limite', fx: { centr: 4, lib: -2 }, likes: { elites: 4, povo: -4 }, tags: ['ordem'] }, uma_vez: { label: 'Uma vez', fx: {}, likes: {}, tags: [] }, proibida: { label: 'Proibida', fx: { part: 2, centr: -3 }, likes: { povo: 6, elites: -4 }, tags: ['reformas', 'participacao'] } } },
  sufragio: { name: 'Direito de voto', icon: '🗳️', govs: ELECT_GOVS, def: 'universal', opts: { universal: { label: 'Universal', fx: { part: 4 }, likes: { povo: 10, elites: -6 }, tags: ['participacao', 'liberdade'] }, censitario: { label: 'Censitário (só proprietários)', fx: { part: -6, legit: -2 }, g: { nobres: 6, comerciantes: 6, trabalhadores: -8, camponeses: -8 }, likes: { elites: 10, economicos: 6, povo: -12 }, tags: ['ordem'] } } },
  imprensa: { name: 'Liberdade de imprensa', icon: '📰', govs: null, def: 'regulada', opts: { livre: { label: 'Livre', fx: { lib: 8, legit: 1 }, likes: { povo: 6, tecnicos: 6, elites: -4 }, tags: ['liberdade'] }, regulada: { label: 'Regulada', fx: {}, likes: {}, tags: [] }, controlada: { label: 'Controlada pelo Estado', fx: { lib: -10, stab: 2 }, g: { intelectuais: -6 }, likes: { militares: 4, povo: -6, tecnicos: -6 }, tags: ['ordem'] } } },
  poder_militar: { name: 'Poder militar', icon: '🎖️', govs: null, def: 'misto', opts: { civil: { label: 'Controle civil das forças armadas', armyMult: 0.85, g: { militares: -6 }, likes: { militares: -10, povo: 5 }, tags: ['reformas'] }, misto: { label: 'Comando misto', armyMult: 1, likes: {}, tags: [] }, militar: { label: 'Comando autônomo dos militares', armyMult: 1.25, g: { militares: 8 }, centr: 0, likes: { militares: 10, povo: -5 }, tags: ['exercito'] } } },
  estado_religiao: { name: 'Religião e Estado', icon: '⛪', govs: null, def: 'estado', opts: { laico: { label: 'Estado laico', fx: { lib: 4 }, g: { religiosos: -8, intelectuais: 5 }, likes: { clero: -12, tecnicos: 6 }, tags: ['liberdade', 'reformas'] }, estado: { label: 'Religião de Estado reconhecida', fx: {}, likes: {}, tags: [] }, teocratico: { label: 'Leis ditadas pela doutrina', fx: { lib: -5, stab: 1 }, g: { religiosos: 10, intelectuais: -5 }, likes: { clero: 12, tecnicos: -6 }, tags: ['ordem'] } } },
  federalismo: { name: 'Distribuição de poder', icon: '🗺️', govs: new Set(['federacao', 'imperio', 'anarquia', 'monarquia_constitucional', 'republica']), def: 'equilibrado', opts: { central: { label: 'Poder centralizado', fx: { centr: 8 }, region: { aut: -10 }, likes: { regioes: -10, elites: 3 }, tags: ['ordem'] }, equilibrado: { label: 'Equilibrado', fx: {}, likes: {}, tags: [] }, regional: { label: 'Regiões fortes', fx: { centr: -8 }, region: { aut: 10, loy: 4 }, likes: { regioes: 10, elites: -3 }, tags: ['participacao'] } } },
  veto: { name: 'Poder de veto do chefe de governo', icon: '🚫', govs: new Set(['presidencialismo', 'semipresidencialismo', 'monarquia_constitucional', 'republica']), def: 'forte', opts: { forte: { label: 'Veto forte', fx: { centr: 3 }, apprBonus: 5, likes: { elites: 3 }, tags: ['ordem'] }, fraco: { label: 'Veto fraco', fx: { centr: -3 }, apprBonus: -5, likes: { povo: 3 }, tags: ['participacao'] } } },
};
function constOf(kid) { const st = Gov().ensureState(kid); const ex = jget(st.extra_json, {}); return ex.const || {}; }
function currentOpt(kid, art) { const c = constOf(kid); return c[art] || ART[art].def; }
function constEffects(kid) { const out = { term: null, armyMult: 1, apprBonus: 0 }; for (const [k, a] of Object.entries(ART)) { const o = a.opts[currentOpt(kid, k)]; if (!o) continue; if (o.term && a.govs && a.govs.has(db.prepare('SELECT government g FROM kingdoms WHERE id = ?').get(kid).g)) out.term = o.term; if (o.armyMult) out.armyMult *= o.armyMult; if (o.apprBonus) out.apprBonus += o.apprBonus; } return out; }
function availableArticles(gov) { return Object.entries(ART).filter(([, a]) => !a.govs || a.govs.has(gov)).map(([k]) => k); }

// ---------------------------------------------------------------- propostas com pesquisa
const TOPICS = { imposto_baixo: { title: 'Reduzir impostos', likes: { povo: 10, economicos: 6 } }, obra_publica: { title: 'Grande obra pública', likes: { povo: 8, tecnicos: 4 } }, defesa: { title: 'Fortalecer a defesa', likes: { militares: 10, povo: -3 } } };
function support(kid, prop) {
  const G = Gov(); const st = G.ensureState(kid); const gov = st.gov_key; const P = Cat.PROFILES[gov]; const A = P.approval; const pil = G.pillars(kid);
  const likes = prop.kind === 'constituicao' ? (ART[prop.key].opts[prop.option].likes || {}) : (TOPICS[prop.option] || { likes: {} }).likes; const tags = prop.kind === 'constituicao' ? (ART[prop.key].opts[prop.option].tags || []) : [];
  let base; const blocs = [];
  if (prop.kind === 'referendo') { base = pil.povo + (st.participation - 50) * 0.3 + Object.entries(likes).reduce((a, [pk, v]) => a + (pk === 'povo' ? v : 0), 0); blocs.push({ name: 'Eleitorado', stance: `${Math.round(clamp(base))}% a favor` }); return { share: clamp(base, 0, 100), blocs, threshold: 50, body: 'Votação Popular' }; }
  const ap = G.approvalPct(kid, 'constituicao'); const apBase = ap ? ap.pct : 60; let pillarBased = apBase; if (A) { for (const [pk, w] of Object.entries(A.pillars)) pillarBased += w * (likes[pk] || 0); } pillarBased = clamp(pillarBased, 0, 100);
  if (A && A.parliament && Cat.PARTY_GOVS.has(gov)) {
    let seatSup = 0; for (const p of db.prepare('SELECT * FROM gov_parties WHERE kingdom_id = ?').all(kid)) { const pl = jget(p.planks_json, []); const al = tags.reduce((a, t) => a + (pl.includes(t) ? 1 : 0), 0); const sp = clamp(p.relation * 0.6 + al * 14 + 18 + (p.in_coalition || p.is_player ? 14 : 0) - (pillarBased < 40 ? 6 : 0), 0, 100); seatSup += p.seats * sp / 100; blocs.push({ name: p.name, seats: p.seats, stance: sp >= 60 ? 'a favor' : sp >= 40 ? 'indeciso' : 'contra', pct: Math.round(sp) }); }
    return { share: clamp(seatSup * 0.7 + pillarBased * 0.3, 0, 100), blocs, threshold: 60, body: A.body };
  }
  if (A) for (const [pk, w] of Object.entries(A.pillars)) blocs.push({ name: Cat.PILLARS.find(x => x.key === pk).name, stance: `${Math.round(clamp(pil[pk] + (likes[pk] || 0)))}% de apoio`, weight: Math.round(w * 100) });
  return { share: pillarBased, blocs, threshold: 60, body: A ? A.body : null };
}
function proposeConst(kid, art, option) {
  const G = Gov(); const st = G.ensureState(kid); const gov = st.gov_key; if (!ART[art] || !availableArticles(gov).includes(art)) throw new Error('Este artigo não existe no seu regime.'); const o = ART[art].opts[option]; if (!o) throw new Error('Alternativa inválida.');
  if (currentOpt(kid, art) === option) throw new Error('Esta já é a regra em vigor.'); if (gov === 'teocracia' && art === 'estado_religiao' && option === 'laico') throw new Error('Uma teocracia não pode ser laica: mude o regime primeiro.');
  const day = kDay(kid); const recent = db.prepare("SELECT opened_day d FROM gov_proposals WHERE kingdom_id = ? AND kind = 'constituicao' AND key = ? ORDER BY id DESC LIMIT 1").get(kid, art); if (recent && day - recent.d < 40) throw new Error(`Este artigo foi votado há pouco. Espere ${40 - (day - recent.d)} dia(s).`);
  if (db.prepare("SELECT 1 FROM gov_proposals WHERE kingdom_id = ? AND status = 'aberta'").get(kid)) throw new Error('Já existe uma proposta em votação: conclua-a antes.');
  const lim = Cat.PROFILES[gov].approval; const needsBody = lim && lim.cats.includes('constituicao'); const cap = needsBody ? 15 : 25;
  if (st.capital < cap) throw new Error(`Capital político insuficiente (${Math.floor(st.capital)}/${cap}).`); db.prepare('UPDATE gov_state SET capital = capital - ? WHERE kingdom_id = ?').run(cap, kid);
  if (!needsBody) { const roll = ri(1, 100); const ch = clamp(Math.round(80 + (st.legitimacy - 50) * 0.2), 40, 95); if (roll > ch) { G.applyFx(kid, { legit: -3 }, day); return { ok: false, message: `📖 Decreto constitucional barrado pela resistência dos aliados do regime (sorteio ${roll} > ${ch}%).` }; } adopt(kid, art, option, day); return { ok: true, direct: true, message: `📖 O governante emendou a Constituição por decisão própria: ${ART[art].name} → ${o.label}. Legitimidade −2 (arbitrariedade).` , legit: -2 }; }
  const r = db.prepare("INSERT INTO gov_proposals (kingdom_id, kind, key, option, title, opened_day) VALUES (?, 'constituicao', ?, ?, ?, ?)").run(kid, art, option, `${ART[art].name}: ${o.label}`, day);
  return { ok: true, id: r.lastInsertRowid, message: `📖 Proposta aberta: ${ART[art].name} → ${o.label}. Exige 60% de apoio. Encomende pesquisas e vote quando estiver pronto.` };
}
function proposeReferendum(kid, topic) {
  const G = Gov(); const st = G.ensureState(kid); if (st.gov_key !== 'democracia_direta') throw new Error('Referendos por proposta são do regime de democracia direta.'); if (!TOPICS[topic]) throw new Error('Tema inválido.');
  if (db.prepare("SELECT 1 FROM gov_proposals WHERE kingdom_id = ? AND status = 'aberta'").get(kid)) throw new Error('Já existe uma proposta em votação: conclua-a antes.');
  if (st.capital < 25) throw new Error(`Capital político insuficiente (${Math.floor(st.capital)}/25).`); const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (gold < 300) throw new Error('Faltam 💰 300.');
  db.prepare('UPDATE gov_state SET capital = capital - 25 WHERE kingdom_id = ?').run(kid); db.prepare('UPDATE resources SET gold = gold - 300 WHERE kingdom_id = ?').run(kid);
  const r = db.prepare("INSERT INTO gov_proposals (kingdom_id, kind, key, option, title, opened_day) VALUES (?, 'referendo', 'referendo', ?, ?, ?)").run(kid, topic, `Referendo: ${TOPICS[topic].title}`, kDay(kid)); return { ok: true, id: r.lastInsertRowid, message: `🗳️ Referendo convocado: ${TOPICS[topic].title}. Maioria simples decide.` };
}
function adopt(kid, art, option, day) {
  const G = Gov(); const o = ART[art].opts[option]; const st = G.ensureState(kid); const ex = jget(st.extra_json, {}); ex.const = { ...(ex.const || {}), [art]: option }; db.prepare('UPDATE gov_state SET extra_json = ? WHERE kingdom_id = ?').run(JSON.stringify(ex), kid);
  G.applyFx(kid, { ...(o.fx || {}), g: o.g, region: o.region }, day); if (art === 'estado_religiao' && option === 'laico') { try { db.prepare('UPDATE religions SET is_state = 0 WHERE kingdom_id = ?').run(kid); } catch (_e) { __kotDev(_e); /* noop */ } } G.invalidateMods(kid);
}
function poll(kid, id) {
  const pr = db.prepare("SELECT * FROM gov_proposals WHERE id = ? AND kingdom_id = ? AND status = 'aberta'").get(id, kid); if (!pr) throw new Error('Proposta não encontrada ou já votada.');
  const polls = jget(pr.polls_json, []); if (polls.length >= 3) throw new Error('Já foram feitas 3 pesquisas.'); const cost = 300 * (polls.length + 1); const gold = db.prepare('SELECT gold FROM resources WHERE kingdom_id = ?').get(kid).gold; if (gold < cost) throw new Error(`Esta pesquisa custa 💰 ${cost} (faltam ${Math.ceil(cost - gold)}).`);
  db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(cost, kid); const margin = [10, 7, 4][polls.length]; const s = support(kid, pr); const est = Math.round(clamp(s.share + gauss() * margin, 0, 100));
  polls.push({ estimate: est, margin, day: kDay(kid), cost }); db.prepare('UPDATE gov_proposals SET polls_json = ? WHERE id = ?').run(JSON.stringify(polls), id);
  return { ok: true, message: `📊 Pesquisa ${polls.length}: ${est}% a favor (margem de erro ±${margin}). Mínimo para aprovar: ${s.threshold}%.`, estimate: est, margin, blocs: s.blocs };
}
function vote(kid, id) {
  const G = Gov(); const pr = db.prepare("SELECT * FROM gov_proposals WHERE id = ? AND kingdom_id = ? AND status = 'aberta'").get(id, kid); if (!pr) throw new Error('Proposta não encontrada ou já votada.');
  const s = support(kid, pr); const share = Math.round(clamp(s.share + gauss() * 5, 0, 100) * 10) / 10; const passed = share >= s.threshold; const st = G.ensureState(kid); const turnout = Math.round(clamp(55 + (st.participation - 50) * 0.4, 20, 95)); const day = kDay(kid);
  if (pr.kind === 'constituicao') { if (passed) { adopt(kid, pr.key, pr.option, day); } else G.applyFx(kid, { legit: -3 }, day); }
  else { const dec = require('./govDecrees').DECREE_BY_KEY.referendo; const topic = dec.options.find(o => o.key === pr.option); G.applyFx(kid, passed ? topic.good : topic.bad, day); }
  const res = { share, threshold: s.threshold, passed, turnout, blocs: s.blocs, body: s.body }; db.prepare("UPDATE gov_proposals SET status = ?, result_json = ? WHERE id = ?").run(passed ? 'aprovada' : 'rejeitada', JSON.stringify(res), id);
  db.prepare('INSERT INTO gov_history (kingdom_id, day, icon, title) VALUES (?,?,?,?)').run(kid, day, passed ? '📖' : '🚫', `${pr.title}: ${passed ? 'APROVADA' : 'REJEITADA'} com ${share}% (mínimo ${s.threshold}%).`);
  return { ok: passed, message: `${passed ? '✅' : '❌'} ${pr.title}: ${share}% a favor (mínimo ${s.threshold}%) — ${passed ? 'APROVADA' : 'REJEITADA'}. Comparecimento ${turnout}%.`, result: res };
}

function view(kid) {
  const G = Gov(); const st = G.ensureState(kid); const gov = st.gov_key; const P = Cat.PROFILES[gov]; const ci = campaignInfo(kid);
  const arts = availableArticles(gov).map(k => { const a = ART[k]; return { key: k, name: a.name, icon: a.icon, current: currentOpt(kid, k), options: Object.entries(a.opts).map(([ok, o]) => ({ key: ok, label: o.label, effects: [o.fx && o.fx.centr ? `centralização ${o.fx.centr > 0 ? '+' : ''}${o.fx.centr}` : '', o.fx && o.fx.lib ? `liberdade ${o.fx.lib > 0 ? '+' : ''}${o.fx.lib}` : '', o.fx && o.fx.part ? `participação ${o.fx.part > 0 ? '+' : ''}${o.fx.part}` : '', o.term ? `mandato ${o.term} anos` : '', o.armyMult ? `exército ×${o.armyMult}` : '', o.apprBonus ? `aprovação ${o.apprBonus > 0 ? '+' : ''}${o.apprBonus}` : ''].filter(Boolean).join(' · ') })) }; });
  const props = db.prepare('SELECT * FROM gov_proposals WHERE kingdom_id = ? ORDER BY id DESC LIMIT 8').all(kid).map(p => ({ id: p.id, kind: p.kind, title: p.title, status: p.status, polls: jget(p.polls_json, []), result: jget(p.result_json, null), nextPollCost: 300 * (jget(p.polls_json, []).length + 1) }));
  return { campaign: ci ? { ...ci, actions: Object.entries(CAMP).map(([k, a]) => ({ key: k, name: a.name, desc: a.desc, cost: a.cost })), promiseTypes: Object.entries(PROMISES).map(([k, p]) => ({ key: k, name: p.name })) } : null,
    constitution: arts, proposals: props, topics: gov === 'democracia_direta' ? Object.entries(TOPICS).map(([k, t]) => ({ key: k, title: t.title })) : [], needsBody: !!(P.approval && P.approval.cats.includes('constituicao')), planks: PLANKS };
}
module.exports = { vacateParty, PLANKS, ART, fillParties, tickParties, negotiate, campaignAction, promise, partyElection, campaignInfo, proposeConst, proposeReferendum, poll, vote, constEffects, view, currentOpt };
