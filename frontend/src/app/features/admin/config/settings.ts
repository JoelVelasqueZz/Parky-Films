/** Un ajuste tal como lo guarda el sistema */
export interface SystemSetting {
  id?: number;
  clave: string;
  valor: string;
  descripcion: string;
  tipo: 'string' | 'number' | 'boolean' | 'json';
  fechaActualizacion?: string;
}

export interface SettingGroup {
  id: 'precios' | 'compra' | 'puntos' | 'alertas';
  title: string;
  text: string;
  icon: string;
}

/** Cómo se presenta cada ajuste en el panel */
export interface SettingMeta {
  group: SettingGroup['id'];
  label: string;
  help: string;
  unit: string;
  min?: number;
  max?: number;
  step?: number;
  /** Valor de fábrica */
  fallback?: string;
  /** Cambiarlo afecta lo que se cobra */
  critical?: boolean;
}

export const SETTING_GROUPS: SettingGroup[] = [
  {
    id: 'precios',
    title: 'Precios e impuestos',
    text: 'Se aplican a todo lo que se cobra: carrito, pago, asientos y funciones nuevas.',
    icon: 'fa-ticket'
  },
  {
    id: 'compra',
    title: 'Entradas y reservas',
    text: 'Quién paga menos, cuánto se guardan los asientos y hasta cuándo se puede cancelar.',
    icon: 'fa-clock'
  },
  {
    id: 'puntos',
    title: 'Puntos y recompensas',
    text: 'Cuánto ganan los clientes y cuándo se les otorga.',
    icon: 'fa-star'
  },
  {
    id: 'alertas',
    title: 'Alertas del Resumen',
    text: 'Desde qué montos el sistema te avisa en el Resumen del panel.',
    icon: 'fa-bell'
  }
];

export const SETTING_META: Record<string, SettingMeta> = {
  precio_entrada_base: {
    group: 'precios',
    label: 'Precio base de una entrada',
    unit: 'US$',
    min: 0,
    step: 0.5,
    fallback: '8.50',
    critical: true,
    help: 'Precio que aparece sugerido al crear una función nueva. Cada función guarda su propio precio y puedes cambiarlo.'
  },
  precio_vip_multiplicador: {
    group: 'precios',
    label: 'Recargo de asientos VIP',
    unit: '× precio',
    min: 1,
    max: 5,
    step: 0.1,
    fallback: '1.5',
    critical: true,
    help: 'Un asiento VIP cuesta el precio de la función por este número. Al guardar se actualizan los VIP libres de funciones futuras; los ya vendidos no cambian.'
  },
  cargo_servicio_porcentaje: {
    group: 'precios',
    label: 'Cargo por servicio',
    unit: '%',
    min: 0,
    max: 50,
    step: 0.5,
    fallback: '5',
    critical: true,
    help: 'Se suma al subtotal de cada compra. Lo ve el cliente en el carrito y en el pago.'
  },
  impuesto_porcentaje: {
    group: 'precios',
    label: 'Impuestos',
    unit: '%',
    min: 0,
    max: 50,
    step: 0.5,
    fallback: '8',
    critical: true,
    help: 'Se calcula sobre el subtotal más el cargo por servicio.'
  },
  entrada_nino_porcentaje: {
    group: 'compra',
    label: 'Entrada de niño (hasta 12 años)',
    unit: '% del precio',
    min: 0,
    max: 100,
    step: 5,
    fallback: '75',
    critical: true,
    help: 'Parte del precio del asiento que paga un niño, también en VIP.'
  },
  entrada_tercera_edad_porcentaje: {
    group: 'compra',
    label: 'Entrada de tercera edad (desde 65 años)',
    unit: '% del precio',
    min: 0,
    max: 100,
    step: 5,
    fallback: '50',
    critical: true,
    help: 'Parte del precio del asiento que paga la tercera edad, también en VIP.'
  },
  entrada_discapacidad_porcentaje: {
    group: 'compra',
    label: 'Entrada de persona con discapacidad',
    unit: '% del precio',
    min: 0,
    max: 100,
    step: 5,
    fallback: '50',
    critical: true,
    help: 'Parte del precio del asiento que paga una persona con discapacidad, también en VIP.'
  },
  reserva_minutos: {
    group: 'compra',
    label: 'Tiempo para pagar',
    unit: 'min',
    min: 1,
    max: 60,
    step: 1,
    fallback: '10',
    help: 'Cuánto se guardan los asientos elegidos. Vale para las reservas nuevas.'
  },
  compra_max_entradas: {
    group: 'compra',
    label: 'Entradas por compra',
    unit: 'entradas',
    min: 1,
    max: 20,
    step: 1,
    fallback: '10',
    help: 'Cuántos asientos puede elegir un cliente a la vez.'
  },
  cancelacion_minutos: {
    group: 'compra',
    label: 'Límite para cancelar',
    unit: 'min antes',
    min: 0,
    max: 10080,
    step: 5,
    fallback: '60',
    help: 'Hasta cuántos minutos antes de la función se puede cancelar una compra.'
  },
  puntos_por_dolar: {
    group: 'puntos',
    label: 'Puntos por cada dólar gastado',
    unit: 'pts',
    min: 0,
    max: 1000,
    step: 1,
    fallback: '1',
    help: 'Se otorgan al completar una compra. Para canjear, 100 puntos equivalen a US$1.'
  },
  puntos_bienvenida: {
    group: 'puntos',
    label: 'Puntos al crear la cuenta',
    unit: 'pts',
    min: 0,
    max: 100000,
    step: 1,
    fallback: '50',
    help: 'Se dan una sola vez, cuando el cliente se registra.'
  },
  alerta_orden_monto: {
    group: 'alertas',
    label: 'Orden de alto valor',
    unit: 'US$',
    min: 1,
    step: 5,
    fallback: '100',
    help: 'Una sola orden igual o mayor a este monto crea una alerta.'
  },
  alerta_cliente_monto: {
    group: 'alertas',
    label: 'Compras acumuladas de un cliente',
    unit: 'US$',
    min: 1,
    step: 5,
    fallback: '100',
    help: 'Cuando un cliente suma este monto en compras completadas, aparece una alerta (una sola vez al cruzarlo).'
  },
  alerta_cliente_dias: {
    group: 'alertas',
    label: 'Periodo para sumar sus compras',
    unit: 'días',
    min: 1,
    max: 365,
    step: 1,
    fallback: '30',
    help: 'Cuántos días hacia atrás se suman las compras de cada cliente.'
  }
};
