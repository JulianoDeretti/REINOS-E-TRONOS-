// controllers/tradeController.js
const X = require('../game/tradeEngine');
const { getKingdomIdForUser } = require('./buildingsController');

function wrap(fn) {
  return (req, res) => {
    try { return res.json(fn(getKingdomIdForUser(req.userId), req)); }
    catch (err) { return res.status(err.status || 400).json({ error: err.message }); }
  };
}
module.exports = {
  getTrade: wrap((k) => X.getOverview(k)),
  proposeRoute: wrap((k, req) => X.proposeRoute(k, req.body || {})),
  cancelRoute: wrap((k, req) => X.cancelRoute(k, Number(req.params.id))),
  launchCaravan: wrap((k, req) => X.launchCaravan(k, req.body || {})),
  decideCaravan: wrap((k, req) => X.decideCaravan(k, Number(req.params.id), req.body.option)),
  hireMerchant: wrap((k, req) => X.hireMerchant(k, req.body.specialty)),
  foundCompany: wrap((k, req) => X.foundCompany(k, req.body.type, req.body.name)),
  liquidateCompany: wrap((k, req) => X.liquidateCompany(k, Number(req.params.id))),
  signContract: wrap((k, req) => X.signContract(k, req.body || {})),
  breakContract: wrap((k, req) => X.breakContract(k, Number(req.params.id))),
  blackMarket: wrap((k, req) => X.blackMarketTrade(k, req.body.resource, req.body.action, req.body.quantity)),
};
