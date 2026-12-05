// routes/market.js
const express = require('express');
const router = express.Router();
const { getMarket, getResourceDetail, trade } = require('../controllers/marketController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', getMarket);
router.get('/:key', getResourceDetail);
router.post('/trade', trade);

module.exports = router;
