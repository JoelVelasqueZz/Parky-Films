/**
 * PayPal Orders v2, siempre contra sandbox: aquí no existe la dirección de cobros reales.
 * https://developer.paypal.com/docs/api/orders/v2/
 */
const BASE_URL = 'https://api-m.sandbox.paypal.com';
const TIMEOUT_MS = 15000;

/** `unknown`: no se sabe si PayPal hizo lo que se pidió (no contestó o falló por dentro) */
class PayPalError extends Error {
  constructor(message, { issue = null, unknown = false } = {}) {
    super(message);
    this.issue = issue;
    this.unknown = unknown;
  }
}

const clientId = () => process.env.PAYPAL_CLIENT_ID || null;
/** El oficial se activa a propósito: quien paga necesita una cuenta de pruebas. Sin él queda el PayPal simulado */
const isEnabled = () => process.env.PAYPAL_OFICIAL === 'true' && Boolean(clientId() && process.env.PAYPAL_CLIENT_SECRET);

const send = async (path, options) => {
  let response;
  let body;
  try {
    response = await fetch(BASE_URL + path, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = await response.text();
    body = text ? JSON.parse(text) : {};
  } catch (error) {
    throw new PayPalError(`PayPal no respondió (${error.name})`, { unknown: true });
  }
  if (response.ok) return body;
  const issue = body.details?.[0]?.issue ?? body.name ?? body.error ?? null;
  throw new PayPalError(`PayPal respondió ${response.status} ${issue ?? ''}`.trim(), { issue, unknown: response.status >= 500 });
};

let token = null;
let tokenUntil = 0;

const getToken = async () => {
  if (token && Date.now() < tokenUntil) return token;
  const credentials = Buffer.from(`${clientId()}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const body = await send('/v1/oauth2/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials'
  }).catch((error) => {
    // Sin permiso no se llegó a pedir nada: se sabe que no hubo cobro
    throw new PayPalError(error.message, { issue: error.issue });
  });
  token = body.access_token;
  tokenUntil = Date.now() + (body.expires_in - 60) * 1000;
  return token;
};

/** `requestId`: PayPal responde lo mismo si se repite la petición, sin cobrar ni devolver otra vez */
const call = async (method, path, { body, requestId } = {}) =>
  send(path, {
    method,
    headers: {
      Authorization: `Bearer ${await getToken()}`,
      'Content-Type': 'application/json',
      ...(requestId && { 'PayPal-Request-Id': requestId, Prefer: 'return=representation' })
    },
    ...(body && { body: JSON.stringify(body) })
  });

const amountOf = (total) => ({ currency_code: 'USD', value: total.toFixed(2) });

/** El cobro de una orden, si ya se hizo */
const readCapture = (order) => {
  const capture = order.purchase_units?.[0]?.payments?.captures?.[0];
  return {
    orderStatus: order.status,
    refunded: (order.purchase_units?.[0]?.payments?.refunds ?? []).some((item) => ['COMPLETED', 'PENDING'].includes(item.status)),
    capture: capture
      ? {
          id: capture.id,
          status: capture.status,
          amount: Number(capture.amount?.value),
          currency: capture.amount?.currency_code,
          payerId: order.payer?.payer_id ?? null
        }
      : null
  };
};

const createOrder = async ({ paymentId, total, description }) =>
  (
    await call('POST', '/v2/checkout/orders', {
      requestId: paymentId,
      body: {
        intent: 'CAPTURE',
        purchase_units: [{ custom_id: paymentId, invoice_id: paymentId, description, amount: amountOf(total) }],
        application_context: { brand_name: 'Parky Films', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW' }
      }
    })
  ).id;

const captureOrder = async (orderId, paymentId) =>
  readCapture(await call('POST', `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, { requestId: `c${paymentId}`, body: {} }));

const getOrder = async (orderId) => readCapture(await call('GET', `/v2/checkout/orders/${encodeURIComponent(orderId)}`));

/** Devuelve todo o una parte de un cobro. `requestId` distinto por devolución */
const refund = async (captureId, amount, requestId) =>
  (
    await call('POST', `/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
      requestId,
      body: { amount: amountOf(amount) }
    })
  ).status;

module.exports = { PayPalError, isEnabled, clientId, createOrder, captureOrder, getOrder, refund };
