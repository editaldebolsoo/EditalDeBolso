import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {signatureValid, normalizeMercadoOrder, checkoutOrder, checkoutUrl} from '../lib/mercado.mjs';

const oid = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const mpId = 'ORDTST01KS5AJ6HTK2HRQ3XJ3C2JCKP9';
const liveId = 'ORD01KS5AJ6HTK2HRQ3XJ3C2JCKP9';
const env = {MP_COLLECTOR_ID: '123', MP_MODE: 'test', APP_URL: 'https://edital.example.com'};
const order = {id: oid, total_cents: 1990, payment_mode: 'test', preference_id: mpId};
const valid = {
 id: mpId, type: 'online', processing_mode: 'manual', external_reference: oid,
 user_id: '123', currency: 'BRL', total_amount: '19.90', total_paid_amount: '19.90',
 status: 'processed', status_detail: 'accredited', last_updated_date: '2026-12-23T10:00:00.045317772Z'
};
const ts = String(Math.floor(Date.now() / 1000));
const sign = (id = mpId.toLowerCase(), rid = 'r1', t = ts) =>
 `ts=${t},v1=${createHmac('sha256', 'secret').update(`id:${id};request-id:${rid};ts:${t};`).digest('hex')}`;

test('assinatura de Orders usa o ID em minúsculas e rejeita dados inconsistentes', () => {
 const request = {id: mpId, requestId: 'r1', signature: sign(), secret: 'secret'};
 assert.equal(signatureValid(request), true);
 assert.equal(signatureValid({...request, id: mpId.toLowerCase()}), true);
 for (const change of [{id: liveId}, {requestId: 'r2'}, {secret: 'bad'}, {signature: sign(mpId)}, {signature: sign().replace(/.$/, 'z')}, {signature: ''}]) {
  assert.equal(signatureValid({...request, ...change}), false);
 }
});
test('webhook atrasado é aceito e timestamp futuro é rejeitado', () => {
 const request = {id: mpId, requestId: 'r1', secret: 'secret'};
 assert.equal(signatureValid({...request, signature: sign(undefined, 'r1', '1600000000')}), true);
 assert.equal(signatureValid({...request, signature: sign(undefined, 'r1', String(Number(ts) + 3600))}), false);
});
test('order acreditada com valor integral é normalizada para centavos', () => {
 assert.deepEqual(normalizeMercadoOrder(valid, order, env), {
  p_order: oid, p_payment: mpId, p_status: 'approved', p_amount: 1990, p_updated: '2026-12-23T10:00:00.045Z'
 });
 assert.equal(normalizeMercadoOrder({...valid, id: liveId}, {...order, payment_mode: 'live', preference_id: liveId}, {...env, MP_MODE: 'live'}).p_status, 'approved');
});
for (const [name, change] of Object.entries({
 valor: {total_amount: '19.89'},
 arredondamento: {total_amount: '19.901'},
 'pagamento inferior': {total_paid_amount: '19.00'},
 'pagamento ausente': {total_paid_amount: undefined},
 moeda: {currency: 'USD'},
 recebedor: {user_id: '456'},
 referencia: {external_reference: other},
 ambiente: {id: liveId},
 tipo: {type: 'pos'},
 processamento: {processing_mode: 'automatic'},
 data: {last_updated_date: 'bad'},
 status: {status: 'fake'},
 'detalhe do status': {status_detail: 'unknown'},
 id: {id: 'x'},
 'duplicidade de ordem': {id: mpId.slice(0, -1) + '8'}
})) {
 test('rejeita divergência de ' + name, () => {
  assert.throws(() => normalizeMercadoOrder({...valid, ...change}, order, env), {status: 422});
 });
}
test('order de teste nunca reconcilia pedido de produção', () => {
 assert.throws(() => normalizeMercadoOrder(valid, {...order, payment_mode: 'live'}, {...env, MP_MODE: 'live'}), {status: 422});
});
test('reembolso, contestação, recusa e pendência não são aprovados', () => {
 for (const [change, expected] of [
  [{status: 'refunded'}, 'refunded'],
  [{status_detail: 'partially_refunded', total_paid_amount: '10.00'}, 'refunded'],
  [{status: 'charged_back'}, 'charged_back'],
  [{status: 'created'}, 'pending'],
  [{status: 'processing'}, 'pending'],
  [{status: 'action_required'}, 'pending'],
  [{status: 'failed'}, 'rejected'],
  [{status: 'canceled', status_detail: 'expired'}, 'cancelled']
 ]) {
  assert.equal(normalizeMercadoOrder({...valid, ...change}, order, env).p_status, expected);
 }
});
test('order usa preços do servidor e URLs HTTPS no objeto config.online', () => {
 const payload = checkoutOrder(order, [{title: 'Resumo', price_cents: 1990}], {email: 'cliente@example.com'}, env);
 assert.deepEqual(payload, {
  type: 'online',
  processing_mode: 'manual',
  total_amount: '19.90',
  external_reference: oid,
  payer: {email: 'cliente@example.com'},
  items: [{title: 'Resumo', quantity: 1, unit_price: '19.90'}],
  config: {online: {
   success_url: 'https://edital.example.com/?return=success',
   pending_url: 'https://edital.example.com/?return=pending',
   failure_url: 'https://edital.example.com/?return=failure',
   auto_return: 'approved'
  }}
 });
 assert.throws(() => checkoutOrder(order, [], {}, {...env, APP_URL: 'http://localhost:3000'}), {status: 503});
});
test('checkout redireciona somente a domínio HTTPS oficial do Mercado Pago', () => {
 const url = 'https://www.mercadopago.com.br/checkout/v1/redirect?order_id=' + mpId;
 assert.equal(checkoutUrl(url), url);
 for (const invalid of [undefined, 'http://mercadopago.com.br', 'https://mercadopago.com.br.evil.example', 'https://evil.example', 'https://user:pass@mercadopago.com.br/checkout', 'bad']) {
  assert.throws(() => checkoutUrl(invalid), {status: 502});
 }
});
