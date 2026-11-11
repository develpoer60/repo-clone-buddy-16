export const BINANCE_PAY_ID = '1183631033';
export const DEFAULT_USDT_RATE = 90;
export function parseRupees(text: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) return null;
  const paise = Math.round(Number(text) * 100);
  return Number.isSafeInteger(paise) && paise >= 1000 && paise <= 100000000 ? paise : null;
}
export function parseTransactionId(text: string) {
  const value = text.trim();
  return /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : null;
}
export type PayTransaction = { orderId?: string; transactionId?: string; currency?: string; amount?: string; transactionTime?: number; orderType?: string; payerInfo?: { binanceId?: string | number }; receiverInfo?: { binanceId?: string | number } };
export function eligibleTransaction(tx: PayTransaction, id: string, expected: number, createdAt: string) {
  const amount = Number(tx.amount);
  return (tx.orderId === id || tx.transactionId === id) && tx.currency === 'USDT' &&
    Number.isFinite(amount) && amount > 0 && amount >= expected * 0.99 &&
    String(tx.receiverInfo?.binanceId ?? '') === BINANCE_PAY_ID && String(tx.payerInfo?.binanceId ?? '') !== BINANCE_PAY_ID &&
    tx.orderType === 'C2C' && Number.isFinite(tx.transactionTime) &&
    Number(tx.transactionTime) >= Date.parse(createdAt);
}
// A user-supplied public receipt ID does not prove ownership. Each request receives
// a unique exact USDT amount; non-exact payments require human ownership review.
export function paymentIsBound(tx: PayTransaction, paymentUsdt: number) {
  return Math.round(Number(tx.amount) * 1e8) === Math.round(paymentUsdt * 1e8);
}
export async function binanceSignature(query: string, secret: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(query)))).map(b => b.toString(16).padStart(2, '0')).join('');
}