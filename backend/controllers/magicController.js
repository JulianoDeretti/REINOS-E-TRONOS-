// controllers/magicController.js
const X = require('../game/magicEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
module.exports = {
  getMagic: wrap((k) => X.getOverview(k)),
  hireMage: wrap((k, req) => X.hireMage(k, req.body.school)),
  castSpell: wrap((k, req) => X.castSpell(k, Number(req.body.mageId), req.body.spellKey)),
  discoverArtifact: wrap((k, req) => X.discoverArtifact(k, Number(req.body.mageId))),
  summonCreature: wrap((k, req) => X.summonCreature(k, Number(req.body.mageId), req.body.creatureKey)),
  openPortal: wrap((k, req) => X.openPortal(k, Number(req.body.mageId))),
  foundGuild: wrap((k, req) => X.foundGuild(k, req.body.name)),
  exploreDimension: wrap((k, req) => X.exploreDimension(k, Number(req.body.dimensionId), Number(req.body.mageId))),
};
