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
      // Migrate keys issued by the previous app backend: verify there, then import with the same expiry.
      try {
        const legacy = await fetch("https://phtlqnljsnwzzqcnmnoz.supabase.co/functions/v1/check-key-status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: normalizedKey, deviceFingerprint: normalizedFp }),
        });
        const lj = await legacy.json().catch(() => ({}));
        if (legacy.ok && lj?.valid) {
          const exp = lj.expires_at ?? lj.expiresAt ?? null;
          await supabase.from("access_keys").insert({
            key: normalizedKey,
            label: lj.label || "Migrated",
            active: true,
            expires_at: exp,
            max_devices: 1,
            device_fingerprints: [normalizedFp],
            last_seen_at: new Date().toISOString(),
          });
          return new Response(JSON.stringify({ valid: true, label: lj.label || "Migrated", expires_at: exp }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      } catch (e) {
        console.error("legacy key check failed", e);
      }
      return new Response(JSON.stringify({ valid: false, code: "invalid_key", error: "Invalid access key." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!row.active) {
      return new Response(JSON.stringify({ valid: false, code: "deactivated", error: "This key has been deactivated." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (row.expires_at && new Date(row.expires_at) < new Date()) {
      return new Response(JSON.stringify({ valid: false, code: "expired", error: "This key has expired." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Device fingerprint check
    const fingerprints: string[] = Array.isArray(row.device_fingerprints) ? row.device_fingerprints : [];
    const nowIso = new Date().toISOString();
    const maxDevices = row.max_devices || 1;

    if (!fingerprints.includes(normalizedFp)) {
      if (fingerprints.length >= maxDevices) {
        // A device fingerprint can change when the user clears browser data,
        // updates the OS/browser, or reinstalls the PWA. If no device has used
        // this key recently, treat the new fingerprint as the same user coming
        // back and re-bind the slot instead of locking a paid key out.
        const lastSeen = row.last_seen_at ? new Date(row.last_seen_at).getTime() : 0;
        const staleMs = 6 * 60 * 60 * 1000;
        const isStale = !lastSeen || Date.now() - lastSeen > staleMs;

        if (!isStale) {
          return new Response(JSON.stringify({
            valid: false,
            code: "device_limit",
            error: `Ye key pehle se doosre device par login hai. Wahan se logout karo, phir yahan login karo.`,
          }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Rotate the oldest slot onto this device.
        fingerprints.shift();
      }

      fingerprints.push(normalizedFp);
      await supabase
        .from("access_keys")
        .update({
          device_fingerprints: fingerprints.slice(-maxDevices),
          last_seen_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", row.id);
    } else {
      // Throttled heartbeat so we know when the licensed device was last active.
      const lastSeen = row.last_seen_at ? new Date(row.last_seen_at).getTime() : 0;
      if (!lastSeen || Date.now() - lastSeen > 10 * 60 * 1000) {
        await supabase
          .from("access_keys")
          .update({ last_seen_at: nowIso })
          .eq("id", row.id);
      }
    }

    return new Response(JSON.stringify({ valid: true, label: row.label, expires_at: row.expires_at }), {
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
