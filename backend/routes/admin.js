// routes/admin.js — Etapa 97: tudo aqui exige sessão E ser administrador (checado no servidor).
const express = require('express'); const router = express.Router(); const { requireAuth, requireAdmin } = require('../middleware/auth'); const C = require('../controllers/adminController');
router.use(requireAuth, requireAdmin);
router.get('/info', C.info); router.post('/run', C.run); router.get('/users', C.users); router.get('/log', C.logList); router.get('/search', C.search); router.get('/tables', C.tables); router.get('/table/:name', C.table); router.post('/sql', C.sql); router.get('/backups', C.backups);
module.exports = router;
