// controllers/objectivesController.js
const Engine = require('../game/gameEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function listObjectives(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  return res.json({ objectives: Engine.listObjectives(kingdomId) });
}

function claimObjective(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  try {
    const objective = Engine.claimObjective(kingdomId, req.params.key);
    return res.json({ message: 'Recompensa resgatada.', objective });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}

function claimAllObjectives(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const result = Engine.claimAllObjectives(kingdomId);
  return res.json({
    message: result.claimedCount
      ? `${result.claimedCount} objetivo(s) resgatado(s)! ${result.label}.`
      : 'Nenhum objetivo concluído para resgatar no momento.',
    ...result,
  });
}

module.exports = { listObjectives, claimObjective, claimAllObjectives };
