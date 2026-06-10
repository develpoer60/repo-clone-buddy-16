## Goal
APK / website pe seedha popup aaye → user plan choose kare (1/7/30 day) → Razorpay payment kare → key auto-generate ho → app turant unlock ho. Telegram bot ki zarurat nahi.

## Current Flow (problem)
- APK/website kholo → LoginScreen ("Enter key") dikhta hai
- Key kaha se aaye? User confused — sirf Telegram `/buy` se aati hai
- Telegram nahi use kar raha to stuck

## New Flow (target)
1. LoginScreen pe ek bada button: **"🔑 Get New Access Key — ₹100"**
2. Click → `PaymentModal` popup khulta hai (app ke upar hi, redirect nahi)
3. Modal me 3 plan cards: 1 day ₹100 / 7 day ₹500 / 30 day ₹1000
4. User phone number daalta hai (mandatory — matching ke liye)
5. Plan select → Razorpay checkout open (same Razorpay Payment Button, ya `checkout.js`)
6. Payment success ke baad modal automatic poll karta hai (har 3 sec) → key milte hi app me login ho jaata hai
7. Manual "I already paid" button bhi rahega backup ke liye

## Technical Bits
- **New component:** `src/components/PaymentModal.tsx` — Dialog/Sheet with plan cards + phone input + Razorpay button
- **LoginScreen update:** "Buy key" button add karo jo modal khole
- **Identifier:** Telegram chat_id ki jagah **phone number** use hoga. `payment_user_links` table me already `phone` column hai — wahi reuse karenge but `telegram_chat_id` nullable kar denge (ya dummy value "web_<fingerprint>")
- **Webhook update:** `razorpay-webhook` me jab chat_id na ho but phone match ho jaaye → key generate karo aur `access_keys` row me `telegram_chat_id = null` rakh do (no Telegram message bheji jayegi, bas key DB me save)
- **New edge function:** `claim-key-by-phone` — phone number leke uska latest active key return karta hai. Modal polls this.
- **DB migration:** `access_keys.telegram_chat_id` already nullable hai (good). `payment_user_links.telegram_chat_id` ko nullable banayein.
- **3 plans ke liye Razorpay Buttons:** abhi sirf 1-day ka button bana hai (`pl_Szngac4ikm4EcE`). 7-day aur 30-day ke liye user ko Razorpay dashboard pe naye Payment Buttons banane padenge.

## Files to Create/Edit
1. `src/components/PaymentModal.tsx` (NEW) — popup with plans + phone + Razorpay
2. `src/screens/LoginScreen.tsx` (EDIT) — add "Buy key" button → opens modal
3. `supabase/functions/claim-key-by-phone/index.ts` (NEW) — polling endpoint
4. `supabase/functions/razorpay-webhook/index.ts` (EDIT) — generate key even without chat_id (web flow)
5. Migration — payment_user_links.telegram_chat_id nullable

## What user needs to do
- Razorpay dashboard pe 7-day (₹500) aur 30-day (₹1000) ke 2 naye Payment Buttons banaye, button IDs share kare
- (Optional) APK ko rebuild kare new website link se

## Out of Scope
- Telegram bot flow chhedna nahi — `/buy` waise hi kaam karega
- SMM cross-credit fix already lag chuka hai

Confirm karo to implementation start karu.