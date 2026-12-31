const { randomInt } = require('crypto');
const { esPersonal } = require('../auth/auth.middleware');
const rewards = require('./rewards.repository');
const redemptions = require('./redemptions.repository');
const points = require('../points/points.service');
const { transaction } = require('../../shared/db');
const { badRequest, notFound } = require('../../shared/errors');
const { qrImage } = require('../../shared/ticket-code');

const TYPES_WITH_STOCK = ['producto', 'paquete', 'experiencia'];
const TYPES_WITH_VALUE = ['producto', 'paquete'];
const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const getRewards = async (categoria, limit) => {
  const list = await rewards.findAvailable(categoria);
  return limit && !isNaN(limit) ? list.slice(0, parseInt(limit)) : list;
};

/** La recompensa que el usuario puede canjear, bloqueada para que nadie tome la misma unidad; si no puede, el motivo */
const findRedeemable = async (userId, rewardId, db) => {
  const reject = (reason) => badRequest(reason, 'CANNOT_REDEEM');

  const reward = await rewards.findById(rewardId, db);
  if (!reward) throw reject('Recompensa no encontrada');
  // Los puntos descuentan directamente al pagar: ya no se canjean por descuentos
  if (!reward.disponible || reward.tipo === 'descuento') throw reject('Esta recompensa no está disponible');
  if (TYPES_WITH_STOCK.includes(reward.tipo) && reward.stock !== null && reward.stock <= 0) {
    throw reject('Esta recompensa está agotada');
  }

  const balance = (await points.getBalance(userId)).puntosActuales || 0;
  if (balance < reward.puntosRequeridos) {
    throw reject(`Puntos insuficientes. Tienes ${balance}, necesitas ${reward.puntosRequeridos}`);
  }
  if (await redemptions.countByUser(userId, rewardId, db) >= reward.limitePorUsuario) {
    throw reject(`Has alcanzado el límite de ${reward.limitePorUsuario} canjes para esta recompensa`);
  }
  return reward;
};

const generateCode = () => Array.from({ length: 8 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');

const redeem = async (userId, rewardId) => {
  const code = generateCode();
  const { reward, redemption } = await transaction(async (db) => {
    const reward = await findRedeemable(userId, rewardId, db);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + reward.validezDias);

    const redemption = await redemptions.insert({
      userId,
      rewardId,
      code,
      points: reward.puntosRequeridos,
      expiresAt,
      metadata: {
        recompensa_nombre: reward.nombre,
        recompensa_tipo: reward.tipo,
        recompensa_categoria: reward.categoria,
        recompensa_valor: reward.valor
      }
    }, db);
    await points.usePoints(userId, reward.puntosRequeridos, `Canje de recompensa: ${reward.nombre}`, {
      redemption_id: redemption.id,
      reward_id: rewardId,
      codigo_canje: code
    }, db);
    if (reward.stock > 0) await rewards.decrementStock(rewardId, db);
    return { reward, redemption };
  });

  const { nombre, descripcion, tipo, valor } = reward;
  return {
    codigoCanje: redemption.codigoCanje,
    puntosUsados: redemption.puntosUsados,
    fechaExpiracion: redemption.fechaExpiracion,
    recompensa: { nombre, descripcion, tipo, valor }
  };
};

/** El QR lleva el código tal cual, igual que el que dibuja la app; solo mientras se puede usar */
const redemptionQr = (row) => (row.usado || row.fechaExpiracion <= new Date() ? null : qrImage(row.codigoCanje));

const getRedemptions = async (userId, includeUsed) => Promise.all((await redemptions.findByUser(userId, includeUsed)).map(async (row) => ({
  id: row.id,
  codigo: row.codigoCanje,
  recompensa: {
    id: row.recompensaId,
    nombre: row.nombre,
    descripcion: row.descripcion,
    categoria: row.categoria,
    tipo: row.tipo,
    valor: row.valor ?? 0,
    imagenUrl: row.imagen
  },
  usuarioId: userId,
  fechaCanje: row.fechaCanje,
  fechaVencimiento: row.fechaExpiracion,
  usado: row.usado,
  fechaUso: row.fechaUso,
  codigoQr: await redemptionQr(row)
})));

/** Quien entrega necesita saber qué era y cuándo se entregó, para no darlo dos veces */
const used = ({ nombre, fechaUso }, user) => {
  if (!esPersonal(user) || !nombre || !fechaUso) return badRequest('Este código ya fue utilizado', 'CODE_USED');
  const format = (options) => new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', ...options }).format(fechaUso);
  const time = format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return badRequest(`«${nombre}» ya se entregó el ${format({ day: 'numeric', month: 'long' })} a las ${time}`, 'CODE_USED');
};

const useCode = async (code, user) => {
  const find = () => redemptions.findByCode(code, user.id, esPersonal(user));
  const redemption = await find();
  if (!redemption) throw notFound('Código de canje no encontrado', 'CODE_NOT_FOUND');
  if (redemption.usado) throw used(redemption, user);
  if (new Date() > redemption.fechaExpiracion) throw badRequest('Este código ha expirado', 'CODE_EXPIRED');

  const updated = await redemptions.markUsed(code);
  if (!updated) throw used(await find(), user);
  return { ...updated, recompensa: redemption.nombre };
};

const requireValue = (tipo, valor) => {
  if (!valor || valor <= 0) throw badRequest(`El tipo ${tipo} requiere un valor mayor a 0`);
};

/** El stock solo existe en algunos tipos; en los demás queda vacío */
const stockFor = (tipo, stock) => {
  if (!TYPES_WITH_STOCK.includes(tipo)) return null;
  if (stock === undefined || stock === null || stock === '') return 0;
  const units = parseInt(stock);
  if (units < 0) throw badRequest('El stock no puede ser negativo');
  return units;
};

const create = (data) => {
  const withValue = TYPES_WITH_VALUE.includes(data.tipo);
  if (withValue) requireValue(data.tipo, data.valor);

  return rewards.insert({
    nombre: data.nombre,
    descripcion: data.descripcion,
    categoria: data.categoria,
    tipo: data.tipo,
    puntosRequeridos: parseInt(data.puntosRequeridos),
    imagenUrl: data.imagenUrl || null,
    disponible: data.disponible !== false,
    stock: stockFor(data.tipo, data.stock),
    valor: withValue ? parseFloat(data.valor) : 0,
    limitePorUsuario: parseInt(data.limitePorUsuario) || 1,
    validezDias: parseInt(data.validezDias) || 30,
    terminos: data.terminos || []
  });
};

const update = async (id, data) => {
  const changes = { ...data };
  if (changes.tipo) {
    if (!TYPES_WITH_VALUE.includes(changes.tipo)) changes.valor = 0;
    else if (changes.valor !== undefined && changes.valor !== null) requireValue(changes.tipo, changes.valor);
    changes.stock = stockFor(changes.tipo, changes.stock);
  }

  const current = await rewards.findById(id);
  if (!current) throw notFound('Recompensa no encontrada', 'REWARD_NOT_FOUND');
  if ((changes.tipo ?? current.tipo) === 'descuento' && changes.disponible) {
    throw badRequest('Las recompensas de descuento ya no se ofrecen: los puntos descuentan directamente al pagar');
  }
  return rewards.update(id, changes);
};

const remove = async (id) => {
  const reward = await rewards.deactivate(id);
  if (!reward) throw notFound('Recompensa no encontrada', 'REWARD_NOT_FOUND');
  return reward;
};

const getStats = async () => {
  const [{ totalRecompensas, recompensasActivas }, { totalCanjes, puntosCanjeados }] =
    await Promise.all([rewards.count(), redemptions.count()]);
  return { totalRecompensas, recompensasActivas, totalCanjes, puntosCanjeados };
};

module.exports = {
  getRewards, getCategories: rewards.findCategories, redeem, getRedemptions, useCode, create, update, remove, getStats
};
