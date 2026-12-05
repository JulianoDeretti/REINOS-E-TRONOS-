// controllers/notificationsController.js
const db = require('../database/db');
const { getKingdomIdForUser } = require('./buildingsController');

function listNotifications(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  const notifications = db.prepare('SELECT * FROM notifications WHERE kingdom_id = ? ORDER BY id DESC LIMIT 60').all(kingdomId);
  const unreadCount = db.prepare('SELECT COUNT(*) c FROM notifications WHERE kingdom_id = ? AND is_read = 0').get(kingdomId).c;
  return res.json({ notifications, unreadCount });
}

function markAllRead(req, res) {
  const kingdomId = getKingdomIdForUser(req.userId);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE kingdom_id = ?').run(kingdomId);
  return res.json({ message: 'Notificações marcadas como lidas.' });
}

module.exports = { listNotifications, markAllRead };
