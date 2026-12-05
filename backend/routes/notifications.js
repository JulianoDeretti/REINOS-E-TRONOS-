// routes/notifications.js
const express = require('express');
const router = express.Router();
const { listNotifications, markAllRead } = require('../controllers/notificationsController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', listNotifications);
router.post('/read-all', markAllRead);

module.exports = router;
