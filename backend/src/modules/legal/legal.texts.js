/**
 * Términos de compra y política de privacidad. Se escriben una sola vez: la web y la app los leen de aquí.
 * Al cambiar el texto hay que cambiar VERSION: cada cuenta vuelve a aceptarlos antes de su próxima compra.
 */
const VERSION = '2026-12-31';
const EDAD = 'Tengo 15 años o más';

const TERMINOS = {
  titulo: 'Términos de compra',
  secciones: [
    {
      titulo: 'Qué es este sitio',
      parrafos: [
        'Parky Films es un proyecto académico de demostración. No es un cine real: las películas, funciones, pagos y entradas son simulados y no dan derecho a ningún servicio fuera de la aplicación.',
        'El comprobante de compra es simulado. No es una factura del SRI ni tiene valor tributario.'
      ]
    },
    {
      titulo: 'Cuentas',
      parrafos: [
        'Para tener una cuenta necesitas declarar que tienes 15 años o más. Es una declaración: no verificamos la edad en línea. En la sala se puede pedir la cédula o el carné.',
        'Cuida tu contraseña. Lo que se compra desde tu cuenta queda a tu nombre.'
      ]
    },
    {
      titulo: 'Entradas',
      parrafos: [
        'Cada compra tiene un código con QR que vale para todo el grupo y se usa una sola vez. Se puede validar desde 60 minutos antes de la función hasta que termina. El mismo QR sirve para retirar en el bar lo que compraste con las entradas.',
        'La clasificación por edades es la de cada película. No se venden entradas de niño para películas 15+ ni 18+.',
        'Las tarifas reducidas exigen mostrar un documento en la entrada.'
      ]
    },
    {
      titulo: 'Promociones',
      parrafos: [
        'Se aplican solas al calcular la compra y se ven antes de pagar. Cada entrada y cada producto lleva un solo descuento, el que más te conviene: no se suman.',
        'Las tarifas de niño, tercera edad y discapacidad nunca se pierden por una promoción. Si la promoción sale más barata, pagas la promoción; si no, tu tarifa.',
        'Las de entradas dependen del día y la hora de la función; las del bar, del día en que retiras. El cine puede encender o apagar una promoción, pero no cambia lo que ya compraste.'
      ]
    },
    {
      titulo: 'Cancelaciones y cambios',
      parrafos: [
        'Puedes cancelar desde «Mis compras» hasta los minutos que indique cada compra antes de la función, salvo que la entrada ya se haya usado o el bar haya empezado a preparar tu pedido. El reembolso vuelve al mismo medio de pago. Si ya gastaste puntos que ganaste con esa compra, su valor se descuenta del reembolso.',
        'Si el cine cancela una función, se devuelve todo lo pagado y los puntos usados, excepto los productos del bar que ya se entregaron. No se entregan vales.',
        'Si el cine cambia la fecha u hora de una función, tu entrada sigue valiendo para el nuevo horario. Puedes aceptarlo o pedir el reembolso total hasta que empiece.'
      ]
    },
    {
      titulo: 'Bar',
      parrafos: [
        'Un pedido del bar se retira el día de la función o, si compras solo productos, el día que elijas entre hoy y los 7 siguientes.',
        'Para retirarlo muestra en el bar el QR de tu compra. También puedes pedir que lo preparen escaneando el código de la pantalla del bar. Un pedido solo de bar se puede cancelar mientras esté en «pagado».',
        'Si no retiras tu pedido ese día (o antes de que termine tu función) pasa a «no retirado» y no se devuelve el dinero.'
      ]
    },
    {
      titulo: 'Reseñas',
      parrafos: [
        'Tus reseñas y respuestas se publican con tu nombre. El cine puede ocultar una reseña ofensiva, falsa o con datos personales, y volver a mostrarla. Mientras está oculta tampoco se ven sus respuestas.'
      ]
    },
    {
      titulo: 'Puntos y niveles',
      parrafos: [
        '100 puntos equivalen a 1 USD de descuento. Los puntos no se cambian por dinero.',
        'Los niveles cuentan los días en que fuiste al cine durante los últimos 12 meses. El regalo de cumpleaños se entrega una vez al año, si la fecha de nacimiento lleva guardada al menos 30 días.'
      ]
    }
  ]
};

const PRIVACIDAD = {
  titulo: 'Política de privacidad',
  secciones: [
    {
      id: 'responsable',
      titulo: 'Quién responde por tus datos',
      parrafos: [
        'Parky Films, proyecto académico. Machala, El Oro, Ecuador (dirección de demostración). Escríbenos desde la página de Soporte. El teléfono y el WhatsApp que ves en el sitio son ficticios.'
      ]
    },
    {
      id: 'datos',
      titulo: 'Qué datos guardamos y para qué',
      parrafos: [
        'Cuenta: nombre, correo y contraseña cifrada (o tu identificador de Google), para que puedas entrar y recibir tus comprobantes.',
        'Perfil, solo si tú lo completas: apellido, teléfono, documento y fecha de nacimiento. La fecha de nacimiento sirve para el regalo de cumpleaños.',
        'Preferencias, solo si las eliges: géneros y formato de sala favoritos. Sirven para ordenar la cartelera a tu gusto.',
        'Actividad: películas favoritas, historial, reseñas, respuestas, sugerencias y mensajes a Soporte.',
        'Compras: funciones, asientos, productos, puntos, importes y datos de facturación, para entregarte lo comprado y atender cancelaciones.',
        'Tarjetas de prueba: solo marca, 4 últimos dígitos y vencimiento. Nunca el número completo ni el código de seguridad.',
        'Seguridad: si pides cambiar la contraseña, guardamos la dirección IP y el navegador desde los que se pidió.',
        'La base legal es la ejecución de la compra que pides y, para promociones y recomendaciones, tu permiso.'
      ]
    },
    {
      id: 'permisos',
      titulo: 'Permisos opcionales',
      parrafos: [
        'Promociones: avisos comerciales. Recomendaciones: usar tus compras para sugerirte películas. Los dos empiezan apagados, se cambian en tu perfil y puedes retirarlos cuando quieras.'
      ]
    },
    {
      id: 'conservacion',
      titulo: 'Cuánto tiempo y qué pasa al eliminar tu cuenta',
      parrafos: [
        'Guardamos tus datos mientras tengas la cuenta. Al eliminarla borramos o hacemos anónimos tus datos personales. Las compras se conservan sin saber de quién son, porque cuentan en las ventas del cine. Tus reseñas quedan como «Cuenta eliminada».',
        'Las copias de seguridad hechas antes de eliminar la cuenta todavía pueden contener tus datos.'
      ]
    },
    {
      id: 'derechos',
      titulo: 'Tus derechos',
      parrafos: [
        'La Ley Orgánica de Protección de Datos Personales te permite pedir acceso, rectificación, eliminación y oponerte a un tratamiento. Puedes corregir tus datos en tu perfil, eliminar la cuenta desde allí o escribirnos desde Soporte. Respondemos en un máximo de 15 días.',
        'No compartimos tus datos con terceros para publicidad.'
      ]
    },
    {
      id: 'terceros',
      titulo: 'Servicios de otras empresas',
      parrafos: [
        'Solo intervienen cuando tú los usas, y cada uno trata tus datos según su propia política.',
        'Google: si entras con tu cuenta de Google, recibimos tu nombre, correo, identificador y foto. La foto se carga desde sus servidores.',
        'YouTube: el tráiler se carga cuando pulsas «Ver el tráiler», no antes.',
        'PayPal: solo si eliges su entorno oficial de pruebas. El «PayPal simulado» ocurre dentro de Parky Films y no envía nada a PayPal.',
        'Los comprobantes y los enlaces para cambiar la contraseña se envían por un servicio de correo.'
      ]
    },
    {
      id: 'cookies',
      titulo: 'Cookies y lo que se guarda en tu navegador o teléfono',
      parrafos: [
        'En el navegador guardamos tu sesión, tu carrito y, mientras pagas, la referencia de ese pago. Si no hay conexión con el servidor, también tus favoritas y tu historial recientes. Hay una cookie temporal solo al entrar con Google. No usamos cookies de publicidad ni de seguimiento.',
        'En la app guardamos tu sesión cifrada, tu carrito, la cartelera y tus próximas entradas con su QR, para que puedas mostrarlas sin conexión. No entran en las copias de seguridad del teléfono. Al cerrar la sesión se borran la sesión, el carrito y las entradas.',
        'Los avisos de tus funciones se programan en el propio teléfono, solo si los permites.'
      ]
    }
  ]
};

module.exports = { VERSION, EDAD, TERMINOS, PRIVACIDAD };
