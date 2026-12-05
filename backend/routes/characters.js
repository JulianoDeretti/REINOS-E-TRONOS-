// routes/characters.js
const express = require('express');
const router = express.Router();
const { listCharacters, getCharacter, actOnCharacter, conspiracyAction, networkAction } = require('../controllers/charactersController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', listCharacters);
router.post('/conspiracies/:id/action', conspiracyAction);
router.post('/spy-networks/:id/action', networkAction);
router.get('/:id', getCharacter);
router.post('/:id/action', actOnCharacter);

module.exports = router;
