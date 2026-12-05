// routes/time.js
const express = require('express');
const router = express.Router();
const { getTime, advanceTime, advanceUntil } = require('../controllers/timeController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', getTime);
router.post('/advance', advanceTime);
router.post('/advance-until', advanceUntil);

module.exports = router;
