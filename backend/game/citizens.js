// game/citizens.js — Etapa 137: moradores com rosto. Cada habitante que anda pela cidade vira uma pessoa com nome,
// idade, ofício, humor e pensamentos calculados a partir do ESTADO REAL do reino (felicidade, estabilidade,
// fome, impostos, desemprego, moradia, protestos). Nada é guardado: tudo é determinístico (reino + posição),
// então o mesmo morador é sempre a mesma pessoa e o humor muda quando o reino muda.
const db = require('../database/db');

const NAMES_M = ['Aldric', 'Bertram', 'Cedric', 'Dunstan', 'Edmund', 'Godwin', 'Hugo', 'Ivo', 'Leofric', 'Osric', 'Piers', 'Rolf', 'Thom', 'Wulf', 'Anselmo', 'Bento', 'Duarte', 'Gaspar', 'Tiago', 'Lourenço'];
const NAMES_F = ['Adela', 'Brígida', 'Cora', 'Edith', 'Elda', 'Freya', 'Gisela', 'Hilda', 'Isolda', 'Maud', 'Olga', 'Rowena', 'Tilda', 'Wynne', 'Alda', 'Beatriz', 'Inês', 'Leonor', 'Mafalda', 'Sancha'];
const SURN = ['do Moinho', 'da Ponte', 'do Vale', 'Ferreiro', 'Carvalho', 'da Colina', 'do Rio', 'Pedreiro', 'Tecelão', 'da Fonte', 'Barbosa', 'do Campo', 'Lenhador', 'da Torre', 'do Poço', 'Padeiro'];

const CLASSES = {
  farmers: { label: 'Camponês', icon: '🌾', jobs: ['Lavrador', 'Pastor', 'Colhedor', 'Ceifeiro'] },
  workers: { label: 'Artesão', icon: '🔨', jobs: ['Ferreiro', 'Carpinteiro', 'Pedreiro', 'Tecelão', 'Mineiro'] },
  merchants: { label: 'Mercador', icon: '💰', jobs: ['Mercador', 'Taberneiro', 'Cambista', 'Padeiro'] },
  nobles: { label: 'Nobre', icon: '👑', jobs: ['Cavaleiro', 'Dama da corte', 'Escrivão real', 'Senhor de terras'] },
  guards: { label: 'Guarda', icon: '🛡️', jobs: ['Guarda da muralha', 'Sentinela', 'Soldado da guarnição'] },
  others: { label: 'Plebeu', icon: '🧑', jobs: ['Estalajadeiro', 'Curandeiro', 'Monge', 'Mensageiro', 'Bardo'] },
};
const CLASS_KEYS = Object.keys(CLASSES);

function hash(str) { let h = 2166136261; const s = String(str); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function pick(arr, h) { return arr[h % arr.length]; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function readState(kid) {
  let k = {}, p = {}, r = {};
  try { k = db.prepare('SELECT stability, happiness, tax_rate FROM kingdoms WHERE id = ?').get(kid) || {}; } catch (_e) { k = db.prepare('SELECT stability FROM kingdoms WHERE id = ?').get(kid) || {}; }
  try { p = db.prepare('SELECT * FROM population WHERE kingdom_id = ?').get(kid) || {}; } catch (_e) { p = {}; }
  try { r = db.prepare('SELECT food, gold FROM resources WHERE kingdom_id = ?').get(kid) || {}; } catch (_e) { r = {}; }
  let protests = 0; try { protests = require('./cityProtests').summary(kid).active || 0; } catch (_e) { protests = 0; }
  const total = Math.max(1, p.total || 1);
  return {
    happiness: Number.isFinite(k.happiness) ? k.happiness : 50,
    stability: Number.isFinite(k.stability) ? k.stability : 50,
    tax: Number.isFinite(k.tax_rate) ? k.tax_rate : 10,
    food: r.food || 0, gold: r.gold || 0,
    foodNet: Number.isFinite(p.last_food_net) ? p.last_food_net : 0,
    total, unemployed: p.unemployed || 0, housing: p.housing_capacity || total,
    protests,
    classes: Object.fromEntries(CLASS_KEYS.map((c) => [c, p[c] || 0])),
  };
}

function moodBand(m) {
  if (m >= 80) return { key: 'radiante', label: 'Radiante', icon: '😄' };
  if (m >= 62) return { key: 'contente', label: 'Contente', icon: '🙂' };
  if (m >= 42) return { key: 'neutro', label: 'Indiferente', icon: '😐' };
  if (m >= 24) return { key: 'descontente', label: 'Descontente', icon: '😟' };
  return { key: 'furioso', label: 'Revoltado', icon: '😡' };
}

// sentimentos de um morador: cada um com valor 0-100 e o MOTIVO em palavras (é o que o jogador lê na ficha)
function feelingsFor(S, cls, h) {
  const temper = ((h >>> 16) % 29) - 14; // temperamento: uns são mais otimistas, outros mais queixosos (espalha o humor do povo)
  const jit = (n) => ((h >>> n) % 13) - 6 + temper; // personalidade: cada um sente um pouco diferente
  const foodDays = S.foodNet < 0 ? S.food / Math.max(1, -S.foodNet) : 999;
  const fome = S.food <= 0 ? 8 : foodDays < 5 ? 25 : foodDays < 15 ? 55 : 85;
  const taxPenalty = clamp((S.tax - 10) * 2.2, -10, 40) * (cls === 'nobles' || cls === 'merchants' ? 1.3 : cls === 'farmers' ? 1.1 : 1);
  const impostos = clamp(80 - taxPenalty * 1.6 + jit(3), 0, 100);
  const unempShare = S.unemployed / S.total;
  const trabalho = clamp(88 - unempShare * 160 + (cls === 'nobles' ? 8 : 0) + jit(5), 0, 100);
  const homeless = Math.max(0, S.total - S.housing);
  const moradia = clamp(90 - (homeless / S.total) * 220 + jit(7), 0, 100);
  const seguranca = clamp(S.stability * 0.9 + (cls === 'guards' ? 10 : 0) - S.protests * 6 + jit(9), 0, 100);
  const reino = clamp(S.happiness + jit(11) + (cls === 'nobles' ? 6 : 0), 0, 100);
  return [
    { key: 'fome', icon: '🍞', label: 'Barriga', value: Math.round(clamp(fome + jit(13), 0, 100)), reason: S.food <= 0 ? 'Os celeiros estão vazios: passa fome.' : foodDays < 15 ? 'A comida está acabando, ouve-se preocupação.' : 'Há comida na mesa.' },
    { key: 'impostos', icon: '💰', label: 'Impostos', value: Math.round(impostos), reason: S.tax > 18 ? `O imposto de ${S.tax}% pesa no bolso.` : S.tax < 6 ? 'Imposto baixo: sobra moeda no bolso.' : `Acha o imposto de ${S.tax}% suportável.` },
    { key: 'trabalho', icon: '🔨', label: 'Trabalho', value: Math.round(trabalho), reason: unempShare > .15 ? 'Falta emprego: muitos vizinhos sem ocupação.' : 'Tem ocupação e sustento.' },
    { key: 'moradia', icon: '🏠', label: 'Moradia', value: Math.round(moradia), reason: homeless > 0 ? 'Falta teto para todos; há gente dormindo ao relento.' : 'Tem onde morar.' },
    { key: 'seguranca', icon: '🛡️', label: 'Segurança', value: Math.round(seguranca), reason: S.protests > 0 ? 'Há protestos e confusão nas ruas.' : S.stability < 40 ? 'Sente o reino instável.' : 'Sente-se seguro.' },
    { key: 'reino', icon: '👑', label: 'Fé no reino', value: Math.round(reino), reason: S.happiness >= 60 ? 'Confia no governante.' : S.happiness < 35 ? 'Perdeu a confiança no governante.' : 'Espera para ver o que o governante fará.' },
  ];
}

function thoughtFor(S, f, cls, h) {
  const worst = f.slice().sort((a, b) => a.value - b.value)[0];
  const best = f.slice().sort((a, b) => b.value - a.value)[0];
  const lines = {
    fome: ['"Faz dias que não como direito…"', '"Se a colheita falhar, não sei o que será de nós."', '"Ouvi dizer que o pão sumiu da praça."'],
    impostos: ['"O coletor levou mais da metade do que ganhei."', '"Esses impostos vão nos arruinar."', '"Pagar imposto assim, só se o rei fizer algo por nós."'],
    trabalho: ['"Procuro trabalho há semanas."', '"Não há ofício para tanta gente."', '"Se ao menos abrissem mais uma oficina…"'],
    moradia: ['"Dormir ao relento com este frio…"', '"A cidade está cheia; falta casa."', '"Meu irmão ainda mora de favor comigo."'],
    seguranca: ['"As ruas não estão seguras."', '"Vi gente quebrando coisas na praça."', '"Se a guarda sumir, o caos toma conta."'],
    reino: ['"Esse governante nem sabe quem somos."', '"Dizem que o trono está fraco."', '"Quem manda aqui, afinal?"'],
  };
  const good = {
    fome: ['"Hoje o pão estava quentinho!"', '"Nunca comi tão bem."'],
    impostos: ['"Sobrou umas moedas este mês."', '"Imposto justo, não reclamo."'],
    trabalho: ['"Trabalho não falta, graças aos céus."', '"A oficina vai de vento em popa."'],
    moradia: ['"Minha casinha é humilde, mas é minha."', '"Teto firme, família segura."'],
    seguranca: ['"Dá pra andar à noite sem medo."', '"A guarda faz bem o seu trabalho."'],
    reino: ['"Vida longa ao nosso governante!"', '"Este reino prospera."'],
  };
  if (worst.value < 40) return pick(lines[worst.key], h);
  if (best.value >= 75) return pick(good[best.key], h);
  return pick(['"Mais um dia comum."', '"Vamos levando a vida."', '"Nem bom, nem ruim… segue o baile."'], h);
}

// temas de conversa (cada morador tem 3 falas para trocar com quem encontrar): saem do estado do reino
function talkFor(S, f, h) {
  const out = [];
  const w = f.filter((x) => x.value < 45).sort((a, b) => a.value - b.value);
  const T = {
    fome: ['Será que os celeiros aguentam o inverno?', 'Viu o preço do pão hoje?', 'Falta comida e ninguém explica por quê.'],
    impostos: ['O coletor de impostos passou de novo…', 'Tanto imposto e a ponte continua quebrada.', 'Se baixassem os impostos, eu abria uma banca.'],
    trabalho: ['Alguma oficina contratando?', 'Dizem que faltam braços no moinho.', 'Estou sem ofício há semanas.'],
    moradia: ['Há famílias sem casa na praça.', 'O aluguel está pela hora da morte.', 'Quando vão construir mais casas?'],
    seguranca: ['Cuidado à noite, anda perigoso.', 'Houve confusão na taverna ontem.', 'A guarda devia patrulhar mais.'],
    reino: ['Será que o governante sabe o que acontece aqui?', 'Falam em revolta nas tavernas…', 'Os tempos andam estranhos.'],
  };
  for (const x of w.slice(0, 2)) out.push({ icon: x.icon, text: pick(T[x.key], h >>> 2) });
  const happy = ['A colheita promete este ano!', 'Vai ter festa na praça, dizem.', 'Ouvi que o governante é justo.', 'O mercado está cheio hoje.', 'Os sinos da capela estão lindos.', 'Que dia bonito para caminhar.'];
  while (out.length < 3) out.push({ icon: '💬', text: pick(happy, h >>> (out.length * 3 + 1)) });
  return out.slice(0, 3);
}

function citizen(kid, idx, S) {
  S = S || readState(kid);
  const h = hash(`kot|${kid}|${idx}`);
  const sex = h % 2 ? 'f' : 'm';
  const first = pick(sex === 'f' ? NAMES_F : NAMES_M, h >>> 3);
  // a classe do morador segue a proporção real da população
  const tot = CLASS_KEYS.reduce((s, c) => s + (S.classes[c] || 0), 0) || 1;
  let x = (hash(`cls|${kid}|${idx}`) % 1000) / 1000 * tot, cls = 'farmers';
  for (const c of CLASS_KEYS) { x -= S.classes[c] || 0; if (x <= 0) { cls = c; break; } }
  const C = CLASSES[cls];
  const feel = feelingsFor(S, cls, h);
  const mood = Math.round(feel.reduce((s, f) => s + f.value, 0) / feel.length);
  const b = moodBand(mood);
  return {
    i: idx, name: `${first} ${pick(SURN, h >>> 7)}`, sex, age: 16 + (h >>> 11) % 58,
    cls, classLabel: C.label, classIcon: C.icon, job: pick(C.jobs, h >>> 5),
    unemployed: (hash(`un|${kid}|${idx}`) % 1000) / 1000 < S.unemployed / S.total,
    mood, band: b.key, bandLabel: b.label, emoji: b.icon,
    feelings: feel, thought: thoughtFor(S, feel, cls, h), talk: talkFor(S, feel, h),
  };
}

function citizens(kid, n) {
  const S = readState(kid); n = clamp(parseInt(n, 10) || 0, 0, 90);
  return Array.from({ length: n }, (_, i) => citizen(kid, i, S));
}

// "pulso" da população: o painel de relance (distribuição de humor, queixas e elogios, classes)
function pulse(kid) {
  const S = readState(kid);
  const N = 60, list = Array.from({ length: N }, (_, i) => citizen(kid, i, S));
  const bands = { radiante: 0, contente: 0, neutro: 0, descontente: 0, furioso: 0 };
  list.forEach((c) => { bands[c.band]++; });
  const avg = Math.round(list.reduce((s, c) => s + c.mood, 0) / N);
  const keys = ['fome', 'impostos', 'trabalho', 'moradia', 'seguranca', 'reino'];
  const topics = keys.map((k) => {
    const vals = list.map((c) => c.feelings.find((f) => f.key === k).value);
    const a = Math.round(vals.reduce((s, v) => s + v, 0) / N), f0 = list[0].feelings.find((f) => f.key === k);
    return { key: k, icon: f0.icon, label: f0.label, value: a, unhappy: vals.filter((v) => v < 40).length * 100 / N | 0 };
  });
  const byClass = CLASS_KEYS.map((c) => {
    const m = list.filter((x) => x.cls === c);
    return { key: c, label: CLASSES[c].label, icon: CLASSES[c].icon, count: S.classes[c] || 0, mood: m.length ? Math.round(m.reduce((s, x) => s + x.mood, 0) / m.length) : null };
  });
  const complaints = topics.filter((t) => t.value < 45).sort((a, b) => a.value - b.value).slice(0, 3);
  const praises = topics.filter((t) => t.value >= 70).sort((a, b) => b.value - a.value).slice(0, 3);
  const band = moodBand(avg);
  const tips = [];
  if (S.food <= 0 || S.foodNet < 0) tips.push('🍞 A comida está caindo: construa fazendas ou celeiros.');
  if (S.tax > 18) tips.push('💰 Imposto alto: baixar um pouco acalma o povo.');
  if (S.unemployed / S.total > .15) tips.push('🔨 Há muito desempregado: construa oficinas ou minas.');
  if (S.total > S.housing) tips.push('🏠 Falta moradia: construa casas.');
  if (S.protests > 0) tips.push('🔥 Há protestos: veja o painel de Política.');
  if (!tips.length) tips.push('✅ O povo vai bem. Continue assim.');
  return {
    total: S.total, avg, band: band.key, bandLabel: band.label, emoji: band.icon, bands, topics, byClass, complaints, praises, tips,
    happiness: S.happiness, stability: S.stability, tax: S.tax, protests: S.protests,
    unemployed: S.unemployed, housing: S.housing, food: S.food, foodNet: S.foodNet,
  };
}

module.exports = { citizens, citizen, pulse, readState, moodBand, CLASSES };
