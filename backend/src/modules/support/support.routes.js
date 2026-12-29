const express = require('express');
const support = require('./support.repository');
const { authenticateToken, identifyUser, requireAdmin } = require('../auth/auth.middleware');
const limits = require('../../shared/middleware/limits');
const validation = require('../../shared/middleware/validation');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { campo, esCorreo, esTexto, validarParametros } = require('../../shared/middleware/validators');
const { notFound } = require('../../shared/errors');

const REASONS = ['consulta', 'acceso', 'rectificacion', 'eliminacion', 'otro'];

const router = express.Router();
validarParametros(router);

router.post(
  '/',
  limits.soporte,
  identifyUser,
  campo('nombre', (v) => esTexto(v, 150, 2), 'Escribe tu nombre (de 2 a 150 caracteres)'),
  campo('correo', esCorreo, 'Escribe un correo válido'),
  campo('motivo', (v) => REASONS.includes(v), 'Elige un motivo'),
  campo('mensaje', (v) => esTexto(v, 2000, 10), 'Escribe tu mensaje (de 10 a 2000 caracteres)'),
  validation,
  asyncHandler(async (req, res) => {
    const { nombre, correo, motivo, mensaje } = req.body;
    const data = await support.insert({
      userId: req.user?.id ?? null,
      nombre: nombre.trim(),
      correo: correo.trim(),
      motivo,
      mensaje: mensaje.trim()
    });
    res.status(201).json({ data });
  })
);

router.get(
  '/mine',
  authenticateToken,
  asyncHandler(async (req, res) => {
    res.json({ data: await support.findByUser(req.user.id) });
  })
);

router.get(
  '/',
  authenticateToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    res.json({ data: await support.findAll() });
  })
);

router.patch(
  '/:id',
  authenticateToken,
  requireAdmin,
  campo('estado', (v) => v === 'atendida', 'El estado no es válido'),
  campo('respuesta', (v) => esTexto(v, 2000, 0), 'La respuesta no puede pasar de 2000 caracteres', { opcional: true }),
  validation,
  asyncHandler(async (req, res) => {
    const data = await support.attend(req.params.id, req.body.respuesta?.trim() || null);
    if (!data) throw notFound('Solicitud no encontrada', 'REQUEST_NOT_FOUND');
    res.json({ data });
  })
);

module.exports = router;
