const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { campo, esEntero } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');
const controller = require('./favorites.controller');

router.use(authenticateToken);

router.delete('/clear', controller.clearFavorites);
router.get('/check/:peliculaId', controller.checkFavorite);
router.get('/:userId', requireAdmin, controller.getFavoritesOfUser);
router.get('/', controller.getFavorites);
router.post('/', campo('peliculaId', (v) => esEntero(v), 'ID de película inválido'), validation, controller.addFavorite);
router.delete('/:peliculaId', controller.removeFavorite);

module.exports = router;
