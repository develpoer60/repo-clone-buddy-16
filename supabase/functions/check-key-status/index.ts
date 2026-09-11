import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { key, deviceFingerprint } = await req.json();
    const normalizedKey = String(key || "").trim().toUpperCase();
    const normalizedFp = String(deviceFingerprint || "").trim();

    if (!normalizedKey || !/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(normalizedKey)) {
      return new Response(JSON.stringify({ valid: false, error: "Missing key" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!normalizedFp || normalizedFp.length > 128) {
      return new Response(JSON.stringify({ valid: false, error: "Device verification required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    try {
      await supabase.rpc("deactivate_expired_access_keys");
    } catch {
      // Best-effort cleanup; the direct expiry check below remains authoritative.
    }

    const { data: row, error } = await supabase
      .from("access_keys")
      .select("id, active, expires_at, device_fingerprints, max_devices, label, last_seen_at")
      .eq("key", normalizedKey)
      .maybeSingle();

    if (error || !row) {
      return new Response(JSON.stringify({ valid: false, error: "Invalid access key." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!row.active) {
      return new Response(JSON.stringify({ valid: false, error: "This key has been deactivated." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (row.expires_at && new Date(row.expires_at) < new Date()) {
      return new Response(JSON.stringify({ valid: false, error: "This key has expired." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Device fingerprint check
    const fingerprints: string[] = row.device_fingerprints || [];
    
    if (!fingerprints.includes(normalizedFp)) {
      if (fingerprints.length >= (row.max_devices || 1)) {
        return new Response(JSON.stringify({
          valid: false,
          error: `Device limit reached (${row.max_devices}). Contact support.`,
        }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Register new device
      fingerprints.push(normalizedFp);
      await supabase
        .from("access_keys")
        .update({ device_fingerprints: fingerprints, updated_at: new Date().toISOString() })
        .eq("id", row.id);
    }

    return new Response(JSON.stringify({ valid: true, label: row.label }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ valid: false, error: "Server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
