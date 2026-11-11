import { describe,it,expect } from 'vitest';
import { PUBLIC_PLANS } from '../../supabase/functions/_shared/public-payment-plans';
import { parsePurchase } from '../../supabase/functions/_shared/public-products';
import { eligibleTransaction,paymentIsBound } from '../../supabase/functions/_shared/binance-wallet-policy';
describe('Direct Binance subscriptions',()=>{
 it.each([['day',1,1],['week',5,7],['month',10,30],['lifetime',25,null]])('preserves %s terms',(id,price,days)=>{
  const plan=PUBLIC_PLANS[id as keyof typeof PUBLIC_PLANS];expect(plan.amount).toBe(price);expect(plan.days).toBe(days);
 });
 it.each(['instagram','tiktok'])('binds checkout to %s product',product=>{expect(parsePurchase(`buy:${product}:week`)).toEqual({product,plan:'week'});});
 it('rejects another buyers non-exact subscription receipt',()=>{
 const tx={orderId:'receipt',amount:'5.00000123',currency:'USDT',transactionTime:2000,orderType:'C2C',receiverInfo:{binanceId:'1183631033'}};
 expect(eligibleTransaction(tx,'receipt',5,new Date(1000).toISOString())).toBe(true);
 expect(paymentIsBound(tx,5.00000123)).toBe(true);expect(paymentIsBound(tx,5.00000456)).toBe(false);
 });
});
