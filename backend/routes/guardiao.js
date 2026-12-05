// routes/guardiao.js — (sem documentação pública de propósito)
const express = require('express'); const router = express.Router();
const { limiter } = require('../middleware/security'); const G = require('../game/guardiao'); const A = require('../controllers/authController');
router.use((req, res, next) => (G.portaLigada() ? next() : res.status(404).json({ error: 'Não encontrado.' })));
router.post('/bater', limiter({ name: 'guardiao_bater', windowMs: 3600000, max: 12, message: 'O Guardião cansou de visitas. Volte mais tarde.' }), (req, res) => { try { return res.json(G.iniciar()); } catch (e) { return res.status(500).json({ error: 'O Guardião está dormindo.' }); } });
router.post('/responder', limiter({ name: 'guardiao_resp', windowMs: 3600000, max: 120, message: 'Calma, viajante.' }), (req, res) => { try { return res.json(G.responder(req.body && req.body.provacao, req.body && req.body.escolha)); } catch (e) { return res.status(400).json({ error: e.message }); } });
router.post('/entrar', limiter({ name: 'guardiao_entrar', windowMs: 600000, max: 10, message: 'Muitas tentativas.' }), async (req, res) => {
  const passe = req.body && req.body.passe; if (!G.usarPasse(passe)) return res.status(403).json({ error: 'O Guardião não reconhece você. Responda às provações primeiro.' });
  req._portaDoGuardiao = true; await A.login(req, res); if (res.statusCode === 200) G.queimarPasse(passe);
});
module.exports = router;
