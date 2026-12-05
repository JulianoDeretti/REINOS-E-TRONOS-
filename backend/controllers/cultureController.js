// controllers/cultureController.js
const X = require('../game/cultureEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
module.exports = {
  getCulture: wrap((k) => X.getOverview(k)),
  foundReligion: wrap((k, req) => X.foundReligion(k, req.body.religionKey, req.body.deityName)),
  setTolerance: wrap((k, req) => X.setTolerance(k, req.body.level)),
  hirePriest: wrap((k) => X.hirePriest(k)),
  hireArtist: wrap((k, req) => X.hireArtist(k, req.body.specialty)),
  commissionArtwork: wrap((k, req) => X.commissionArtwork(k, Number(req.body.artistId))),
  enshrineRelic: wrap((k, req) => X.enshrineRelic(k, Number(req.body.artifactId))),
  holdFestival: wrap((k, req) => X.holdFestival(k, req.body.type)),
  dedicateMonument: wrap((k, req) => X.dedicateMonument(k, req.body.eventKey)),
  sendMissionary: wrap((k, req) => X.sendMissionary(k, Number(req.body.priestId), Number(req.body.aiKingdomId))),
  sendPilgrimage: wrap((k) => X.sendPilgrimage(k)),
  culturalSpy: wrap((k, req) => X.culturalSpy(k, Number(req.body.aiKingdomId), req.body.missionKey)),
};
