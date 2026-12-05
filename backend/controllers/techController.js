// controllers/techController.js
const Tech = require('../game/techEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
module.exports = {
  getTech: wrap((k) => ({ ...Tech.getOverview(k), modifiers: Tech.getModifiers(k), specials: require('../game/buildingSpecials').getModifiers(k) })), // modifiers: bônus ativos de tecnologia + efeitos únicos das construções de tier V
  startResearch: wrap((k, req) => Tech.startResearch(k, req.body.techKey, req.body.researcherId)),
  cancelResearch: wrap((k, req) => Tech.cancelResearch(k, req.params.key)),
  setSettings: wrap((k, req) => Tech.setSettings(k, req.body.budget, req.body.priority)),
  hireResearcher: wrap((k, req) => Tech.hireResearcher(k, req.body.specialty)),
  decideInvention: wrap((k, req) => Tech.decideInvention(k, Number(req.params.id), req.body.action)),
  getCompletions: wrap((k) => ({ completions: Tech.completionsView(k, true) })),
  seenCompletions: wrap((k, req) => Tech.markCompletionsSeen(k, req.body && req.body.ids)),
  spy: wrap((k, req) => Tech.spy(k, req.body.aiKingdomId)),
};
