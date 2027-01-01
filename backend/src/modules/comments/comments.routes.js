const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const controller = require('./comments.controller');
const { authenticateToken, identifyUser, requireAdmin } = require('../auth/auth.middleware');
const validation = require('../../shared/middleware/validation');
const { createRules, updateRules, reactionRules, replyRules, statusRules } = require('./comments.validation');

router.get('/admin', authenticateToken, requireAdmin, controller.getForAdmin);
router.get('/user/my-comments-with-reactions', authenticateToken, controller.getMine);
router.get('/suggestions-with-reactions', identifyUser, controller.getFeedback);
router.get('/movie/:pelicula_id/with-reactions', identifyUser, controller.getByMovie);

router.post('/:comentario_id/replies', authenticateToken, replyRules, validation, controller.createReply);
router.get('/:comentario_id/replies', controller.getReplies);
router.delete('/replies/:reply_id', authenticateToken, controller.deleteReply);
router.post('/:id/reactions', authenticateToken, reactionRules, validation, controller.addReaction);

router.post('/', authenticateToken, createRules, validation, controller.create);
router.put('/:id', authenticateToken, updateRules, validation, controller.update);
router.delete('/:id', authenticateToken, controller.remove);
router.patch('/:id/status', authenticateToken, requireAdmin, statusRules, validation, controller.setStatus);

module.exports = router;
