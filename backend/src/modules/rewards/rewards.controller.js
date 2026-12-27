const Reward = require('./rewards.repository');
const Redemption = require('./redemptions.repository');
const Points = require('../points/points.service');

class RewardsController {
  constructor() {
    this.pointsModel = new Points();
  }

  // ==================== OBTENER RECOMPENSAS ====================
  /**
   * Obtener todas las recompensas disponibles (público)
   */
  async getAllRewards(req, res) {
    try {
      const { categoria, limite } = req.query;

      let rewards;
      if (categoria) {
        rewards = await Reward.getByCategory(categoria);
      } else {
        rewards = await Reward.getAll();
      }
      
      // Aplicar límite si se especifica
      if (limite && !isNaN(limite)) {
        rewards = rewards.slice(0, parseInt(limite));
      }
      
      //   Mapear 'imagen' a 'imagen_url' para el frontend
      const mappedRewards = rewards.map(reward => ({
        ...reward,
        imagen_url: reward.imagen // Mapear imagen -> imagen_url
      }));
      
      res.json(mappedRewards);
      
    } catch (error) {
      console.error('Error al obtener recompensas:', error);
      res.status(500).json({
        success: false,
        message: 'Error al obtener recompensas',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  /**
   * Obtener categorías de recompensas
   */
  async getCategories(req, res) {
    try {
      const categories = await Reward.getCategories();
      
      res.json(categories);
      
    } catch (error) {
      console.error('Error al obtener categorías:', error);
      res.status(500).json({
        success: false,
        error: 'Error al obtener las categorías'
      });
    }
  }

  // ==================== CANJE DE RECOMPENSAS ====================
  /**
   * Canjear una recompensa
   */
  async redeemReward(req, res) {
    try {
      const userId = req.user?.id;
      const { id } = req.params;
      
      const rewardId = parseInt(id);
      if (isNaN(rewardId) || rewardId <= 0) {
        return res.status(400).json({
          success: false,
          error: 'ID de recompensa inválido'
        });
      }

      // Verificar si el usuario puede canjear
      const canRedeem = await Reward.canUserRedeem(userId, rewardId);
      if (!canRedeem.canRedeem) {
        return res.status(400).json({
          success: false,
          message: canRedeem.reason,
          data: {
            pointsNeeded: canRedeem.pointsNeeded || null
          }
        });
      }
      
      const reward = canRedeem.reward;
      
      // Crear el canje
      const redemption = await Redemption.create(userId, rewardId, reward.puntos_requeridos);

      res.json({
        success: true,
        message: '¡Recompensa canjeada exitosamente!',
        codigo: redemption.codigo_canje,
        data: {
          codigo_canje: redemption.codigo_canje,
          puntos_usados: redemption.puntos_usados,
          fecha_expiracion: redemption.fecha_expiracion,
          recompensa: {
            nombre: reward.nombre,
            descripcion: reward.descripcion,
            tipo: reward.tipo,
            valor: reward.valor
          }
        }
      });
    } catch (error) {
      console.error('Error al canjear recompensa:', error);
      
      if (error.message.includes('Puntos insuficientes') || 
          error.message.includes('Sin stock') ||
          error.message.includes('Límite')) {
        return res.status(400).json({
          success: false,
          message: error.message
        });
      }
      
      res.status(500).json({
        success: false,
        message: 'Error al canjear recompensa',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  // ==================== HISTORIAL DE CANJES ====================
  /**
   * Obtener canjes del usuario
   */
  async getUserRedemptions(req, res) {
    try {
      const userId = req.user?.id;
      const { incluir_usados = 'true' } = req.query;

      const includeUsed = incluir_usados.toLowerCase() === 'true';
      const redemptions = await Redemption.getUserRedemptions(userId, includeUsed);
      
      //   Mapear datos al formato que espera el frontend
      const formattedRedemptions = redemptions.map(redemption => ({
        id: redemption.id,
        codigo: redemption.codigo,
        recompensa: {
          id: redemption.recompensaId,
          nombre: redemption.nombreRecompensa,
          descripcion: redemption.descripcion,
          categoria: redemption.categoria,
          tipo: redemption.tipo,
          valor: redemption.valor,
          imagen_url: redemption.imagen
        },
        usuario_id: userId,
        fecha_canje: redemption.fechaCanje,
        fecha_vencimiento: redemption.fechaExpiracion,
        usado: redemption.usado,
        fecha_uso: redemption.fechaUso
      }));
      
      res.json(formattedRedemptions);
      
    } catch (error) {
      console.error('Error al obtener canjes del usuario:', error);
      res.status(500).json({
        success: false,
        message: 'Error al obtener canjes',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  /**
   * Marcar código como usado (su dueño o un administrador)
   */
  async markCodeAsUsed(req, res) {
    try {
      const { codigo } = req.params;
      
      if (!codigo || codigo.trim().length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Código de canje requerido'
        });
      }

      const result = await Redemption.markAsUsed(codigo.trim().toUpperCase(), req.user);
      
      res.json({
        success: true,
        message: 'Código marcado como utilizado',
        data: {
          codigo_canje: result.codigo_canje,
          fecha_uso: result.fecha_uso
        }
      });
    } catch (error) {
      console.error('Error al marcar código como usado:', error);
      
      const noEncontrado = error.message.includes('no encontrado');
      if (noEncontrado || error.message.includes('utilizado') || error.message.includes('expirado')) {
        return res.status(noEncontrado ? 404 : 400).json({
          success: false,
          message: error.message
        });
      }
      
      res.status(500).json({
        success: false,
        message: 'Error al procesar código',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }

  // ==================== ADMINISTRACIÓN DE RECOMPENSAS ====================
  /**
   * Crear nueva recompensa (ADMIN)
   */
  async createReward(req, res) {
  try {
    const rewardData = req.body;

    // Validaciones básicas
    if (!rewardData.nombre || !rewardData.descripcion || !rewardData.categoria) {
      return res.status(400).json({
        success: false,
        error: 'Nombre, descripción y categoría son obligatorios'
      });
    }
    
    if (!rewardData.puntos_requeridos || rewardData.puntos_requeridos < 1) {
      return res.status(400).json({
        success: false,
        error: 'Puntos requeridos debe ser mayor a 0'
      });
    }

    //   Procesamiento inteligente de datos según tipo
    const processedData = {
      nombre: rewardData.nombre,
      descripcion: rewardData.descripcion,
      categoria: rewardData.categoria,
      puntos_requeridos: parseInt(rewardData.puntos_requeridos),
      tipo: rewardData.tipo,
      disponible: rewardData.disponible !== false, // Default true
      limite_por_usuario: parseInt(rewardData.limite_por_usuario) || 1,
      validez_dias: parseInt(rewardData.validez_dias) || 30,
      terminos: rewardData.terminos || []
    };

    //   Mapear imagen_url a imagen
    if (rewardData.imagen_url) {
      processedData.imagen = rewardData.imagen_url;
    } else if (rewardData.imagen) {
      processedData.imagen = rewardData.imagen;
    } else {
      processedData.imagen = null;
    }

    //   Manejo inteligente de valor según tipo
    const tiposConValor = ['descuento', 'producto', 'paquete'];
    if (tiposConValor.includes(processedData.tipo)) {
      if (!rewardData.valor || rewardData.valor <= 0) {
        return res.status(400).json({
          success: false,
          error: `El tipo ${processedData.tipo} requiere un valor mayor a 0`
        });
      }
      processedData.valor = parseFloat(rewardData.valor);
    } else {
      // Para tipos que no necesitan valor, establecer como 0
      processedData.valor = 0;
    }

    //   Manejo inteligente de stock según tipo
    const tiposConStock = ['producto', 'paquete', 'experiencia'];
    if (tiposConStock.includes(processedData.tipo)) {
      // Para tipos que necesitan stock
      if (rewardData.stock === null || rewardData.stock === undefined || rewardData.stock === '') {
        processedData.stock = 0; // Default 0 para tipos con stock
      } else {
        processedData.stock = parseInt(rewardData.stock);
        if (processedData.stock < 0) {
          return res.status(400).json({
            success: false,
            error: 'El stock no puede ser negativo'
          });
        }
      }
    } else {
      // Para tipos que NO necesitan stock (descuento, codigo, bonus)
      processedData.stock = null;
    }

    const newReward = await Reward.create(processedData);
    
    //   Mapear imagen de vuelta a imagen_url para el frontend
    const responseReward = {
      ...newReward,
      imagen_url: newReward.imagen
    };
    
    res.status(201).json({
      success: true,
      data: responseReward,
      message: 'Recompensa creada exitosamente'
    });
  } catch (error) {
    console.error('Error al crear recompensa:', error);
    res.status(500).json({
      success: false,
      error: 'Error al crear la recompensa',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}

  /**
   * Actualizar recompensa (ADMIN)
   */
  async updateReward(req, res) {
  try {
    const { id } = req.params;
    const rewardData = req.body;
    
    const rewardId = parseInt(id);
    if (isNaN(rewardId) || rewardId <= 0) {
      return res.status(400).json({
        success: false,
        error: 'ID de recompensa inválido'
      });
    }

    //   Procesamiento similar al create
    const processedData = { ...rewardData };

    //   Mapear imagen_url a imagen
    if (rewardData.imagen_url !== undefined) {
      processedData.imagen = rewardData.imagen_url;
      delete processedData.imagen_url;
    }

    //   Manejo de valor según tipo
    if (processedData.tipo) {
      const tiposConValor = ['descuento', 'producto', 'paquete'];
      if (tiposConValor.includes(processedData.tipo)) {
        if (processedData.valor === undefined || processedData.valor === null) {
          // Si no se proporciona valor para un tipo que lo necesita, mantener el actual
        } else if (processedData.valor <= 0) {
          return res.status(400).json({
            success: false,
            error: `El tipo ${processedData.tipo} requiere un valor mayor a 0`
          });
        }
      } else {
        // Para tipos que no necesitan valor, establecer como 0
        processedData.valor = 0;
      }
    }

    //   Manejo de stock según tipo
    if (processedData.tipo) {
      const tiposConStock = ['producto', 'paquete', 'experiencia'];
      if (tiposConStock.includes(processedData.tipo)) {
        // Para tipos que necesitan stock, mantener el valor proporcionado o usar 0
        if (processedData.stock === undefined || processedData.stock === null || processedData.stock === '') {
          processedData.stock = 0;
        } else {
          processedData.stock = parseInt(processedData.stock);
          if (processedData.stock < 0) {
            return res.status(400).json({
              success: false,
              error: 'El stock no puede ser negativo'
            });
          }
        }
      } else {
        // Para tipos que no necesitan stock, establecer como NULL
        processedData.stock = null;
      }
    }

    const updatedReward = await Reward.update(rewardId, processedData);
    
    if (!updatedReward) {
      return res.status(404).json({
        success: false,
        error: 'Recompensa no encontrada'
      });
    }
    
    //   Mapear imagen de vuelta a imagen_url para el frontend
    const responseReward = {
      ...updatedReward,
      imagen_url: updatedReward.imagen
    };
    
    res.json({
      success: true,
      data: responseReward,
      message: 'Recompensa actualizada exitosamente'
    });
  } catch (error) {
    console.error('Error al actualizar recompensa:', error);
    res.status(500).json({
      success: false,
      error: 'Error al actualizar la recompensa',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}

  /**
   * Eliminar recompensa (ADMIN)
   */
  async deleteReward(req, res) {
    try {
      const { id } = req.params;
      
      const rewardId = parseInt(id);
      if (isNaN(rewardId) || rewardId <= 0) {
        return res.status(400).json({
          success: false,
          error: 'ID de recompensa inválido'
        });
      }

      const deletedReward = await Reward.delete(rewardId);
      
      if (!deletedReward) {
        return res.status(404).json({
          success: false,
          error: 'Recompensa no encontrada'
        });
      }
      
      res.json({
        success: true,
        message: `Recompensa "${deletedReward.nombre}" eliminada exitosamente`,
        data: deletedReward
      });
    } catch (error) {
      console.error('Error al eliminar recompensa:', error);
      res.status(500).json({
        success: false,
        error: 'Error al eliminar la recompensa'
      });
    }
  }

  // ==================== ESTADÍSTICAS Y REPORTES (ADMIN) ====================
  /**
   * Obtener estadísticas de recompensas (ADMIN)
   */
  async getRewardsStats(req, res) {
    try {
      const [rewardsStats, redemptionsStats] = await Promise.all([
        Reward.getStats(),
        Redemption.getStats()
      ]);
      
      //   Formatear para que coincida con la interfaz del frontend
      const formattedStats = {
        totalRecompensas: rewardsStats.total_recompensas || 0,
        recompensasActivas: rewardsStats.recompensas_disponibles || 0,
        totalCanjes: redemptionsStats.total_canjes || 0,
        puntosCanjeados: redemptionsStats.total_puntos_canjeados || 0
      };
      
      res.json({
        success: true,
        data: formattedStats
      });
    } catch (error) {
      console.error('Error al obtener estadísticas:', error);
      res.status(500).json({
        success: false,
        message: 'Error al obtener estadísticas',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }
}

module.exports = new RewardsController();