// game/militaryUnitsCatalog.js
// Catalogo ESTATICO de unidades militares recrutaveis. Nesta etapa o
// sistema cobre recrutamento, manutencao e experiencia -- batalhas e
// guerras ficam para uma etapa futura (a arquitetura ja guarda ataque,
// defesa, velocidade e moral por unidade, prontos para quando o sistema
// de combate for implementado).

const UNITS = [
  // Etapa 110: tropas EMPRESTADAS por um vassalo (cidade ou reino de IA). Não se recrutam nem se contratam; a manutenção é do vassalo; voltam para casa no fim do prazo (game/vassalLevies.js). Uma unidade própria faz as baixas de guerra recaírem SÓ nelas.
  { key: 'milicia_vassala', name: 'Milícia vassala', icon: '🪖', category: 'infantaria', noRecruit: true,
    description: 'Soldados emprestados por um vassalo. Combatem pela coroa até o fim do prazo e depois voltam para casa.',
    cost: { gold: 0 }, upkeep: { gold: 0, food: 0 },
    attack: 5, defense: 4, speed: 4, recruitDays: 1, requiresBuilding: '__vassalo__' },
  { key: 'recruta', name: 'Recruta', icon: '🧑‍🌾', category: 'infantaria',
    description: 'Camponeses recém-alistados, ainda sem treinamento formal.',
    cost: { gold: 20, food: 10 }, upkeep: { gold: 1, food: 1 },
    attack: 3, defense: 2, speed: 4, recruitDays: 1, requiresBuilding: 'quartel' },
  { key: 'soldado', name: 'Soldado', icon: '💂', category: 'infantaria',
    description: 'Infantaria básica equipada com armadura leve.',
    cost: { gold: 40, iron: 5, food: 10 }, upkeep: { gold: 2, food: 1 },
    attack: 6, defense: 5, speed: 4, recruitDays: 1, requiresBuilding: 'quartel' },
  { key: 'lanceiro', name: 'Lanceiro', icon: '🔱', category: 'infantaria',
    description: 'Especialista em manter a linha contra cavalaria.',
    cost: { gold: 45, wood: 15, iron: 5 }, upkeep: { gold: 2, food: 1 },
    attack: 7, defense: 6, speed: 3, recruitDays: 2, requiresBuilding: 'quartel' },
  { key: 'espadachim', name: 'Espadachim', icon: '🗡️', category: 'infantaria',
    description: 'Guerreiro ágil e versátil, treinado no combate corpo a corpo.',
    cost: { gold: 55, iron: 10 }, upkeep: { gold: 3, food: 1 },
    attack: 9, defense: 6, speed: 5, recruitDays: 2, requiresBuilding: 'quartel' },
  { key: 'machado', name: 'Guerreiro de Machado', icon: '🛠️', category: 'infantaria',
    description: 'Golpes pesados capazes de quebrar formações inimigas.',
    cost: { gold: 55, iron: 12 }, upkeep: { gold: 3, food: 2 },
    attack: 10, defense: 4, speed: 4, recruitDays: 2, requiresBuilding: 'quartel' },
  { key: 'escudeiro', name: 'Escudeiro', icon: '🛡️', category: 'infantaria',
    description: 'Formação defensiva especializada em proteger a linha de frente.',
    cost: { gold: 50, iron: 15 }, upkeep: { gold: 2, food: 1 },
    attack: 4, defense: 10, speed: 3, recruitDays: 2, requiresBuilding: 'quartel' },
  { key: 'guarda_real', name: 'Guarda Real', icon: '👑', category: 'infantaria',
    description: 'A elite que protege o governante e a capital.',
    cost: { gold: 120, iron: 25 }, upkeep: { gold: 6, food: 2 },
    attack: 12, defense: 12, speed: 4, recruitDays: 3, requiresBuilding: 'torre_vigia' },
  { key: 'guarda_elite', name: 'Guarda de Elite', icon: '⚜️', category: 'infantaria',
    description: 'Soldados veteranos escolhidos a dedo.',
    cost: { gold: 140, iron: 30 }, upkeep: { gold: 7, food: 2 },
    attack: 14, defense: 13, speed: 5, recruitDays: 3, requiresBuilding: 'academia_guarda' },
  { key: 'mercenario', name: 'Mercenário', icon: '🤺', category: 'infantaria',
    description: 'Luta por ouro, não por lealdade — mas é eficiente.',
    cost: { gold: 90 }, upkeep: { gold: 8 },
    attack: 9, defense: 7, speed: 5, recruitDays: 1, requiresBuilding: 'quartel' },

  { key: 'arqueiro', name: 'Arqueiro', icon: '🏹', category: 'arqueiros',
    description: 'Ataca à distância antes que o inimigo se aproxime.',
    cost: { gold: 45, wood: 20 }, upkeep: { gold: 2, food: 1 },
    attack: 8, defense: 3, speed: 4, recruitDays: 2, requiresBuilding: 'torre_vigia' },
  { key: 'besteiro', name: 'Besteiro', icon: '🎯', category: 'arqueiros',
    description: 'Usa bestas de maior penetração, porém mais lentas.',
    cost: { gold: 60, wood: 20, iron: 10 }, upkeep: { gold: 3, food: 1 },
    attack: 10, defense: 4, speed: 3, recruitDays: 2, requiresBuilding: 'torre_vigia' },
  { key: 'patrulheiro', name: 'Patrulheiro', icon: '🌲', category: 'arqueiros',
    description: 'Especialista em emboscadas e reconhecimento em terreno hostil.',
    cost: { gold: 55, wood: 15 }, upkeep: { gold: 2, food: 1 },
    attack: 7, defense: 5, speed: 7, recruitDays: 2, requiresBuilding: 'torre_vigia' },

  { key: 'batedor', name: 'Batedor', icon: '🐎', category: 'cavalaria',
    description: 'Cavalaria leve usada para reconhecimento e perseguição.',
    cost: { gold: 70, food: 20 }, upkeep: { gold: 4, food: 3 },
    attack: 8, defense: 4, speed: 9, recruitDays: 2, requiresBuilding: 'quartel' },
  { key: 'cavaleiro', name: 'Cavaleiro', icon: '🐴', category: 'cavalaria',
    description: 'Cavalaria versátil, equilibrada entre ataque e mobilidade.',
    cost: { gold: 100, iron: 20, food: 20 }, upkeep: { gold: 5, food: 3 },
    attack: 12, defense: 8, speed: 8, recruitDays: 3, requiresBuilding: 'quartel' },
  { key: 'cavalaria_pesada', name: 'Cavalaria Pesada', icon: '🛡️', category: 'cavalaria',
    description: 'Armadura pesada e lanças montadas — devastadora em carga.',
    cost: { gold: 150, iron: 40, food: 25 }, upkeep: { gold: 8, food: 4 },
    attack: 16, defense: 12, speed: 6, recruitDays: 4, requiresBuilding: 'quartel' },

  { key: 'mago_batalha', name: 'Mago de Batalha', icon: '🔥', category: 'magica',
    description: 'Canaliza feitiços ofensivos diretamente no campo de batalha.',
    cost: { gold: 130, mana: 30 }, upkeep: { gold: 5, mana: 3 },
    attack: 15, defense: 5, speed: 4, recruitDays: 3, requiresBuilding: 'torre_feiticos' },
  { key: 'curandeiro_campo', name: 'Curandeiro de Campo', icon: '💚', category: 'magica',
    description: 'Mantém as tropas vivas durante longas campanhas.',
    cost: { gold: 110, mana: 20 }, upkeep: { gold: 4, mana: 2 },
    attack: 2, defense: 6, speed: 4, recruitDays: 2, requiresBuilding: 'academia_magia' },
  { key: 'invocador', name: 'Invocador', icon: '🔯', category: 'magica',
    description: 'Convoca aliados espirituais temporários para a batalha.',
    cost: { gold: 160, mana: 40 }, upkeep: { gold: 6, mana: 4 },
    attack: 13, defense: 6, speed: 4, recruitDays: 4, requiresBuilding: 'circulo_invocacao' },
  { key: 'elementalista', name: 'Elementalista', icon: '🌪️', category: 'magica',
    description: 'Manipula as forças da natureza em combate.',
    cost: { gold: 150, mana: 35 }, upkeep: { gold: 6, mana: 3 },
    attack: 14, defense: 5, speed: 5, recruitDays: 3, requiresBuilding: 'santuario_elemental' },

  { key: 'engenheiro_militar', name: 'Engenheiro Militar', icon: '⚙️', category: 'apoio',
    description: 'Constrói fortificações de campo e opera cercos.',
    cost: { gold: 90, wood: 30, iron: 15 }, upkeep: { gold: 3, food: 1 },
    attack: 4, defense: 8, speed: 3, recruitDays: 2, requiresBuilding: 'oficina_construcao' },

  { key: 'barco_guerra', name: 'Barco de Guerra', icon: '⛵', category: 'naval',
    description: 'Embarcação leve armada, rápida e barata.',
    cost: { gold: 150, wood: 60, iron: 15 }, upkeep: { gold: 5, food: 1 },
    attack: 10, defense: 8, speed: 6, recruitDays: 3, requiresBuilding: 'porto_comercial' },
  { key: 'galeao_guerra', name: 'Galeão de Guerra', icon: '🚢', category: 'naval',
    description: 'Navio robusto com canhões, o pilar de uma frota.',
    cost: { gold: 300, wood: 120, iron: 40 }, upkeep: { gold: 10, food: 2 },
    attack: 18, defense: 16, speed: 5, recruitDays: 5, requiresBuilding: 'grande_porto' },
  { key: 'navio_linha', name: 'Navio de Linha', icon: '🛳️', category: 'naval',
    description: 'O maior navio de guerra do reino, decide batalhas navais.',
    cost: { gold: 500, wood: 200, iron: 80 }, upkeep: { gold: 18, food: 3 },
    attack: 28, defense: 24, speed: 4, recruitDays: 7, requiresBuilding: 'grande_porto' },
];

const BY_KEY = Object.fromEntries(UNITS.map(u => [u.key, u]));

const CATEGORY_LABELS = {
  infantaria: 'Infantaria', arqueiros: 'Arqueiros', cavalaria: 'Cavalaria',
  magica: 'Unidades Mágicas', apoio: 'Apoio', naval: 'Naval',
};

function getUnit(key) {
  const u = BY_KEY[key];
  if (!u) throw new Error(`Unidade militar desconhecida: ${key}`);
  return u;
}

module.exports = { UNITS, CATEGORY_LABELS, getUnit };
