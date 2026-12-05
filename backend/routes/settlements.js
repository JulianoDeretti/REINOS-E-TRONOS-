// routes/settlements.js
const express = require('express');
const router = express.Router();
const {
  listSettlements, foundSettlement, getSettlementDetail,
  startSettlementConstruction, upgradeSettlementBuilding, assignSettlementWorkers, cancelSettlementConstruction, transferResources,
  cityMove, tradeCreate, tradeAction, cityRealloc, cityOverview, cityPolicy, cityGovernor, cityFestival, cityColonists, cityDecision,
  cityChoice, cityDefense, cityCharter, cityRecover, cityFreedom, cityAutonomy, cityLevy, cityReplaceRuler, cityMoveCapital, cityNetwork, foundPreview,
} = require('../controllers/settlementsController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/network', cityNetwork);
router.get('/found-preview', foundPreview);
// Etapa 91: cidade independente ou ocupada não aceita ordens (só a recuperação)
router.use('/:id', (req, res, next) => { if (req.method === 'GET' || req.path.startsWith('/recover')) return next(); const sid = Number(req.params.id); if (!Number.isInteger(sid)) return next(); try { require('../game/cityDepth').assertControl(sid); } catch (e) { return res.status(400).json({ error: e.message }); } return next(); });
router.get('/', listSettlements);
router.post('/', foundSettlement);
router.post('/trade/routes', tradeCreate);
router.post('/trade/routes/:rid', tradeAction);
router.post('/:id/move', cityMove);
router.get('/:id/overview', cityOverview);
router.post('/:id/policy', cityPolicy);
router.post('/:id/governor', cityGovernor);
router.post('/:id/festival', cityFestival);
router.post('/:id/realloc', cityRealloc);
router.post('/:id/colonists', cityColonists);
router.post('/:id/decisions/:did', cityDecision);
router.post('/:id/choice/:cid', cityChoice);
router.post('/:id/defense', cityDefense);
router.post('/:id/charter', cityCharter);
router.post('/:id/recover', cityRecover);
router.post('/:id/freedom', cityFreedom);
router.post('/:id/autonomy', cityAutonomy);
router.post('/:id/levy', cityLevy);
router.post('/:id/ruler/replace', cityReplaceRuler);
router.post('/:id/move-capital', cityMoveCapital);
router.get('/:id', getSettlementDetail);
router.post('/:id/transfer', transferResources);
router.post('/:id/buildings', startSettlementConstruction);
router.put('/:id/buildings/:buildingId/upgrade', upgradeSettlementBuilding);
router.put('/:id/buildings/:buildingId/workers', assignSettlementWorkers);
router.delete('/:id/buildings/:buildingId', cancelSettlementConstruction);

module.exports = router;
