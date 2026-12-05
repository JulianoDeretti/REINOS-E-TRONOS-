// routes/economy.js
const express = require('express');
const router = express.Router();
const { getEconomy, setTaxRate } = require('../controllers/economyController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', getEconomy);
router.put('/tax', setTaxRate);

module.exports = router;
