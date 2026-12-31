const users = require('../users/users.repository');
const accounts = require('../users/users.service');
const points = require('../points/points.service');
const sessions = require('./sessions.service');
const password = require('./password');
const account = require('../account/account.repository');
const { VERSION } = require('../legal/legal.texts');
const validation = require('./auth.validation');
const { conflict, notFound, unauthorized } = require('../../shared/errors');

const COLORES_DE_AVATAR = ['4CAF50', '2196F3', 'FF9800', '9C27B0', 'F44336', '00BCD4', 'FFC107', '795548'];

const emailTaken = () => conflict('Ese correo no está disponible', 'EMAIL_TAKEN');
const wrongPassword = () => unauthorized('Contraseña actual incorrecta', 'WRONG_PASSWORD');

/** Lo que la API cuenta de una cuenta propia. Nunca incluye el hash de la contraseña */
const userData = (user) => ({
  id: user.id,
  nombre: user.nombre,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  fechaRegistro: user.fechaRegistro,
  oauthProvider: user.oauthProvider || null,
  tienePassword: user.tienePassword ?? Boolean(user.passwordHash)
});

/** Avatar con las iniciales del nombre sobre un color al azar */
const initialsAvatar = (name) => {
  const initials = name
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
    .substring(0, 2);
  const color = COLORES_DE_AVATAR[Math.floor(Math.random() * COLORES_DE_AVATAR.length)];
  return `https://ui-avatars.com/api/?name=${initials}&background=${color}&color=fff&size=128&bold=true`;
};

const register = async (data) => {
  validation.assertRegistration(data);
  const { email } = data;
  if (await users.emailExists(email)) throw emailTaken();

  const nombre = data.nombre.trim();
  const user = await users
    .insert({
      nombre,
      email: email.toLowerCase(),
      passwordHash: await password.hashPassword(data.password),
      avatar: initialsAvatar(nombre),
      role: 'cliente'
    })
    .catch((error) => {
      throw error.code === '23505' ? emailTaken() : error;
    });

  await account.accept(user.id, VERSION);

  // Si fallan los puntos de bienvenida, el registro sigue adelante
  await points
    .giveWelcomePoints(user.id)
    .catch((error) => console.error('Error al otorgar puntos de bienvenida:', error));

  return { user: userData({ ...user, tienePassword: true }), token: await sessions.open(user.id, { remember: data.recordar === true }) };
};

const login = async (data) => {
  validation.assertCredentials(data);
  const user = await users.findByEmail(String(data.email));
  const matches = await password.verifyPassword(data.password, user?.passwordHash);
  // Una cuenta que cambia entre la comprobación y la sesión se responde igual que una contraseña equivocada
  const token =
    user &&
    matches &&
    (await sessions.open(user.id, { remember: data.recordar === true, passwordHash: user.passwordHash }));
  if (!token) throw unauthorized('Credenciales incorrectas', 'INVALID_CREDENTIALS');
  return { user: userData(user), token };
};

/** Cambia la contraseña y cierra las demás sesiones de la cuenta */
const changePassword = async (currentUser, sessionId, data) => {
  validation.assertPasswordChange(data);
  const user = await users.findByEmail(currentUser.email);
  if (!user) throw notFound('Usuario no encontrado', 'USER_NOT_FOUND');
  if (!(await password.verifyPassword(data.currentPassword, user.passwordHash))) throw wrongPassword();

  const changed = await accounts.replacePassword(user.id, data.newPassword, {
    previousHash: user.passwordHash,
    currentSession: sessionId
  });
  if (!changed) throw wrongPassword();
};

module.exports = { userData, register, login, changePassword };
