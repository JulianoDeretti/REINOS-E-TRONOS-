// game/aiKingdoms.js
// Reinos do mundo controlados por IA. Nao simulam producao/exercito
// proprios (isso exigiria multiplicar toda a engine por reino -- fora do
// escopo aqui), mas existem de verdade no mapa, tem identidade propria e
// EXPANDEM SEU TERRITORIO sozinhos conforme os dias passam, dando a
// sensacao de um mundo compartilhado e vivo, como pedido.

const db = require('../database/db');

const AI_KINGDOM_NAMES = [
  'Reino de Valdren', 'Reino de Ostara', 'Reino de Karnak', 'Reino de Sildenor',
  'Reino de Brannoc', 'Reino de Thessaly', 'Reino de Drakmoor', 'Reino de Everfall',
  'Reino de Mirendal', 'Reino de Corvath', 'Reino de Ashgrove', 'Reino de Tolvane',
  'Reino de Hyrkoth', 'Reino de Lunareth', 'Reino de Vesmark', 'Reino de Norvik',
];
const AI_COLORS = ['#7a2020', '#20507a', '#2a6b3f', '#6b3f8a', '#8a5a20', '#3f6b6b', '#a03060', '#5a5a20', '#205a5a', '#8a3a10', '#3a3a8a', '#2a7a5a', '#7a4a6a', '#6a6a30'];
const AI_SYMBOLS = ['🐺', '🦅', '🐉', '🦁', '⚔️', '🛡️', '🐻', '🦌', '🦉', '🐍', '🐎', '🔥', '⭐', '🌙'];

const PERSONALITIES = {
  expansionista: { chance: 0.35, label: 'Expansionista' },
  militarista: { chance: 0.22, label: 'Militarista' },
  mercantil: { chance: 0.18, label: 'Mercantil' },
  diplomatico: { chance: 0.12, label: 'Diplomático' },
  isolacionista: { chance: 0.04, label: 'Isolacionista' },
};
const PERSONALITY_KEYS = Object.keys(PERSONALITIES);

const AI_COUNT = 14;

/** Roda uma vez, quando o mapa e criado do zero: planta as capitais dos reinos de IA. */
function seedAiKingdoms() {
  const existing = db.prepare('SELECT COUNT(*) c FROM ai_kingdoms').get().c;
  if (existing > 0) return;

  const candidates = db.prepare(`
    SELECT * FROM territories
    WHERE terrain != 'oceano' AND owner_kingdom_id IS NULL AND owner_ai_kingdom_id IS NULL
  `).all();
  if (!candidates.length) return;

  const shuffled = candidates.sort(() => Math.random() - 0.5);
  const insertKingdom = db.prepare('INSERT INTO ai_kingdoms (name, color, banner_symbol, personality) VALUES (?,?,?,?)');
  const claimTile = db.prepare('UPDATE territories SET owner_ai_kingdom_id = ? WHERE id = ?');

  const usedNames = [...AI_KINGDOM_NAMES].sort(() => Math.random() - 0.5);
  const MAGIC_SCHOOLS = ['fogo', 'agua', 'gelo', 'terra', 'ar', 'raio', 'natureza', 'luz', 'trevas', 'arcana', 'cura', 'ilusao'];
  const insertKingdomMagic = db.prepare('INSERT INTO ai_kingdoms (name, color, banner_symbol, personality, magic_school, magic_level) VALUES (?,?,?,?,?,?)');
  const tx = db.transaction(() => {
    for (let i = 0; i < Math.min(AI_COUNT, shuffled.length); i++) {
      const personality = PERSONALITY_KEYS[i % PERSONALITY_KEYS.length];
      // nem todo reino desenvolve magia: ~60% tem alguma, com nivel variado
      const hasMagic = Math.random() < 0.6;
      const magicSchool = hasMagic ? MAGIC_SCHOOLS[Math.floor(Math.random() * MAGIC_SCHOOLS.length)] : null;
      const magicLevel = hasMagic ? Math.floor(Math.random() * 100) : 0;
      const result = insertKingdomMagic.run(
        usedNames[i % usedNames.length],
        AI_COLORS[i % AI_COLORS.length],
        AI_SYMBOLS[i % AI_SYMBOLS.length],
        personality, magicSchool, magicLevel
      );
      const capital = shuffled[i];
      claimTile.run(result.lastInsertRowid, capital.id);
      claimNearby(result.lastInsertRowid, capital, 6);
    }
  });
  tx();
  console.log(`🏰 ${Math.min(AI_COUNT, shuffled.length)} reinos do mundo posicionados no mapa.`);
}

function claimNearby(aiKingdomId, origin, extraTiles) {
  const claimTile = db.prepare('UPDATE territories SET owner_ai_kingdom_id = ? WHERE id = ?');
  const neighbors = db.prepare(`
    SELECT * FROM territories
    WHERE terrain != 'oceano' AND owner_kingdom_id IS NULL AND owner_ai_kingdom_id IS NULL
      AND ABS(row - ?) <= 1 AND ABS(col - ?) <= 1
  `).all(origin.row, origin.col);
  const shuffled = neighbors.sort(() => Math.random() - 0.5);
  for (let i = 0; i < Math.min(extraTiles, shuffled.length); i++) {
    claimTile.run(aiKingdomId, shuffled[i].id);
  }
}

/**
 * Avanca N dias de expansao territorial dos reinos de IA. Chamado sempre
 * que QUALQUER jogador avanca o tempo (o "relogio do mundo" acompanha
 * quem estiver jogando -- ver README para a explicacao dessa escolha).
 */
function advanceAiKingdoms(days) {
  const kingdoms = db.prepare('SELECT * FROM ai_kingdoms').all();
  if (!kingdoms.length) return { claims: 0 };

  const getOwnedTiles = db.prepare('SELECT * FROM territories WHERE owner_ai_kingdom_id = ?');
  const getFreeNeighbors = db.prepare(`
    SELECT * FROM territories
    WHERE terrain != 'oceano' AND owner_kingdom_id IS NULL AND owner_ai_kingdom_id IS NULL
      AND ABS(row - ?) <= 1 AND ABS(col - ?) <= 1
  `);
  const claimTile = db.prepare('UPDATE territories SET owner_ai_kingdom_id = ? WHERE id = ?');

  const TECH_RATE = { expansionista: 0.14, militarista: 0.18, mercantil: 0.16, diplomatico: 0.15, isolacionista: 0.10 };
  const bumpTech = db.prepare('UPDATE ai_kingdoms SET tech_level = tech_level + ? WHERE id = ?');
  let totalClaims = 0;
  const tx = db.transaction(() => {
    for (const k of kingdoms) bumpTech.run((TECH_RATE[k.personality] || 0.12) * days * (0.7 + Math.random() * 0.6), k.id);
    for (let d = 0; d < days; d++) {
      for (const k of kingdoms) {
        const info = PERSONALITIES[k.personality] || PERSONALITIES.mercantil;
        if (Math.random() >= info.chance) continue;

        const owned = getOwnedTiles.all(k.id);
        if (!owned.length) continue;
        const from = owned[Math.floor(Math.random() * owned.length)];
        const free = getFreeNeighbors.all(from.row, from.col);
        if (!free.length) continue;
        const target = free[Math.floor(Math.random() * free.length)];
        claimTile.run(k.id, target.id);
        totalClaims++;
      }
    }
  });
  tx();
  try { require('./explorationEngine').advanceAi(days); } catch (e) { /* noop */ }
  return { claims: totalClaims };
}

function listAiKingdoms() {
  return db.prepare('SELECT id, name, color, banner_symbol, personality FROM ai_kingdoms').all()
    .map(k => ({ ...k, personalityLabel: (PERSONALITIES[k.personality] || {}).label || k.personality }));
}

module.exports = { seedAiKingdoms, advanceAiKingdoms, listAiKingdoms, PERSONALITIES };
