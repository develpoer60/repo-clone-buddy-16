import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { verifyOxaPaySignature } from './verification.ts';

// Fail closed until invoice/order persistence and atomic key fulfillment are configured.
// Never acknowledge a paid callback before its purchase has been durably processed.
Deno.serve(async (req: Request) => {
  const headers = { ...corsHeaders, 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'POST required' }), { status: 405, headers });
  const signature = req.headers.get('HMAC');
  if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) {
    return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 401, headers });
  }
  const merchantKey = Deno.env.get('OXAPAY_MERCHANT_API_KEY');
  if (!merchantKey) return new Response(JSON.stringify({ error: 'Payment setup pending' }), { status: 503, headers });
  try {
    const body = new Uint8Array(await req.arrayBuffer());
    if (body.byteLength > 65536) return new Response(JSON.stringify({ error: 'Payload too large' }), { status: 413, headers });
    if (!await verifyOxaPaySignature(body, signature, merchantKey)) {
      return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 401, headers });
    }
    const payload = JSON.parse(new TextDecoder().decode(body));
    if (!payload || typeof payload !== 'object' || !['string', 'number'].includes(typeof payload.track_id) || typeof payload.status !== 'string') {
      return new Response(JSON.stringify({ error: 'Invalid payment update' }), { status: 400, headers });
    }
    return new Response(JSON.stringify({ error: 'Order processing not configured; do not accept payments yet' }), { status: 503, headers });
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid payment update' }), { status: 400, headers });
  }
});