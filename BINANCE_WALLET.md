# Telegram Binance Pay wallet

The existing public bot now offers **Wallet → Add Funds → Binance Pay**. Editor purchases and OxaPay remain unchanged; wallet balance is not yet a payment method for APK plans.

- Enter rupees, minimum ₹10 and maximum ₹10,00,000, with up to two decimals.
- Rate defaults to ₹90/USDT. Protected admins use `/usdt_rate` to view and `/usdt_rate 90` to change it. Existing requests retain their original rate.
- Recipient Pay ID: **1183631033**. The bot displays base conversion and a uniquely reserved exact USDT payment amount. Send that exact amount, then submit Order ID or Transaction ID.
- Read-only, server-side Binance API: HMAC-SHA256 hex, `limit=100`, `recvWindow=10000`, current millisecond timestamp, `X-MBX-APIKEY` header. Secrets: `BINANCE_API_KEY`, `BINANCE_API_SECRET`.
- Auto-approval requires a C2C incoming receipt to the configured recipient, positive USDT, at least 99% base coverage, payment timestamp after request creation, and exact reserved amount. A supplied receipt ID alone is not proof of ownership; the unique fractional amount is an additional binding safeguard. Admin review must still check actual sender ownership for non-exact payments. Do not publish receipts before verification.
- Missing/mismatched receipts and provider errors go to private protected-admin review. Manual approval requires the API to resolve the incoming receipt and both ID aliases; outages remain pending instead of allowing unverified credit.
- Only `TELEGRAM_ADMIN_CHAT_ID_1/2/3` confer admin authority. The notification-only chat ID does not.
- Every credit locks the request, uniquely claims all provider ID aliases, and increments integer-paise balance in the same transaction. Repeat approval returns without further credit. Rejected requests cannot credit.
- Notifications use a durable outbox with retry on subsequent wallet interaction. Delivery is best effort; approved balance is never rolled back for a Telegram delivery failure.

Apply `drizzle/migrations/0007_telegram_binance_wallet.sql` to the bot's authoritative external database before deploying the updated public webhook there. Copy the two Binance credentials securely to that environment as well. Do not change the existing webhook registration. Keep Trading and Withdraw permissions disabled.

Deployment status (2026-11-11): the authoritative external wallet schema, credentials and public webhook have been deployed without changing the existing Telegram webhook URL. Live `/wallet` and `/addfunds` replies return 200; unsigned requests return 401. Rolled-back database checks confirm single ₹10 credit, duplicate-credit and receipt-reuse protection, and rejection without provider verification; 57 focused tests pass. Replacement Binance credentials successfully return HTTP 200, code `000000`, and a valid transaction list. They were transferred securely to the external bot and the webhook redeployed. API reading is verified; configured trading/withdrawal permissions have not been independently inspected. No genuine payment has been verified; no test funds remain credited.

Verification limitations: this endpoint returns only the latest 100 transactions. Older receipts outside that window cannot be approved by this implementation until provider lookup can locate them. Genuine paid verification and Telegram human-client walkthrough must be reported separately from unit/database tests.