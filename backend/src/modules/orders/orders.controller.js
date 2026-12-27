// orderController.js - CORRECCIÓN DE PRECIOS VIP EN BACKEND

const Order = require('./orders.repository');

class OrderController {
  constructor() {
    this.orderModel = new Order();
    
    this.getUserOrders = this.getUserOrders.bind(this);
    this.getOrderById = this.getOrderById.bind(this);
    this.getOrderStats = this.getOrderStats.bind(this);
    this.cancelOrder = this.cancelOrder.bind(this);
  }

  // ==================== RESTO DE MÉTODOS (SIN CAMBIOS) ====================

  async getOrderById(req, res) {
    try {
      const { orderId } = req.params;
      const userId = req.user?.id;

      const order = await this.orderModel.getOrderById(orderId);
      
      if (!order) {
        return res.status(404).json({
          success: false,
          message: 'Orden no encontrada'
        });
      }
      
      // Verificar que la orden pertenece al usuario (si no es admin)
      if (req.user.role !== 'admin' && order.usuario_id !== userId) {
        return res.status(403).json({
          success: false,
          message: 'No tienes permisos para ver esta orden'
        });
      }
      
      res.json({
        success: true,
        data: order
      });

    } catch (error) {
      console.error('Error al obtener orden:', error);
      res.status(500).json({
        success: false,
        message: 'Error al obtener la orden',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  async getUserOrders(req, res) {
    try {
      const userId = req.user?.id;
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 20;
      const offset = (page - 1) * limit;

      const orders = await this.orderModel.getOrdersByUser(userId, limit, offset);
      
      res.json({
        success: true,
        data: orders,
        pagination: {
          page,
          limit,
          total: orders.length,
          hasMore: orders.length === limit
        }
      });

    } catch (error) {
      console.error('Error al obtener órdenes del usuario:', error);
      res.status(500).json({
        success: false,
        message: 'Error al obtener las órdenes',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  async cancelOrder(req, res) {
    try {
      const { orderId } = req.params;
      const userId = req.user?.id;
      const isAdmin = req.user?.role === 'admin';

      const result = await this.orderModel.cancelOrder(orderId, isAdmin ? null : userId);
      
      if (result.success) {
        res.json({
          success: true,
          message: 'Orden cancelada exitosamente'
        });
      } else {
        res.status(400).json({
          success: false,
          message: result.message || 'Error al cancelar la orden'
        });
      }

    } catch (error) {
      console.error('Error al cancelar orden:', error);
      
      if (error.message === 'Orden no encontrada') {
        return res.status(404).json({
          success: false,
          message: 'Orden no encontrada'
        });
      }
      
      if (error.message === 'Solo se pueden cancelar órdenes pendientes') {
        return res.status(400).json({
          success: false,
          message: 'Solo se pueden cancelar órdenes pendientes'
        });
      }
      
      res.status(500).json({
        success: false,
        message: 'Error al cancelar la orden',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  async getOrderStats(req, res) {
    try {
      const userId = req.user?.role === 'admin' ? null : req.user?.id;

      const stats = await this.orderModel.getOrderStats(userId);

      res.json({
        success: true,
        data: stats
      });

    } catch (error) {
      console.error('Error al obtener estadísticas:', error);
      res.status(500).json({
        success: false,
        message: 'Error al obtener estadísticas',
        data: {
          totalOrdenes: 0,
          ordenesCompletadas: 0,
          ordenesPendientes: 0,
          ordenesCanceladas: 0,
          totalIngresos: 0,
          ticketPromedio: 0
        },
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  // ==================== DEBUGGING Y LOGGING ====================

}

module.exports = new OrderController();