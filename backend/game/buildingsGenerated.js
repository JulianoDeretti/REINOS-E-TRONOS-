// game/buildingsGenerated.js
// Etapa 22: expansao procedural das construcoes -- cada categoria recebe
// variantes genuinamente distintas (nome, icone, profissao, producao)
// ate chegar perto de 50 por categoria, sem remover ou alterar nenhuma
// das construcoes ja existentes (todas as chaves antigas continuam
// funcionando exatamente como antes).

const ADJECTIVES = [
  'Pequena', 'Simples', 'Comunitária', 'Rústica', 'Modesta', 'Tradicional', 'Regional', 'Local',
  'Avançada', 'Grande', 'Real', 'Imperial', 'Especializada', 'Moderna', 'Antiga', 'Ancestral',
  'Fortificada', 'Elegante', 'Robusta', 'Eficiente', 'Artesanal', 'Experimental', 'Coletiva', 'Nobre',
  'Litorânea', 'Montanhesa', 'Florestal', 'Subterrânea', 'Elevada', 'Reforçada', 'Dourada', 'Prateada',
  'Sazonal', 'Permanente', 'Itinerante', 'Comunal', 'Secreta', 'Pública', 'Privada', 'Coloidal',
];

// categoria -> { noun pool, icon pool, profession, resourceOut, costProfile, workers }
const CATEGORY_TEMPLATES = {
  agricultura: { nouns: ['Horta', 'Plantação', 'Roça', 'Granja', 'Vinha', 'Estufa', 'Viveiro de Mudas'], icons: ['🌾', '🥕', '🍇', '🌻'], profession: 'Agricultor', resource: 'food', cost: { gold: 90, wood: 40 }, workers: 4 },
  extracao: { nouns: ['Pedreira', 'Poço de Extração', 'Garimpo', 'Jazida', 'Escavação'], icons: ['⛏️', '🪨', '⚒️'], profession: 'Mineiro', resource: 'stone', cost: { gold: 140, wood: 50 }, workers: 5 },
  industria: { nouns: ['Oficina', 'Manufatura', 'Serraria', 'Curtume', 'Tanoaria', 'Olaria', 'Vidraria'], icons: ['🔧', '🏭', '⚙️'], profession: 'Artesão', resource: 'gold', cost: { gold: 160, wood: 60, stone: 30 }, workers: 4, consumption: { wood: 3 } },
  comercio: { nouns: ['Barraca', 'Entreposto', 'Bazar', 'Armazém Comercial', 'Casa de Câmbio'], icons: ['🛒', '💱', '🏪'], profession: 'Comerciante', resource: 'gold', cost: { gold: 180, wood: 50 }, workers: 3 },
  moradia: { nouns: ['Casebre', 'Vila Residencial', 'Cortiço', 'Alojamento', 'Residência', 'Condomínio', 'Bairro Novo'], icons: ['🏠', '🏘️', '🏡'], profession: null, resource: null, cost: { gold: 100, wood: 70 }, workers: 0, housing: 40 },
  militar: { nouns: ['Posto Militar', 'Guarnição', 'Bastião', 'Forte', 'Acampamento', 'Companhia'], icons: ['🛡️', '⚔️', '🏯'], profession: 'Soldado', resource: null, cost: { gold: 200, wood: 60, iron: 30 }, workers: 5 },
  governo: { nouns: ['Câmara', 'Cartório', 'Repartição', 'Secretaria', 'Assembleia Local'], icons: ['🏛️', '📜', '🖋️'], profession: 'Funcionário', resource: null, cost: { gold: 220, stone: 50 }, workers: 3 },
  conhecimento: { nouns: ['Escola', 'Oficina de Estudos', 'Sala de Leitura', 'Arquivo', 'Centro de Estudos'], icons: ['📚', '🧮', '📐'], profession: 'Estudioso', resource: 'knowledgePct', cost: { gold: 180, stone: 40 }, workers: 3 },
  religiao: { nouns: ['Capela', 'Oratório', 'Santuário Local', 'Ermida', 'Casa de Oração'], icons: ['⛪', '🕯️', '🙏'], profession: 'Clérigo', resource: null, cost: { gold: 150, stone: 60 }, workers: 2 },
  saude: { nouns: ['Posto de Saúde', 'Casa de Cura', 'Enfermaria', 'Dispensário', 'Farmácia'], icons: ['⚕️', '💊', '🏥'], profession: 'Curandeiro', resource: null, cost: { gold: 170, stone: 40 }, workers: 3 },
  infraestrutura: { nouns: ['Estrada Pavimentada', 'Ponte', 'Aqueduto Local', 'Canal', 'Poço Público', 'Muro'], icons: ['🌉', '🛣️', '🚰'], profession: 'Engenheiro', resource: null, cost: { gold: 160, stone: 70 }, workers: 3 },
  cultura: { nouns: ['Anfiteatro', 'Galeria', 'Casa de Dança', 'Salão de Música', 'Praça Cultural'], icons: ['🎭', '🎨', '🎻'], profession: 'Artista', resource: null, cost: { gold: 190, wood: 50 }, workers: 2 },
  armazenamento: { nouns: ['Depósito Regional', 'Celeiro Comunitário', 'Paiol', 'Silo Local', 'Reservatório'], icons: ['📦', '🏚️', '🗄️'], profession: 'Estoquista', resource: null, cost: { gold: 130, wood: 60, stone: 30 }, workers: 2 },
  magia: { nouns: ['Círculo Arcano', 'Cabine de Rituais', 'Posto Arcano', 'Capela Mística', 'Reduto Místico'], icons: ['🔮', '✨', '🔯'], profession: 'Aprendiz Arcano', resource: 'mana', cost: { gold: 220, stone: 50, crystals: 10 }, workers: 2 },
  policia: { nouns: ['Posto de Vigia', 'Guarita', 'Casa de Detenção Local', 'Posto Avançado de Segurança'], icons: ['👮', '🔒', '🚨'], profession: 'Guarda', resource: null, cost: { gold: 160, stone: 50 }, workers: 3 },
  turismo: { nouns: ['Mirante', 'Pousada Simples', 'Quiosque Turístico', 'Praça de Visitação', 'Trilha Cênica'], icons: ['🏞️', '🎡', '🧳'], profession: 'Guia Turístico', resource: 'gold', cost: { gold: 150, wood: 40 }, workers: 2 },
  exploracao: { nouns: ['Acampamento Base', 'Posto de Batedores', 'Torre de Observação', 'Abrigo de Expedição'], icons: ['🧭', '🏕️', '🔭'], profession: 'Batedor', resource: null, cost: { gold: 170, wood: 60 }, workers: 3 },
};

// Concordância de gênero dos nomes procedurais (antes saíam "Cartório Pequena", "Posto Militar Pequena"): o adjetivo é escrito no feminino e vira masculino quando o substantivo é masculino.
const MASC = new Set(['Posto', 'Poço', 'Garimpo', 'Curtume', 'Entreposto', 'Bazar', 'Armazém', 'Forte', 'Acampamento', 'Bastião', 'Condomínio', 'Cortiço', 'Alojamento', 'Cartório', 'Santuário', 'Oratório', 'Dispensário', 'Canal', 'Muro', 'Aqueduto', 'Paiol', 'Silo', 'Reservatório', 'Anfiteatro', 'Salão', 'Viveiro', 'Depósito', 'Celeiro', 'Círculo', 'Mirante', 'Quiosque', 'Reduto', 'Bairro', 'Abrigo', 'Centro', 'Casebre']);
const FEM = new Set(['Ponte', 'Cabine']);
const isMasc = (noun) => { const head = String(noun).split(' ')[0]; if (MASC.has(head)) return true; if (FEM.has(head)) return false; if (/ão$/i.test(head)) return false; return /[oerlmz]$/i.test(head); };
const agree = (adj, noun) => { if (!isMasc(noun)) return adj; if (adj === 'Montanhesa') return 'Montanhês'; return /a$/.test(adj) ? adj.replace(/a$/, 'o') : adj; };
function slugify(s) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function generateBuildings(existingKeys, targetPerCategory = 50, existingCountByCategory = {}) {
  const out = [];
  for (const [category, tpl] of Object.entries(CATEGORY_TEMPLATES)) {
    const existing = existingCountByCategory[category] || 0;
    const need = Math.max(0, targetPerCategory - existing);
    let made = 0;
    outer:
    for (const noun of tpl.nouns) {
      for (const adj of ADJECTIVES) {
        if (made >= need) break outer;
        const name = `${noun} ${agree(adj, noun)}`;
        const key = `gen_${category}_${slugify(noun)}_${slugify(adj)}`;
        if (existingKeys.has(key)) continue;
        const idx = made;
        const scale = 1 + (idx % 5) * 0.15; // leve variacao de porte entre as variantes
        const icon = tpl.icons[idx % tpl.icons.length];
        const cost = {}; for (const [k, v] of Object.entries(tpl.cost)) cost[k] = Math.round(v * scale);
        const def = {
          key, name, category, icon, profession: tpl.profession,
          description: `${isMasc(noun) ? 'Um' : 'Uma'} ${noun.toLowerCase()} ${agree(adj, noun).toLowerCase()}, que contribui para a categoria de ${category}.`,
          maxLevel: 3, buildDays: Math.max(1, Math.round(1 + scale)), baseCost: cost,
          workersBase: tpl.workers, workersPerLevel: tpl.workers ? Math.max(1, Math.round(tpl.workers / 2)) : 0,
          maintenance: Math.max(0, Math.round(scale)),
        };
        if (tpl.housing) { def.housing = Math.round(tpl.housing * scale); def.housingPerLevel = Math.round((tpl.housing * scale) / 2); }
        if (tpl.resource && tpl.resource !== 'knowledgePct') {
          def.production = { [tpl.resource]: Math.round(14 * scale) }; def.productionPerLevel = { [tpl.resource]: Math.round(7 * scale) };
        } else if (tpl.resource === 'knowledgePct') {
          def.knowledge = Math.round(3 * scale); def.knowledgePerLevel = Math.round(1.5 * scale);
        }
        if (tpl.consumption) { def.consumption = {}; def.consumptionPerLevel = {}; for (const [k, v] of Object.entries(tpl.consumption)) { def.consumption[k] = Math.round(v * scale); def.consumptionPerLevel[k] = Math.max(1, Math.round((v * scale) / 2)); } }
        out.push(def);
        made++;
      }
    }
  }
  return out;
}

module.exports = { generateBuildings, CATEGORY_TEMPLATES };
