// controllers/infraController.js
const X = require('../game/infraEngine');
const XE = require('../game/infraExtra');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
const opts = (b) => ({ bridges: !!b.bridges, tunnels: !!b.tunnels, limit: b.limit ? Number(b.limit) : 0 });
const TX = require('../game/transportExtra');
module.exports = {
  routeDetail: wrap((k, req) => TX.routeDetail(k, Number(req.params.id))),
  repairStretches: wrap((k, req) => TX.repairStretches(k, Number(req.params.id), (req.body || {}).qty)),
  getRivers: wrap((k) => TX.riversView(k)),
  getInfra: wrap((k) => X.getOverview(k)),
  getHistory: wrap((k) => ({ history: X.getOverview(k).history })),
  quoteRoute: wrap((k, req) => { const q = X.quoteRoute(k, Number(req.body.fromId), Number(req.body.toId), req.body.roadType, opts(req.body)); return { ...q, tiles: q.tiles.map(t => ({ id: t.id, row: t.row, col: t.col, terrain: t.terrain, structure: t.structure, build: t.build })) }; }),
  buildRoute: wrap((k, req) => X.buildRoute(k, Number(req.body.fromId), Number(req.body.toId), req.body.roadType, opts(req.body))),
  cancelProject: wrap((k, req) => X.cancelProject(k, Number(req.params.id))),
  repairRoute: wrap((k, req) => X.repairRoute(k, Number(req.params.id))),
  setPolicy: wrap((k, req) => X.setPolicy(k, req.body || {})),
  buildPort: wrap((k, req) => X.buildPort(k, Number(req.body.nodeId))),
  portSpecialty: wrap((k, req) => X.setPortSpecialty(k, Number(req.body.portId), req.body.specialty)),
  buildShips: wrap((k, req) => X.buildShips(k, Number(req.body.portId), req.body.type, req.body.qty)),
  shipMission: wrap((k, req) => X.sendShipMission(k, Number(req.params.id), req.body.kind)),
  repairShip: wrap((k, req) => X.repairShip(k, Number(req.params.id))),
  buildFacility: wrap((k, req) => X.buildFacility(k, Number(req.body.nodeId), req.body.kind)),
  quoteShipment: wrap((k, req) => X.quoteShipment(k, Number(req.body.nodeId), req.body.resource, req.body.qty, req.body.guards)),
  getTile: wrap((k, req) => XE.getTile(k, Number(req.params.id))),
  buildAircraft: wrap((k, req) => XE.buildAircraft(k, Number(req.body.facilityId), req.body.type, req.body.qty)),
  airMission: wrap((k, req) => XE.sendAirMission(k, Number(req.params.id), req.body.kind)),
  repairAircraft: wrap((k, req) => XE.repairAircraft(k, Number(req.params.id))),
  foundCompany: wrap((k, req) => XE.foundCompany(k, req.body.kind, req.body.name, req.body.amount)),
  investCompany: wrap((k, req) => XE.investCompany(k, Number(req.params.id), req.body.amount)),
  liquidateCompany: wrap((k, req) => XE.liquidateCompany(k, Number(req.params.id))),
  resolveDispute: wrap((k, req) => XE.resolveDispute(k, Number(req.params.id), req.body.choice)),
  supplyConvoy: wrap((k, req) => XE.sendSupplyConvoy(k, Number(req.body.armyId), req.body.vehicles, req.body.guards)),
  blockade: wrap((k, req) => XE.blockadeRoutes(k, Number(req.body.aiId))),
  repairPort: wrap((k, req) => XE.repairPort(k, Number(req.params.id))),
  counterIntel: wrap((k, req) => XE.setCounterIntel(k, req.body.level)),
  spyInfra: wrap((k, req) => XE.spyOnInfra(k, Number(req.body.aiId), req.body.missionKey)),
  createShipment: wrap((k, req) => X.createShipment(k, Number(req.body.nodeId), req.body.direction, req.body.resource, req.body.qty, req.body.guards)),
};
