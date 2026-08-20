import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const ZYLALABS_KEY = Deno.env.get("ZYLALABS_API_KEY") ?? "";
const HOST = "instagram-profile-and-media-data-api.p.rapidapi.com";
const BASE = `https://${HOST}`;
const USERNAME = "whop";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function fetchOne(path: string) {
  try {
    const r = await fetch(`${BASE}${path}`, {
      headers: {
        "Accept": "application/json",
        "x-rapidapi-key": ZYLALABS_KEY,
        "x-rapidapi-host": HOST,
      },
      signal: AbortSignal.timeout(25_000),
    });
    const text = await r.text();
    let data: any = null;
    try { data = JSON.parse(text); } catch { data = text.slice(0, 3000); }
    return { status: r.status, path, data };
  } catch (e) {
    return { status: -1, path, error: (e as Error).message };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const paths = [
    `/profile?username=${USERNAME}`,
    `/user?username=${USERNAME}`,
    `/reels?username=${USERNAME}`,
    `/media?username=${USERNAME}`,
  ];
  const results = [];
  for (const path of paths) {
    results.push(await fetchOne(path));
    await new Promise((r) => setTimeout(r, 3000));
  }
  return json({ keyPresent: !!ZYLALABS_KEY, host: HOST, results });
});
