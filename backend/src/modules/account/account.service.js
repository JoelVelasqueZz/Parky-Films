const account = require('./account.repository');
const deletion = require('./deletion.service');
const { DOCUMENT_TYPES, isDocument } = require('./documents');
const { VERSION } = require('../legal/legal.texts');
const { badRequest, notFound } = require('../../shared/errors');

const CARD_BRANDS = ['Visa', 'Mastercard', 'American Express', 'Diners Club'];

const invalid = (field, message, code = 'INVALID_DATA') => badRequest(message, code, [{ field, message }]);

const get = async (userId) => {
  const [profile, tarjetas, facturacion, terminosAceptados] = await Promise.all([
    account.findProfile(userId),
    account.findCards(userId),
    account.findBilling(userId),
    account.hasAccepted(userId, VERSION)
  ]);
  const {
    aceptaPromociones: promociones,
    aceptaRecomendaciones: recomendaciones,
    generosFavoritos: generos,
    formatoFavorito: formato,
    ...data
  } = profile;
  return {
    ...data,
    permisos: { promociones, recomendaciones },
    preferencias: { generos, formato },
    tarjetas,
    facturacion: facturacion ?? null,
    terminosAceptados,
    eliminacion: { borrado: deletion.DELETED, queda: deletion.KEPT }
  };
};

/** Vacío y null significan lo mismo: no guardar nada */
const blank = (value) => (typeof value === 'string' ? value.trim() || null : value);

const update = async (userId, body) => {
  const changes = {};
  for (const name of ['apellido', 'telefono', 'documentoTipo', 'documento', 'fechaNacimiento']) {
    if (body[name] !== undefined) changes[name] = blank(body[name]);
  }

  // El tipo y el número van juntos: se comprueban con lo que quedará guardado
  if (changes.documentoTipo !== undefined || changes.documento !== undefined) {
    const current = await account.findProfile(userId);
    const type = changes.documentoTipo === undefined ? current.documentoTipo : changes.documentoTipo;
    const number = changes.documento === undefined ? current.documento : changes.documento;
    if ((type || number) && !(DOCUMENT_TYPES.includes(type) && isDocument(type, number))) {
      throw invalid('documento', 'Ese número de documento no es válido');
    }
  }
  if (changes.fechaNacimiento && (await account.isUnder15(changes.fechaNacimiento))) {
    throw invalid(
      'fechaNacimiento',
      'Con esa fecha tienes menos de 15 años y no la podemos guardar. Si es un error o necesitas ayuda, escríbenos desde Soporte',
      'UNDER_AGE'
    );
  }
  await account.update(userId, changes);
  return get(userId);
};

/** Permisos y gustos. Cambia solo lo que llega */
const setPreferences = async (userId, { promociones, recomendaciones, generos, formato }) => {
  await account.update(userId, {
    promociones,
    recomendaciones,
    generos: generos && [...new Set(generos)],
    formato: blank(formato)
  });
  return get(userId);
};

const addCard = async (userId, card) => {
  const [year, month] = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' }).split('-').map(Number);
  if (card.anio < year || (card.anio === year && card.mes < month)) throw invalid('anio', 'Esa tarjeta ya venció');
  return account.insertCard(userId, card);
};

const removeCard = async (userId, id) => {
  if (!(await account.removeCard(userId, id))) throw notFound('Tarjeta no encontrada', 'CARD_NOT_FOUND');
};

/** Sin documento, se quitan los datos guardados: se vuelve a «Consumidor final» */
const saveBilling = async (userId, billing) => {
  if (billing) await account.saveBilling(userId, billing);
  else await account.removeBilling(userId);
  return (await account.findBilling(userId)) ?? null;
};

const accept = (userId) => account.accept(userId, VERSION);

module.exports = { CARD_BRANDS, get, update, setPreferences, addCard, removeCard, saveBilling, accept };
