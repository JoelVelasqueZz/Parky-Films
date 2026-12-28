const auth = require('./auth.service');
const sessions = require('./sessions.service');

const register = async (req, res) => res.status(201).json({ data: await auth.register(req.body) });

const login = async (req, res) => res.json({ data: await auth.login(req.body) });

const verifyToken = (req, res) => res.json({ data: { user: auth.userData(req.user), tokenValid: true } });

const logout = async (req, res) => {
  await sessions.close(req.sesionId);
  res.json({ data: null });
};

const changePassword = async (req, res) => {
  await auth.changePassword(req.user, req.sesionId, req.body);
  res.json({ data: null });
};

module.exports = { register, login, verifyToken, logout, changePassword };
