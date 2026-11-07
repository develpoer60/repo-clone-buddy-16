import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_APK_FILE_ID, sendPurchasedApk } from '../../supabase/functions/_shared/public-apk-delivery';

describe('Purchased APK delivery', () => {
  it('sends the supplied APK and access key together, without a website link', async () => {
    const call = vi.fn().mockResolvedValue({ message_id: 1 });
    await sendPurchasedApk(call, '123', { key: 'TEST-KEY', expires_at: null });
    expect(call).toHaveBeenCalledExactlyOnceWith('sendDocument', {
      chat_id: '123', document: PUBLIC_APK_FILE_ID,
      caption: expect.stringContaining('TEST-KEY'), protect_content: true,
    });
    expect(call.mock.calls[0][1].caption).not.toMatch(/https?:\/\//);
  });
  it('does not report success if Telegram rejects the document', async () => {
    const call = vi.fn().mockRejectedValue(new Error('Delivery failed'));
    await expect(sendPurchasedApk(call, '123', { key: 'TEST-KEY', expires_at: null })).rejects.toThrow('Delivery failed');
  });
});