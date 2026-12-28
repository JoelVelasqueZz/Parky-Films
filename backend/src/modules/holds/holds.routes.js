const express = require('express');
const router = express.Router();
const holds = require('./holds.service');
const { TICKET_TYPES } = require('./tickets');
const { authenticateToken } = require('../auth/auth.middleware');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { badRequest } = require('../../shared/errors');
const { campo, esEntero, esUUID } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');

// El límite de la compra es un ajuste; este solo acota la petición
const MAX_SEATS = 20;

const isSeatList = (list) =>
  Array.isArray(list) &&
  list.length >= 1 &&
  list.length <= MAX_SEATS &&
  list.every((seat) => esEntero(seat?.asientoId) && TICKET_TYPES.includes(seat.tipoEntrada ?? 'adulto')) &&
  new Set(list.map((seat) => Number(seat.asientoId))).size === list.length;

const holdRules = [
  campo('funcionId', esUUID, 'La función no es válida'),
  campo('asientos', isSeatList, `Elige entre 1 y ${MAX_SEATS} asientos distintos, cada uno con su tipo de entrada`),
  validation
];

router.param('id', (req, res, next, id) =>
  next(esUUID(id) ? undefined : badRequest('El valor de "id" no es válido', 'INVALID_PARAMETER'))
);

router.use(authenticateToken);

router.post(
  '/',
  holdRules,
  asyncHandler(async (req, res) => {
    const seats = req.body.asientos.map((seat) => ({
      asientoId: Number(seat.asientoId),
      tipoEntrada: seat.tipoEntrada ?? 'adulto'
    }));
    res.status(201).json({ data: await holds.hold(req.user.id, req.body.funcionId.toLowerCase(), seats) });
  })
);

router.get(
  '/current',
  asyncHandler(async (req, res) => {
    res.json({ data: await holds.current(req.user.id) });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json({ data: await holds.release(req.user.id, req.params.id) });
  })
);

module.exports = router;
