import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function normalizePhone(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) return digits.slice(-10);
  return digits;
}

function isUsableKey(row: { active?: boolean; expires_at?: string | null } | null | undefined): boolean {
  if (!row?.active) return false;
  if (!row.expires_at) return true;
  return new Date(row.expires_at).getTime() > Date.now();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const phone = normalizePhone(String(body.phone || ""));
    const email = String(body.email || "").trim().toLowerCase();
    const deviceFp = String(body.device_fp || "").trim();

    if (!phone && !email && !deviceFp) {
      return new Response(JSON.stringify({ found: false, error: "Enter phone or email" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Fast path — device fingerprint match (used by APK auto-login flow).
    if (deviceFp) {
      const nowIso = new Date().toISOString();
      const { data: ak } = await supabase
        .from("access_keys")
        .select("key, expires_at, active, device_fingerprints, created_at")
        .contains("device_fingerprints", [deviceFp])
        .eq("active", true)
        .or(`expires_at.gt.${nowIso},expires_at.is.null`)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (isUsableKey(ak)) {
        return new Response(
          JSON.stringify({ found: true, key: ak.key, expires_at: ak.expires_at }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      // Fallback — scan recent webhook_logs whose raw notes carry this device_fp
      const sinceFp = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { data: fpLogs } = await supabase
        .from("webhook_logs")
        .select("generated_key, payment_id, raw, created_at")
        .gte("created_at", sinceFp)
        .in("status", ["success_no_chat", "success"])
        .not("generated_key", "is", null)
        .order("created_at", { ascending: false })
        .limit(200);
      for (const log of fpLogs || []) {
        const notes =
          log?.raw?.payload?.payment?.entity?.notes ||
          log?.raw?.payload?.order?.entity?.notes || {};
        if (String(notes.device_fp || "").trim() === deviceFp) {
          const { data: ak2 } = await supabase
            .from("access_keys")
            .select("key, expires_at, active")
            .eq("razorpay_payment_id", log.payment_id)
            .maybeSingle();
          if (isUsableKey(ak2)) {
            return new Response(
              JSON.stringify({ found: true, key: ak2.key, expires_at: ak2.expires_at }),
              { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
        }
      }
      if (!phone && !email) {
        return new Response(JSON.stringify({ found: false }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Find the latest webhook_log that produced a key for this phone/email.
    // We look up via payment_user_links (matching phone/email) → then access_keys via razorpay_payment_id.
    const filters: string[] = [];
    if (phone) filters.push(`phone.eq.${phone}`);
    if (email) filters.push(`email.eq.${email}`);

    const { data: links } = await supabase
      .from("payment_user_links")
      .select("id, phone, email, created_at")
      .or(filters.join(","))
      .order("created_at", { ascending: false })
      .limit(5);

    if (!links || links.length === 0) {
      return new Response(JSON.stringify({ found: false }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Find newest active key whose webhook_log matches by phone/email window
    // Simpler: find latest webhook_log with this phone/email that produced a key.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: logs } = await supabase
      .from("webhook_logs")
      .select("generated_key, payment_id, raw, created_at")
      .gte("created_at", since)
      .in("status", ["success_no_chat", "success"])
      .not("generated_key", "is", null)
      .order("created_at", { ascending: false })
      .limit(100);

    let foundKey: { key: string; expires_at: string | null } | null = null;

    for (const log of logs || []) {
      const rawPhone = normalizePhone(
        log?.raw?.payload?.payment?.entity?.contact || "",
      );
      const rawEmail = String(log?.raw?.payload?.payment?.entity?.email || "").toLowerCase();
      if ((phone && rawPhone === phone) || (email && rawEmail === email)) {
        // Pull the actual access_keys row to validate it's still active
        const { data: ak } = await supabase
          .from("access_keys")
          .select("key, expires_at, active, device_fingerprints, max_devices")
          .eq("razorpay_payment_id", log.payment_id)
          .maybeSingle();
        if (isUsableKey(ak)) {
          // Enforce ONE-device-per-payment: if a device is already bound
          // and the requester is a different device, refuse.
          const bound: string[] = ak.device_fingerprints || [];
          const maxDevs = ak.max_devices || 1;
          if (bound.length >= maxDevs && deviceFp && !bound.includes(deviceFp)) {
            return new Response(
              JSON.stringify({
                found: false,
                error: "This payment is already activated on another device. Please use the original device or make a new payment.",
              }),
              { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
          if (bound.length >= maxDevs && !deviceFp) {
            // No device_fp supplied but key already locked — refuse.
            return new Response(
              JSON.stringify({
                found: false,
                error: "This payment is already activated on another device.",
              }),
              { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
          foundKey = { key: ak.key, expires_at: ak.expires_at };
          break;
        }
      }
    }

    if (!foundKey) {
      return new Response(JSON.stringify({ found: false }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ found: true, key: foundKey.key, expires_at: foundKey.expires_at }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("claim-key-by-phone error", e);
    return new Response(JSON.stringify({ found: false, error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});