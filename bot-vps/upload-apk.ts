// Uploads an APK through the sales bot once and prints the reusable file ID.
// A Telegram file ID works only for the bot that uploaded it, so a new bot token needs new IDs.
// Usage: deno run -A --env-file=/etc/insights-bot/bot.env bot-vps/upload-apk.ts instagram /path/to/app.apk
const [product, path] = Deno.args;
const token = Deno.env.get('PUBLIC_TELEGRAM_BOT_TOKEN');
const chat = Deno.env.get('TELEGRAM_ADMIN_CHAT_ID_1');
if (!['instagram', 'tiktok'].includes(product) || !path || !token || !chat) {
  console.error('Usage: upload-apk.ts <instagram|tiktok> <file.apk>  (needs PUBLIC_TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID_1; that admin must have pressed Start in the sales bot)');
  Deno.exit(1);
}
const form = new FormData();
form.append('chat_id', chat);
form.append('caption', `${product} APK stored for delivery`);
form.append('document', new Blob([await Deno.readFile(path)], { type: 'application/vnd.android.package-archive' }), path.split('/').pop() || 'app.apk');
const response = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, { method: 'POST', body: form });
const data = await response.json().catch(() => ({}));
if (!data.ok) { console.error(`Upload failed: ${data.description || response.status}`); Deno.exit(1); }
console.log(`Add this line to the settings file, then run: ./bot-vps/setup.sh start\n${product.toUpperCase()}_APK_FILE_ID=${data.result.document.file_id}`);
