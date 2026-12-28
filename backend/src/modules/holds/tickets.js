/** Tipos de entrada y lo que paga cada uno. El porcentaje se aplica al precio del asiento y se cambia desde el panel */
const TICKETS = {
  adulto: { nombre: 'Adulto', percent: () => 100 },
  nino: { nombre: 'Niño', percent: (settings) => settings.entradaNinoPorcentaje },
  tercera_edad: { nombre: 'Tercera edad', percent: (settings) => settings.entradaTerceraEdadPorcentaje },
  discapacidad: { nombre: 'Persona con discapacidad', percent: (settings) => settings.entradaDiscapacidadPorcentaje }
};
const TICKET_TYPES = Object.keys(TICKETS);

const ticketName = (type) => TICKETS[type].nombre;

/** Precio de una entrada en centavos. Un porcentaje mal configurado nunca sube el precio */
const ticketCents = (seatPrice, type, settings) =>
  Math.round((Math.round(seatPrice * 100) * Math.min(100, TICKETS[type].percent(settings))) / 100);

module.exports = { TICKET_TYPES, ticketName, ticketCents };
