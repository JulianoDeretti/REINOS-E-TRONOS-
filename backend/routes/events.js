// routes/events.js
const express = require('express');
const router = express.Router();
const { listEvents, resolveChoice } = require('../controllers/eventsController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', listEvents);
router.post('/:id/choice', resolveChoice);

module.exports = router;
