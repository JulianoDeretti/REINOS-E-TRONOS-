require('../database/dev');
// game/objectivesQuality.js — Etapa 38: revisão de qualidade do catálogo de objetivos.
// 92% dos objetivos eram "construa N de X" (870 construções × 6 marcos), com títulos de plural/gênero errados.
// Aqui: (1) o texto é corrigido e varia; (2) cada objetivo recebe um NÍVEL: "núcleo" (aparece e conta) ou "extra" (colecionador:
// continua valendo e dando recompensa, mas fica fora da lista e do contador por padrão).
const C = require('./contentEngine');
const KEEP_N = new Set([1, 10]); // marcos que valem como "núcleo": a primeira de cada e a maestria
const DESC1 = [(g, x) => `Construa sua primeira ${x}.`, (g, x) => `Erga ${g.um} ${x} pela primeira vez.`, (g, x) => `Ponha de pé ${g.um} ${x} em seu reino.`, (g, x) => `Inaugure ${g.um} ${x}.`];
const DESCN = [(n, x) => `Construa ${n} unidades de ${x}.`, (n, x, p) => `Mantenha ${n} ${p} em funcionamento.`, (n, x, p) => `Erga ${n} ${p} em seu reino.`, (n, x, p) => `Tenha ${n} ${p} de pé ao mesmo tempo.`];
// Etapa 46: a recompensa SEGUE O TEMA da conquista (comida→comida, minério→minério, dinheiro→dinheiro…). O valor equivale ao ouro de antes, ajustado pelo "preço" de cada recurso.
const RES_SCALE = { gold: 1, food: 1.5, wood: 1.2, stone: 1, iron: 0.6, coal: 0.8, copper: 0.6, silver: 0.3, marble: 0.3, crystals: 0.2, mana: 0.4 };
const CAT_RES = { agricultura: 'food', extracao: 'stone', industria: 'gold', comercio: 'gold', moradia: 'wood', militar: 'iron', governo: 'gold', conhecimento: 'crystals', religiao: 'gold', saude: 'food', infraestrutura: 'stone', cultura: 'gold', armazenamento: 'wood', magia: 'mana', policia: 'iron', turismo: 'gold', exploracao: 'food' };
const TERRAIN_RES = { floresta: 'wood', selva: 'wood', montanha: 'stone', colina: 'stone', planicie: 'food', vale: 'food', pantano: 'food', deserto: 'gold', costa: 'gold', oceano: 'food', congelada: 'crystals', tundra: 'iron', vulcanica: 'iron', magico: 'mana', ruinas: 'gold', antigas: 'gold' };
const Buildings = require('./buildingsCatalog');
function themeOf(o) {
  let m = /^res_([a-z]+)_\d+$/.exec(o.key); if (m && RES_SCALE[m[1]]) return m[1];
  m = /^build_(?:count|level)_(.+)_\d+$/.exec(o.key); if (m) { let b = null; try { b = Buildings.getDef(m[1]); } catch (_e) { __kotDev(_e); b = null; } if (b) { if (b.category === 'extracao' || b.category === 'magia') { const pr = Object.entries(b.production || {}).sort((x, y) => y[1] - x[1])[0]; if (pr && RES_SCALE[pr[0]]) return pr[0]; } return CAT_RES[b.category] || 'gold'; } }
  m = /^territory_terrain_([a-z]+)_\d+$/.exec(o.key); if (m) return TERRAIN_RES[m[1]] || 'gold';
  if (/^pop_/.test(o.key)) return 'food'; if (/^army/.test(o.key)) return 'iron'; if (/^tech_/.test(o.key)) return 'crystals';
  return 'gold';
}
function themedReward(o) { const base = (o.reward && o.reward.gold) || 0; const res = themeOf(o); if (!base) return o.reward || { gold: 0 }; return { [res]: Math.max(5, Math.round(base * RES_SCALE[res] / 5) * 5) }; }
function apply(objectives) {
  const B = require('./buildingsCatalog').BUILDINGS; const byKey = new Map(B.map(b => [b.key, b])); let core = 0, extra = 0;
  const maxLevel = new Map(); for (const o of objectives) { const m = /^build_level_(.+)_(\d+)$/.exec(o.key); if (m) maxLevel.set(m[1], Math.max(maxLevel.get(m[1]) || 0, Number(m[2]))); }
  for (const o of objectives) {
    const m = /^build_count_(.+)_(\d+)$/.exec(o.key); let tier = 'core';
    if (m) {
      const b = byKey.get(m[1]); const n = Number(m[2]);
      if (b) {
        const name = b.name; const h = C.hash(o.key); const g = C.grammar(name); const lower = name.toLowerCase();
        o.title = C.countTitle(n, name); o.desc = n === 1 ? DESC1[h % DESC1.length](g, lower) : DESCN[h % DESCN.length](n, lower, C.pluralName(lower));
        tier = (!/^gen_/.test(b.key) && !b.expansion && KEEP_N.has(n)) ? 'core' : 'extra';
      }
    }
    const lv = /^build_level_(.+)_(\d+)$/.exec(o.key);
    if (lv) {
      const b = byKey.get(lv[1]); const n = Number(lv[2]);
      if (b) { const g = C.grammar(b.name); const lower = b.name.toLowerCase(); const h = C.hash(o.key); o.title = `${b.name} — nível ${n}`; o.desc = [`Evolua ${g.um} ${lower} até o nível ${n}.`, `Leve ${g.um} ${lower} ao nível ${n}.`, `Aprimore ${g.um} ${lower} até o nível ${n}.`][h % 3]; tier = (!/^gen_/.test(b.key) && !b.expansion && n === (maxLevel.get(lv[1]) || n)) ? 'core' : 'extra'; }
    }
    o.tier = tier; if (tier === 'core') core++; else extra++;
  }
  for (const o of objectives) o.reward = themedReward(o);
  return { core, extra };
}
module.exports = { apply, themeOf, RES_SCALE };
