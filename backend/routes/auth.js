// routes/auth.js — limites de taxa por IP/usuário e por e-mail/usuário alvo (contra força bruta e criação em massa)
const express = require('express');
const router = express.Router();
const A = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { limiter } = require('../middleware/security');

const byIdentifier = (req) => `${req.ip}|${String((req.body && req.body.identifier) || '').toLowerCase().slice(0, 120)}`;
router.post('/register', limiter({ name: 'register', windowMs: 3600000, max: 8, message: 'Muitos cadastros deste endereço. Tente novamente mais tarde.' }), A.register);
router.post('/login', limiter({ name: 'login_ip', windowMs: 600000, max: 40, message: 'Muitas tentativas de entrada. Aguarde alguns minutos.' }), limiter({ name: 'login_alvo', windowMs: 600000, max: 10, key: byIdentifier, message: 'Muitas tentativas para esta conta. Aguarde alguns minutos.' }), A.login);
router.get('/available', limiter({ name: 'disponivel', windowMs: 600000, max: 120, message: 'Muitas consultas. Aguarde um pouco.' }), A.availability);
router.post('/logout', A.logout);
router.get('/me', requireAuth, A.me);
router.post('/onboarding/complete', requireAuth, A.completeOnboarding);
router.post('/guide-event', requireAuth, limiter({ name: 'guia_evt', windowMs: 600000, max: 120, key: (r) => String(r.userId), message: 'Muitos eventos.' }), A.guideEvent);
router.get('/activity', requireAuth, A.activity);
router.post('/change-password', requireAuth, limiter({ name: 'senha', windowMs: 3600000, max: 6, key: (r) => String(r.userId), message: 'Muitas trocas de senha. Tente mais tarde.' }), A.changePassword);
router.get('/profile', requireAuth, A.getProfile);
router.put('/profile', requireAuth, limiter({ name: 'perfil', windowMs: 3600000, max: 60, key: (r) => String(r.userId), message: 'Muitas alterações de perfil. Tente mais tarde.' }), A.putProfile);
router.post('/change-email', requireAuth, limiter({ name: 'email', windowMs: 3600000, max: 6, key: (r) => String(r.userId), message: 'Muitas trocas de e-mail. Tente mais tarde.' }), A.changeEmail);
router.post('/change-username', requireAuth, limiter({ name: 'usuario', windowMs: 3600000, max: 6, key: (r) => String(r.userId), message: 'Muitas trocas de usuário. Tente mais tarde.' }), A.changeUsername);
router.post('/2fa/setup', requireAuth, limiter({ name: '2fa_setup', windowMs: 3600000, max: 10, key: (r) => String(r.userId), message: 'Muitas tentativas. Tente mais tarde.' }), A.twoFaSetup);
router.post('/2fa/enable', requireAuth, limiter({ name: '2fa_enable', windowMs: 3600000, max: 20, key: (r) => String(r.userId), message: 'Muitas tentativas. Tente mais tarde.' }), A.twoFaEnable);
router.post('/2fa/disable', requireAuth, limiter({ name: '2fa_disable', windowMs: 3600000, max: 10, key: (r) => String(r.userId), message: 'Muitas tentativas. Tente mais tarde.' }), A.twoFaDisable);
router.post('/2fa/recovery-codes', requireAuth, limiter({ name: '2fa_codes', windowMs: 3600000, max: 10, key: (r) => String(r.userId), message: 'Muitas tentativas. Tente mais tarde.' }), A.twoFaNewCodes);
router.get('/export', requireAuth, limiter({ name: 'exportacao', windowMs: 3600000, max: 6, key: (r) => String(r.userId), message: 'Muitos pedidos de exportação. Tente mais tarde.' }), A.exportData);
router.post('/delete-account', requireAuth, limiter({ name: 'exclusao', windowMs: 3600000, max: 4, key: (r) => String(r.userId), message: 'Muitas tentativas. Tente mais tarde.' }), A.deleteAccount);
module.exports = router;
