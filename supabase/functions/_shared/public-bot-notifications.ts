export type BotTotals = { users: number; sales: number; revenue: number; instagram: number; tiktok: number };
type Notification = { kind: 'user' | 'sale'; payload: { chat_id: string; product?: string; plan?: string; amount?: number } };
export function notificationText(event: Notification, totals: BotTotals) {
  const heading = event.kind === 'sale'
    ? `💰 Verified sale\n${event.payload.product === 'tiktok' ? 'TikTok' : 'Instagram'} · ${event.payload.plan} · $${Number(event.payload.amount).toFixed(2)} USD`
    : '👤 New bot user';
  return `${heading}\nUser ID: ${event.payload.chat_id}\n\n👥 Total users: ${totals.users}\n🛍 Verified sales: ${totals.sales}\n💵 Total revenue: $${Number(totals.revenue).toFixed(2)} USD\nInstagram: ${totals.instagram} | TikTok: ${totals.tiktok}`;
}
// Dependencies are injected so reporting cannot grant admin privileges.
export async function reportBotEvent(db: any, call: (method: string, body: Record<string, unknown>) => Promise<unknown>, recipient: string | undefined, kind: 'user' | 'sale', id: string) {
  if (!recipient) return;
  try {
    const { error } = await db.rpc('record_public_bot_event', { p_kind: kind, p_id: id });
    if (error) throw new Error('Event save failed');
    const { data: events, error: claimError } = await db.rpc('claim_public_bot_notifications');
    if (claimError) throw new Error('Notification claim failed');
    for (const event of events ?? []) {
      try {
        const { data: totals, error: totalsError } = await db.rpc('public_bot_totals');
        if (totalsError || !totals) throw new Error('Totals unavailable');
        await call('sendMessage', { chat_id: recipient, text: notificationText(event, totals) });
        const { error: saved } = await db.from('public_bot_notifications').update({ delivered_at: new Date().toISOString() }).eq('event_id', event.event_id).eq('claim_token', event.claim_token);
        if (saved) throw new Error('Notification status unavailable');
      } catch {
        await db.from('public_bot_notifications').update({ claimed_at: null, claim_token: null }).eq('event_id', event.event_id).eq('claim_token', event.claim_token);
        console.error('Public bot notification pending');
      }
    }
  } catch { console.error('Public bot reporting unavailable'); }
}