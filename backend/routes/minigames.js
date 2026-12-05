// routes/minigames.js — Etapa 42
const express = require('express'); const { requireAuth } = require('../middleware/auth'); const c = require('../controllers/minigamesController');
const minigames = express.Router(); const festivals = express.Router(); minigames.use(requireAuth); festivals.use(requireAuth);
minigames.get('/', c.list); minigames.post('/event/:id/start', c.start); minigames.post('/event/:id/act', c.act); festivals.get('/', c.festivals);
module.exports = { minigames, festivals };
