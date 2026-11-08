import { describe, expect, it, vi } from 'vitest';
import { reportBotEvent } from '../../supabase/functions/_shared/public-bot-notifications';
const totals = { users: 5, sales: 2, revenue: 11, instagram: 1, tiktok: 1 };
describe('Notification-only reporting', () => {
 it('sends to the chosen chat without invoking admin actions', async () => {
  const eq = vi.fn().mockReturnThis();
  const db = { rpc: vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({ data: [{ event_id:'user:123',claim_token:'claim',kind:'user',payload:{chat_id:'123'} }] }).mockResolvedValueOnce({ data:totals }), from:vi.fn().mockReturnValue({ update:vi.fn().mockReturnValue({ eq }) }) };
  const call=vi.fn().mockResolvedValue({});
  await reportBotEvent(db,call,'8766641148','user','123');
  expect(call).toHaveBeenCalledExactlyOnceWith('sendMessage',expect.objectContaining({ chat_id:'8766641148' }));
  expect(db.rpc).toHaveBeenCalledWith('record_public_bot_event',{p_kind:'user',p_id:'123'});
 });
 it('cannot block a purchase if reporting fails', async () => {
  const db={rpc:vi.fn().mockRejectedValue(new Error('offline'))};
  await expect(reportBotEvent(db,vi.fn(),'8766641148','sale','order')).resolves.toBeUndefined();
 });
});