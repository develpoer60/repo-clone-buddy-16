import { describe, expect, it } from 'vitest';
import { parseRupees, DEFAULT_USDT_RATE, BINANCE_PAY_ID, eligibleTransaction, paymentIsBound, binanceSignature } from '../../supabase/functions/_shared/binance-wallet-policy';
const created = '2026-11-11T02:31:00Z';
const tx = { orderId: 'order1', transactionId: 'tx1', currency: 'USDT', amount: '1', transactionTime: Date.parse(created)+1000, orderType: 'C2C', receiverInfo: { binanceId: '1183631033' }, payerInfo: { } };
describe('Binance wallet rules', () => {
  it('requires at least ₹10', () => { expect(parseRupees('9.99')).toBeNull(); expect(parseRupees('10')).toBe(1000); });
  it('defaults to ₹90 per USDT', () => { expect(DEFAULT_USDT_RATE).toBe(90); expect(9000/100/DEFAULT_USDT_RATE).toBe(1); });
  it('uses the specified Pay ID', () => { expect(BINANCE_PAY_ID).toBe('1183631033'); expect(eligibleTransaction({...tx,receiverInfo:{binanceId:'wrong'}},'tx1',1,created)).toBe(false); });
  it('matches either provider ID', () => { expect(eligibleTransaction(tx,'order1',1,created)).toBe(true); expect(eligibleTransaction(tx,'tx1',1,created)).toBe(true); expect(eligibleTransaction(tx,'other',1,created)).toBe(false); });
  it('accepts numeric Binance recipient IDs and a different identified payer', () => { expect(eligibleTransaction({...tx,receiverInfo:{binanceId:1183631033},payerInfo:{binanceId:1234567890}},'order1',1,created)).toBe(true); expect(eligibleTransaction({...tx,receiverInfo:{binanceId:1183631033},payerInfo:{binanceId:1183631033}},'order1',1,created)).toBe(false); });
  it('requires positive USDT and 99% coverage', () => { expect(eligibleTransaction({...tx,amount:'.99'},'tx1',1,created)).toBe(true); for(const amount of ['.989','0','-1']) expect(eligibleTransaction({...tx,amount},'tx1',1,created)).toBe(false); expect(eligibleTransaction({...tx,currency:'BTC'},'tx1',1,created)).toBe(false); });
  it('rejects outgoing and older receipts', () => { expect(eligibleTransaction({...tx,payerInfo:{binanceId:BINANCE_PAY_ID}},'tx1',1,created)).toBe(false); expect(eligibleTransaction({...tx,transactionTime:Date.parse(created)-1},'tx1',1,created)).toBe(false); });
  it('requires exact reserved amount to auto-bind receipt ownership', () => { expect(paymentIsBound({...tx,amount:'1.00001234'},1.00001234)).toBe(true); expect(paymentIsBound(tx,1.00001234)).toBe(false); });
  it('signs using HMAC SHA256 hex with a public test vector', async () => { expect(await binanceSignature('The quick brown fox jumps over the lazy dog','key')).toBe('f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8'); });
});