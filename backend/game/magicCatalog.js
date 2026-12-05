// game/magicCatalog.js
// Catalogo ESTATICO de magia: escolas, magos, feiticos, artefatos,
// criaturas, rituais de descoberta, portais dimensionais e guildas.
// Reaproveita o mana e os cristais ja existentes desde a Etapa 4, as 18
// construcoes magicas e a arvore de tecnologia "magia" da Etapa 10 — o
// que faltava era o sistema por tras deles.

// ------------------------------------------------------------------
// Escolas de magia: cada uma com um dominio e um pequeno efeito real
// ------------------------------------------------------------------
const SCHOOLS = {
  fogo: { name: 'Fogo', icon: '🔥', effect: { combatPower: 0.08 } },
  agua: { name: 'Água', icon: '💧', effect: { foodPct: 3 } },
  gelo: { name: 'Gelo', icon: '❄️', effect: { defenseShield: 0.06 } },
  terra: { name: 'Terra', icon: '🪨', effect: { stonePct: 4 } },
  ar: { name: 'Ar', icon: '🌬️', effect: { speedBonus: 0.1 } },
  raio: { name: 'Raio', icon: '⚡', effect: { combatPower: 0.06 } },
  natureza: { name: 'Natureza', icon: '🌿', effect: { foodPct: 3, happiness: 0.3 } },
  luz: { name: 'Luz', icon: '✨', effect: { happiness: 0.6 } },
  trevas: { name: 'Trevas', icon: '🌑', effect: { aggressionShield: 0.06 } },
  arcana: { name: 'Arcana', icon: '🔮', effect: { knowledgePct: 4 } },
  cura: { name: 'Cura', icon: '💚', effect: { health: 5 } },
  ilusao: { name: 'Ilusão', icon: '🎭', effect: { tariffDelta: -2 } },
};

// ------------------------------------------------------------------
// Magos: cargos por experiencia (igual ao padrao de sacerdotes/generais)
// ------------------------------------------------------------------
const MAGE_RANKS = [
  { min: 0, key: 'aprendiz', name: 'Aprendiz', icon: '📘' },
  { min: 30, key: 'mago', name: 'Mago', icon: '🧙' },
  { min: 70, key: 'arquimago', name: 'Arquimago', icon: '🧙‍♂️' },
];

// ------------------------------------------------------------------
// Feiticos: custo de mana, poder, chance de sucesso base e efeito
// ------------------------------------------------------------------
const SPELLS = [
  { key: 'bola_fogo', name: 'Bola de Fogo', icon: '🔥', school: 'fogo', manaCost: 25, effect: { gold: 40 }, tag: 'ataque', desc: 'Usada para abrir caminho em expedições e reforçar o moral militar.' },
  { key: 'muralha_gelo', name: 'Muralha de Gelo', icon: '🧊', school: 'gelo', manaCost: 30, effect: { stability: 1 }, tag: 'defesa', desc: 'Fortifica temporariamente as defesas do reino.' },
  { key: 'cura_em_massa', name: 'Cura em Massa', icon: '💚', school: 'cura', manaCost: 35, effect: { happiness: 1.5 }, tag: 'suporte', desc: 'Trata doenças e feridas da população.' },
  { key: 'bencao_colheita', name: 'Bênção da Colheita', icon: '🌾', school: 'natureza', manaCost: 20, effect: { food: 150 }, tag: 'economia', desc: 'Acelera a produção agrícola por um tempo.' },
  { key: 'chuva_raio', name: 'Chuva de Raios', icon: '⚡', school: 'raio', manaCost: 40, effect: { gold: 60 }, tag: 'ataque', desc: 'Devasta uma área, útil contra ameaças externas.' },
  { key: 'escudo_arcano', name: 'Escudo Arcano', icon: '🛡️', school: 'arcana', manaCost: 30, effect: { stability: 1.5 }, tag: 'defesa', desc: 'Protege construções importantes de sabotagem.' },
  { key: 'iluminar_mente', name: 'Iluminar a Mente', icon: '💡', school: 'luz', manaCost: 25, effect: { happiness: 1 }, tag: 'suporte', desc: 'Inspira a população, melhorando o ânimo geral.' },
  { key: 'visao_sombria', name: 'Visão Sombria', icon: '👁️', school: 'trevas', manaCost: 20, effect: { gold: 30 }, tag: 'economia', desc: 'Revela oportunidades escondidas no mercado.' },
  { key: 'disfarce_ilusorio', name: 'Disfarce Ilusório', icon: '🎭', school: 'ilusao', manaCost: 20, effect: { stability: 1 }, tag: 'suporte', desc: 'Confunde espiões e reduz riscos de sabotagem.' },
  { key: 'ventos_favoraveis', name: 'Ventos Favoráveis', icon: '🌬️', school: 'ar', manaCost: 15, effect: { gold: 25 }, tag: 'economia', desc: 'Acelera caravanas e rotas comerciais.' },
  { key: 'pedra_viva', name: 'Pedra Viva', icon: '🪨', school: 'terra', manaCost: 25, effect: { stone: 120 }, tag: 'economia', desc: 'Transmuta terra comum em pedra de construção.' },
  { key: 'mares_calmos', name: 'Marés Calmas', icon: '🌊', school: 'agua', manaCost: 20, effect: { food: 100 }, tag: 'economia', desc: 'Favorece a pesca e a agricultura irrigada.' },
];

// ------------------------------------------------------------------
// Rituais de descoberta de artefatos (risco real, como em todas as fases)
// ------------------------------------------------------------------
const ARTIFACT_RARITIES = [
  { key: 'comum', name: 'Comum', icon: '⚪', mult: 1, chance: 0.45 },
  { key: 'raro', name: 'Raro', icon: '🔵', mult: 2, chance: 0.3 },
  { key: 'epico', name: 'Épico', icon: '🟣', mult: 3.5, chance: 0.17 },
  { key: 'lendario', name: 'Lendário', icon: '🟡', mult: 6, chance: 0.07 },
  { key: 'divino', name: 'Divino', icon: '⭐', mult: 10, chance: 0.01 },
];
const ARTIFACT_NAMES = {
  fogo: ['Cajado Flamejante', 'Anel de Brasas'], agua: ['Pérola das Marés', 'Colar Aquático'], gelo: ['Coroa Gélida'], terra: ['Amuleto Telúrico'],
  ar: ['Pena Etérea'], raio: ['Cajado da Tempestade'], natureza: ['Semente Ancestral'], luz: ['Diadema Radiante'], trevas: ['Máscara Sombria'],
  arcana: ['Grimório Arcano', 'Cristal de Poder'], cura: ['Relicário da Vida'], ilusao: ['Espelho Enganoso'],
};
const RITUAL_DISCOVERY_COST = 150;

// ------------------------------------------------------------------
// Criaturas magicas (convocacao com risco)
// ------------------------------------------------------------------
const CREATURES = [
  { key: 'elemental_fogo', name: 'Elemental de Fogo', icon: '🔥', school: 'fogo', power: 25, risk: 0.2 },
  { key: 'elemental_agua', name: 'Elemental de Água', icon: '💧', school: 'agua', power: 20, risk: 0.15 },
  { key: 'golem_pedra', name: 'Golem de Pedra', icon: '🗿', school: 'terra', power: 30, risk: 0.1 },
  { key: 'espirito_luz', name: 'Espírito da Luz', icon: '✨', school: 'luz', power: 18, risk: 0.12 },
  { key: 'sombra_rastejante', name: 'Sombra Rastejante', icon: '🌑', school: 'trevas', power: 28, risk: 0.3 },
  { key: 'fenix', name: 'Fênix', icon: '🐦‍🔥', school: 'fogo', power: 45, risk: 0.35 },
  { key: 'grifo', name: 'Grifo', icon: '🦅', school: 'ar', power: 35, risk: 0.22 },
  { key: 'dragao_jovem', name: 'Dragão Jovem', icon: '🐉', school: 'fogo', power: 60, risk: 0.45 },
];
const SUMMON_COST = 200;

// ------------------------------------------------------------------
// Portais dimensionais
// ------------------------------------------------------------------
const PORTAL_OUTCOMES = [
  { key: 'recursos', chance: 0.3, text: 'O portal trouxe recursos de outra dimensão.' },
  { key: 'criatura', chance: 0.15, text: 'Uma criatura hostil atravessou o portal antes de ele se fechar!' },
  { key: 'conhecimento', chance: 0.2, text: 'Fragmentos de conhecimento arcano foram absorvidos.' },
  { key: 'estavel', chance: 0.15, text: 'O portal se manteve estável, mas nada de notável aconteceu.' },
  { key: 'colapso', chance: 0.12, text: 'O portal colapsou violentamente, danificando a área.' },
  { key: 'dimensao', chance: 0.08, text: 'Uma nova dimensão foi brevemente vislumbrada — conhecimento raro obtido!' },
];
const PORTAL_COST = 250;

// ------------------------------------------------------------------
// Guildas magicas
// ------------------------------------------------------------------
const GUILD_NAMES = ['Ordem Arcana', 'Conselho dos Arquimagos', 'Irmandade dos Elementos', 'Círculo da Luz Eterna', 'Guilda dos Cristais'];


// ------------------------------------------------------------------
// Etapa 22: expansao procedural para CENTENAS de feiticos e artefatos
// (mesmo padrao usado pelo eventsCatalog para gerar milhares de eventos:
// combinatoria de templates x escolas x variacoes, nao uma lista rasa).
// ------------------------------------------------------------------
const SPELL_VERB_TEMPLATES = [
  { verb: 'Toque de', tag: 'suporte', tier: 1, manaMult: 0.6, powMult: 0.6 },
  { verb: 'Rajada de', tag: 'ataque', tier: 1, manaMult: 0.8, powMult: 0.9 },
  { verb: 'Onda de', tag: 'ataque', tier: 2, manaMult: 1.1, powMult: 1.2 },
  { verb: 'Chama de', tag: 'ataque', tier: 2, manaMult: 1.2, powMult: 1.3, schoolsOnly: ['fogo', 'raio', 'vulcanica'] },
  { verb: 'Véu de', tag: 'defesa', tier: 1, manaMult: 0.7, powMult: 0.7 },
  { verb: 'Barreira de', tag: 'defesa', tier: 2, manaMult: 1.1, powMult: 1.1 },
  { verb: 'Grande Barreira de', tag: 'defesa', tier: 3, manaMult: 1.6, powMult: 1.6 },
  { verb: 'Bênção de', tag: 'suporte', tier: 2, manaMult: 1.0, powMult: 1.0 },
  { verb: 'Grande Bênção de', tag: 'suporte', tier: 3, manaMult: 1.5, powMult: 1.5 },
  { verb: 'Fúria de', tag: 'ataque', tier: 3, manaMult: 1.7, powMult: 1.8 },
  { verb: 'Sussurro de', tag: 'suporte', tier: 1, manaMult: 0.5, powMult: 0.5 },
  { verb: 'Tempestade de', tag: 'ataque', tier: 3, manaMult: 1.8, powMult: 1.9 },
  { verb: 'Abraço de', tag: 'suporte', tier: 2, manaMult: 1.0, powMult: 1.1 },
  { verb: 'Lâmina de', tag: 'ataque', tier: 2, manaMult: 1.0, powMult: 1.2 },
  { verb: 'Vórtice de', tag: 'ataque', tier: 3, manaMult: 1.6, powMult: 1.7 },
];
const SPELL_EFFECT_BY_TAG = {
  ataque: () => ({ gold: 1 }), defesa: () => ({ stability: 0.03 }), suporte: () => ({ happiness: 0.04 }),
};
const SPELL_RESOURCE_BY_SCHOOL = {
  agua: 'food', natureza: 'food', terra: 'stone', arcana: 'knowledgePct', cura: 'health', ilusao: 'tariffDelta',
};
function generateSpells() {
  const out = [];
  for (const [schoolKey, school] of Object.entries(SCHOOLS)) {
    for (const tpl of SPELL_VERB_TEMPLATES) {
      if (tpl.schoolsOnly && !tpl.schoolsOnly.includes(schoolKey)) continue;
      const manaCost = Math.round(18 * tpl.manaMult + tpl.tier * 4);
      const effBase = SPELL_EFFECT_BY_TAG[tpl.tag]();
      const resKey = SPELL_RESOURCE_BY_SCHOOL[schoolKey];
      const effect = {};
      for (const [k, mult] of Object.entries(effBase)) effect[k] = Math.round(mult * manaCost * tpl.powMult * 10) / 10;
      if (resKey && tpl.tag !== 'ataque') effect[resKey] = Math.round(manaCost * tpl.powMult * (resKey === 'health' || resKey === 'knowledgePct' ? 0.08 : 2.5));
      out.push({
        key: `${tpl.verb.toLowerCase().replace(/\s+/g, '_').normalize('NFD').replace(/[̀-ͯ]/g, '')}_${schoolKey}`,
        name: `${tpl.verb} ${school.name}`, icon: school.icon, school: schoolKey, manaCost, effect, tag: tpl.tag, tier: tpl.tier,
        desc: `Feitiço de nível ${tpl.tier} da escola de ${school.name}, uso ${tpl.tag}.`,
      });
    }
  }
  return out;
}
const GENERATED_SPELLS = generateSpells();
const ALL_SPELLS = [...SPELLS, ...GENERATED_SPELLS];

// ------------------------------------------------------------------
// Artefatos: nomes procedurais (prefixo x base x sufixo) por escola,
// combinados depois com as 5 raridades ja existentes no momento do
// ritual -- aqui so geramos o CATALOGO de nomes possiveis (centenas).
// ------------------------------------------------------------------
const ARTIFACT_PREFIXES = ['Antigo', 'Sagrado', 'Amaldiçoado', 'Esquecido', 'Radiante', 'Sombrio', 'Ancestral', 'Rúnico', 'Cristalino', 'Etéreo'];
const ARTIFACT_BASES = {
  fogo: ['Cajado', 'Anel', 'Lâmina', 'Brasa'], agua: ['Pérola', 'Colar', 'Frasco'], gelo: ['Coroa', 'Cajado', 'Prisma'],
  terra: ['Amuleto', 'Talismã', 'Pedra'], ar: ['Pena', 'Manto', 'Flauta'], raio: ['Cajado', 'Anel', 'Lança'],
  natureza: ['Semente', 'Galho', 'Grinalda'], luz: ['Diadema', 'Relicário', 'Espelho'], trevas: ['Máscara', 'Adaga', 'Grimório'],
  arcana: ['Grimório', 'Cristal', 'Orbe'], cura: ['Relicário', 'Frasco', 'Bastão'], ilusao: ['Espelho', 'Véu', 'Máscara'],
};
function generateArtifactNames() {
  const out = {};
  for (const [school, bases] of Object.entries(ARTIFACT_BASES)) {
    out[school] = [];
    for (const base of bases) for (const prefix of ARTIFACT_PREFIXES) out[school].push(`${base} ${prefix}`);
  }
  return out;
}
const GENERATED_ARTIFACT_NAMES = generateArtifactNames();

// ------------------------------------------------------------------
// Eventos magicos procedurais (adicionados ao grande catalogo de eventos
// da Fase 20 via eventsCatalog.js, que importa isto)
// ------------------------------------------------------------------
const MAGIC_EVENT_SUBJECTS = [
  { icon: '💎', text: 'cristais de mana', effectKey: 'mana' }, { icon: '📜', text: 'um grimório perdido', effectKey: 'knowledgePct' },
  { icon: '🧪', text: 'ingredientes alquímicos raros', effectKey: 'gold' }, { icon: '🌀', text: 'uma fenda dimensional instável', effectKey: 'stability' },
  { icon: '🔮', text: 'um oráculo itinerante', effectKey: 'happiness' }, { icon: '🐉', text: 'rastros de uma criatura antiga', effectKey: 'stability' },
  { icon: '🕯️', text: 'um culto arcano secreto', effectKey: 'stability' }, { icon: '🧙', text: 'um mago errante', effectKey: 'knowledgePct' },
  { icon: '⚗️', text: 'uma poção experimental', effectKey: 'health' }, { icon: '🗿', text: 'runas gravadas em pedra', effectKey: 'mana' },
  { icon: '🌌', text: 'um fenômeno astral', effectKey: 'happiness' }, { icon: '🩸', text: 'um ritual proibido', effectKey: 'stability' },
];
function generateMagicEvents() {
  const out = [];
  const verbs = ['Descoberta de', 'Rumores sobre', 'Aparição de', 'Vestígios de', 'Alerta sobre'];
  MAGIC_EVENT_SUBJECTS.forEach((subj, si) => {
    for (const verb of verbs) {
      out.push({
        key: `magevt_${si}_${verb.toLowerCase().replace(/\s+/g, '_')}_${subj.effectKey}`.normalize('NFD').replace(/[̀-ͯ]/g, ''),
        icon: subj.icon, title: `${verb} ${subj.text}`, category: 'magia', weight: 3,
        text: `${verb} ${subj.text} foi relatada perto da capital.`,
        options: [
          { key: 'investigar', label: 'Investigar pessoalmente', effect: { [subj.effectKey]: subj.effectKey === 'gold' ? 60 : 1.5 }, outcome: 'A investigação valeu a pena.' },
          { key: 'ignorar', label: 'Ignorar', effect: {}, outcome: 'Você decide não se envolver.' },
        ],
      });
    }
  });
  return out;
}
const GENERATED_MAGIC_EVENTS = generateMagicEvents();

module.exports = {
  SCHOOLS, MAGE_RANKS, SPELLS: ALL_SPELLS, ARTIFACT_RARITIES, ARTIFACT_NAMES: GENERATED_ARTIFACT_NAMES, RITUAL_DISCOVERY_COST,
  CREATURES, SUMMON_COST, PORTAL_OUTCOMES, PORTAL_COST, GUILD_NAMES, GENERATED_MAGIC_EVENTS,
};
