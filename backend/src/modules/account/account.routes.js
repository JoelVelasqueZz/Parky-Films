/** La cuenta propia: cada ruta actúa sobre quien inició la sesión, nunca sobre un id que llegue de fuera */
const express = require('express');
const service = require('./account.service');
const deletion = require('./deletion.service');
const level = require('./level.service');
const rules = require('./account.validation');
const { authenticateToken } = require('../auth/auth.middleware');
const limits = require('../../shared/middleware/limits');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { validarParametros } = require('../../shared/middleware/validators');

const router = express.Router();
validarParametros(router);
router.use(authenticateToken);

const answer = (action, status = 200) =>
  asyncHandler(async (req, res) => {
    res.status(status).json({ data: (await action(req)) ?? {} });
  });

const readBilling = ({ documentoTipo, documento, nombre, direccion }) =>
  documento ? { documentoTipo, documento, nombre: nombre.trim(), direccion: direccion?.trim() || null } : null;

router.get('/', answer((req) => service.get(req.user.id)));
router.get('/level', answer((req) => level.get(req.user.id)));
router.put('/', rules.profileRules, answer((req) => service.update(req.user.id, req.body)));
router.put('/preferences', rules.preferenceRules, answer((req) => service.setPreferences(req.user.id, req.body)));
router.put('/billing', rules.billingRules, answer((req) => service.saveBilling(req.user.id, readBilling(req.body))));
router.post(
  '/cards',
  rules.cardRules,
  answer((req) => service.addCard(req.user.id, { ...req.body, mes: Number(req.body.mes), anio: Number(req.body.anio) }), 201)
);
router.delete('/cards/:id', answer((req) => service.removeCard(req.user.id, req.params.id)));
router.post('/acceptances', rules.acceptanceRules, answer((req) => service.accept(req.user.id), 201));
router.post('/delete', limits.cambioDeContrasena, answer((req) => deletion.remove(req.user.id, req.body)));

module.exports = router;
