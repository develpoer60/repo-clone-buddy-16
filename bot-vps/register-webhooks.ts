// Points Telegram at this server. Telegram allows one address per bot, so running this moves the bot here.
import { adminWebhookSecret } from '../supabase/functions/_shared/telegram-security.ts';

const env = (name: string) => Deno.env.get(name)?.trim() || '';
const base = env('PUBLIC_BASE_URL').replace(/\/+$/, '');
if (!/^https:\/\/[^/]+$/.test(base)) { console.error('PUBLIC_BASE_URL must look like https://bot.yourdomain.com'); Deno.exit(1); }

async function telegram(token: string, method: string, body: Record<string, unknown> = {}) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!data.ok) throw new Error(`${method} failed: ${data.description || response.status}`);
  return data.result;
}
async function register(label: string, token: string, secret: string, name: string, updates: string[]) {
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) throw new Error(`${label}: webhook secret may contain only letters, numbers, _ and -`);
  const url = `${base}/functions/v1/${name}`;
  await telegram(token, 'setWebhook', { url, secret_token: secret, allowed_updates: updates });
  const info = await telegram(token, 'getWebhookInfo');
  const me = await telegram(token, 'getMe');
  if (info.url !== url) throw new Error(`${label}: Telegram did not accept the address`);
  console.log(`${label} @${me.username} -> ${info.url} (waiting messages: ${info.pending_update_count}${info.last_error_message ? `, last error: ${info.last_error_message}` : ''})`);
  return me.username as string;
}

const publicToken = env('PUBLIC_TELEGRAM_BOT_TOKEN');
const publicSecret = env('PUBLIC_TELEGRAM_WEBHOOK_SECRET');
if (!publicToken || !publicSecret) { console.error('PUBLIC_TELEGRAM_BOT_TOKEN and PUBLIC_TELEGRAM_WEBHOOK_SECRET are required'); Deno.exit(1); }
const username = await register('Sales bot', publicToken, publicSecret, 'public-telegram-webhook', ['message', 'callback_query']);
await telegram(publicToken, 'setMyCommands', { commands: [
  { command: 'start', description: 'Open the menu' },
  { command: 'buy', description: 'Buy access' },
  { command: 'demo', description: 'Demo & how to use' },
  { command: 'mykey', description: 'My APK & keys' },
  { command: 'help', description: 'Help & owner contact' },
] });
if (!env('PUBLIC_BOT_USERNAME')) console.log(`Tip: add PUBLIC_BOT_USERNAME=${username} to the settings file so payment pages return to this bot.`);

const adminToken = env('TELEGRAM_BOT_TOKEN');
if (adminToken) {
  if (adminToken === publicToken) throw new Error('Admin bot and sales bot must be two different bots');
  await register('Admin bot', adminToken, await adminWebhookSecret(adminToken, env('TELEGRAM_WEBHOOK_SECRET') || undefined), 'telegram-webhook', ['message', 'callback_query']);
} else console.log('Admin bot skipped (TELEGRAM_BOT_TOKEN is empty).');
