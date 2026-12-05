require('../database/dev');
// game/govWorld.js — Etapa 36: organização militar por regime, caminhos de vitória por governo,
// reinos de IA com governos próprios e regras de sucessão integradas ao regime.

const db = require('../database/db');
const Cat = require('./govCatalog');
const GovList = require('./governmentsCatalog');
const Gov = () => require('./govEngine');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const rnd = Math.random; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const YEAR_DAYS = 80; const Y = (n) => Math.round(n * 365 / 400); // n anos reais -> anos de 400 dias (Etapa 46)
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;

// ---------------------------------------------------------------- organização militar
const MIL = {
  democracia_direta: { name: 'Voluntários cidadãos', icon: '🧑‍🌾', cost: 0.9, upkeep: 0.8, power: 0.95, desc: 'Soldados se apresentam por votação: baratos, mas pouco preparados.' },
  democracia_representativa: { name: 'Exército profissional civil', icon: '🎖️', cost: 1, upkeep: 1, power: 1, desc: 'Orçamento militar sujeito ao parlamento.' },
  presidencialismo: { name: 'Forças armadas do Executivo', icon: '🎖️', cost: 1, upkeep: 1, power: 1.02, desc: 'O presidente comanda, o Legislativo financia.' },
  parlamentarismo: { name: 'Exército parlamentar', icon: '🎖️', cost: 1, upkeep: 0.95, power: 1, desc: 'Ministério da Guerra de coalizão.' },
  semipresidencialismo: { name: 'Comando dividido', icon: '🎖️', cost: 1, upkeep: 1, power: 1, desc: 'Presidente (defesa) e gabinete (orçamento).' },
  ditadura: { name: 'Conscrição e alto comando', icon: '⭐', cost: 0.7, upkeep: 1, power: 1.05, desc: 'Recrutamento forçado: soldados baratos e comando centralizado.' },
  totalitarismo: { name: 'Mobilização total', icon: '🚩', cost: 0.6, upkeep: 1, power: 1.08, desc: 'A sociedade inteira serve às armas — a um custo social alto.' },
  monarquia_absoluta: { name: 'Guarda real e vassalos', icon: '👑', cost: 1, upkeep: 1.05, power: 1.05, desc: 'Comando ligado à Coroa e à corte.' },
  monarquia_constitucional: { name: 'Exército da Coroa e do Parlamento', icon: '🎖️', cost: 1.05, upkeep: 1, power: 1, desc: 'Comando real, verba parlamentar.' },
  monarquia_eletiva: { name: 'Hostes dos eleitores', icon: '🏰', cost: 1, upkeep: 1, power: 1, desc: 'Cada eleitor traz seus homens.' },
  aristocracia: { name: 'Levas feudais', icon: '🛡️', cost: 0.8, upkeep: 0.9, power: 1, desc: 'Casas nobres fornecem tropas baratas e leais a elas.' },
  plutocracia: { name: 'Mercenários contratados', icon: '💰', cost: 1.25, upkeep: 1.2, power: 1, desc: 'Quem tem dinheiro contrata guerreiros — caro, mas rápido.' },
  teocracia: { name: 'Ordens militares sagradas', icon: '⚔️', cost: 1, upkeep: 1, power: 1.1, desc: 'Fervor doutrinário fortalece o combate.' },
  tecnocracia: { name: 'Corpo técnico-militar', icon: '📐', cost: 1.2, upkeep: 1, power: 1.12, desc: 'Logística e tecnologia: poucos, melhores e mais caros.' },
  cleptocracia: { name: 'Guarda pretoriana', icon: '🕸️', cost: 1.1, upkeep: 1.15, power: 0.95, desc: 'Leal a quem paga — e desvia parte da verba.' },
  republica: { name: 'Milícia de cidadãos', icon: '🏛️', cost: 1, upkeep: 1, power: 1, desc: 'Serviço cívico regulado pelo Senado.' },
  federacao: { name: 'Contingentes regionais', icon: '🗺️', cost: 1, upkeep: 0.95, power: 0.98, desc: 'Forças estaduais e federais com competências distintas.' },
  anarquia: { name: 'Milícias comunitárias', icon: '🛡️', cost: 0.7, upkeep: 0.7, power: 0.9, desc: 'Defesa organizada por comunidades e pactos.' },
  imperio: { name: 'Legiões imperiais', icon: '🦅', cost: 1, upkeep: 1.05, power: 1.12, desc: 'Estruturas para fronteiras, províncias e territórios conquistados.' },
};
const milOf = (gov) => MIL[gov] || MIL.monarquia_absoluta;
const govOf = (kid) => db.prepare('SELECT government g FROM kingdoms WHERE id = ?').get(kid).g;
const milCost = (kid) => milOf(govOf(kid)).cost;
const milUpkeep = (kid) => milOf(govOf(kid)).upkeep;
function milPower(kid) { const m = milOf(govOf(kid)); let loy = 0.85 + 0.3 * (Gov().pillars(kid).militares || 50) / 100; return m.power * loy; }
function militaryView(kid) { const g = govOf(kid); const m = milOf(g); const L = Gov().limits(kid); const pil = Gov().pillars(kid); return { ...m, powerNow: Math.round(milPower(kid) * 100) / 100, loyalty: Math.round(pil.militares), armyCap: L.armyCap, armyPct: L.armyPct, key: g }; }

// ---------------------------------------------------------------- caminho de vitória do regime
const V = (name, icon, desc, reqs) => ({ name, icon, desc, holdDays: 120, reqs: [[`Chegar ao ano ${Y(35)} de reinado`, 'years', Y(35)], ['Erguer 4 Grandes Obras', 'projectsBuilt', 4], ...reqs] });
const VICTORY = {
  democracia_direta: V('República dos Cidadãos', '🗳️', 'Participação, legitimidade e mobilização popular em seu auge.', [['Participação popular 85', 'part', 85], ['Legitimidade 80', 'legit', 80], ['Estabilidade 65', 'stab', 65]]),
  democracia_representativa: V('Democracia Consolidada', '🏛️', 'Instituições duradouras, liberdade e baixa corrupção.', [['Legitimidade 75', 'legit', 75], ['Liberdade política 75', 'lib', 75], ['Corrupção até 15', 'corr', 15, 'lte'], ['Estabilidade 65', 'stab', 65]]),
  presidencialismo: V('Nação Governável', '🎖️', 'O programa nacional é executado com equilíbrio institucional.', [['Legitimidade 70', 'legit', 70], ['Estabilidade 70', 'stab', 70], ['População 60.000', 'pop', 60000], ['Corrupção até 20', 'corr', 20, 'lte']]),
  parlamentarismo: V('Gabinete Duradouro', '🎩', 'Maioria sólida e continuidade governamental.', [['Cadeiras da coalizão 55', 'seats', 55], ['Legitimidade 70', 'legit', 70], ['Estabilidade 68', 'stab', 68], ['Corrupção até 20', 'corr', 20, 'lte']]),
  semipresidencialismo: V('Poderes em Equilíbrio', '⚖️', 'Presidente e parlamento governam em harmonia.', [['Legitimidade 72', 'legit', 72], ['Estabilidade 68', 'stab', 68], ['Corrupção até 15', 'corr', 15, 'lte']]),
  ditadura: V('Regime Inabalável', '⭐', 'Controle total das forças que sustentam o poder.', [['Apoio militar 75', 'p_militares', 75], ['Estabilidade 70', 'stab', 70], ['Centralização 85', 'centr', 85], ['Legitimidade 50', 'legit', 50]]),
  totalitarismo: V('Estado Total', '🚩', 'Mobilização e controle institucional completos.', [['Participação 70', 'part', 70], ['Centralização 92', 'centr', 92], ['Estabilidade 70', 'stab', 70]]),
  monarquia_absoluta: V('Coroa Eterna', '👑', 'Corte, nobreza e clero unidos em torno do trono.', [['Apoio das elites 75', 'p_elites', 75], ['Apoio do clero 65', 'p_clero', 65], ['Legitimidade 70', 'legit', 70], ['Estabilidade 70', 'stab', 70]]),
  monarquia_constitucional: V('Monarquia Exemplar', '📖', 'Dinastia e instituições em equilíbrio.', [['Legitimidade 80', 'legit', 80], ['Liberdade política 70', 'lib', 70], ['Estabilidade 70', 'stab', 70]]),
  monarquia_eletiva: V('Trono Aclamado', '🗳️', 'Os eleitores sustentam a dinastia.', [['Apoio das elites 75', 'p_elites', 75], ['Legitimidade 72', 'legit', 72], ['Estabilidade 65', 'stab', 65]]),
  aristocracia: V('Casas Unidas', '🏰', 'A nobreza governa em harmonia.', [['Apoio das elites 78', 'p_elites', 78], ['Estabilidade 68', 'stab', 68], ['Legitimidade 65', 'legit', 65]]),
  plutocracia: V('Império Mercantil', '💰', 'Domínio econômico e influência comercial.', [['Apoio econômico 78', 'p_economicos', 78], ['Ouro 12.000', 'gold', 12000], ['5 rotas comerciais', 'tradeRoutes', 5]]),
  teocracia: V('Cidade de Deus', '⛪', 'Uma só fé, um só povo.', [['Fiéis na religião de Estado 85%', 'religionShare', 85], ['Apoio do clero 78', 'p_clero', 78], ['Legitimidade 70', 'legit', 70]]),
  tecnocracia: V('República da Razão', '🔬', 'Ciência e eficiência no auge.', [['120 tecnologias', 'techs', 120], ['Apoio dos técnicos 78', 'p_tecnicos', 78], ['Conhecimento 800', 'knowledge', 800]]),
  cleptocracia: V('Rede Imortal', '🕸️', 'A rede de poder prospera sem ruir.', [['Corrupção 70 ou mais', 'corr', 70], ['Estabilidade 55', 'stab', 55], ['Legitimidade 45', 'legit', 45], ['Ouro 12.000', 'gold', 12000]]),
  republica: V('Res Publica Eterna', '🏛️', 'Instituições acima de qualquer pessoa.', [['Legitimidade 78', 'legit', 78], ['Corrupção até 12', 'corr', 12, 'lte'], ['Estabilidade 68', 'stab', 68]]),
  federacao: V('União Próspera', '🗺️', 'Regiões fortes, nação unida.', [['Apoio das regiões 78', 'p_regioes', 78], ['Lealdade regional média 70', 'regionLoyalty', 70], ['Estabilidade 68', 'stab', 68]]),
  anarquia: V('Federação das Comunas', '🌾', 'Cooperação voluntária entre comunidades livres.', [['Apoio das comunidades 75', 'p_regioes', 75], ['Participação 80', 'part', 80], ['Estabilidade 55', 'stab', 55]]),
  imperio: V('Pax Imperial Universal', '🦅', 'Muitos povos, um império integrado.', [['Apoio das províncias 68', 'p_regioes', 68], ['6 assentamentos', 'cities', 6], ['Estabilidade 65', 'stab', 65]]),
};
const victoryFor = (gov) => VICTORY[gov] || VICTORY.monarquia_absoluta;

// ---------------------------------------------------------------- reinos de IA com governos
const AI_POOL = { expansionista: ['imperio', 'monarquia_absoluta', 'ditadura', 'totalitarismo'], militarista: ['ditadura', 'totalitarismo', 'aristocracia', 'imperio'], mercantil: ['plutocracia', 'republica', 'federacao', 'democracia_representativa'], diplomatico: ['monarquia_constitucional', 'parlamentarismo', 'democracia_representativa', 'republica', 'federacao', 'semipresidencialismo'], isolacionista: ['teocracia', 'tecnocracia', 'monarquia_eletiva', 'anarquia', 'aristocracia', 'democracia_direta'] };
const CATG = { democratic: ['democracia_direta', 'democracia_representativa', 'presidencialismo', 'parlamentarismo', 'semipresidencialismo', 'republica', 'federacao'], monarchic: ['monarquia_absoluta', 'monarquia_constitucional', 'monarquia_eletiva', 'aristocracia'], authoritarian: ['ditadura', 'totalitarismo', 'cleptocracia'], theocratic: ['teocracia'], economic: ['plutocracia', 'tecnocracia'], decentral: ['anarquia'], imperial: ['imperio'] };
const catOf = (g) => Object.entries(CATG).find(([, l]) => l.includes(g))[0];
function compat(a, b) {
  const x = catOf(a), y = catOf(b); const sym = (p, q, v) => (x === p && y === q) || (x === q && y === p) ? v : null; let r;
  if (x === y) return x === 'authoritarian' ? 1 : x === 'imperial' ? 0 : 2;
  r = sym('democratic', 'authoritarian', -2); if (r !== null) return r; r = sym('democratic', 'monarchic', 0); if (r !== null) return r; r = sym('democratic', 'theocratic', -1); if (r !== null) return r; r = sym('democratic', 'economic', 1); if (r !== null) return r;
  r = sym('monarchic', 'authoritarian', 0); if (r !== null) return r; r = sym('monarchic', 'theocratic', 1); if (r !== null) return r; r = sym('economic', 'authoritarian', -1); if (r !== null) return r;
  if (x === 'imperial' || y === 'imperial') return -1; if (x === 'decentral' || y === 'decentral') return -1; return 0;
}
function aiGovernment(aiId) {
  const ai = db.prepare('SELECT id, personality, government FROM ai_kingdoms WHERE id = ?').get(aiId); if (!ai) return null; if (ai.government && Cat.PROFILES[ai.government]) return ai.government;
  const pool = AI_POOL[ai.personality] || AI_POOL.diplomatico; const g = pool[(ai.id * 7 + 3) % pool.length]; db.prepare('UPDATE ai_kingdoms SET government = ? WHERE id = ?').run(g, ai.id); return g;
}
const govInfo = (key) => { const g = GovList.getGovernment(key) || { name: key, icon: '🏛️' }; return { key, name: g.name, icon: g.icon }; };
function aiAggression(kid, aiId) {
  const ag = aiGovernment(aiId); const pg = govOf(kid); if (!ag) return 1; const c = catOf(ag); const pc = catOf(pg); let f = 1;
  if (c === 'authoritarian') f *= 1.25; if (c === 'imperial') f *= 1.3; if (c === 'decentral') f *= 0.6; if (c === 'theocratic' && pc !== 'theocratic') f *= 1.15;
  if (c === 'democratic' && pc === 'democratic') f *= 0.4; if (c === 'democratic') f *= 0.8; return Math.min(f, 1.6);
}
function decorateOverview(kid, o) { try { const pg = govOf(kid); for (const r of (o.relations || o.kingdoms || [])) { const key = aiGovernment(r.id || r.aiKingdomId); if (!key) continue; r.government = { ...govInfo(key), compat: compat(pg, key) }; } } catch (e) { console.error('decorate', e.message); } return o; }
function worldTick(kid, day, notifications) {
  const pg = govOf(kid);
  if (day % 10 === 0) { for (const ai of db.prepare('SELECT id FROM ai_kingdoms').all()) { const ag = aiGovernment(ai.id); const c = compat(pg, ag); if (c) { try { db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, MIN(100, trust + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(c * 0.08, kid, ai.id); } catch (_e) { __kotDev(_e); /* noop */ } } } }
  if (day % YEAR_DAYS === 0) {
    for (const ai of db.prepare('SELECT id, name, personality FROM ai_kingdoms').all()) {
      if (rnd() >= 0.035) continue; const old = aiGovernment(ai.id); const pool = Object.keys(Cat.PROFILES).filter(g => g !== old); const nw = pool[ri(0, pool.length - 1)];
      const how = catOf(old) === 'authoritarian' && catOf(nw) === 'democratic' ? 'uma revolução popular' : catOf(nw) === 'authoritarian' ? 'um golpe' : catOf(old) === 'monarchic' ? 'uma reforma' : 'uma crise política';
      db.prepare('UPDATE ai_kingdoms SET government = ? WHERE id = ?').run(nw, ai.id); const d = compat(pg, nw) - compat(pg, old);
      try { db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, MIN(100, trust + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(d * 3, kid, ai.id); } catch (_e) { __kotDev(_e); /* noop */ }
      const t = `🌍 ${ai.name} mudou de regime após ${how}: ${govInfo(old).name} → ${govInfo(nw).name}.`; notifications.push({ icon: '🌍', category: 'info', message: t }); db.prepare('INSERT INTO gov_history (kingdom_id, day, icon, title) VALUES (?,?,?,?)').run(kid, day, '🌍', t);
    }
  }
}
function recognize(kid, oldGov, newGov, notifications) { // reconhecimento internacional do novo regime
  for (const ai of db.prepare('SELECT id, name FROM ai_kingdoms').all()) { const ag = aiGovernment(ai.id); const d = (compat(newGov, ag) - compat(oldGov, ag)) * 3; if (d) { try { db.prepare('UPDATE diplomacy_relations SET trust = MAX(0, MIN(100, trust + ?)) WHERE kingdom_id = ? AND ai_kingdom_id = ?').run(d, kid, ai.id); } catch (_e) { __kotDev(_e); /* noop */ } } }
}
function worldView(kid) { const pg = govOf(kid); return db.prepare('SELECT id, name, personality FROM ai_kingdoms ORDER BY id').all().map(a => { const g = aiGovernment(a.id); return { id: a.id, name: a.name, personality: a.personality, government: govInfo(g), compat: compat(pg, g), aggression: Math.round(aiAggression(kid, a.id) * 100) / 100 }; }); }

// ---------------------------------------------------------------- sucessão integrada ao regime
function spawnCrisis(kid, kind, day, factors, notifications) { if (db.prepare("SELECT 1 FROM gov_crises WHERE kingdom_id = ? AND kind = ? AND status = 'pendente'").get(kid, kind)) return; const D = require('./govDecrees'); db.prepare('INSERT INTO gov_crises (kingdom_id, kind, day, deadline_day, factors_json) VALUES (?,?,?,?,?)').run(kid, kind, day, day + 25, JSON.stringify(factors)); notifications.push({ icon: D.CRISES[kind].icon, category: 'alert', message: `${D.CRISES[kind].icon} ${D.CRISES[kind].name}: ${factors.join('; ')}. Decida em 25 dias (aba Governo).` }); }
function onSuccession(kid, day, reason, notifications) {
  if (reason === 'eleicao') return; const G = Gov(); const st = G.ensureState(kid); const gov = st.gov_key; const pil = G.pillars(kid); const ex = jget(st.extra_json, {}); const hs = ex.heirSupport || 0; let msg = null;
  const hist = (t) => { db.prepare('INSERT INTO gov_history (kingdom_id, day, icon, title) VALUES (?,?,?,?)').run(kid, day, '👑', t); notifications.push({ icon: '👑', category: 'warning', message: t }); };
  if (['monarquia_absoluta', 'monarquia_constitucional', 'imperio', 'aristocracia'].includes(gov)) {
    const ch = clamp(Math.round(40 - (pil.elites - 50) * 0.5), 5, 55); if (rnd() * 100 < ch) { G.applyFx(kid, { legit: -4 }, day); spawnCrisis(kid, gov === 'imperio' ? 'rebeliao_provincial' : 'crise_sucessoria', day, [`apoio das elites ${Math.round(pil.elites)}`, 'herdeiro contestado'], notifications); hist(`Sucessão contestada: o novo governante enfrenta oposição das elites (${ch}% de risco).`); } else { G.applyFx(kid, { legit: pil.elites > 60 ? 3 : 0 }, day); hist('Sucessão tranquila: a corte aceitou o novo governante.'); }
  } else if (gov === 'monarquia_eletiva') {
    const ch = clamp(Math.round(35 + (pil.elites - 50) * 0.5 + (pil.clero - 50) * 0.2 + (pil.militares - 50) * 0.2 + hs), 10, 90); const roll = ri(1, 100);
    if (roll <= ch) { G.applyFx(kid, { legit: 4 }, day); hist(`Os eleitores confirmaram o herdeiro (sorteio ${roll} ≤ ${ch}%).`); } else { G.applyFx(kid, { legit: -12, stab: -8, g: { nobres: -10 } }, day); spawnCrisis(kid, 'crise_sucessoria', day, [`eleitores rejeitaram o herdeiro (sorteio ${roll} > ${ch}%)`, `apoio das elites ${Math.round(pil.elites)}`], notifications); hist(`Uma dinastia rival conquistou o apoio dos eleitores (sorteio ${roll} > ${ch}%).`); }
    ex.heirSupport = 0; db.prepare('UPDATE gov_state SET extra_json = ? WHERE kingdom_id = ?').run(JSON.stringify(ex), kid);
  } else if (['ditadura', 'totalitarismo', 'cleptocracia'].includes(gov)) {
    const ch = clamp(Math.round(40 + (pil.militares - 50) * 0.6 + (st.legitimacy - 50) * 0.2), 10, 90); const roll = ri(1, 100);
    if (roll <= ch) { G.applyFx(kid, { stab: -3 }, day); hist(`Luta de facções vencida: o sucessor foi aceito pelo aparato (sorteio ${roll} ≤ ${ch}%).`); } else { G.applyFx(kid, { stab: -12, legit: -10 }, day); spawnCrisis(kid, 'golpe_tentativa', day, [`luta pela sucessão (sorteio ${roll} > ${ch}%)`, `apoio militar ${Math.round(pil.militares)}`], notifications); hist(`A sucessão virou golpe: facções armadas disputam o poder (sorteio ${roll} > ${ch}%).`); }
  } else if (gov === 'teocracia') {
    const ch = clamp(Math.round(45 + (pil.clero - 50) * 0.7), 10, 92); const roll = ri(1, 100);
    if (roll <= ch) { G.applyFx(kid, { legit: 3 }, day); hist(`O conclave escolheu o novo líder espiritual (sorteio ${roll} ≤ ${ch}%).`); } else { G.applyFx(kid, { legit: -8, rel: 10 }, day); spawnCrisis(kid, 'crise_religiosa', day, [`conclave dividido (sorteio ${roll} > ${ch}%)`], notifications); hist(`O conclave terminou em cisma (sorteio ${roll} > ${ch}%).`); }
  }
}
module.exports = { MIL, milOf, milCost, milUpkeep, milPower, militaryView, VICTORY, victoryFor, aiGovernment, aiAggression, decorateOverview, worldTick, recognize, worldView, onSuccession, compat, govInfo };
