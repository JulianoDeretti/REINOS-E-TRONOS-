// routes/trade.js
const express = require('express');
const router = express.Router();
const c = require('../controllers/tradeController');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);
router.get('/', c.getTrade);
router.post('/routes', c.proposeRoute);
router.delete('/routes/:id', c.cancelRoute);
router.post('/caravans', c.launchCaravan);
router.post('/caravans/:id/decide', c.decideCaravan);
router.post('/merchants', c.hireMerchant);
router.post('/companies', c.foundCompany);
router.delete('/companies/:id', c.liquidateCompany);
router.post('/contracts', c.signContract);
router.delete('/contracts/:id', c.breakContract);
router.post('/black-market', c.blackMarket);
module.exports = router;
