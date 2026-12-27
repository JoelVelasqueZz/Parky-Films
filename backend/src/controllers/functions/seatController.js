const { query } = require('../../config/database');
const { obtenerAjustes } = require('../../config/ajustes');

const generateSeatsData = async (funcionId) => {
  try {
    // Verificar que la función existe
    const funcionResult = await query(
      'SELECT * FROM funciones_cine WHERE id = $1 AND activo = true',
      [funcionId]
    );
    
    if (funcionResult.rows.length === 0) {
      throw new Error('Función no encontrada');
    }
    
    const funcion = funcionResult.rows[0];
    
    // Verificar si ya tiene asientos generados
    const existingSeats = await query(
      'SELECT COUNT(*) as count FROM asientos WHERE funcion_id = $1',
      [funcionId]
    );
    
    if (parseInt(existingSeats.rows[0].count) > 0) {
      throw new Error('Esta función ya tiene asientos generados');
    }
    
    // Generar matriz completa
    const salaConfig = getSalaConfiguration(funcion.sala, funcion.asientos_disponibles);
    
    const asientosGenerados = [];
    const { precio_vip_multiplicador } = await obtenerAjustes();
    let asientoCount = 0;

    // Generar TODA la matriz
    for (let row = 0; row < salaConfig.filas; row++) {
      const fila = String.fromCharCode(65 + row); // A, B, C, etc.
      
      for (let seatNum = 1; seatNum <= salaConfig.asientosPorFila; seatNum++) {
        const esVip = salaConfig.filasVip.includes(fila);
        const precio = esVip ? Math.round(funcion.precio * precio_vip_multiplicador * 100) / 100 : funcion.precio;
        
        // Lógica: Marcar como no disponible si excede el límite
        const estaDisponible = asientoCount < funcion.asientos_disponibles;
        const estaOcupado = false;
        const estaDeshabilitado = !estaDisponible;
        
        const insertSql = `
          INSERT INTO asientos (funcion_id, fila, numero, es_vip, precio, esta_ocupado, esta_deshabilitado)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id, fila, numero, es_vip, precio, esta_ocupado, esta_deshabilitado
        `;
        
        const result = await query(insertSql, [
          funcionId, 
          fila, 
          seatNum, 
          esVip, 
          precio, 
          estaOcupado,
          estaDeshabilitado
        ]);
        
        asientosGenerados.push(result.rows[0]);
        
        if (estaDisponible) {
          asientoCount++;
        }
      }
    }
    
    const asientosDisponibles = asientosGenerados.filter(a => !a.esta_deshabilitado).length;
    const asientosDeshabilitados = asientosGenerados.filter(a => a.esta_deshabilitado).length;
    const asientosVip = asientosGenerados.filter(a => a.es_vip && !a.esta_deshabilitado).length;
    
    const resultado = {
      funcionId: funcionId,
      totalAsientos: asientosGenerados.length,
      asientosDisponibles: asientosDisponibles,
      asientosDeshabilitados: asientosDeshabilitados,
      asientosVip: asientosVip,
      asientosNormales: asientosDisponibles - asientosVip,
      configuracion: {
        filas: salaConfig.filas,
        asientosPorFila: salaConfig.asientosPorFila,
        filasVip: salaConfig.filasVip
      },
      asientos: asientosGenerados
    };

    return resultado;

  } catch (error) {
    console.error('Error al generar asientos:', error);
    throw error;
  }
};

// Obtener asientos de una función
const getSeatsForFunction = async (req, res) => {
  try {
    const { funcionId } = req.params;

    // Verificar si la función existe
    const funcionExists = await query(
      'SELECT id, sala, asientos_disponibles FROM funciones_cine WHERE id = $1 AND activo = true',
      [funcionId]
    );
    
    if (funcionExists.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Función no encontrada'
      });
    }
    
    // Verificar si tiene asientos, si no, generarlos automáticamente
    const existingSeats = await query(
      'SELECT COUNT(*) as count FROM asientos WHERE funcion_id = $1',
      [funcionId]
    );

    if (parseInt(existingSeats.rows[0].count) === 0) {
      try {
        await generateSeatsData(funcionId);
      } catch (error) {
        console.error('Error generando asientos automáticamente:', error);
        return res.status(500).json({
          success: false,
          error: 'Error al generar asientos para esta función'
        });
      }
    }
    
    // Obtener los asientos
    const sql = `
      SELECT 
        a.id,
        a.fila,
        a.numero,
        a.es_vip,
        a.esta_ocupado,
        a.esta_deshabilitado,
        a.precio,
        CONCAT(a.fila, a.numero) as seat_id
      FROM asientos a
      WHERE a.funcion_id = $1
      ORDER BY a.fila ASC, a.numero ASC
    `;
    
    const result = await query(sql, [funcionId]);

    res.json({
      success: true,
      data: result.rows,
      total: result.rows.length
    });

  } catch (error) {
    console.error('Error al obtener asientos:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// Configuración de salas
function getSalaConfiguration(nombreSala, totalAsientos) {
  const configuracionesSala = {
    'Sala VIP': { 
      baseFilas: 6, 
      baseAsientosPorFila: 8, 
      filasVip: ['A', 'B', 'C', 'D', 'E', 'F'] 
    },
    'Sala IMAX': { 
      baseFilas: 8, 
      baseAsientosPorFila: 12, 
      filasVip: ['F', 'G', 'H'] 
    },
    'Sala Premium': { 
      baseFilas: 7, 
      baseAsientosPorFila: 10, 
      filasVip: ['E', 'F', 'G'] 
    },
    'Sala 1': { 
      baseFilas: 6, 
      baseAsientosPorFila: 10, 
      filasVip: ['E', 'F'] 
    },
    'Sala 2': { 
      baseFilas: 8, 
      baseAsientosPorFila: 12, 
      filasVip: ['F', 'G', 'H'] 
    },
    'Sala 3': { 
      baseFilas: 6, 
      baseAsientosPorFila: 8, 
      filasVip: ['E', 'F'] 
    }
  };
  
  // Obtener configuración base o usar default
  const configBase = configuracionesSala[nombreSala] || {
    baseFilas: 6,
    baseAsientosPorFila: 10,
    filasVip: ['E', 'F']
  };
  
  // Algoritmo para encontrar la mejor matriz
  let mejorConfig = null;
  let menorDiferencia = Infinity;
  
  // Probar diferentes configuraciones cercanas a la base
  for (let filas = Math.max(4, configBase.baseFilas - 2); filas <= configBase.baseFilas + 3; filas++) {
    for (let asientosPorFila = Math.max(4, configBase.baseAsientosPorFila - 3); asientosPorFila <= configBase.baseAsientosPorFila + 4; asientosPorFila++) {
      const totalMatriz = filas * asientosPorFila;
      
      // Preferir matrices que sean >= a los asientos necesarios
      if (totalMatriz >= totalAsientos) {
        const diferencia = totalMatriz - totalAsientos;
        const factor = Math.abs(filas - configBase.baseFilas) + Math.abs(asientosPorFila - configBase.baseAsientosPorFila);
        const puntuacion = diferencia + (factor * 2);
        
        if (puntuacion < menorDiferencia) {
          menorDiferencia = puntuacion;
          mejorConfig = { filas, asientosPorFila, totalMatriz };
        }
      }
    }
  }
  
  // Si no encontramos buena configuración, usar cálculo automático
  if (!mejorConfig) {
    const filas = Math.max(4, Math.ceil(Math.sqrt(totalAsientos)));
    const asientosPorFila = Math.ceil(totalAsientos / filas);
    mejorConfig = { filas, asientosPorFila, totalMatriz: filas * asientosPorFila };
  }
  
  // Ajustar filas VIP según el número total de filas
  const letrasFilas = Array.from({ length: mejorConfig.filas }, (_, i) => String.fromCharCode(65 + i));
  const filasVip = letrasFilas.slice(-Math.min(3, Math.ceil(mejorConfig.filas / 3)));

  return {
    filas: mejorConfig.filas,
    asientosPorFila: mejorConfig.asientosPorFila,
    filasVip: filasVip,
    totalAsientos: totalAsientos
  };
}

//  EXPORTAR TAMBIÉN LA FUNCIÓN PURA
module.exports = {
  generateSeatsData,
  getSeatsForFunction,
};