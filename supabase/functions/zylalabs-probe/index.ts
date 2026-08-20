const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
};

const KEY = Deno.env.get("ZYLALABS_API_KEY") ?? "";
const BASE = "https://zylalabs.com/api/12390/instagram+profile+and+media+data+api";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const url = new URL(req.url);
  const username = url.searchParams.get("username") || "whop";
  const r = await fetch(
    `${BASE}/23417/get+profile+posts+list?username=${encodeURIComponent(username)}`,
    { headers: { Accept: "application/json", Authorization: `Bearer ${KEY}` } },
  );
  const text = await r.text();
  let j: any = null;
  try { j = JSON.parse(text); } catch { /* ignore */ }
  const first = j?.data?.items?.[0] ?? null;
  return new Response(
    JSON.stringify({ status: r.status, firstKeys: first ? Object.keys(first) : null, first }, null, 2),
    { headers: { ...cors, "Content-Type": "application/json" } },
  );
});
