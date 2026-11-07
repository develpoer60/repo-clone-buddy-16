// Telegram stores the supplied APK; this identifier is reusable by this bot only.
import { PRODUCTS, type Product } from './public-products.ts';
export const PUBLIC_APK_FILE_ID = 'BQACAgEAAxkDAAMMau-uysTrJJ-gvyyzv3-j_N4EbBMAAkcKAAItQYFHdZwZX498Yhk9BA';

type BotCall = (method: string, body: Record<string, unknown>) => Promise<unknown>;
export async function sendPurchasedApk(
  call: BotCall,
  chatId: string,
  access: { key: string; expires_at: string | null },
  product: Product = 'instagram',
) {
  // One document message includes the key: neither can be delivered alone.
  await call('sendDocument', {
    chat_id: chatId,
    document: PRODUCTS[product].apk,
    caption: `✅ Payment verified!\n${PRODUCTS[product].title}\n\nYour access key:\n${access.key}\n\nValid until: ${access.expires_at ? new Date(access.expires_at).toUTCString() : 'Lifetime'}`,
    protect_content: true,
  });
}