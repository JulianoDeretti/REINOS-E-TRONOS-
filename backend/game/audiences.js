require('../database/dev');
// game/audiences.js — Etapa 129: AUDIÊNCIAS NA SALA DO TRONO. A cada 15–30 dias alguém pede audiência com um dilema curto (2–3 escolhas).
// Dá rosto aos números de estabilidade, felicidade, ouro e comida. Ignorar também é uma escolha (e cobra pouco). Nada aqui é derrota.
const db = require('../database/db');
const MIN_DAY = 20, DEADLINE = 20;
const E = () => require('./gameEngine');
const PEOPLE = {
  guarda: { role: 'Chefe da Guarda', icon: '🛡️', names: ['Capitão Aldric', 'Capitã Brenna', 'Capitão Torvald'] },
  mercador: { role: 'Mercador Rico', icon: '💰', names: ['Mestre Lucrécio', 'Dona Isadora', 'Mestre Anselmo'] },
  clero: { role: 'Líder do Clero', icon: '⛪', names: ['Frei Anselmo', 'Madre Benedita', 'Abade Gregório'] },
  campones: { role: 'Camponês', icon: '🌾', names: ['Tomás do Moinho', 'Joana Colheita', 'Bento Arado'] },
  emissario: { role: 'Emissário Rival', icon: '📜', names: ['Embaixador Valen', 'Emissária Corvina', 'Embaixador Drossel'] },
};
// cada escolha: fx (efeito em ouro/comida/felicidade/estabilidade/população), cost (ouro/comida que PRECISA existir), text (consequência contada)
const DILEMMAS = {
  padeiro: { who: 'campones', title: 'O padeiro acusa a guilda', ask: 'Um padeiro jura que a guilda dos moleiros escondeu trigo para subir o preço do pão.', choices: [
    { key: 'punir', label: 'Punir a guilda', fx: { gold: -200, happiness: 3, stability: 1 }, text: 'A guilda paga multa e o povo aplaude, mas os mercadores torcem o nariz.' },
    { key: 'ignorar', label: 'Ignorar a queixa', fx: { happiness: -3 }, text: 'O pão continua caro e o padeiro conta a todos que o rei não ouve.' },
    { key: 'confiscar', label: 'Confiscar o trigo escondido', fx: { food: 400, happiness: -2, stability: -2 }, text: 'O celeiro enche, mas a guilda jura vingança.' } ] },
  ronda: { who: 'guarda', title: 'Rondas noturnas', ask: 'As ruas estão perigosas depois do pôr do sol. O capitão pede reforço nas rondas.', choices: [
    { key: 'pagar', label: 'Pagar as rondas (−400 de ouro)', cost: { gold: 400 }, fx: { gold: -400, stability: 4 }, text: 'As lanternas acendem e a guarda vigia cada esquina.' },
    { key: 'recusar', label: 'Recusar', fx: { stability: -2 }, text: 'O capitão obedece, mas as ruas ficam como estavam.' },
    { key: 'presos', label: 'Pôr os presos para trabalhar', fx: { gold: 200, happiness: -3 }, text: 'O trabalho forçado rende ouro e rende ressentimento.' } ] },
  monopolio: { who: 'mercador', title: 'Um monopólio generoso', ask: 'Um mercador rico oferece ouro em troca do monopólio do sal do reino.', choices: [
    { key: 'aceitar', label: 'Aceitar o monopólio', fx: { gold: 1500, happiness: -3, stability: -2 }, text: 'O cofre agradece. O povo vai pagar mais caro pelo sal.' },
    { key: 'recusar', label: 'Recusar com elegância', fx: { happiness: 2 }, text: 'O povo ouve falar da recusa e gosta.' },
    { key: 'taxar', label: 'Cobrar uma taxa em vez disso', fx: { gold: 500, stability: -1 }, text: 'Um acordo no meio do caminho: ninguém fica feliz, ninguém fica furioso.' } ] },
  festa_clero: { who: 'clero', title: 'A festa do santo', ask: 'O clero pede ajuda para a festa do santo padroeiro da cidade.', choices: [
    { key: 'doar', label: 'Doar 500 de ouro', cost: { gold: 500 }, fx: { gold: -500, happiness: 5 }, text: 'Sinos, procissão e velas por toda a noite: o povo adora.' },
    { key: 'recusar', label: 'Recusar', fx: { happiness: -2 }, text: 'A festa sai pequena e o sermão do domingo fica azedo.' },
    { key: 'dizimo', label: 'Cobrar um dízimo extra', fx: { gold: 400, happiness: -3 }, text: 'A festa se paga sozinha, com um gosto amargo.' } ] },
  seca: { who: 'campones', title: 'A seca no vale', ask: 'Camponeses pedem alívio dos impostos: o vale secou e a colheita foi magra.', choices: [
    { key: 'aliviar', label: 'Aliviar o imposto (−300 de ouro)', cost: { gold: 300 }, fx: { gold: -300, happiness: 4 }, text: 'Os camponeses prometem rezar pelo seu nome.' },
    { key: 'recusar', label: 'Manter o imposto', fx: { happiness: -3, stability: -1 }, text: 'Quem não tem grão paga com raiva.' },
    { key: 'emprestar', label: 'Emprestar grãos (−300 de comida)', cost: { food: 300 }, fx: { food: -300, happiness: 3, stability: 1 }, text: 'Sementes emprestadas hoje, colheita farta amanhã.' } ] },
  tributo: { who: 'emissario', title: 'Um pedido do vizinho', ask: 'Um emissário rival "sugere" um presente de boa vontade ao seu rei.', choices: [
    { key: 'pagar', label: 'Enviar o presente (−600 de ouro)', cost: { gold: 600 }, fx: { gold: -600, stability: 2 }, text: 'A fronteira fica quieta por algum tempo.' },
    { key: 'recusar', label: 'Recusar com firmeza', fx: { stability: -1, happiness: 2 }, text: 'O povo se orgulha, os generais afiam as espadas.' },
    { key: 'enrolar', label: 'Prometer e demorar', fx: { stability: -1 }, text: 'O emissário sorri, mas anota tudo.' } ] },
  veteranos: { who: 'guarda', title: 'Veteranos sem soldo', ask: 'Veteranos de guerra pedem pensão. Sem ela, alguns viram bandidos.', choices: [
    { key: 'pensao', label: 'Pagar pensões (−500 de ouro)', cost: { gold: 500 }, fx: { gold: -500, stability: 3, happiness: 2 }, text: 'Os velhos soldados viram guardiões da paz.' },
    { key: 'terras', label: 'Dar terras do reino (sem custo)', fx: { food: 150, stability: 1, happiness: -1 }, text: 'Eles plantam e vigiam o vale, e os nobres reclamam.' },
    { key: 'negar', label: 'Negar', fx: { stability: -3 }, text: 'Alguns veteranos somem nas estradas.' } ] },
  contrabando: { who: 'mercador', title: 'O contrabandista', ask: 'Um contrabandista foi pego e oferece uma fortuna pela liberdade.', choices: [
    { key: 'prender', label: 'Prender e confiscar a carga', fx: { gold: 300, stability: 2 }, text: 'A lei vence, e o cofre também.' },
    { key: 'soltar', label: 'Aceitar o suborno e soltar', fx: { gold: 800, stability: -3 }, text: 'O ouro é bem-vindo; a corrupção não.' } ] },
};
// Escolhas EXTRAS que só o governante de certa personalidade enxerga (a personalidade vem da dinastia, Etapa 9+)
const TRAIT_CHOICES = {
  padeiro: { justo: { key: 't_julgar', label: 'Julgar em praça pública', fx: { happiness: 4, stability: 2 }, text: 'Sua fama de justo faz o julgamento valer: acusado e acusador saem aceitando a sentença.' }, cruel: { key: 't_exemplo', label: 'Dar o exemplo (castigo duro)', fx: { stability: 3, happiness: -3 }, text: 'Ninguém mais ousa mexer no pão do reino. Nem rir na praça.' } },
  ronda: { militarista: { key: 't_tropa', label: 'Mandar a tropa patrulhar', fx: { stability: 3, happiness: -1 }, text: 'Soldados em cada esquina: as ruas ficam quietas, e tensas.' } },
  monopolio: { ganancioso: { key: 't_dobrar', label: 'Pedir o DOBRO pelo monopólio', fx: { gold: 2500, happiness: -5, stability: -3 }, text: 'O mercador pisca, paga, e o sal sobe no mercado inteiro.' }, diplomatico: { key: 't_parceria', label: 'Propor uma parceria justa', fx: { gold: 900, happiness: 1 }, text: 'Com jeito de diplomata, você fecha um acordo bom para os dois lados.' } },
  festa_clero: { religioso: { key: 't_peregrinar', label: 'Liderar a peregrinação (−200 de ouro)', cost: { gold: 200 }, fx: { gold: -200, happiness: 6 }, text: 'O rei devoto caminha com o povo; ninguém esquece a cena.' } },
  seca: { generoso: { key: 't_celeiro', label: 'Abrir o celeiro real (−200 de comida)', cost: { food: 200 }, fx: { food: -200, happiness: 5 }, text: 'A fama de generoso se confirma, e o povo vai repetir a história por anos.' }, inteligente: { key: 't_irrigar', label: 'Projetar valas de irrigação (−250 de ouro)', cost: { gold: 250 }, fx: { gold: -250, food: 300, happiness: 2 }, text: 'Uma obra esperta tira água do rio e dá comida à seca.' } },
  tributo: { diplomatico: { key: 't_negociar', label: 'Negociar um tratado em vez de presente', fx: { stability: 1, happiness: 1 }, text: 'O emissário volta com um tratado e sem o presente.' }, militarista: { key: 't_mobilizar', label: 'Mostrar a tropa na fronteira (−150 de ouro)', cost: { gold: 150 }, fx: { gold: -150, stability: 1, happiness: 2 }, text: 'O emissário entende a mensagem sem uma palavra.' } },
  veteranos: { leal: { key: 't_honrar', label: 'Honrar os veteranos em cerimônia (−200 de ouro)', cost: { gold: 200 }, fx: { gold: -200, happiness: 2, stability: 2 }, text: 'A lealdade que você dá, o reino devolve.' } },
  contrabando: { traicoeiro: { key: 't_sociedade', label: 'Virar sócio do contrabandista', fx: { gold: 1200, stability: -4 }, text: 'O ouro entra por baixo da mesa. Quem sabe, fala.' }, justo: { key: 't_leilao', label: 'Leiloar a carga e usar o lucro nas obras', fx: { gold: 450, happiness: 2, stability: 2 }, text: 'Lei, lucro e aplausos: tudo na mesma tarde.' } },
};
const PERS_NAME = (k) => { try { const P = require('./dynastyCatalog').PERSONALITIES[k]; return P ? `${P.icon} ${P.name}` : k; } catch (_e) { __kotDev(_e); return k; } };
const rulerPersonality = (kid) => { try { const r = db.prepare("SELECT personality p FROM dynasty_members WHERE kingdom_id = ? AND role = 'governante' AND status = 'vivo' ORDER BY id DESC").get(kid); return r && r.p ? r.p : null; } catch (_e) { __kotDev(_e); return null; } };
const choicesFor = (key, personality) => { const d = DILEMMAS[key]; const t = personality && TRAIT_CHOICES[key] && TRAIT_CHOICES[key][personality]; return t ? [...d.choices, { ...t, trait: personality }] : d.choices; };
const keyList = Object.keys(DILEMMAS);
const dayOf = (kid) => db.prepare('SELECT current_day d FROM kingdoms WHERE id = ?').get(kid).d;
const hash = (a, b) => { let h = (a * 2654435761 + b * 40503) >>> 0; h ^= h >>> 15; return h >>> 0; };
const person = (kid, who, day) => { const p = PEOPLE[who]; return { name: p.names[hash(kid, who.length) % p.names.length], role: p.role, icon: p.icon }; };
const hintOf = (fx) => Object.entries(fx || {}).filter(([, v]) => v).map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)} ${({ gold: 'ouro', food: 'comida', happiness: 'felicidade', stability: 'estabilidade', population: 'gente' })[k] || k}`).join(' · ');
const pretty = (row) => { const d = DILEMMAS[row.key]; const p = person(row.kingdom_id, d.who); return { id: row.id, key: row.key, day: row.day, deadlineDay: row.deadline_day, status: row.status, title: d.title, ask: d.ask, person: p, choice: row.choice, outcome: row.outcome,
  choices: choicesFor(row.key, rulerPersonality(row.kingdom_id)).map((c) => ({ key: c.key, label: c.trait ? `${PERS_NAME(c.trait)}: ${c.label}` : c.label, hint: hintOf(c.fx), cost: c.cost || null, trait: c.trait || null })) }; };
function view(kid) {
  const day = dayOf(kid); const pend = db.prepare("SELECT * FROM audiences WHERE kingdom_id = ? AND status = 'pendente' ORDER BY id DESC LIMIT 1").get(kid);
  const hist = db.prepare("SELECT * FROM audiences WHERE kingdom_id = ? AND status != 'pendente' ORDER BY id DESC LIMIT 6").all(kid).map(pretty);
  const last = db.prepare('SELECT MAX(day) d FROM audiences WHERE kingdom_id = ?').get(kid).d;
  return { day, pending: pend ? { ...pretty(pend), daysLeft: Math.max(0, pend.deadline_day - day) } : null, history: hist, nextInDays: pend ? null : Math.max(0, (last === null ? MIN_DAY : last + 15) - day) };
}
function decide(kid, id, choiceKey) {
  const row = db.prepare("SELECT * FROM audiences WHERE id = ? AND kingdom_id = ? AND status = 'pendente'").get(Number(id), kid); if (!row) throw new Error('Essa audiência não está mais pendente.');
  const d = DILEMMAS[row.key]; const c = choicesFor(row.key, rulerPersonality(kid)).find((x) => x.key === choiceKey); if (!c) throw new Error('Escolha inválida.');
  const res = db.prepare('SELECT gold, food FROM resources WHERE kingdom_id = ?').get(kid); for (const [k, v] of Object.entries(c.cost || {})) if ((res[k] || 0) < v) throw new Error(`Faltam ${k === 'gold' ? 'ouro' : 'comida'} para essa escolha (precisa de ${v}).`);
  const day = dayOf(kid); db.transaction(() => { E().applyEffectToKingdom(kid, c.fx); db.prepare("UPDATE audiences SET status = 'decidida', choice = ?, outcome = ? WHERE id = ?").run(c.key, c.text, row.id); E().addNotification(kid, day, PEOPLE[d.who].icon, 'info', `Audiência — ${d.title}: ${c.text} (${hintOf(c.fx)})`); })();
  return { message: c.text, effects: hintOf(c.fx), ...view(kid) };
}
// sorteia o próximo pedido (determinístico por reino e dia), e expira os esquecidos
function tick(kid, day, notes) {
  const open = db.prepare("SELECT * FROM audiences WHERE kingdom_id = ? AND status = 'pendente'").get(kid);
  if (open) { if (day > open.deadline_day) { db.prepare("UPDATE audiences SET status = 'expirada', outcome = ? WHERE id = ?").run('Você deixou a audiência esquecida; quem veio embora saiu azedo.', open.id); E().applyEffectToKingdom(kid, { stability: -1 }); if (notes) notes.push({ icon: '🪑', category: 'info', message: `Ninguém foi atendido na Sala do Trono: "${DILEMMAS[open.key].title}" expirou (estabilidade −1).` }); } return; }
  if (day < MIN_DAY) return; const last = db.prepare('SELECT MAX(day) d FROM audiences WHERE kingdom_id = ?').get(kid).d;
  if (last === null) { if (hash(kid, day) % 5 !== 0) return; } else { const gap = 15 + (hash(kid, last) % 16); if (day - last < gap) return; } // a 1ª vem por volta do dia 20–25; as próximas, 15 a 30 dias depois da anterior
  const recent = db.prepare('SELECT key FROM audiences WHERE kingdom_id = ? ORDER BY id DESC LIMIT 3').all(kid).map((r) => r.key); const pool = keyList.filter((k) => !recent.includes(k)); const key = pool[hash(kid + day, 7) % pool.length];
  db.prepare("INSERT INTO audiences (kingdom_id, key, day, deadline_day) VALUES (?,?,?,?)").run(kid, key, day, day + DEADLINE);
  if (notes) notes.push({ icon: PEOPLE[DILEMMAS[key].who].icon, category: 'info', message: `${person(kid, DILEMMAS[key].who).role} pede audiência: "${DILEMMAS[key].title}". Veja o painel Hoje.` });
}
module.exports = { view, decide, tick, DILEMMAS, TRAIT_CHOICES, PEOPLE, MIN_DAY, DEADLINE, choicesFor };
