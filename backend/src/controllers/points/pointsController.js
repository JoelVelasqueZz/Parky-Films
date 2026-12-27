const Points = require('../../models/Points');

class PointsController {
  constructor() {
    this.pointsModel = new Points();
  }

  // ==================== OBTENER PUNTOS DEL USUARIO ====================

  async getUserPoints(req, res) {
    try {
      const userId = req.user?.id;

      const points = await this.pointsModel.getUserPoints(userId);
      
      res.json({
        success: true,
        data: points
      });

    } catch (error) {
      console.error('Error al obtener puntos del usuario:', error);
      res.status(500).json({
        success: false,
        message: 'Error al obtener puntos',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  // ==================== HISTORIAL DE TRANSACCIONES ====================

  async getPointsHistory(req, res) {
    try {
      const userId = req.user?.id;
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 20;
      const offset = (page - 1) * limit;

      const history = await this.pointsModel.getPointsHistory(userId, limit, offset);
      
      res.json({
        success: true,
        data: history,
        pagination: {
          page,
          limit,
          total: history.length,
          hasMore: history.length === limit
        }
      });

    } catch (error) {
      console.error('Error al obtener historial de puntos:', error);
      res.status(500).json({
        success: false,
        message: 'Error al obtener historial',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  // ==================== PUNTOS DE BIENVENIDA ====================

  async giveWelcomePoints(req, res) {
    try {
      const userId = req.user?.id;

      const result = await this.pointsModel.giveWelcomePoints(userId);
      
      if (result.success) {
        res.json({
          success: true,
          message: 'Puntos de bienvenida otorgados',
          data: {
            puntos_ganados: result.puntos_agregados,
            puntos_totales: result.puntos_nuevos
          }
        });
      } else {
        res.status(400).json({
          success: false,
          message: result.message
        });
      }

    } catch (error) {
      console.error('Error al otorgar puntos de bienvenida:', error);
      res.status(500).json({
        success: false,
        message: 'Error al otorgar puntos de bienvenida',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  // ==================== ANALYTICS Y REPORTES (ADMIN) ====================

}

module.exports = new PointsController();