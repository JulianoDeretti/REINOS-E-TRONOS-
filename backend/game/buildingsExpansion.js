// game/buildingsExpansion.js — Etapa 44: EXPANSÃO AUTORAL DO CATÁLOGO DE CONSTRUÇÕES.
// Cada construção é escrita à mão em game/content/buildings/<categoria>.js como [nome, ícone, descrição, arquétipo, tier, profissão?].
// O arquétipo define a RECEITA de efeitos (o que a construção faz); o tier (1–5) escala produção, custo, equipe e prazo, e (tier ≥ 2) a construção
// só é liberada pela TECNOLOGIA do ramo certo. Toda a expansão é dados: o motor do jogo a trata como qualquer outra construção.
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const OUT = [1, 1.7, 2.6, 3.8, 5.2], SOFT = OUT.map((v) => Math.pow(v, 0.72)), COST = [1, 1.9, 3.2, 5, 7.5], WORK = [1, 1.2, 1.5, 1.8, 2.2], DAYS = [1, 2, 3, 4, 6], MAINT = [1, 1.5, 2.2, 3, 4], LVL = [5, 5, 4, 4, 3];
const r5 = (n) => Math.max(5, Math.round(n / 5) * 5); const r1 = (n) => Math.round(n * 10) / 10;
// ---- arquétipos: base no tier 1. prod = produção/dia; hap/stab/know = bônus; cost = custo base; w = trabalhadores; m = manutenção; in = insumo consumido
const A = {
  farm: { prof: 'Agricultor', cost: { gold: 80, wood: 40 }, w: 4, m: 0, prod: { food: 22 } }, cash: { prof: 'Agricultor', cost: { gold: 110, wood: 40 }, w: 4, m: 1, prod: { food: 9, gold: 12 } }, herd: { prof: 'Pastor', cost: { gold: 100, wood: 50 }, w: 4, m: 1, prod: { food: 18, gold: 6 } },
  wood: { prof: 'Lenhador', cost: { gold: 80, stone: 15 }, w: 4, m: 0, prod: { wood: 18 } }, stone: { prof: 'Mineiro', cost: { gold: 100, wood: 40 }, w: 5, m: 1, prod: { stone: 16 } }, iron: { prof: 'Mineiro', cost: { gold: 140, wood: 50, stone: 20 }, w: 5, m: 1, prod: { iron: 10 } },
  coal: { prof: 'Mineiro', cost: { gold: 120, wood: 50 }, w: 5, m: 1, prod: { coal: 12 } }, copper: { prof: 'Mineiro', cost: { gold: 130, wood: 50, stone: 15 }, w: 5, m: 1, prod: { copper: 9 } }, silver: { prof: 'Mineiro', cost: { gold: 200, wood: 60, stone: 40 }, w: 5, m: 2, prod: { silver: 5 } },
  marble: { prof: 'Escultor de Pedra', cost: { gold: 180, wood: 50, stone: 60 }, w: 5, m: 2, prod: { marble: 5 } }, crystal: { prof: 'Cristaleiro', cost: { gold: 260, wood: 60, stone: 60 }, w: 4, m: 2, prod: { crystals: 4 } },
  craft: { prof: 'Artesão', cost: { gold: 150, wood: 50, stone: 20 }, w: 4, m: 1, prod: { gold: 16 } }, craftW: { prof: 'Artesão', cost: { gold: 160, wood: 60, stone: 20 }, w: 4, m: 1, prod: { gold: 22 }, in: { wood: 5 } }, craftI: { prof: 'Artesão', cost: { gold: 200, wood: 60, stone: 40 }, w: 4, m: 2, prod: { gold: 26 }, in: { iron: 4 } },
  craftS: { prof: 'Artesão', cost: { gold: 180, wood: 50, stone: 40 }, w: 4, m: 1, prod: { gold: 22 }, in: { stone: 5 } }, craftF: { prof: 'Artesão', cost: { gold: 150, wood: 60, stone: 20 }, w: 4, m: 1, prod: { gold: 20 }, in: { food: 6 } },
  trade: { prof: 'Comerciante', cost: { gold: 150, wood: 60 }, w: 5, m: 1, prod: { gold: 17 }, pgb: 0.006 }, bank: { prof: 'Banqueiro', cost: { gold: 260, stone: 80 }, w: 4, m: 3, prod: { gold: 8 }, gbp: 1 }, port: { prof: 'Estivador', cost: { gold: 230, wood: 120, stone: 40 }, w: 6, m: 2, prod: { gold: 20 }, pgb: 0.004 },
  house: { prof: null, cost: { gold: 45, wood: 55 }, w: 0, m: 0, hous: 8 }, luxury: { prof: null, cost: { gold: 110, wood: 60, stone: 40 }, w: 0, m: 1, hous: 6, hap: 1.2 },
  joy: { prof: 'Artista', cost: { gold: 140, wood: 60, stone: 30 }, w: 2, m: 1, hap: 3 }, joyGold: { prof: 'Guia', cost: { gold: 130, wood: 70 }, w: 3, m: 1, hap: 1.8, prod: { gold: 9 } }, faith: { prof: 'Clérigo', cost: { gold: 160, wood: 60, stone: 60 }, w: 2, m: 1, hap: 2.5, stab: 1.5 },
  order: { prof: 'Funcionário', cost: { gold: 220, wood: 80, stone: 80 }, w: 4, m: 2, stab: 3 }, law: { prof: 'Magistrado', cost: { gold: 260, stone: 90 }, w: 3, m: 2, stab: 2, gbp: 0.6 }, guard: { prof: 'Guarda', cost: { gold: 100, wood: 60 }, w: 3, m: 1, stab: 1.5 }, soldier: { prof: 'Soldado', cost: { gold: 200, wood: 90, stone: 50 }, w: 6, m: 3, stab: 2.5 },
  know: { prof: 'Estudioso', cost: { gold: 200, wood: 90, stone: 40 }, w: 3, m: 2, know: 4, hap: 1.5 }, archive: { prof: 'Arquivista', cost: { gold: 240, wood: 80, stone: 70 }, w: 3, m: 2, know: 3, hap: 1, pres: true },
  heal: { prof: 'Curandeiro', cost: { gold: 160, wood: 70, stone: 20 }, w: 3, m: 2, hap: 2, growth: 0.04 }, store: { prof: 'Estoquista', cost: { gold: 90, wood: 80 }, w: 2, m: 1, store: { wood: 1200, stone: 1200, iron: 700 } }, storeF: { prof: 'Estoquista', cost: { gold: 90, wood: 80 }, w: 2, m: 1, store: { food: 2200 } },
  mana: { prof: 'Aprendiz Arcano', cost: { gold: 250, crystals: 25, stone: 60 }, w: 3, m: 2, prod: { mana: 14 } }, ward: { prof: 'Abjurador', cost: { gold: 240, crystals: 20, stone: 60 }, w: 3, m: 2, prod: { mana: 7 }, stab: 1.5 },
  explore: { prof: 'Batedor', cost: { gold: 170, wood: 70 }, w: 3, m: 1, expl: true }, build: { prof: 'Mestre de Obras', cost: { gold: 200, wood: 90, stone: 50 }, w: 4, m: 2, builder: 15 }, infra: { prof: 'Engenheiro', cost: { gold: 140, stone: 70 }, w: 2, m: 1, stab: 1.2, hap: 1 },
};
const BRANCHES = { agricultura: ['agricultura', 'pecuaria'], extracao: ['mineracao', 'metalurgia'], industria: ['industria', 'metalurgia', 'engenharia'], comercio: ['comercio', 'economia', 'transporte'], moradia: ['construcao', 'arquitetura'], militar: ['militar', 'defesa'], governo: ['governo', 'administracao'], conhecimento: ['educacao', 'ciencia'], religiao: ['cultura', 'sociedade'], saude: ['medicina'], infraestrutura: ['engenharia', 'construcao', 'transporte'], cultura: ['cultura', 'comunicacao'], armazenamento: ['transporte', 'comercio', 'construcao'], magia: ['magia'], policia: ['defesa', 'governo'], turismo: ['cultura', 'navegacao'], exploracao: ['exploracao', 'navegacao'] };
const CATS = Object.keys(BRANCHES);
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
function techFor(cat, name, tier, techs) { if (tier < 2) return null; const want = tier - 1; const pool = techs.filter((t) => BRANCHES[cat].includes(t.category) && t.tier === want); const pool2 = pool.length ? pool : techs.filter((t) => BRANCHES[cat].includes(t.category) && t.tier <= want).sort((a, b) => b.tier - a.tier); return pool2.length ? pool2[hash(cat + name) % Math.min(pool2.length, pool.length ? pool.length : 3)].key : null; }
function make(cat, e, techs) {
  const [name, icon, description, arch, tier, prof] = e; const a = A[arch]; if (!a) throw new Error(`arquétipo desconhecido: ${arch} (${name})`); const t = tier - 1; const k = slug(name);
  const def = { key: `x_${cat}_${k}`, name, category: cat, icon, profession: prof || a.prof, description, maxLevel: LVL[t], buildDays: DAYS[t], baseCost: {}, workersBase: a.w ? Math.max(1, Math.round(a.w * WORK[t])) : 0, workersPerLevel: a.w ? Math.max(1, Math.round(a.w * WORK[t] / 2)) : 0, maintenance: Math.round(a.m * MAINT[t]), tier, expansion: true };
  for (const [r, v] of Object.entries(a.cost)) def.baseCost[r] = r5(v * COST[t]);
  if (a.prod) { def.production = {}; def.productionPerLevel = {}; for (const [r, v] of Object.entries(a.prod)) { def.production[r] = Math.max(1, Math.round(v * OUT[t])); def.productionPerLevel[r] = Math.max(1, Math.round(v * OUT[t] / 2)); } }
  if (a.in) { def.consumption = {}; def.consumptionPerLevel = {}; for (const [r, v] of Object.entries(a.in)) { def.consumption[r] = Math.max(1, Math.round(v * OUT[t] * 0.8)); def.consumptionPerLevel[r] = Math.max(1, Math.round(v * OUT[t] * 0.4)); } }
  if (a.hap) { def.happinessBonus = r1(a.hap * SOFT[t]); def.happinessBonusPerLevel = r1(a.hap * SOFT[t] / 2); }
  if (a.stab) { def.stabilityBonus = r1(a.stab * SOFT[t]); def.stabilityBonusPerLevel = r1(a.stab * SOFT[t] / 2); }
  if (a.know) { def.knowledge = Math.max(1, Math.round(a.know * OUT[t])); def.knowledgePerLevel = Math.max(1, Math.ceil(def.knowledge / 2)); }
  if (a.pres) def.preserves = true; if (a.growth) def.growthBonus = r1(a.growth * (1 + 0.3 * t) * 100) / 100;
  if (a.hous) { def.housing = Math.round(a.hous * OUT[t]); def.housingPerLevel = Math.max(1, Math.round(a.hous * OUT[t] / 2)); }
  if (a.pgb) def.populationGoldBonus = r1(a.pgb * SOFT[t] * 1000) / 1000; if (a.gbp) { def.goldBonusPercent = r1(a.gbp * SOFT[t]); def.goldBonusPercentPerLevel = r1(a.gbp * SOFT[t] / 2); }
  if (a.store) { def.storageBonus = {}; def.storageBonusPerLevel = {}; for (const [r, v] of Object.entries(a.store)) { def.storageBonus[r] = Math.round(v * OUT[t]); def.storageBonusPerLevel[r] = Math.round(v * OUT[t] / 2); } }
  if (a.expl) def.exploration = { range: 2 + tier, safety: tier, reveal: tier >= 3 ? 2 : 1 };
  if (a.builder) { def.builderBonus = Math.round(a.builder * OUT[t]); def.builderBonusPerLevel = Math.round(a.builder * OUT[t] * 0.5); if (tier >= 3) def.queueSlotBonus = 1; }
  const tech = techFor(cat, name, tier, techs); if (tech) def.requiresTech = tech; return def;
}
let CACHE = null;
function build(techs) { if (CACHE) return CACHE; const out = []; const seenK = new Set(), seenN = new Set(); for (const cat of CATS) { let list = []; try { list = require('./content/buildings/' + cat); } catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; } for (const e of list) { const d = make(cat, e, techs); if (seenK.has(d.key) || seenN.has(d.name.toLowerCase())) continue; seenK.add(d.key); seenN.add(d.name.toLowerCase()); out.push(d); } } CACHE = out; return out; }
module.exports = { build, make, A, BRANCHES, CATS, slug };
