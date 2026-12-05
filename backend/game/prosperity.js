// game/prosperity.js — Etapa 131: PROSPERIDADE e NECESSIDADES POR CAMADA. Só LÊ o estado (nada é consumido ou punido por aqui).
// O povo tem três camadas de necessidade: BÁSICA (comida, segurança), CONFORTO (saúde, fé, comércio) e LUXO (cultura, saber, turismo; só a partir de 800 hab.).
// A nota 0–100 mistura as camadas (40/35/25) e libera vantagens por faixa: mais mercadores, mais editos e melhor preço nas encomendas.
const db = require('../database/db'); const B = require('./buildingsCatalog');
let CAT = null; const catOf = (key) => { if (!CAT) { CAT = {}; for (const d of Object.values(B.BUILDINGS)) CAT[d.key] = d.category; } return CAT[key]; };
const TIERS = [
  { min: 0, name: 'Povoado', icon: '🏕️', unlock: 'Nada ainda: cuide primeiro da comida e da segurança.' },
  { min: 25, name: 'Vila Próspera', icon: '🏘️', unlock: 'Mercadores visitam com mais frequência (a cada ~11 dias, em vez de 14).' },
  { min: 50, name: 'Cidade Florescente', icon: '🏙️', unlock: '+1 vaga de edito (4 no total).' },
  { min: 75, name: 'Reino Próspero', icon: '👑', unlock: '+1 vaga de edito (5 no total) e mercadores pagam +10% a mais.' },
];
const tierOf = (s) => { let t = 0; TIERS.forEach((x, i) => { if (s >= x.min) t = i; }); return t; };
const pct = (a, b) => Math.max(0, Math.min(1, b <= 0 ? 1 : a / b));
function view(kid) {
  const pop = (db.prepare('SELECT total, last_food_net n FROM population WHERE kingdom_id = ?').get(kid) || { total: 0, n: 0 }); const res = db.prepare('SELECT food FROM resources WHERE kingdom_id = ?').get(kid) || { food: 0 };
  const k = db.prepare('SELECT stability, happiness FROM kingdoms WHERE id = ?').get(kid) || { stability: 50, happiness: 50 };
  const cnt = {}; for (const r of db.prepare('SELECT building_key, COUNT(*) c FROM buildings WHERE kingdom_id = ? AND level > 0 GROUP BY building_key').all(kid)) { const c = catOf(r.building_key); if (c) cnt[c] = (cnt[c] || 0) + r.c; }
  const net = pop.n || 0; const foodDays = net < -0.5 ? res.food / -net : 99;
  const needN = (per) => Math.max(1, Math.ceil(pop.total / per)); const item = (label, have, need, hint) => ({ label, have, need, ok: have >= need, pct: Math.round(pct(have, need) * 100), hint });
  const basic = [{ label: 'Comida para os próximos dias', have: Math.min(30, Math.floor(foodDays)), need: 30, ok: foodDays >= 30, pct: Math.round(pct(foodDays, 30) * 100), hint: foodDays >= 30 ? 'O celeiro aguenta mais de 30 dias.' : 'Construa fazendas ou compre comida: a meta é ter 30 dias de reserva.' }];
  basic.push(pop.total >= 300 ? item('Segurança (policia/militar)', (cnt.policia || 0) + (cnt.militar || 0), needN(2500), 'Construa postos de guarda ou quartéis: cada ~2.500 habitantes pedem um.') : { label: 'Segurança', have: 1, need: 1, ok: true, pct: 100, hint: 'Ainda não é necessária: o povoado é pequeno (a partir de 300 habitantes).' });
  const comfort = [item('Saúde (hospital, boticário…)', cnt.saude || 0, needN(2500), 'Construa na categoria Saúde: cada ~2.500 habitantes pedem um prédio.'), item('Fé (templo, capela…)', cnt.religiao || 0, needN(2500), 'Construa na categoria Religião: cada ~2.500 habitantes pedem um prédio.'), item('Comércio (mercado, loja…)', cnt.comercio || 0, needN(2500), 'Construa na categoria Comércio: cada ~2.500 habitantes pedem um prédio.')];
  const luxOn = pop.total >= 800; const luxury = luxOn ? [item('Cultura (teatro, museu…)', cnt.cultura || 0, needN(6000), 'Construa na categoria Cultura: cada ~6.000 habitantes pedem um prédio.'), item('Saber (escola, biblioteca…)', cnt.conhecimento || 0, needN(6000), 'Construa na categoria Conhecimento.'), item('Turismo (hospedagem, monumentos…)', cnt.turismo || 0, needN(6000), 'Construa na categoria Turismo.')] : [{ label: 'Luxo', have: 0, need: 0, ok: true, pct: 100, hint: 'Libera a partir de 800 habitantes: o povo pobre ainda não pede luxo.' }];
  const avg = (a) => a.reduce((s, x) => s + x.pct, 0) / a.length;
  const bPct = Math.round(avg(basic) * 0.7 + Math.min(100, k.stability) * 0.3), cPct = Math.round(avg(comfort) * 0.8 + Math.min(100, k.happiness) * 0.2), lPct = Math.round(avg(luxury));
  const score = Math.round(bPct * 0.4 + cPct * 0.35 + lPct * 0.25); const t = tierOf(score); const nx = TIERS[t + 1] || null;
  const layers = [{ key: 'basica', icon: '🍞', name: 'Básica', pct: bPct, items: basic, why: 'Sem isso o povo sofre: comida e segurança. Pesa 40% da nota.' }, { key: 'conforto', icon: '🛋️', name: 'Conforto', pct: cPct, items: comfort, why: 'Saúde, fé e comércio tornam a vida digna. Pesa 35%.' }, { key: 'luxo', icon: '💎', name: 'Luxo', pct: lPct, items: luxury, locked: !luxOn, why: 'Cultura, saber e turismo: só importam em cidades maiores. Pesa 25%.' }];
  const worst = layers.flatMap((l) => l.items.map((i) => ({ ...i, layer: l.name }))).filter((i) => !i.ok).sort((a, b) => a.pct - b.pct)[0] || null;
  return { score, tier: t, tierName: TIERS[t].name, tierIcon: TIERS[t].icon, layers, tiers: TIERS.map((x, i) => ({ ...x, reached: i <= t })), next: nx ? { at: nx.min, name: nx.name, unlock: nx.unlock, missing: nx.min - score } : null, focus: worst ? `Melhor próximo passo: ${worst.layer} → ${worst.label}. ${worst.hint}` : 'Todas as necessidades estão atendidas. Continue crescendo!', why: 'A prosperidade mede o quanto o povo é bem servido, em três camadas. Não é um castigo: serve para você saber o que construir e para liberar vantagens.' };
}
const score = (kid) => { try { return view(kid).score; } catch (_e) { __kotDev(_e); return 0; } };
const tier = (kid) => { try { return view(kid).tier; } catch (_e) { __kotDev(_e); return 0; } };
module.exports = { view, score, tier, TIERS };
