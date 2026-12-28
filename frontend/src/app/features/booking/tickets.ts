import { Rates } from './pricing';

export type TicketType = 'adulto' | 'nino' | 'tercera_edad' | 'discapacidad';

export const TICKET_TYPES: { id: TicketType; label: string }[] = [
  { id: 'adulto', label: 'Adulto' },
  { id: 'nino', label: 'Niño (hasta 12 años)' },
  { id: 'tercera_edad', label: 'Tercera edad (desde 65)' },
  { id: 'discapacidad', label: 'Persona con discapacidad' }
];

export const SHOW_ID_NOTICE = 'La identificación de las tarifas reducidas se muestra en la entrada del cine.';

export const ticketLabel = (type: TicketType): string =>
  TICKET_TYPES.find(({ id }) => id === type)?.label.replace(/ \(.*/, '') ?? 'Adulto';

/** Solo para mostrar mientras se elige: lo que se cobra lo calcula el servidor al reservar */
export function ticketPrice(seatPrice: number, type: TicketType, rates: Rates): number {
  const percent = {
    adulto: 100,
    nino: rates.entradaNinoPorcentaje,
    tercera_edad: rates.entradaTerceraEdadPorcentaje,
    discapacidad: rates.entradaDiscapacidadPorcentaje
  }[type];
  return Math.round((Math.round(seatPrice * 100) * Math.min(100, percent)) / 100) / 100;
}
