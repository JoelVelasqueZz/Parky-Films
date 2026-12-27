const User = require('./users.repository');

// Los rechazos con motivo (status) se muestran; el resto es un error interno
const responderError = (res, error, contexto) => {
  if (error.status) return res.status(error.status).json({ success: false, error: error.message });
  console.error(`Error al ${contexto}:`, error);
  res.status(500).json({ success: false, error: 'Error interno del servidor' });
};

// Obtener todos los usuarios (solo admin)
const getAllUsers = async (req, res) => {
  try {
    const users = await User.findAll();

    res.json({
      success: true,
      data: users,
      total: users.length
    });

  } catch (error) {
    console.error('Error al obtener usuarios:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// Actualizar usuario (admin o el mismo usuario). La ruta ya comprobó los permisos y los datos
const updateUser = async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    const { nombre, email, avatar, role, passwordActual } = req.body;
    const esPropia = req.user.id === userId;

    const existingUser = await User.findById(userId, { inactivos: true });
    if (!existingUser) {
      return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
    }

    if (req.user.role !== 'admin' && role && role !== existingUser.role) {
      return res.status(403).json({ success: false, error: 'No tienes permisos para cambiar roles' });
    }

    let hashComprobado = null;
    const cambios = { nombre: nombre?.trim(), avatar: avatar ?? undefined, role: role ?? undefined };

    if (email && email.toLowerCase() !== existingUser.email.toLowerCase()) {
      // El correo permite recuperar la cuenta: no basta con encontrar la sesión abierta
      if (esPropia) {
        if (!existingUser.tiene_password) {
          return res.status(409).json({ success: false, error: 'Para cambiar tu correo, primero crea una contraseña' });
        }
        const { password_hash } = await User.findByEmail(existingUser.email);
        if (!await User.verifyPassword(passwordActual, password_hash)) {
          return res.status(401).json({ success: false, error: 'Escribe tu contraseña actual para cambiar el correo' });
        }
        hashComprobado = password_hash;
      }
      if (await User.emailExists(email, userId)) {
        return res.status(409).json({ success: false, error: 'Ese correo no está disponible' });
      }
      cambios.email = email.toLowerCase();
    }

    const data = await User.cambiar(userId, cambios, { passwordHash: hashComprobado });
    if (!data) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });

    res.json({ success: true, message: 'Usuario actualizado exitosamente', data });
  } catch (error) {
    responderError(res, error, 'actualizar usuario');
  }
};

const cambiarEstado = async (req, res, activo) => {
  try {
    const userId = parseInt(req.params.id);
    if (req.user.id === userId) {
      return res.status(400).json({ success: false, error: 'No puedes desactivar tu propia cuenta' });
    }

    const data = await User.cambiar(userId, { is_active: activo });
    if (!data) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });

    res.json({ success: true, message: `Usuario ${activo ? 'activado' : 'desactivado'} exitosamente`, data });
  } catch (error) {
    responderError(res, error, 'cambiar estado');
  }
};

// Activar o desactivar una cuenta - solo admin. Desactivarla cierra sus sesiones
const setUserStatus = (req, res) => cambiarEstado(req, res, req.body.activo);

module.exports = {
  getAllUsers,
  updateUser,
  setUserStatus,
};