import { describe, it, expect } from 'vitest';
import { accessIsUsable, BOT_RETURN_URL } from '../../supabase/functions/_shared/public-bot-menu';
describe('Bot access recovery', () => {
  const now = Date.parse('2026-11-07T23:12:00Z');
  it('rejects an expired paid key', () => expect(accessIsUsable({ active: true, expires_at: '2026-11-07T23:11:59Z' }, now)).toBe(false));
  it('rejects revoked lifetime access', () => expect(accessIsUsable({ active: false, expires_at: null }, now)).toBe(false));
  it('recovers an active lifetime key', () => expect(accessIsUsable({ active: true, expires_at: null }, now)).toBe(true));
  it('recovers a key before its exact expiry', () => expect(accessIsUsable({ active: true, expires_at: '2026-11-07T23:12:01Z' }, now)).toBe(true));
  it('returns payment navigation through the Telegram handoff', () => expect(new URL(BOT_RETURN_URL).pathname).toBe('/functions/v1/public-bot-return'));
});