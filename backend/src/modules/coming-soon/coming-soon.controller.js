const comingSoon = require('./coming-soon.repository');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { badRequest, notFound, onDuplicate } = require('../../shared/errors');

const found = (estreno) => {
  if (!estreno) throw notFound('Próximo estreno no encontrado');
  return estreno;
};

const getAllComingSoon = asyncHandler(async (req, res) => {
  res.json({ data: await comingSoon.findAll() });
});

const getComingSoonById = asyncHandler(async (req, res) => {
  res.json({ data: found(await comingSoon.findById(req.params.id)) });
});

const searchComingSoon = asyncHandler(async (req, res) => {
  const term = req.query.q?.trim();
  if (!term) throw badRequest('Término de búsqueda requerido');
  res.json({ data: await comingSoon.search(term) });
});

const createComingSoon = asyncHandler(async (req, res) => {
  const estreno = await comingSoon.create(req.body).catch(onDuplicate('Ya existe un próximo estreno con ese título'));
  res.status(201).json({ data: estreno });
});

const updateComingSoon = asyncHandler(async (req, res) => {
  if (!comingSoon.FIELDS.some((field) => req.body[field] !== undefined)) {
    throw badRequest('No se proporcionaron campos para actualizar');
  }
  res.json({ data: found(await comingSoon.update(req.params.id, req.body)) });
});

const openPresale = asyncHandler(async (req, res) => {
  res.status(201).json({ data: found(await comingSoon.openPresale(req.params.id)) });
});

const deleteComingSoon = asyncHandler(async (req, res) => {
  res.json({ data: found(await comingSoon.remove(req.params.id)) });
});

module.exports = {
  getAllComingSoon,
  getComingSoonById,
  searchComingSoon,
  createComingSoon,
  updateComingSoon,
  openPresale,
  deleteComingSoon
};
