const stats = require('./stats.service');

const getDashboard = async (req, res) => res.json({ data: await stats.dashboard() });

const getBar = async (req, res) => res.json({ data: await stats.bar() });

module.exports = { getDashboard, getBar };
