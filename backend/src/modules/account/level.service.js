/** Niveles por visitas y regalo de cumpleaños */
const repository = require('./level.repository');
const points = require('../points/points.service');
const { transaction } = require('../../shared/db');

const LEVELS = [
  { id: 'extra', nombre: 'Extra', desde: 1, regalo: 100 },
  { id: 'reparto', nombre: 'Reparto', desde: 6, regalo: 200 },
  { id: 'protagonista', nombre: 'Protagonista', desde: 15, regalo: 300 }
];

/** El regalo se entrega al mirar el nivel durante la semana del cumpleaños, una vez por año */
const giveBirthdayGift = async (userId, level) => {
  const year = await repository.birthdayYear(userId);
  if (!year || !level) return;
  await transaction(async (db) => {
    if (!(await repository.saveGift(userId, year, level.regalo, db))) return;
    await points.addPoints(userId, level.regalo, 'Regalo de cumpleaños', { tipo: 'cumpleanos', anio: year }, db);
  });
};

const get = async (userId) => {
  const visitas = await repository.visits(userId);
  const level = LEVELS.findLast((item) => visitas >= item.desde);
  await giveBirthdayGift(userId, level);
  const next = LEVELS.find((item) => visitas < item.desde);
  return {
    nivel: level?.id ?? null,
    visitas,
    siguiente: next ? { nivel: next.id, faltan: next.desde - visitas } : null,
    regalo: await repository.giftThisYear(userId),
    niveles: LEVELS
  };
};

module.exports = { get };
