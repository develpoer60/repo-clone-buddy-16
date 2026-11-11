import { paymentDb, botCall } from './public-payments.ts';
import { BINANCE_PAY_ID, DEFAULT_USDT_RATE, parseRupees, parseTransactionId, eligibleTransaction, paymentIsBound, binanceSignature, type PayTransaction } from './binance-wallet-policy.ts';

const adminChats = () => Array.from(new Set(['TELEGRAM_ADMIN_CHAT_ID_1','TELEGRAM_ADMIN_CHAT_ID_2','TELEGRAM_ADMIN_CHAT_ID_3'].map(name => Deno.env.get(name)).filter((value): value is string => Boolean(value))));
const say = (chat: string, text: string, reply_markup?: unknown) => botCall('sendMessage', { chat_id: chat, text, ...(reply_markup ? { reply_markup } : {}) });
const dbCheck = (error: unknown) => { if (error) throw new Error('Wallet storage unavailable'); };
async function transactions(): Promise<PayTransaction[]> {
  const key = Deno.env.get('BINANCE_API_KEY'), secret = Deno.env.get('BINANCE_API_SECRET');
  if (!key || !secret) throw new Error('Binance reading credentials missing');
  const query = new URLSearchParams({ limit: '100', timestamp: String(Date.now()), recvWindow: '10000' }).toString();
  const signature = await binanceSignature(query, secret);
  const response = await fetch(`https://api.binance.com/sapi/v1/pay/transactions?${query}&signature=${signature}`, { headers: { 'X-MBX-APIKEY': key }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Binance verification unavailable');
  const payload = await response.json();
  if (payload.code !== '000000' || !Array.isArray(payload.data)) throw new Error('Binance verification unavailable');
  return payload.data;
}
async function notify(id: string, kind: 'review'|'auto'|'manual'|'rejected') {
  const db = paymentDb();
  const { data: r, error } = await db.from('bot_wallet_topups').select('*').eq('id', id).single(); dbCheck(error);
  if (!r) return;
  const recipients = kind === 'review' ? adminChats() : [...adminChats(), r.telegram_chat_id];
  for (const recipient of Array.from(new Set(recipients))) {
    const { error: queued } = await db.from('bot_wallet_notifications').upsert({ topup_id: id, recipient, kind }, { onConflict: 'topup_id,recipient,kind', ignoreDuplicates: true }); dbCheck(queued);
    const { data: n, error: readError } = await db.from('bot_wallet_notifications').select('id,delivered_at').eq('topup_id', id).eq('recipient', recipient).eq('kind', kind).single(); dbCheck(readError);
    if (!n || n.delivered_at) continue;
    const label = kind === 'auto' ? 'Auto-approved' : kind === 'review' ? 'Manual review required — verify sender and receipt before approval' : kind === 'manual' ? 'Admin-approved' : 'Rejected';
    const text = `Binance Pay · ${label}\n₹${(r.amount_paise/100).toFixed(2)}\nUser: ${r.telegram_chat_id}\nTransaction: ${r.submitted_id}\nRequest: ${r.id}`;
    try {
      await say(recipient, text, kind === 'review' ? { inline_keyboard: [[{ text: 'Approve', callback_data: `wallet:approve:${id}` }, { text: 'Reject', callback_data: `wallet:reject:${id}` }]] } : undefined);
      const { error: saved } = await db.from('bot_wallet_notifications').update({ delivered_at: new Date().toISOString() }).eq('id', n.id); dbCheck(saved);
    } catch { /* Durable outbox retried on wallet activity. Never undo credited funds. */ }
  }
}
async function verify(id: string) {
  const db = paymentDb();
  const { data: r, error } = await db.from('bot_wallet_topups').select('*').eq('id', id).single(); dbCheck(error);
  if (!r || !r.submitted_id || r.status === 'rejected') return;
  if (r.status === 'approved') { await notify(id, r.approval_mode === 'auto' ? 'auto' : 'manual'); return; }
  let tx: PayTransaction | undefined;
  try { tx = (await transactions()).find(t => eligibleTransaction(t, r.submitted_id, Number(r.expected_usdt), r.created_at) && paymentIsBound(t, Number(r.payment_usdt))); } catch { /* Fail closed; admin can review provider outages. */ }
  if (tx) {
    const aliases = Array.from(new Set([r.submitted_id, tx.orderId, tx.transactionId].filter((a): a is string => typeof a === 'string' && a.length > 0)));
    const { error: credited } = await db.rpc('credit_bot_wallet', { p_topup_id: id, p_aliases: aliases, p_mode: 'auto', p_actor: 'binance', p_verified: true });
    if (!credited) { await notify(id, 'auto'); return; }
  }
  const { error: saved } = await db.from('bot_wallet_topups').update({ status: 'review' }).eq('id', id).in('status', ['awaiting_payment','review']); dbCheck(saved);
  await say(r.telegram_chat_id, 'Payment auto-verify nahi hui. Admin review ke liye bhej diya hai; abhi balance credit nahi hua. Dobara payment mat karein.', { inline_keyboard: [[{ text: 'Check again', callback_data: `wallet:check:${id}` }]] });
  await notify(id, 'review');
}

export async function handleWallet(chat: string, updateId: number, text?: string, action?: string): Promise<boolean> {
  const db = paymentDb();
  // Notification-only recipient is NOT an admin. Only the protected admin list is used.
  const isAdmin = adminChats().includes(chat);
  if (isAdmin && text?.startsWith('/usdt_rate')) {
    const value = text.trim().split(/\s+/)[1];
    if (!value) {
      const { data, error } = await db.from('bot_wallet_settings').select('usdt_rate').eq('id',1).maybeSingle(); dbCheck(error);
      await say(chat, `USDT rate: ₹${data?.usdt_rate ?? DEFAULT_USDT_RATE}\nChange: /usdt_rate 90`); return true;
    }
    const rate = Number(value);
    if (!Number.isFinite(rate) || rate <= 0 || rate > 1000000) { await say(chat, 'Positive valid USDT rate bhejein.'); return true; }
    const { error } = await db.from('bot_wallet_settings').upsert({ id: 1, usdt_rate: rate, updated_at: new Date().toISOString() }); dbCheck(error);
    await say(chat, `New top-ups ka rate ₹${rate}/USDT hai. Existing payment amounts unchanged.`); return true;
  }
  if (action?.startsWith('wallet:approve:') || action?.startsWith('wallet:reject:')) {
    if (!isAdmin) { await say(chat, 'Admin only.'); return true; }
    const id = action.split(':')[2];
    if (!/^[a-f0-9-]{36}$/.test(id)) return true;
    const { data: r, error } = await db.from('bot_wallet_topups').select('*').eq('id', id).single(); dbCheck(error);
    if (!r || r.status !== 'review') { await say(chat, 'Request already resolved or not in review.'); return true; }
    if (action.startsWith('wallet:reject:')) {
      const { data: changed, error: saved } = await db.from('bot_wallet_topups').update({ status: 'rejected', reviewed_by: chat }).eq('id',id).eq('status','review').select('id'); dbCheck(saved);
      if (changed?.length) await notify(id,'rejected'); return true;
    }
    // Resolve both Binance ID aliases even for manual approval. If lookup is down,
    // don't approve without canonical identity: one receipt may have two IDs.
    let tx: PayTransaction | undefined;
    try { tx = (await transactions()).find(t => t.orderId === r.submitted_id || t.transactionId === r.submitted_id); } catch { await say(chat,'Binance lookup unavailable. Approval blocked until receipt identity can be checked.'); return true; }
    if (!tx || !eligibleTransaction(tx,r.submitted_id,Number(r.expected_usdt),r.created_at)) { await say(chat,'Incoming USDT receipt/amount not verified. Keep pending or reject; do not credit an unverified payment.'); return true; }
    const aliases = Array.from(new Set([r.submitted_id,tx.orderId,tx.transactionId].filter((a): a is string => typeof a === 'string' && a.length > 0)));
    const { error: credited } = await db.rpc('credit_bot_wallet', { p_topup_id: id, p_aliases: aliases, p_mode: 'manual', p_actor: chat, p_verified: true });
    if (credited) { await say(chat,'Approval refused: receipt already used or request resolved.'); return true; }
    await notify(id,'manual'); return true;
  }
  if (action?.startsWith('wallet:check:')) {
    const id = action.split(':')[2];
    if (!/^[a-f0-9-]{36}$/.test(id)) return true;
    const { data: r, error } = await db.from('bot_wallet_topups').select('id').eq('id',id).eq('telegram_chat_id',chat).maybeSingle(); dbCheck(error);
    if (r) await verify(id); return true;
  }
  if (text === '/wallet' || text === '💰 Wallet' || action === 'wallet:home') {
    const { data: w, error } = await db.from('bot_wallets').select('balance_paise').eq('telegram_chat_id',chat).maybeSingle(); dbCheck(error);
    await say(chat, `💰 Wallet balance: ₹${((w?.balance_paise ?? 0)/100).toFixed(2)}`, { inline_keyboard: [[{ text: '➕ Add Funds', callback_data: 'wallet:add' }]] });
    const { data: pending } = await db.from('bot_wallet_topups').select('id,status,approval_mode').eq('telegram_chat_id',chat).not('submitted_id','is',null).order('created_at',{ascending:false}).limit(5);
    for (const r of pending ?? []) await notify(r.id, r.status === 'approved' ? (r.approval_mode === 'auto' ? 'auto':'manual') : r.status === 'rejected' ? 'rejected':'review');
    return true;
  }
  if (text === '/addfunds' || text === '➕ Add Funds' || action === 'wallet:add') {
    await say(chat,'Add Funds', { inline_keyboard: [[{ text: 'Binance Pay', callback_data: 'wallet:binance' }]] }); return true;
  }
  if (action === 'wallet:binance') {
    const { error } = await db.from('bot_wallet_sessions').upsert({ telegram_chat_id: chat, step: 'amount', request_id: null, updated_at: new Date().toISOString() }); dbCheck(error);
    await say(chat,'₹ amount bhejein (minimum ₹10). Cancel: /cancel'); return true;
  }
  if (!text || text.startsWith('/') && text !== '/cancel') return false;
  const { data: session, error } = await db.from('bot_wallet_sessions').select('*').eq('telegram_chat_id',chat).maybeSingle(); dbCheck(error);
  if (!session) return false;
  if (text === '/cancel') { const { error: deleted } = await db.from('bot_wallet_sessions').delete().eq('telegram_chat_id',chat); dbCheck(deleted); await say(chat,'Top-up entry cancelled.'); return true; }
  if (session.step === 'amount') {
    const paise = parseRupees(text);
    if (paise === null) { await say(chat,'Valid ₹ amount bhejein, minimum ₹10 (maximum ₹10,00,000).'); return true; }
    const { data: settings, error: rateError } = await db.from('bot_wallet_settings').select('usdt_rate').eq('id',1).maybeSingle(); dbCheck(rateError);
    const rate = Number(settings?.usdt_rate ?? DEFAULT_USDT_RATE), expected = paise/100/rate;
    let r;
    for (let attempt=0; attempt<5; attempt++) {
      const suffix = (crypto.getRandomValues(new Uint32Array(1))[0] % 9000 + 1)/1e8;
      const payment = Number((Math.ceil(expected*1e4)/1e4 + suffix).toFixed(8));
      const { data, error: added } = await db.from('bot_wallet_topups').upsert({ telegram_chat_id: chat, update_id: updateId, amount_paise: paise, usdt_rate: rate, expected_usdt: Number(expected.toFixed(8)), payment_usdt: payment }, { onConflict: 'update_id', ignoreDuplicates: true }).select('*').maybeSingle();
      if (!added) { r = data ?? (await db.from('bot_wallet_topups').select('*').eq('update_id',updateId).eq('telegram_chat_id',chat).single()).data; break; }
      if (added.code !== '23505') dbCheck(added);
    }
    if (!r) throw new Error('Unable to reserve payment amount');
    const { error: saved } = await db.from('bot_wallet_sessions').upsert({ telegram_chat_id: chat, step:'transaction', request_id:r.id,updated_at:new Date().toISOString() }); dbCheck(saved);
    await say(chat,`Binance Pay\nWallet credit: ₹${(paise/100).toFixed(2)}\nRate: ₹${rate}/USDT\nBase amount: ${expected.toFixed(8)} USDT\nSend EXACTLY: ${Number(r.payment_usdt).toFixed(8)} USDT\nBinance Pay ID: ${BINANCE_PAY_ID}\n\nUnique fractional amount links the receipt to this request. Send this exact amount using Binance Pay, then submit Order ID / Transaction ID. Non-exact payments need admin review.\nCancel: /cancel`); return true;
  }
  const id = parseTransactionId(text);
  if (!id) { await say(chat,'Valid Binance Order ID / Transaction ID bhejein.'); return true; }
  const { data: r, error: readError } = await db.from('bot_wallet_topups').select('id,submitted_id,status').eq('id',session.request_id).eq('telegram_chat_id',chat).single(); dbCheck(readError);
  if (!r) return true;
  if (r.submitted_id && r.submitted_id !== id) { await say(chat,'Is request ka transaction already submitted hai. /wallet se status dekhein.'); return true; }
  const { error: submitted } = await db.from('bot_wallet_topups').update({ submitted_id: id }).eq('id',r.id).is('submitted_id',null); dbCheck(submitted);
  await verify(r.id);
  const { error: deleted } = await db.from('bot_wallet_sessions').delete().eq('telegram_chat_id',chat).eq('request_id',r.id); dbCheck(deleted);
  return true;
}