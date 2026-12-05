// game/guide.js — Etapa 128: o GUIA lê o jogo. Três coisas, todas calculadas no servidor:
//  1) facts    — números do catálogo (custos, produção, moradia, estoque inicial, nº de tecnologias...) que os textos do guia usam como {{fichas}};
//  2) progress — a lista de "primeiros passos" marcada sozinha a partir do estado do reino (null = só o cliente sabe: abas visitadas);
//  3) personal — "Para o seu reino": governo, origem, cenário, terreno, alertas e próximos passos escolhidos pelo que falta.
const db = require('../database/db');
const Buildings = require('./buildingsCatalog'); const Tech = require('./techCatalog'); const Gov = require('./governmentsCatalog'); const Eng = require('./gameEngine');

const nf = (n) => Number(n).toLocaleString('pt-BR');
const NOMES = { gold: 'ouro', wood: 'madeira', stone: 'pedra', iron: 'ferro', food: 'comida', marble: 'mármore', crystals: 'cristais' };
const custo = (c) => Object.entries(c || {}).map(([k, v]) => `${nf(v)} ${NOMES[k] || k}`).join(' + ');
const dias = (n) => `${n} dia${n === 1 ? '' : 's'}`;
const FARM_LOT = 20; // tamanho do lote de fazendas recomendado (um teste confere que ele sustenta a população inicial)

function startDefaults() { const o = {}; for (const c of db.prepare('PRAGMA table_info(resources)').all()) if (['gold', 'food', 'wood', 'stone', 'iron', 'crystals'].includes(c.name)) o[c.name] = Number(c.dflt_value); return o; }
function startPopulation() { const c = db.prepare('PRAGMA table_info(capitals)').all().find((x) => x.name === 'population'); return Number(c && c.dflt_value) || 1000; }

function facts() {
  const f = {}; const B = (k) => Buildings.getDef(k); const set = (k, v) => { f[k] = String(v); };
  const farm = B('fazenda_trigo'), saw = B('serraria'), qua = B('pedreira'), house = B('casa'), mkt = B('mercado'), lib = B('biblioteca'), bar = B('quartel');
  set('fazenda.custo', custo(farm.baseCost)); set('fazenda.dias', dias(farm.buildDays)); set('fazenda.comida', farm.production.food); set('fazenda.trab', farm.workersBase);
  set('fazenda.lote', FARM_LOT); set('fazenda.lote.ouro', nf(farm.baseCost.gold * FARM_LOT)); set('fazenda.lote.madeira', nf(farm.baseCost.wood * FARM_LOT));
  set('serraria.custo', custo(saw.baseCost)); set('serraria.dias', dias(saw.buildDays)); set('serraria.madeira', saw.production.wood); set('serraria.trab', saw.workersBase);
  set('pedreira.custo', custo(qua.baseCost)); set('pedreira.dias', dias(qua.buildDays)); set('pedreira.pedra', qua.production.stone); set('pedreira.trab', qua.workersBase);
  set('casa.custo', custo(house.baseCost)); set('casa.dias', dias(house.buildDays)); set('casa.moradia', house.housing); set('casa.manut', house.maintenance);
  set('mercado.custo', custo(mkt.baseCost)); set('mercado.dias', dias(mkt.buildDays)); set('mercado.ouro', mkt.production.gold); set('mercado.trab', mkt.workersBase);
  set('biblioteca.custo', custo(lib.baseCost)); set('biblioteca.dias', dias(lib.buildDays)); set('biblioteca.felic', lib.happinessBonus); set('biblioteca.trab', lib.workersBase);
  set('quartel.custo', custo(bar.baseCost)); set('quartel.dias', dias(bar.buildDays)); set('quartel.estab', bar.stabilityBonus); set('quartel.trab', bar.workersBase); set('quartel.manut', bar.maintenance);
  const st = startDefaults(); const PT = { gold: 'ouro', food: 'comida', wood: 'madeira', stone: 'pedra', iron: 'ferro', crystals: 'cristais' }; for (const [k, v] of Object.entries(st)) set('inicio.' + PT[k], nf(v));
  set('inicio.pop', nf(startPopulation())); set('inicio.recursos', `${nf(st.gold)} de ouro, ${nf(st.food)} de comida, ${nf(st.wood)} de madeira, ${nf(st.stone)} de pedra, ${nf(st.iron)} de ferro e ${nf(st.crystals)} cristais`);
  set('comida.carencia', String(Eng.FOOD_GRACE_DAYS)); set('comida.percapita', String(Eng.FOOD_PER_CAPITA).replace('.', ',')); set('comida.dias10', Math.round(st.food / (startPopulation() * Eng.FOOD_PER_CAPITA * Eng.foodGrace(1))));
  set('teto.comum', nf(Eng.BASE_STORAGE_CAP)); set('teto.ouro', nf(Eng.BASE_GOLD_CAP));
  set('obras.max', require('../controllers/buildingsController').BASE_MAX_SIMULTANEOUS_CONSTRUCTIONS);
  set('tec.total', Tech.TECHS.length); set('tec.areas', Tech.CAT_KEYS.length); set('tec.niveis', Math.max(...Tech.TECHS.map((t) => t.tier)));
  const cas = B('cassino'); const ct = Tech.BY_KEY[cas.requiresTech]; set('cassino.custo', custo(cas.baseCost)); set('cassino.tec', ct ? ct.name : '—'); set('cassino.area', ct ? ct.categoryName : '—'); set('cassino.nivel', ct ? ct.tier : '—');
  set('passos.total', PASSOS.length); set('casa.min', MIN.houses);
  return f;
}

// ---- progresso automático -------------------------------------------------------------------------------------------
const PASSOS = [
  { id: 'p1', need: 'escolher o cenário ou avançar o primeiro dia' }, { id: 'p2', need: 'fazendas de trigo' }, { id: 'p3', need: 'avançar alguns dias' }, { id: 'p4', need: 'serrarias e pedreira' }, { id: 'p5', need: 'mercados' }, { id: 'p6', need: 'casas' },
  { id: 'p7', need: 'comida positiva' }, { id: 'p8', need: 'mexer no imposto' }, { id: 'p9', need: 'uma pesquisa' }, { id: 'p10', need: 'biblioteca ou quartel' }, { id: 'p11', need: 'olhar Governo ou Política' }, { id: 'p12', need: 'olhar Diplomacia ou Mapa' },
  { id: 'p13', need: 'abrir a Campanha' }, { id: 'p14', need: 'uma cidade com governador' }, { id: 'p15', need: 'embaixada e tratado' }, { id: 'p16', need: 'reserva de comida e ouro' },
];
const MIN = { farms: Math.ceil(FARM_LOT * 0.75), saws: 2, quarries: 1, markets: 2, houses: 4, reserveFoodDays: 30, reserveGold: 2000 };

function count(kid, key) { return db.prepare("SELECT COUNT(*) c FROM buildings WHERE kingdom_id = ? AND building_key = ? AND settlement_id IS NULL AND (level >= 1 OR days_remaining > 0 OR status IN ('building', 'queued'))").get(kid, key).c; }

function progress(kid) {
  const k = db.prepare('SELECT current_day, tax_rate FROM kingdoms WHERE id = ?').get(kid) || { current_day: 1, tax_rate: 10 };
  const r = db.prepare('SELECT gold, food FROM resources WHERE kingdom_id = ?').get(kid) || { gold: 0, food: 0 };
  const pop = (db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid) || {}).total || startPopulation();
  const out = {}; const put = (id, done, have, need) => { out[id] = { done: done === null ? null : !!done, have: have === undefined ? null : have, need: need === undefined ? null : need }; };
  const farms = count(kid, 'fazenda_trigo'), saws = count(kid, 'serraria'), qua = count(kid, 'pedreira'), mk = count(kid, 'mercado'), hs = count(kid, 'casa');
  put('p1', db.prepare('SELECT 1 FROM scenario_state WHERE kingdom_id = ?').get(kid) || k.current_day >= 2);
  put('p2', farms >= MIN.farms, farms, MIN.farms);
  put('p3', k.current_day >= 6, Math.max(0, k.current_day - 1), 5);
  put('p4', saws >= MIN.saws && qua >= MIN.quarries, saws + qua, MIN.saws + MIN.quarries);
  put('p5', mk >= MIN.markets, mk, MIN.markets);
  put('p6', hs >= MIN.houses, hs, MIN.houses);
  put('p7', k.current_day >= 15 && farms >= MIN.farms && r.food > pop * Eng.FOOD_PER_CAPITA * 5);
  put('p8', Number(k.tax_rate) !== 10);
  put('p9', db.prepare('SELECT 1 FROM tech_research WHERE kingdom_id = ?').get(kid));
  put('p10', count(kid, 'biblioteca') + count(kid, 'quartel') >= 1);
  put('p11', null); put('p12', null);
  put('p13', db.prepare("SELECT 1 FROM campaign_state WHERE kingdom_id = ? AND (era > 1 OR free_mode = 1 OR end_type IS NOT NULL)").get(kid) ? true : null);
  const cid = db.prepare("SELECT COUNT(*) c FROM settlements s JOIN city_state c ON c.settlement_id = s.id WHERE s.kingdom_id = ? AND s.is_capital = 0 AND c.governor_id IS NOT NULL").get(kid).c;
  put('p14', cid >= 1, cid, 1);
  const emb = db.prepare('SELECT COUNT(*) c FROM diplomacy_relations WHERE kingdom_id = ? AND embassy_level > 0').get(kid).c, tr = db.prepare('SELECT COUNT(*) c FROM treaties WHERE kingdom_id = ?').get(kid).c;
  put('p15', emb >= 1 && tr >= 1, Math.min(emb, 1) + Math.min(tr, 1), 2);
  const foodDays = r.food / Math.max(1, pop * Eng.FOOD_PER_CAPITA);
  put('p16', foodDays >= MIN.reserveFoodDays && r.gold >= MIN.reserveGold, Math.round(foodDays), MIN.reserveFoodDays);
  return out;
}

// ---- guia personalizado -------------------------------------------------------------------------------------------------
const ESTILO_POR_CATEGORIA = { democracias: 'mercador', autocracias: 'conquistador', monarquias: 'construtor', oligarquias: 'mercador', estruturas: 'sabio' };
const TERRENO = {
  planicie: 'Capital em planície: terra boa para fazendas. Comida é o seu menor problema; invista cedo em casas e mercados.',
  floresta: 'Capital em floresta: madeira não vai faltar (serrarias rendem), mas as fazendas precisam de mais cuidado com a comida.',
  montanha: 'Capital em montanha: pedra e ferro por perto. Plante comida cedo, porque a terra é menos generosa, e pense em Quartel e muralhas.',
  deserto: 'Capital em deserto: comida é o ponto fraco. Faça fazendas logo, guarde reserva e use o comércio para comprar o que falta.',
  oceano: 'Capital à beira-mar: pesca e comércio são o seu forte; olhe os portos em Infraestrutura quando a economia estiver estável.',
};
function efeitos(e) {
  const l = []; const sgn = (n) => (n > 0 ? '+' : '') + n;
  if (e.stability) l.push(`estabilidade ${sgn(e.stability)}`); if (e.happiness) l.push(`felicidade ${sgn(e.happiness)}`);
  if (e.economyMult && e.economyMult !== 1) l.push(`economia ${sgn(Math.round((e.economyMult - 1) * 100))}%`); if (e.growthMult && e.growthMult !== 1) l.push(`crescimento ${sgn(Math.round((e.growthMult - 1) * 100))}%`);
  if (e.corruption) l.push(`corrupção ${sgn(e.corruption)}`); if (e.adminEfficiency) l.push(`administração ${sgn(e.adminEfficiency)}`);
  return l;
}

function personal(kid) {
  const k = db.prepare('SELECT * FROM kingdoms WHERE id = ?').get(kid); if (!k) return null;
  const gov = Gov.getGovernment(k.government) || { name: k.government, icon: '🏛️', description: '', traits: [], effects: {}, category: 'monarquias' };
  const OC = require('./originCatalog'); const origem = OC.ORIGINS[k.origin] || null; const trad = OC.TRADITIONS[k.tradition] || null;
  const terr = db.prepare('SELECT t.terrain FROM territories t WHERE t.id = ?').get(k.territory_id); const terreno = terr ? terr.terrain : '';
  const sc = db.prepare('SELECT key, status FROM scenario_state WHERE kingdom_id = ?').get(kid); const SC = require('./scenarios').SCENARIOS;
  const cenario = sc && SC[sc.key] ? { nome: SC[sc.key].name, icone: SC[sc.key].icon, meta: SC[sc.key].goal.text, status: sc.status } : null;
  const prog = progress(kid); const falta = PASSOS.filter((p) => prog[p.id].done === false);
  const r = db.prepare('SELECT gold, food FROM resources WHERE kingdom_id = ?').get(kid) || { gold: 0, food: 0 }; const pop = (db.prepare('SELECT total FROM population WHERE kingdom_id = ?').get(kid) || {}).total || 0;
  const alertas = []; const diasComida = pop ? r.food / (pop * Eng.FOOD_PER_CAPITA) : 99;
  if (diasComida < 10) alertas.push({ icone: '🌾', texto: `Sua comida dá para cerca de ${Math.max(0, Math.floor(diasComida))} dias. Construa fazendas agora.`, onde: 'construcoes' });
  if (r.gold < 300) alertas.push({ icone: '💰', texto: 'Seu ouro está baixo. Evite gastos novos e confira o imposto.', onde: 'economia' });
  const estilo = ESTILO_POR_CATEGORIA[gov.category] || 'construtor';
  return {
    reino: { nome: k.name, governante: k.ruler_name, capital: k.capital_name, dia: k.current_day },
    governo: { chave: gov.key || k.government, nome: gov.name, icone: gov.icon, descricao: gov.description, tracos: gov.traits || [], efeitos: efeitos(gov.effects || {}), categoria: gov.category },
    origem: origem ? { nome: origem.name, icone: origem.icon, historia: origem.story, bonus: origem.bonus, custo: origem.cost } : null,
    tradicao: trad ? { nome: trad.name, icone: trad.icon, bonus: trad.bonus, custo: trad.cost } : null,
    cenario, terreno, dicaTerreno: TERRENO[terreno] || '', estilo, alertas,
    proximos: falta.slice(0, 3).map((p) => p.id), faltam: falta.length,
  };
}

function all(kid) { return { facts: facts(), progress: kid ? progress(kid) : null, personal: kid ? personal(kid) : null, passos: PASSOS.map((p) => p.id), min: MIN }; }
module.exports = { facts, progress, personal, all, PASSOS, MIN, FARM_LOT };
