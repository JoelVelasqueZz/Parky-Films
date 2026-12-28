const { quote } = require('./quote.service');
const payments = require('./payments.service');
const paypal = require('./paypal.client');
const testCards = require('./test-cards');
const mailer = require('../../shared/email/mailer');
const { readPurchase, readPayment } = require('./checkout.validation');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { ApiError } = require('../../shared/errors');

const getOptions = (req, res) => {
  res.json({
    data: {
      modoDemo: true,
      tarjetas: testCards.list(),
      paypal: { clientId: paypal.isConfigured() ? paypal.clientId() : null },
      comprobantePorCorreo: mailer.isConfigured()
    }
  });
};

const getQuote = asyncHandler(async (req, res) => {
  res.json({ data: await quote(req.user.id, readPurchase(req.body)) });
});

// Un pago que no se completó responde como fallo, también al repetir su clave
const FAILURES = {
  rechazado: [402, 'PAYMENT_REJECTED'],
  sin_respuesta: [504, 'PAYMENT_NO_RESPONSE'],
  cancelado: [409, 'PAYMENT_CANCELLED']
};

const respond = (res, payment, created = false) => {
  const failure = FAILURES[payment.estado];
  if (failure) throw new ApiError(...failure, payment.motivo);
  // 202: el cobro sigue en proceso y hay que consultar su clave
  const status = payment.estado === 'en_proceso' ? 202 : created ? 201 : 200;
  res.status(status).json({ data: payment });
};

const pay = asyncHandler(async (req, res) => {
  const { payment, created } = await payments.pay(
    req.user.id,
    req.body.clave.toLowerCase(),
    readPayment(req.body),
    req.body.totalEsperado == null ? undefined : Number(req.body.totalEsperado)
  );
  respond(res, payment, created);
});

const getPayment = asyncHandler(async (req, res) => {
  res.json({ data: await payments.status(req.user.id, req.params.clave) });
});

const capturePayment = asyncHandler(async (req, res) => {
  respond(res, await payments.capture(req.user.id, req.params.clave));
});

const cancelPayment = asyncHandler(async (req, res) => {
  res.json({ data: await payments.cancel(req.user.id, req.params.clave) });
});

module.exports = { getOptions, getQuote, pay, getPayment, capturePayment, cancelPayment };
