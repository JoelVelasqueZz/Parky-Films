/** El día (AAAA-MM-DD) en la zona del servidor; toISOString daría el de Greenwich */
const localDay = (date = new Date()) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

module.exports = { localDay };
