// Apify-powered Instagram scraper.
// Replaces the brittle RapidAPI pipeline with Apify's `apify/instagram-scraper`
// actor (resultsType=details) which returns profile + recent posts/reels in
// one synchronous call. Response shape matches the existing InstaScrapeResult
// the frontend expects so it's a drop-in replacement.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-trace-id, x-access-key, x-device-fp",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "x-trace-id, x-duration-ms",
};

const APIFY_TOKEN = Deno.env.get("APIFY_API_TOKEN") ?? "";
const SUPABASE_URL_ENV = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const ACTOR_ID = "apify~instagram-scraper";

function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...extra },
  });
}

async function validateAccessKey(key: string, fp: string): Promise<boolean> {
  if (!key || !fp || !SUPABASE_URL_ENV || !SUPABASE_SRK) return false;
  try {
    const r = await fetch(
      `${SUPABASE_URL_ENV}/rest/v1/access_keys?key=eq.${encodeURIComponent(key)}&select=active,expires_at,device_fingerprints,max_devices,label,razorpay_payment_id,telegram_chat_id&limit=1`,
      {
        headers: {
          apikey: SUPABASE_SRK,
          Authorization: `Bearer ${SUPABASE_SRK}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!r.ok) return false;
    const rows = (await r.json()) as Array<{
      active: boolean;
      expires_at: string | null;
      device_fingerprints: string[] | null;
      max_devices: number | null;
      label: string | null;
      razorpay_payment_id: string | null;
      telegram_chat_id: string | null;
    }>;
    const row = rows?.[0];
    if (!row || !row.active) return false;
    lastKeyInfo = {
      label: row.label,
      razorpay_payment_id: row.razorpay_payment_id,
      telegram_chat_id: row.telegram_chat_id,
      expires_at: row.expires_at,
    };
    if (row.expires_at && new Date(row.expires_at) < new Date()) return false;
    const fps = row.device_fingerprints || [];
    if (fps.includes(fp)) return true;
    const max = row.max_devices ?? 1;
    if (fps.length >= max) return false;
    // Auto-register new device.
    await fetch(
      `${SUPABASE_URL_ENV}/rest/v1/access_keys?key=eq.${encodeURIComponent(key)}`,
      {
        method: "PATCH",
        headers: {
          apikey: SUPABASE_SRK,
          Authorization: `Bearer ${SUPABASE_SRK}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          device_fingerprints: [...fps, fp],
          updated_at: new Date().toISOString(),
        }),
      },
    ).catch(() => null);
    return true;
  } catch {
    return false;
  }
}

function normalizePost(p: any) {
  const isVideo = p?.type === "Video" || !!p?.videoUrl;
  return {
    id: String(p?.id ?? p?.shortCode ?? crypto.randomUUID()),
    code: String(p?.shortCode ?? ""),
    caption: String(p?.caption ?? ""),
    thumbnail: String(p?.displayUrl ?? p?.images?.[0] ?? ""),
    videoUrl: isVideo ? String(p?.videoUrl ?? "") : "",
    duration: Number(p?.videoDuration ?? 0),
    views: Number(p?.videoViewCount ?? p?.videoPlayCount ?? 0),
    likes: Number(p?.likesCount ?? 0),
    comments: Number(p?.commentsCount ?? 0),
    shares: 0,
    takenAt: p?.timestamp
      ? Math.floor(new Date(p.timestamp).getTime() / 1000)
      : 0,
  };
}

async function runApify(username: string, limit: number) {
  const url = `https://api.apify.com/v2/acts/${ACTOR_ID}/run-sync-get-dataset-items?token=${encodeURIComponent(APIFY_TOKEN)}&timeout=90`;
  const body = {
    directUrls: [`https://www.instagram.com/${username}/`],
    resultsType: "details",
    resultsLimit: limit,
    addParentData: false,
  };
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(110_000),
  });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(`Apify ${r.status}: ${text.slice(0, 300)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Apify returned invalid JSON");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const traceId =
    req.headers.get("x-trace-id") ||
    Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const startedAt = Date.now();
  const extra = { "X-Trace-Id": traceId };

  if (!APIFY_TOKEN) {
    return json({ error: "APIFY_API_TOKEN missing" }, 500, extra);
  }

  const accessKey = req.headers.get("x-access-key") || "";
  const fp = req.headers.get("x-device-fp") || "";
  const ok = await validateAccessKey(accessKey, fp);
  if (!ok) return json({ error: "unauthorized" }, 401, extra);

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400, extra);
  }
  const username = String(payload?.username ?? "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
  if (!username || !/^[a-z0-9._]{1,30}$/.test(username)) {
    return json({ error: "invalid_username" }, 400, extra);
  }
  const limit = Math.min(50, Math.max(12, Number(payload?.pages ?? 1) * 20));

  let items: any[];
  try {
    items = await runApify(username, limit);
  } catch (e) {
    return json(
      { error: "scraper_failed", detail: (e as Error).message },
      502,
      extra,
    );
  }

  const profileItem = items?.find((i) => i?.username || i?.fullName) ?? items?.[0];
  if (!profileItem) {
    return json({ error: "not_found" }, 404, extra);
  }

  const latest: any[] = Array.isArray(profileItem.latestPosts)
    ? profileItem.latestPosts
    : items.filter((i) => i?.shortCode);

  const allPosts = latest.map(normalizePost);
  const reels = allPosts.filter((p) => !!p.videoUrl);
  const posts = allPosts;

  const result = {
    username,
    profile: {
      username: String(profileItem.username ?? username),
      fullName: String(profileItem.fullName ?? ""),
      bio: String(profileItem.biography ?? ""),
      avatarUrl: String(
        profileItem.profilePicUrlHD ?? profileItem.profilePicUrl ?? "",
      ),
      isVerified: !!profileItem.verified,
      followers: Number(profileItem.followersCount ?? 0),
      following: Number(profileItem.followsCount ?? 0),
      postsCount: Number(profileItem.postsCount ?? allPosts.length),
      externalUrl: String(profileItem.externalUrl ?? ""),
      category: String(profileItem.businessCategoryName ?? ""),
    },
    posts,
    reels,
    highlights: [],
    profileOk: true,
    postsOk: posts.length > 0,
    reelsOk: reels.length > 0,
    highlightsOk: false,
    postsHasMore: false,
    reelsHasMore: false,
    paginated: false,
  };

  return json(result, 200, {
    ...extra,
    "x-duration-ms": String(Date.now() - startedAt),
  });
});