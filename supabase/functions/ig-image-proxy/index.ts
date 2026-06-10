const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, range",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Expose-Headers": "content-length, content-range, accept-ranges",
};

const ALLOWED = ["cdninstagram.com", "fbcdn.net", "instagram.com"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const url = new URL(req.url);
    const target = url.searchParams.get("url");
    if (!target) {
      return new Response(JSON.stringify({ error: "Missing url" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let parsed: URL;
    try {
      parsed = new URL(target);
    } catch {
      return new Response(JSON.stringify({ error: "Invalid url" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const ok = ALLOWED.some((h) => parsed.hostname.endsWith(h));
    if (!ok) {
      return new Response(JSON.stringify({ error: "Host not allowed" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const fwdHeaders: Record<string, string> = {
      Referer: "https://www.instagram.com/",
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    };
    const range = req.headers.get("range");
    if (range) fwdHeaders["Range"] = range;

    const upstream = await fetch(parsed.toString(), { headers: fwdHeaders });

    if (!upstream.body || (upstream.status >= 400)) {
      return new Response(JSON.stringify({ error: "Upstream fail", status: upstream.status }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const passHeaders: Record<string, string> = {
      ...corsHeaders,
      "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
      "Accept-Ranges": "bytes",
    };
    const cl = upstream.headers.get("content-length");
    const cr = upstream.headers.get("content-range");
    if (cl) passHeaders["Content-Length"] = cl;
    if (cr) passHeaders["Content-Range"] = cr;

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        ...passHeaders,
        // Aggressive CDN caching: 30 days fresh, 7 days stale-while-revalidate.
        // IG image URLs include signed tokens that effectively make them immutable.
        "Cache-Control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800, immutable",
        "CDN-Cache-Control": "public, max-age=2592000, immutable",
      },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
