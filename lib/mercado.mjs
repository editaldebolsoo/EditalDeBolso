import {createHmac, timingSafeEqual} from 'node:crypto';

export class HttpError extends Error {
 constructor(status, message) {
  super(message);
  this.status = status;
 }
}

export const isUUID = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function mercadoOrderId(value) {
 return typeof value === 'string' && /^ORD(?:TST)?01[A-Z0-9]{24}$/i.test(value) ? value.toUpperCase() : null;
}

export function signatureValid({id, requestId, signature, secret, now = Date.now()}) {
 if (!mercadoOrderId(id) || !secret || !requestId || typeof signature !== 'string') return false;
 const parts = Object.fromEntries(signature.split(',').map(part => part.trim().split('=')));
 if (!/^(?:\d{10}|\d{13})$/.test(parts.ts || '') || !/^[0-9a-f]{64}$/i.test(parts.v1 || '')) return false;
 // Delayed deliveries still reconcile against the current state retrieved from Mercado Pago.
 const timestamp = Number(parts.ts) * (parts.ts.length === 10 ? 1000 : 1);
 if (timestamp > now + 15 * 60 * 1000) return false;
 const manifest = `id:${id.toLowerCase()};request-id:${requestId};ts:${parts.ts};`;
 const expected = createHmac('sha256', secret).update(manifest).digest();
 return timingSafeEqual(expected, Buffer.from(parts.v1, 'hex'));
}

function cents(value) {
 if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) return NaN;
 const [whole, fraction = ''] = value.split('.');
 const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
 return Number.isSafeInteger(amount) ? amount : NaN;
}

export function validateMercadoOrder(remote, order, env) {
 const id = mercadoOrderId(remote?.id);
 if (!id || remote.type !== 'online' || remote.processing_mode !== 'manual') {
  throw new HttpError(422, 'Pedido inválido no Mercado Pago.');
 }
 if (!isUUID(order.id) || remote.external_reference !== order.id) {
  throw new HttpError(422, 'Referência do pedido não confere.');
 }
 if (!env.MP_COLLECTOR_ID || String(remote.user_id) !== String(env.MP_COLLECTOR_ID)) {
  throw new HttpError(422, 'Recebedor não confere.');
 }
 const mode = id.startsWith('ORDTST') ? 'test' : 'live';
 if (mode !== order.payment_mode || mode !== env.MP_MODE) {
  throw new HttpError(422, 'Ambiente do pedido não confere.');
 }
 if (remote.currency !== 'BRL' || order.total_cents <= 0 || cents(remote.total_amount) !== order.total_cents) {
  throw new HttpError(422, 'Valor ou moeda do pedido não confere.');
 }
 return id;
}

export function normalizeMercadoOrder(remote, order, env) {
 const id = validateMercadoOrder(remote, order, env);
 // The existing column stores the checkout identifier returned by the provider.
 if (id !== mercadoOrderId(order.preference_id)) throw new HttpError(422, 'ID do pedido não confere.');
 const updated = Date.parse(remote.last_updated_date);
 if (!Number.isFinite(updated)) throw new HttpError(422, 'Data de atualização do pedido inválida.');

 const statuses = {
  created: 'pending',
  processing: 'pending',
  action_required: 'pending',
  failed: 'rejected',
  canceled: 'cancelled',
  expired: 'cancelled',
  refunded: 'refunded',
  charged_back: 'charged_back'
 };
 let status = Object.hasOwn(statuses, remote.status) ? statuses[remote.status] : null;
 if (remote.status === 'processed' && remote.status_detail === 'partially_refunded') status = 'refunded';
 if (remote.status === 'processed' && remote.status_detail === 'accredited') {
  if (cents(remote.total_paid_amount) !== order.total_cents) {
   throw new HttpError(422, 'Valor pago não confere.');
  }
  status = 'approved';
 }
 if (!status) throw new HttpError(422, 'Status de pedido desconhecido.');
 return {p_order: order.id, p_payment: id, p_status: status, p_amount: order.total_cents, p_updated: new Date(updated).toISOString()};
}

export function checkoutOrder(order, items, user, env) {
 const base = new URL(env.APP_URL);
 if (base.protocol !== 'https:') throw new HttpError(503, 'Configure uma URL HTTPS antes de testar o gateway.');
 const formatAmount = value => (value / 100).toFixed(2);
 const guest = order.guest_email ? '&guest=1&order='+encodeURIComponent(order.id) : '';
 return {
  type: 'online',
  processing_mode: 'manual',
  total_amount: formatAmount(order.total_cents),
  external_reference: order.id,
  payer: {email: user.email},
  items: items.map(item => ({title: item.title, quantity: 1, unit_price: formatAmount(item.price_cents)})),
  config: {
   online: {
    success_url: base.origin + '/?return=success' + guest,
    pending_url: base.origin + '/?return=pending' + guest,
    failure_url: base.origin + '/?return=failure' + guest,
    auto_return: 'approved'
   }
  }
 };
}

export function checkoutUrl(raw) {
 if (!raw) throw new HttpError(502, 'Gateway não retornou URL de checkout.');
 let url;
 try { url = new URL(raw); } catch { throw new HttpError(502, 'URL de checkout inválida.'); }
 const officialHost = ['mercadopago.com.br', 'mercadopago.com'].some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain));
 if (url.protocol !== 'https:' || url.username || url.password || url.port || !officialHost) {
  throw new HttpError(502, 'URL do pagamento inválida.');
 }
 return url.href;
}
