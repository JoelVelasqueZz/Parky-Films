const users = require('./users.service');

const getAllUsers = async (req, res) => res.json({ data: await users.findAll() });

const updateUser = async (req, res) =>
  res.json({ data: await users.update(req.user, parseInt(req.params.id), req.body) });

const setUserStatus = async (req, res) =>
  res.json({ data: await users.setStatus(req.user, parseInt(req.params.id), req.body.activo) });

module.exports = { getAllUsers, updateUser, setUserStatus };
