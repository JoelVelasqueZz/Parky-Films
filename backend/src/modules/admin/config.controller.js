const config = require('./config.service');

const getAll = async (req, res) => res.json({ data: await config.findAll() });

const update = async (req, res) => res.json({ data: await config.update(req.params.clave, req.body?.valor) });

module.exports = { getAll, update };
