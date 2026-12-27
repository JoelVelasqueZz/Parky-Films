const User = require('../../models/User');
const Sesion = require('../../models/Sesion');
const points = require('../../modules/points/points.service');
const { errorDeContrasena } = require('../../utils/password');
const { esCorreo, esTexto } = require('../../shared/middleware/validators');

// Lo que la app necesita saber de una cuenta
const datosDeUsuario = (user) => ({
  id: user.id,
  nombre: user.nombre,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  fechaRegistro: user.fecha_registro,
  oauthProvider: user.oauth_provider || null,
  tienePassword: user.tiene_password ?? Boolean(user.password_hash)
});

// Registro de usuario
const register = async (req, res) => {
  try {
    const { nombre, email, password, confirmarPassword } = req.body;

    // Validaciones básicas
    if (!nombre || !email || !password || !confirmarPassword) {
      return res.status(400).json({
        success: false,
        error: 'Todos los campos son obligatorios'
      });
    }

    if (password !== confirmarPassword) {
      return res.status(400).json({
        success: false,
        error: 'Las contraseñas no coinciden'
      });
    }

    const errorPassword = errorDeContrasena(password);
    if (errorPassword) {
      return res.status(400).json({ success: false, error: errorPassword });
    }

    if (!esTexto(nombre, 255)) {
      return res.status(400).json({ success: false, error: 'Escribe un nombre de hasta 255 caracteres' });
    }

    if (!esCorreo(email)) {
      return res.status(400).json({
        success: false,
        error: 'Formato de email inválido'
      });
    }

    // Verificar si el email ya existe
    const emailExists = await User.emailExists(email);
    if (emailExists) {
      return res.status(409).json({
        success: false,
        error: 'Ese correo no está disponible'
      });
    }

    // Generar avatar automático
    const nombreLimpio = nombre.trim();
    const iniciales = nombreLimpio
      .split(' ')
      .map((palabra) => palabra.charAt(0).toUpperCase())
      .join('')
      .substring(0, 2);

    const colores = ['4CAF50', '2196F3', 'FF9800', '9C27B0', 'F44336', '00BCD4', 'FFC107', '795548'];
    const colorAleatorio = colores[Math.floor(Math.random() * colores.length)];
    const avatar = `https://ui-avatars.com/api/?name=${iniciales}&background=${colorAleatorio}&color=fff&size=128&bold=true`;

    // Crear usuario
    const newUser = await User.create({
      nombre: nombreLimpio,
      email: email.toLowerCase(),
      password,
      avatar,
      role: 'cliente'
    });

    // Puntos de bienvenida (valor configurable). Si falla, el registro igual se completa.
    try {
      await points.giveWelcomePoints(newUser.id);
    } catch (errorPuntos) {
      console.error('No se pudieron otorgar los puntos de bienvenida:', errorPuntos.message);
    }

    const token = await Sesion.abrir(newUser.id);

    res.status(201).json({
      success: true,
      message: 'Usuario registrado exitosamente',
      data: {
        user: datosDeUsuario({ ...newUser, tiene_password: true }),
        token
      }
    });
  } catch (error) {
    // Dos registros a la vez con el mismo correo
    if (error.code === '23505') {
      return res.status(409).json({ success: false, error: 'Ese correo no está disponible' });
    }
    console.error('Error en registro:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// Login de usuario
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validaciones básicas
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email y contraseña son obligatorios'
      });
    }

    // Se verifica la contraseña aunque no haya cuenta: el tiempo de respuesta no revela si el correo existe
    const user = await User.findByEmail(String(email));
    const isValidPassword = await User.verifyPassword(password, user?.password_hash);
    const token =
      user &&
      isValidPassword &&
      (await Sesion.abrir(user.id, { recordar: req.body.recordar === true, passwordHash: user.password_hash }));
    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Credenciales incorrectas'
      });
    }

    res.json({
      success: true,
      message: 'Login exitoso',
      data: {
        user: datosDeUsuario(user),
        token
      }
    });
  } catch (error) {
    console.error('Error en login:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// Verificar token y obtener info del usuario
const verifyToken = async (req, res) => {
  try {
    // El middleware ya verificó el token y agregó req.user
    res.json({
      success: true,
      data: {
        user: datosDeUsuario(req.user),
        tokenValid: true
      }
    });
  } catch (error) {
    console.error('Error en verificación de token:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// Cerrar sesión: el token deja de servir
const logout = async (req, res) => {
  try {
    await Sesion.cerrar(req.sesionId);

    res.json({
      success: true,
      message: 'Logout exitoso'
    });
  } catch (error) {
    console.error('Error en logout:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

// Cambiar contraseña
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmNewPassword } = req.body;

    // Validaciones
    if (!currentPassword || !newPassword || !confirmNewPassword) {
      return res.status(400).json({
        success: false,
        error: 'Todos los campos son obligatorios'
      });
    }

    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({
        success: false,
        error: 'Las nuevas contraseñas no coinciden'
      });
    }

    const errorPassword = errorDeContrasena(newPassword);
    if (errorPassword) {
      return res.status(400).json({ success: false, error: errorPassword });
    }

    // Obtener usuario actual
    const user = await User.findByEmail(req.user.email);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Usuario no encontrado'
      });
    }

    // Verificar contraseña actual
    const isValidPassword = await User.verifyPassword(currentPassword, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        error: 'Contraseña actual incorrecta'
      });
    }

    // Cierra las demás sesiones; esta sigue abierta
    const cambiada = await User.updatePassword(user.id, newPassword, {
      passwordHash: user.password_hash,
      sesionActual: req.sesionId
    });
    if (!cambiada) {
      return res.status(401).json({ success: false, error: 'Contraseña actual incorrecta' });
    }

    res.json({
      success: true,
      message: 'Contraseña actualizada. Cerramos tus otras sesiones.'
    });
  } catch (error) {
    console.error('Error al cambiar contraseña:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
};

module.exports = {
  datosDeUsuario,
  register,
  login,
  verifyToken,
  logout,
  changePassword
};
