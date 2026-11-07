import { PUBLIC_PLANS } from './public-payment-plans.ts';
import { PRODUCTS, type Product } from './public-products.ts';

export const BOT_USERNAME = 'Insightseditorall_bot';
export const BOT_RETURN_URL = 'https://seondprojet.vercel.app/payment-return.html';
export const BOT_HOME = {
  text: '<b>INSIGHT EDITOR</b>\n<i>Your insights. Your style.</i>\n\nAndroid APK + personal access key\nSecure crypto checkout • Automatic delivery\n\n<b>Choose your next step</b>',
  parse_mode: 'HTML',
  reply_markup: { inline_keyboard: [
    [{ text: 'Instagram Editor', callback_data: 'product:instagram' }, { text: 'TikTok Editor', callback_data: 'product:tiktok' }],
    [{ text: 'My APK & keys', callback_data: 'menu:keys' }, { text: 'Help', callback_data: 'menu:help' }],
  ] },
};
export const BOT_PLANS = {
  text: '<b>CHOOSE YOUR ACCESS</b>\n\nEvery plan includes the Android APK and an access key.\nMonthly access lasts 30 days. Lifetime has no expiry.\n\nDelivery starts only after payment confirmation.',
  parse_mode: 'HTML',
  reply_markup: { inline_keyboard: [
    ...Object.entries(PUBLIC_PLANS).map(([id, plan]) => [{ text: `${plan.title} — $${plan.amount}`, callback_data: `buy:${id}` }]),
    [{ text: 'Back to menu', callback_data: 'menu:home' }],
  ] },
};
export function productPlans(product: Product) {
  return { ...BOT_PLANS, text: `<b>${PRODUCTS[product].title.toUpperCase()}</b>\n\nChoose your access plan. This purchase includes only the ${PRODUCTS[product].title} APK and key.\nMonthly: 30 days • Lifetime: no expiry`, reply_markup: { inline_keyboard: [
    ...Object.entries(PUBLIC_PLANS).map(([id, plan]) => [{ text: `${plan.title} — $${plan.amount}`, callback_data: `buy:${product}:${id}` }]),
    [{ text: 'Choose another app', callback_data: 'menu:home' }],
  ] } };
}
export const BOT_HELP = {
  text: '<b>HELP & PAYMENT</b>\n\n<b>Payment pending?</b>\nUse Check payment on your invoice message after crypto confirmation. Never pay the same invoice twice.\n\n<b>Need your purchase again?</b>\nMy APK & keys resends your purchased file and existing key.\n\n<b>Open on Android</b>\nInstall the supplied APK, then enter your access key. Only allow installation if you trust this app.\n\nExpired or revoked keys cannot unlock the app.',
  parse_mode: 'HTML',
  reply_markup: { inline_keyboard: [[{ text: 'My APK & keys', callback_data: 'menu:keys' }], [{ text: 'Back to menu', callback_data: 'menu:home' }]] },
};
export function accessIsUsable(access: { active: boolean; expires_at: string | null }, now = Date.now()) {
  return access.active && (access.expires_at === null || Date.parse(access.expires_at) > now);
}