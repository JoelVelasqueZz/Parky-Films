const bar = require('./bar.repository');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { notFound } = require('../../shared/errors');

const found = (product) => {
  if (!product) throw notFound('Producto no encontrado');
  return product;
};

const getAllProducts = asyncHandler(async (req, res) => {
  res.json({ data: await bar.findAll() });
});

const getProductById = asyncHandler(async (req, res) => {
  res.json({ data: found(await bar.findById(req.params.id)) });
});

const getCategories = asyncHandler(async (req, res) => {
  res.json({ data: await bar.categories() });
});

const createProduct = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await bar.create(req.body) });
});

const updateProduct = asyncHandler(async (req, res) => {
  const changes = { ...req.body };
  // Una lista enviada como null vacía la que había
  ['tamanos', 'extras', 'comboItems'].forEach((list) => {
    if (changes[list] === null) changes[list] = [];
  });
  res.json({ data: found(await bar.update(req.params.id, changes)) });
});

const toggleAvailability = asyncHandler(async (req, res) => {
  res.json({ data: found(await bar.toggleAvailability(req.params.id)) });
});

const deleteProduct = asyncHandler(async (req, res) => {
  res.json({ data: found(await bar.remove(req.params.id)) });
});

module.exports = {
  getAllProducts,
  getProductById,
  getCategories,
  createProduct,
  updateProduct,
  toggleAvailability,
  deleteProduct
};
