require('../database/dev');
// game/worldCity.js — Etapa 37: MARCOS DE BAIRRO (edifícios com história própria que cresce sozinha) e DECISÕES ÚNICAS DA CAPITAL
// (escolhas raras, com ramificações e consequências permanentes que alimentam outros sistemas).

const db = require('../database/db');
const Gov = () => require('./govEngine');
const Chains = () => require('./worldChains');
const PolCat = require('./politicsCatalog');
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rnd = Math.random; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)); const pick = (l) => l[ri(0, l.length - 1)];
const kDay = (kid) => db.prepare('SELECT current_day FROM kingdoms WHERE id = ?').get(kid).current_day;
const q1 = (sql, ...a) => { try { return db.prepare(sql).get(...a); } catch (_e) { __kotDev(_e); return null; } };
const qa = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (_e) { __kotDev(_e); return []; } };
const jget = (s, d) => { try { const v = JSON.parse(s); return v === null || v === undefined ? d : v; } catch (_e) { __kotDev(_e); return d; } };
const yearOf = (day) => Math.floor((day - 1) / 80) + 1; // ciclo de governo da cidade (80 dias), não o ano do calendário

// ---------------------------------------------------------------- marcos de bairro
const LM = {
  praca_mercado: { name: 'Praça do Mercado', icon: '🛍️', cost: 1500, fx: { goldPct: 2, happiness: 1 }, why: ['depois que as feiras itinerantes lotaram as ruas', 'quando os comerciantes pediram um lugar fixo para negociar', 'em honra a uma colheita farta'], lore: ['uma feira durou sete dias e ficou famosa', 'um mercador rico doou o chafariz', 'um leilão de relíquias atraiu estrangeiros'] },
  mosteiro: { name: 'Mosteiro', icon: '⛪', cost: 1800, fx: { stability: 1, happiness: 1 }, why: ['para cumprir a promessa de um velho devoto', 'depois de um milagre atribuído a um ermitão'], lore: ['monges copiaram um livro raro', 'um peregrino foi curado à porta do mosteiro', 'uma disputa de doutrina agitou os claustros'] },
  biblioteca: { name: 'Biblioteca', icon: '📚', cost: 2200, fx: { researchPct: 6 }, why: ['a partir da coleção de um erudito falecido', 'depois que pergaminhos foram salvos de um incêndio'], lore: ['um erudito estrangeiro decifrou um manuscrito antigo', 'um incêndio ameaçou os livros, mas foram salvos', 'copistas terminaram a grande enciclopédia'] },
  ponte_velha: { name: 'Ponte Velha', icon: '🌉', cost: 1700, fx: { goldPct: 1.5, foodPct: 1 }, why: ['depois que a cheia levou a antiga travessia', 'para unir os dois lados da cidade'], lore: ['uma cheia testou a ponte e ela resistiu', 'enamorados passaram a trocar promessas sobre ela', 'caravanas a elogiaram em cartas ao exterior'] },
  forja_real: { name: 'Forja Real', icon: '🔥', cost: 2000, fx: { goldPct: 1, armyPct: 3 }, why: ['para armar as tropas com aço da região', 'depois que um mestre ferreiro chegou do exterior'], lore: ['uma espada lendária foi forjada ali', 'um acidente com a fornalha assustou a vizinhança', 'ferreiros rivais disputaram um torneio'] },
  teatro: { name: 'Teatro', icon: '🎭', cost: 1600, fx: { happiness: 3 }, why: ['para dar ao povo uma noite de alegria', 'após o sucesso de uma trupe de viajantes'], lore: ['uma peça satírica irritou a nobreza', 'a estreia de uma tragédia emocionou a cidade', 'um ator virou lenda'] },
  observatorio: { name: 'Observatório', icon: '🔭', cost: 2400, fx: { researchPct: 4, stability: 0.5 }, why: ['para acompanhar o cometa que cruzou o céu', 'a pedido dos astrônomos da corte'], lore: ['um eclipse foi previsto com precisão', 'um astrônomo anunciou uma estrela nova', 'o povo temeu um presságio e o observatório o acalmou'] },
  torre_relogio: { name: 'Torre do Relógio', icon: '🕰️', cost: 1400, fx: { stability: 1.5 }, why: ['para organizar o dia de trabalho', 'após uma festa que terminou em confusão por falta de hora'], lore: ['o relógio parou numa data histórica', 'o sino salvou a cidade avisando de um ataque', 'um relojoeiro genial a consertou'] },
  hospital: { name: 'Hospital', icon: '🏥', cost: 2100, fx: { happiness: 2 }, why: ['depois de uma epidemia que marcou a cidade', 'por doação de uma família enlutada'], lore: ['uma médica descobriu um tratamento novo', 'o hospital abrigou feridos de uma guerra', 'um surto foi contido a tempo'] },
  arena: { name: 'Arena', icon: '🏟️', cost: 2300, fx: { happiness: 2, armyPct: 2 }, why: ['para treinar guerreiros e entreter o povo', 'a pedido dos generais'], lore: ['um campeão invicto conquistou a multidão', 'uma luta terminou em tumulto', 'um torneio atraiu cavaleiros de outros reinos'] },
};
const GENERIC_LORE = [
  ['recebeu a visita de um nobre estrangeiro', 6, 0], ['sediou um grande festival', 8, 150], ['foi palco de uma lenda que o povo conta até hoje', 10, 0], ['sofreu um incêndio e foi reconstruído com orgulho', -5, -200], ['foi retratado por um artista famoso', 7, 0], ['virou ponto de encontro de conspiradores', -6, 0], ['ganhou uma inscrição em ouro da corte', 9, -100],
];
const TIER_AT = [20, 50, 90];
const tierOf = (fame) => TIER_AT.filter(t => fame >= t).length;
function nameFor(key, kid) {
  const p = PolCat.randomPerson ? PolCat.randomPerson() : { name: 'Aldric' }; const first = p.name.split(' ')[0];
  return { praca_mercado: `Praça ${first}`, mosteiro: `Mosteiro de São ${first}`, biblioteca: `Biblioteca de ${first}`, ponte_velha: `Ponte de ${first}`, forja_real: `Forja de ${first}`, teatro: `Teatro ${first}`, observatorio: `Observatório de ${first}`, torre_relogio: `Torre do Relógio de ${first}`, hospital: `Hospital ${first}`, arena: `Arena de ${first}` }[key];
}
function buildLandmark(kid, key, settlementId) {
  const d = LM[key]; if (!d) throw new Error('Marco desconhecido.'); const day = kDay(kid);
  const cap = q1('SELECT id FROM settlements WHERE kingdom_id = ? AND is_capital = 1', kid); const sid = settlementId ? Number(settlementId) : (cap ? cap.id : null); const s = q1('SELECT id, name, is_capital FROM settlements WHERE id = ? AND kingdom_id = ?', sid, kid); if (!s) throw new Error('Cidade inválida.');
  const have = qa('SELECT lm_key FROM landmarks WHERE kingdom_id = ? AND settlement_id = ?', kid, s.id); if (have.some(h => h.lm_key === key)) throw new Error('Esta cidade já tem esse marco.'); if (have.length >= (s.is_capital ? 6 : 2)) throw new Error(`${s.is_capital ? 'A capital comporta' : 'Cada cidade comporta'} no máximo ${s.is_capital ? 6 : 2} marcos.`);
  const gold = q1('SELECT gold g FROM resources WHERE kingdom_id = ?', kid).g; if (gold < d.cost) throw new Error(`Faltam 💰 ${Math.ceil(d.cost - gold)}.`); db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(d.cost, kid);
  const name = nameFor(key, kid); const born = `Erguido no ano ${require('./calendar').yearOf(day)} ${pick(d.why)}.`;
  db.prepare('INSERT INTO landmarks (kingdom_id, settlement_id, lm_key, name, built_day, history_json) VALUES (?,?,?,?,?,?)').run(kid, s.id, key, name, day, JSON.stringify([{ day, year: yearOf(day), text: born }]));
  Gov().invalidateMods(kid); return { message: `${d.icon} ${name} foi erguido em ${s.name}. ${born}` };
}
function landmarkEffects(kid) {
  const e = { goldPct: 0, foodPct: 0, happiness: 0, stability: 0, researchPct: 0, armyPct: 0 };
  for (const l of qa('SELECT lm_key, tier FROM landmarks WHERE kingdom_id = ?', kid)) { const d = LM[l.lm_key]; if (!d) continue; const m = 1 + 0.35 * l.tier; for (const [k, v] of Object.entries(d.fx)) e[k] += v * m; }
  const f = Chains().getFlags(kid); if (f.muralha) e.stability += 2; if (f.porto) e.goldPct += 3; if (f.livre_comercio) e.goldPct += 2; if (f.monopolio) e.goldPct += 3; if (f.jubileu_ate && f.jubileu_ate > kDay(kid)) e.happiness += 3;
  return e;
}
function landmarkTick(kid, day, notifications) {
  if (day % 20 !== 0) return;
  for (const l of qa('SELECT * FROM landmarks WHERE kingdom_id = ?', kid)) {
    if (rnd() > 0.3) continue; const d = LM[l.lm_key]; const hist = jget(l.history_json, []); let text, dFame, dGold = 0;
    if (rnd() < 0.55) { text = `${l.name} ${pick(d.lore)}.`; dFame = ri(3, 9); } else { const g = pick(GENERIC_LORE); text = `${l.name} ${g[0]}.`; dFame = g[1]; dGold = g[2]; }
    const fame = clamp(l.fame + dFame, 0, 120); const tier = tierOf(fame); hist.push({ day, year: yearOf(day), text }); while (hist.length > 24) hist.splice(1, 1);
    db.prepare('UPDATE landmarks SET fame = ?, tier = ?, history_json = ? WHERE id = ?').run(fame, tier, JSON.stringify(hist), l.id); if (dGold) db.prepare('UPDATE resources SET gold = MAX(0, gold + ?) WHERE kingdom_id = ?').run(dGold, kid);
    if (tier > l.tier) { notifications.push({ icon: d.icon, category: 'success', message: `${d.icon} ${l.name} ganhou fama (nível ${tier}): seus benefícios aumentaram. "${text}"` }); Gov().invalidateMods(kid); }
    else if (Math.abs(dFame) >= 6) notifications.push({ icon: d.icon, category: 'info', message: `${d.icon} ${text}` });
  }
}
function landmarksView(kid) {
  const cities = qa('SELECT id, name, is_capital FROM settlements WHERE kingdom_id = ? ORDER BY is_capital DESC, id', kid);
  return { catalog: Object.entries(LM).map(([k, d]) => ({ key: k, name: d.name, icon: d.icon, cost: d.cost, effects: d.fx })), cities, landmarks: qa('SELECT l.*, s.name city FROM landmarks l JOIN settlements s ON s.id = l.settlement_id WHERE l.kingdom_id = ? ORDER BY l.id', kid).map(l => ({ id: l.id, key: l.lm_key, icon: LM[l.lm_key].icon, name: l.name, city: l.city, fame: Math.round(l.fame), tier: l.tier, age: kDay(kid) - l.built_day, history: jget(l.history_json, []).slice(-6).reverse(), effects: Object.entries(LM[l.lm_key].fx).map(([k, v]) => [k, Math.round(v * (1 + 0.35 * l.tier) * 10) / 10]) })) };
}

// ---------------------------------------------------------------- decisões únicas da capital
const D = (key, name, icon, desc, opts) => ({ key, name, icon, desc, ...opts });
const DECISIONS = [
  D('coroacao_grandiosa', 'Cerimônia de Grandeza', '👑', 'Uma celebração que marcará a era. Repete só depois de 5 anos.', { cooldown: 400, options: [
    { key: 'esplendor', label: 'Esplendor total (💰2500)', gold: 2500, chance: 90, good: { t: 'O reino inteiro se curvou diante da grandeza da capital.', fx: { legit: 8, hap: 4 }, prestige: 60 }, bad: { t: 'Um acidente manchou a cerimônia.', fx: { legit: 2 } } },
    { key: 'sobria', label: 'Sóbria e econômica (💰600)', gold: 600, chance: 100, good: { t: 'Uma cerimônia digna e contida.', fx: { legit: 3, hap: 1 } } } ] }),
  D('universidade_real', 'Fundar a Universidade Real', '🎓', 'Um centro de saber que muda a pesquisa para sempre.', { once: true, req: m => (m.disc >= 10 || m.know >= 60) ? null : 'exige 10 descobertas ou 60 de conhecimento', options: [
    { key: 'fundar', label: 'Fundar (💰3000)', gold: 3000, chance: 85, good: { t: 'A universidade abriu as portas: a pesquisa nunca mais será a mesma.', fx: { know: 150, g: { intelectuais: 8 } }, flag: 'universidade' }, bad: { t: 'A obra atrasou e o saber se dispersou.', fx: { know: 40 }, flag: 'universidade' } },
    { key: 'adiar', label: 'Adiar', gold: 0, chance: 100, good: { t: 'A ideia foi guardada para outra era.', fx: {} } } ] }),
  D('muralha_capital', 'Erguer a Muralha da Capital', '🧱', 'Defesa permanente que acalma o povo.', { once: true, options: [
    { key: 'erguer', label: 'Erguer (💰2200)', gold: 2200, chance: 100, good: { t: 'A muralha cerca a capital: o povo dorme melhor.', fx: { stab: 3, g: { militares: 4 } }, flag: 'muralha' } },
    { key: 'dispensar', label: 'Dispensar', gold: 0, chance: 100, good: { t: 'Confiou-se na paz.', fx: {} } } ] }),
  D('jubileu', 'Grande Jubileu', '🎉', 'Um mês de festas e perdões. O povo adora; o tesouro nem tanto.', { cooldown: 320, options: [
    { key: 'jubileu', label: 'Celebrar (💰1200)', gold: 1200, chance: 100, good: { t: 'A capital festejou por semanas.', fx: { hap: 8, legit: 2 }, flagUntil: ['jubileu_ate', 120] } } ] }),
  D('concilio_nacional', 'Concílio Nacional', '🕯️', 'Definir a doutrina do reino diante da ciência e da magia.', { once: true, req: m => m.stateRel ? null : 'exige uma religião de Estado', options: [
    { key: 'ortodoxia', label: 'Ortodoxia rígida', gold: 600, chance: 100, good: { t: 'A doutrina foi cravada. O clero exulta; os eruditos murmuram.', fx: { g: { religiosos: 10, intelectuais: -6 }, lib: -4 }, flag: 'ortodoxia' } },
    { key: 'tolerancia', label: 'Tolerância e debate', gold: 600, chance: 100, good: { t: 'A fé aceitou conviver com a ciência.', fx: { g: { religiosos: -6, intelectuais: 8 }, lib: 4 }, flag: 'tolerancia' } },
    { key: 'sincretismo', label: 'Sincretismo ousado', gold: 900, chance: 50, good: { t: 'Uma síntese rara reconciliou fé e saber.', fx: { g: { religiosos: 4, intelectuais: 4 }, legit: 4 }, flag: 'sincretismo' }, bad: { t: 'O concílio terminou em briga.', fx: { g: { religiosos: -5, intelectuais: -3 }, legit: -4 } } } ] }),
  D('porto_imperial', 'Porto Imperial', '⚓', 'Abrir a capital ao comércio marítimo.', { once: true, req: m => m.income >= 50 ? null : 'exige renda de pelo menos 50/dia', options: [
    { key: 'investir', label: 'Investir (💰2800)', gold: 2800, chance: 85, good: { t: 'Navios do mundo todo aportam na capital.', fx: { g: { comerciantes: 6 } }, flag: 'porto' }, bad: { t: 'Assoreamento e atrasos: a obra rendeu pouco.', fx: {}, flag: 'porto' } },
    { key: 'recusar', label: 'Recusar', gold: 0, chance: 100, good: { t: 'A capital permaneceu fechada.', fx: {} } } ] }),
  D('pacto_guildas', 'Pacto com as Guildas', '🤝', 'Quem manda no comércio da capital?', { once: true, options: [
    { key: 'monopolio', label: 'Monopólio das guildas', gold: 0, chance: 100, good: { t: 'As guildas ficaram ricas — e o povo, mais pobre.', fx: { g: { comerciantes: 10, trabalhadores: -6 }, corr: 5 }, flag: 'monopolio' } },
    { key: 'livre_comercio', label: 'Livre comércio', gold: 400, chance: 100, good: { t: 'O mercado abriu: preços justos, guildas furiosas.', fx: { g: { comerciantes: -4, trabalhadores: 6, artesaos: 4 } }, flag: 'livre_comercio' } } ] }),
  D('transferir_corte', 'Transferir a Corte', '🏰', 'Mudar o centro do poder para uma cidade mais próspera.', { once: true, req: m => (q1('SELECT COUNT(*) c FROM settlements WHERE kingdom_id = ?', m.kid) || { c: 0 }).c >= 2 ? null : 'exige ao menos uma segunda cidade', options: [
    { key: 'transferir', label: 'Transferir (💰2000)', gold: 2000, chance: 70, good: { t: 'A corte se mudou e as regiões se sentiram valorizadas.', fx: { region: { loy: 10 }, centr: -4 } }, bad: { t: 'A capital antiga se ressentiu da perda.', fx: { stab: -4, legit: -3 } } },
    { key: 'ficar', label: 'Ficar', gold: 0, chance: 100, good: { t: 'A corte permaneceu onde estava.', fx: {} } } ] }),
];
const DEC_BY_KEY = Object.fromEntries(DECISIONS.map(d => [d.key, d]));
function decisionsView(kid) {
  const day = kDay(kid); const m = { ...Chains().metrics(kid, day), kid }; const done = qa('SELECT * FROM capital_decisions WHERE kingdom_id = ? ORDER BY id DESC', kid);
  return { flags: Chains().getFlags(kid), decisions: DECISIONS.map(d => { const last = done.find(x => x.decision_key === d.key); let reason = d.req ? d.req(m) : null; if (!reason && last && d.once) reason = `já decidida (${DEC_BY_KEY[d.key].options.find(o => o.key === last.option_key).label})`; if (!reason && last && d.cooldown && day - last.day < d.cooldown) reason = `de novo em ${d.cooldown - (day - last.day)} dias`; return { key: d.key, name: d.name, icon: d.icon, desc: d.desc, available: !reason, reason, options: d.options.map(o => ({ key: o.key, label: o.label, chance: o.chance, gold: o.gold })), chosen: last ? last.option_key : null }; }), history: done.slice(0, 8).map(x => ({ day: x.day, key: x.decision_key, name: DEC_BY_KEY[x.decision_key] ? DEC_BY_KEY[x.decision_key].name : x.decision_key, option: x.option_key, outcome: x.outcome })) };
}
function decide(kid, key, optionKey) {
  const d = DEC_BY_KEY[key]; if (!d) throw new Error('Decisão desconhecida.'); const v = decisionsView(kid).decisions.find(x => x.key === key); if (!v.available) throw new Error(`Indisponível: ${v.reason}.`);
  const o = d.options.find(x => x.key === optionKey); if (!o) throw new Error('Escolha uma das opções.'); const gold = q1('SELECT gold g FROM resources WHERE kingdom_id = ?', kid).g; if (gold < (o.gold || 0)) throw new Error(`Faltam 💰 ${Math.ceil((o.gold || 0) - gold)}.`);
  const day = kDay(kid); if (o.gold) db.prepare('UPDATE resources SET gold = gold - ? WHERE kingdom_id = ?').run(o.gold, kid);
  const roll = ri(1, 100); const ok = o.chance >= 100 || roll <= o.chance; const r = ok ? o.good : (o.bad || o.good); const flags = Chains().getFlags(kid);
  Gov().applyFx(kid, r.fx || {}, day); if (r.flag) flags[r.flag] = true; if (r.flagUntil) flags[r.flagUntil[0]] = day + r.flagUntil[1]; Chains().setFlags(kid, flags);
  if (r.prestige) db.prepare('UPDATE campaign_state SET prestige = prestige + ? WHERE kingdom_id = ?').run(r.prestige, kid);
  const msg = `${d.icon} ${d.name} — ${o.label}: ${r.t}${o.chance < 100 ? ` (sorteio ${roll} ${ok ? '≤' : '>'} ${o.chance}%)` : ''}`;
  db.prepare('INSERT INTO capital_decisions (kingdom_id, decision_key, option_key, day, outcome) VALUES (?,?,?,?,?)').run(kid, key, optionKey, day, r.t);
  db.prepare('INSERT INTO gov_history (kingdom_id, day, icon, title) VALUES (?,?,?,?)').run(kid, day, d.icon, msg); Gov().invalidateMods(kid);
  return { ok, message: `${ok ? '✅' : '❌'} ${msg}` };
}
module.exports = { LM, buildLandmark, landmarkEffects, landmarkTick, landmarksView, decisionsView, decide, DECISIONS };
