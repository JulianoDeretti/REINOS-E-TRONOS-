// routes/military.js
const express = require('express');
const router = express.Router();
const { getMilitary, recruitUnit } = require('../controllers/militaryController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', getMilitary);
router.post('/recruit', recruitUnit);

module.exports = router;
