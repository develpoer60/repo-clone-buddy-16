import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { PUBLIC_PLANS } from '../_shared/public-payment-plans.ts';
import { paymentDb, botCall, oxaCall, verifyAndFulfill } from '../_shared/public-payments.ts';
import { sendPurchasedApk } from '../_shared/public-apk-delivery.ts';

function secureEqual(a: string | null, b: string) {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('POST required', { status: 405, headers: corsHeaders });
  const expected = Deno.env.get('PUBLIC_TELEGRAM_WEBHOOK_SECRET');
  if (!expected || !secureEqual(req.headers.get('X-Telegram-Bot-Api-Secret-Token'), expected)) return new Response('Unauthorized', { status: 401, headers: corsHeaders });
  try {
    const update = await req.json();
    const message = update.message ?? update.callback_query?.message;
    const sender = update.message?.from ?? update.callback_query?.from;
    if (!Number.isSafeInteger(update.update_id) || !message || message.chat?.type !== 'private' || sender?.id !== message.chat.id) return new Response('ok', { headers: corsHeaders });
    const chat = String(message.chat.id);
    const db = paymentDb();
    const callback = update.callback_query;
    if (callback) {
      await botCall('answerCallbackQuery', { callback_query_id: callback.id });
      const action = String(callback.data ?? '');
      if (action.startsWith('check:')) {
        const id = action.slice(6);
        if (!/^[a-f0-9-]{36}$/.test(id)) return new Response('ok', { headers: corsHeaders });
        const { data: order } = await db.from('oxapay_orders').select('id').eq('id', id).eq('telegram_chat_id', chat).maybeSingle();
        if (order) {
          const paid = await verifyAndFulfill(id);
          if (!paid) await botCall('sendMessage', { chat_id: chat, text: 'Payment is not confirmed yet. Please check again after confirmation.' });
        }
      } else if (action.startsWith('buy:')) {
        const planId = action.slice(4);
        if (!(planId in PUBLIC_PLANS)) return new Response('ok', { headers: corsHeaders });
        const plan = PUBLIC_PLANS[planId as keyof typeof PUBLIC_PLANS];
        const { data: order, error } = await db.from('oxapay_orders').upsert({ telegram_chat_id: chat, telegram_update_id: update.update_id, plan_id: planId, amount: plan.amount, currency: 'USD', duration_days: plan.days }, { onConflict: 'telegram_update_id', ignoreDuplicates: true }).select('*').maybeSingle();
        if (error) throw new Error('Order creation failed');
        // On Telegram redelivery use the original order and existing invoice.
        const existing = order ?? (await db.from('oxapay_orders').select('*').eq('telegram_update_id', update.update_id).single()).data;
        if (!existing) throw new Error('Order missing');
        if (!existing.track_id) {
          const invoice = await oxaCall('/invoice', { amount: plan.amount, currency: 'USD', lifetime: 60, under_paid_coverage: 0, fee_paid_by_payer: 0, mixed_payment: false, order_id: existing.id, callback_url: 'https://seondprojet.vercel.app/payments/oxapay/callback', return_url: 'https://t.me/Insightseditorall_bot', description: `Insight Editor · ${plan.title}`, sandbox: false });
          if (!invoice.track_id || typeof invoice.payment_url !== 'string' || !/^https:\/\/(pay\.)?oxapay\.com\//.test(invoice.payment_url)) throw new Error('Invalid invoice response');
          const { error: saved } = await db.from('oxapay_orders').update({ track_id: String(invoice.track_id), payment_url: invoice.payment_url }).eq('id', existing.id);
          if (saved) throw new Error('Invoice save failed');
          existing.payment_url = invoice.payment_url;
        }
        await botCall('sendMessage', { chat_id: chat, text: `${plan.title} — $${plan.amount}\n\nPay with crypto. Your key arrives after confirmed payment.`, reply_markup: { inline_keyboard: [[{ text: 'Pay securely', url: existing.payment_url }], [{ text: 'Check payment', callback_data: `check:${existing.id}` }]] } });
      }
    } else if (typeof message.text === 'string') {
      const command = message.text.trim().split(/\s/)[0].split('@')[0];
      if (command === '/mykey' || command === '/key') {
        const { data: orders, error } = await db.from('oxapay_orders').select('id').eq('telegram_chat_id', chat).eq('status', 'paid').order('created_at', { ascending: false }).limit(10);
        if (error) throw new Error('Keys unavailable');
        for (const order of orders ?? []) {
          // Explicit recovery command resends the same key, never generates another.
          const { data: row } = await db.from('oxapay_orders').select('access_key_id').eq('id', order.id).single();
          const { data: key } = await db.from('access_keys').select('key,active,expires_at').eq('id', row?.access_key_id).single();
          if (key?.active) await sendPurchasedApk(botCall, chat, key);
          else if (key) await botCall('sendMessage', { chat_id: chat, text: `${key.key}\nRevoked`, protect_content: true });
        }
        if (!orders?.length) await botCall('sendMessage', { chat_id: chat, text: 'No paid keys yet. Send /buy to choose a plan.' });
      } else {
        await botCall('sendMessage', { chat_id: chat, text: 'Insight Editor\n\nChoose your access plan:', reply_markup: { inline_keyboard: Object.entries(PUBLIC_PLANS).map(([id, plan]) => [{ text: `${plan.title} — $${plan.amount}`, callback_data: `buy:${id}` }]) } });
      }
    }
    return new Response('ok', { headers: corsHeaders });
  } catch {
    // No tokens, keys, payment bodies or Telegram user content in logs.
    return new Response('Unable to process update; please retry', { status: 503, headers: corsHeaders });
  }
});