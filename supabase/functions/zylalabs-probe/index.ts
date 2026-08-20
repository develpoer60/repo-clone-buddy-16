const KEY = Deno.env.get("ZYLALABS_API_KEY") ?? "";
const BASE = "https://zylalabs.com/api/12390/instagram+profile+and+media+data+api";

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const username = url.searchParams.get("username") || "instagram";
  const out: Record<string, unknown> = { hasKey: !!KEY };

  for (const [name, ep] of [
    ["profile", `${BASE}/23416/get+profile+details?username=${encodeURIComponent(username)}`],
    ["posts", `${BASE}/23417/get+profile+posts+list?username=${encodeURIComponent(username)}`],
  ] as const) {
    try {
      const r = await fetch(ep, {
        headers: { Accept: "application/json", Authorization: `Bearer ${KEY}` },
        signal: AbortSignal.timeout(20_000),
      });
      const text = await r.text();
      out[name] = { status: r.status, body: text.slice(0, 600) };
    } catch (e) {
      out[name] = { error: (e as Error).message };
    }
  }

  return new Response(JSON.stringify(out, null, 2), {
    headers: { "Content-Type": "application/json" },
  });
});
