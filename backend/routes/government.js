// routes/government.js — Etapa 35
const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const C = require('../controllers/govController');

router.use(requireAuth);
router.get('/', C.getGovernment);
router.get('/catalog', C.getCatalog);
router.post('/decrees/:key', C.doDecree);
router.post('/crises/:id/decision', C.resolveCrisis);
router.post('/regime', C.changeRegime);
router.post('/ministers/appoint', C.appoint);
router.post('/ministers/dismiss', C.dismiss);
router.post('/budget', C.setBudget);
router.post('/budget/emergency', C.emergency);
router.post('/debt/issue', C.issueDebt);
router.post('/debt/repay', C.repayDebt);
router.post('/audit', C.audit);
router.post('/factions/:key/:action', C.factionAct);
router.post('/parties/:id/negotiate', C.negotiateParty);
router.post('/campaign/:action', C.campaignAction);
router.post('/promises', C.promise);
router.post('/constitution/propose', C.proposeConst);
router.post('/referendum/propose', C.proposeReferendum);
router.post('/proposals/:id/poll', C.pollProposal);
router.post('/proposals/:id/vote', C.voteProposal);

module.exports = router;
