// game/worldTick.js — Etapa 37: orquestra os módulos do "mundo" no ciclo diário (cada um com a sua cadência).
module.exports.run = function run(kid, day) {
  const OFF = new Set((process.env.KOT_DISABLE || '').split(',').filter(Boolean)); // so para experimentos de balanceamento
  const notes = []; const safe = (name, fn) => { try { fn(); } catch (e) { console.error(`worldTick.${name}`, e.message); } };
  safe('tactical', () => require('./tacticalEngine').tick(kid, day, notes));
  safe('festivals', () => require('./festivals').tick(kid, day, notes));
  safe('pace', () => require('./pace').tick(kid, day, notes));
  safe('automation', () => require('./automation').tick(kid, day, notes));
  safe('audiences', () => require('./audiences').tick(kid, day, notes));
  safe('emergency', () => require('./emergency').tick(kid, day, notes));
  safe('scenarios', () => require('./scenarios').tick(kid, day, notes));
  safe('rivals', () => require('./rivals').tick(kid, day, notes));
  safe('pressure', () => require('./pressureExtra').advanceDay(kid, day, notes)); // Etapa 118: ameaças das eras 4-5
  if (day % 10 === 0) { if (!OFF.has('chains')) safe('chains', () => require('./worldChains').chainsTick(kid, day, notes)); if (!OFF.has('market')) safe('market', () => require('./worldChains').marketTick(kid, day, notes)); }
  if (!OFF.has('ai')) safe('ai', () => require('./worldAI').tick(kid, day, notes));
  if (!OFF.has('mind')) safe('mind', () => require('./aiMind').tick(kid, day, notes)); // Etapa 102: instabilidade, protestos, revoltas e decisões dos reinos de IA
  safe('landmarks', () => require('./worldCity').landmarkTick(kid, day, notes));
  return notes;
};
