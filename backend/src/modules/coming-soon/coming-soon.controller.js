const ComingSoon = require('./coming-soon.repository');

// ==================== OBTENER TODOS LOS PRÓXIMOS ESTRENOS ====================
const getAllComingSoon = async (req, res) => {
  try {
    const estrenos = await ComingSoon.findAll();
    
    res.json({
      success: true,
      data: estrenos,
      total: estrenos.length,
      message: estrenos.length > 0 ? 'Próximos estrenos encontrados' : 'No hay próximos estrenos'
    });

  } catch (error) {
    console.error('Error al obtener próximos estrenos:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// ==================== OBTENER PRÓXIMO ESTRENO POR ID ====================
const getComingSoonById = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Validar ID
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: 'ID de próximo estreno inválido'
      });
    }

    const estreno = await ComingSoon.findById(parseInt(id));
    
    if (!estreno) {
      return res.status(404).json({
        success: false,
        error: 'Próximo estreno no encontrado'
      });
    }
    
    res.json({
      success: true,
      data: estreno
    });

  } catch (error) {
    console.error('Error al obtener próximo estreno:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// ==================== CREAR PRÓXIMO ESTRENO (ADMIN) ====================
const createComingSoon = async (req, res) => {
  try {
    const estrenoData = req.body;

    // Validar datos
    const validation = ComingSoon.validateData(estrenoData, false);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Datos de próximo estreno inválidos',
        details: validation.errors
      });
    }
    
    // Crear próximo estreno
    const nuevoEstreno = await ComingSoon.create(estrenoData);
    
    res.status(201).json({
      success: true,
      data: nuevoEstreno,
      message: 'Próximo estreno creado exitosamente'
    });

  } catch (error) {
    console.error('Error al crear próximo estreno:', error);
    
    // Error de duplicado (título ya existe)
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        error: 'Ya existe un próximo estreno con ese título'
      });
    }
    
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// ==================== ACTUALIZAR PRÓXIMO ESTRENO (ADMIN) ====================
const updateComingSoon = async (req, res) => {
  try {
    const { id } = req.params;
    const estrenoData = req.body;
    
    // Validar ID
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: 'ID de próximo estreno inválido'
      });
    }

    // Validar datos
    const validation = ComingSoon.validateData(estrenoData, true);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Datos de próximo estreno inválidos',
        details: validation.errors
      });
    }
    
    const campos = ['titulo', 'sinopsis', 'poster', 'fechaEstreno', 'fecha_estreno', 'estudio', 'genero', 'director', 'trailer', 'duracion', 'actores'];
    if (!campos.some(campo => estrenoData[campo] !== undefined)) {
      return res.status(400).json({ success: false, error: 'No se proporcionaron campos para actualizar' });
    }

    // Actualizar próximo estreno
    const estrenoActualizado = await ComingSoon.update(parseInt(id), estrenoData);
    
    if (!estrenoActualizado) {
      return res.status(404).json({
        success: false,
        error: 'Próximo estreno no encontrado'
      });
    }
    
    res.json({
      success: true,
      data: estrenoActualizado,
      message: 'Próximo estreno actualizado exitosamente'
    });

  } catch (error) {
    console.error('Error al actualizar próximo estreno:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// ==================== ELIMINAR PRÓXIMO ESTRENO (ADMIN) ====================
const deleteComingSoon = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Validar ID
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: 'ID de próximo estreno inválido'
      });
    }

    // Eliminar próximo estreno (soft delete)
    const estrenoEliminado = await ComingSoon.delete(parseInt(id));
    
    if (!estrenoEliminado) {
      return res.status(404).json({
        success: false,
        error: 'Próximo estreno no encontrado'
      });
    }
    
    res.json({
      success: true,
      message: `Próximo estreno "${estrenoEliminado.titulo}" eliminado exitosamente`,
      data: estrenoEliminado
    });

  } catch (error) {
    console.error('Error al eliminar próximo estreno:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// ==================== BUSCAR PRÓXIMOS ESTRENOS ====================
const searchComingSoon = async (req, res) => {
  try {
    const { q } = req.query;

    // Validar término de búsqueda
    if (!q || q.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Término de búsqueda requerido'
      });
    }

    const searchTerm = q.trim();

    // Buscar en la base de datos
    const estrenos = await ComingSoon.search(searchTerm);

    res.json({
      success: true,
      data: estrenos,
      total: estrenos.length,
      searchTerm: searchTerm
    });

  } catch (error) {
    console.error('Error en búsqueda de próximos estrenos:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

module.exports = {
  getAllComingSoon,
  getComingSoonById,
  createComingSoon,
  updateComingSoon,
  deleteComingSoon,
  searchComingSoon,
};