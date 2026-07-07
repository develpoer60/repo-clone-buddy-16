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

interface KeyInfo {
  label: string | null;
  razorpay_payment_id: string | null;
  telegram_chat_id: string | null;
  expires_at: string | null;
}
interface ValidationResult {
  ok: boolean;
  info?: KeyInfo;
}

async function validateAccessKey(key: string, fp: string): Promise<ValidationResult> {
  if (!key || !fp || !SUPABASE_URL_ENV || !SUPABASE_SRK) return { ok: false };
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
    if (!r.ok) return { ok: false };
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
    if (!row || !row.active) return { ok: false };
    const info: KeyInfo = {
      label: row.label,
      razorpay_payment_id: row.razorpay_payment_id,
      telegram_chat_id: row.telegram_chat_id,
      expires_at: row.expires_at,
    };
    if (row.expires_at && new Date(row.expires_at) < new Date()) return { ok: false };
    const fps = row.device_fingerprints || [];
    if (fps.includes(fp)) return { ok: true, info };
    const max = row.max_devices ?? 1;
    if (fps.length >= max) return { ok: false };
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
    return { ok: true, info };
  } catch {
    return { ok: false };
  }
}

function maskKey(k: string): string {
  if (!k) return "—";
  if (k.length <= 8) return k[0] + "•••" + k[k.length - 1];
  return `${k.slice(0, 4)}••••${k.slice(-4)}`;
}

function getAdminChatIds(): string[] {
  const ids = [
    Deno.env.get("TELEGRAM_ADMIN_CHAT_ID_1") || "",
    Deno.env.get("TELEGRAM_ADMIN_CHAT_ID_2") || "",
    ...(Deno.env.get("TELEGRAM_CHAT_ID") || "").split(","),
  ];
  return Array.from(new Set(ids.map((x) => x.trim()).filter(Boolean)));
}

let SEARCH_SEQ = 0;
function notifyAdmins(args: {
  username: string;
  traceId: string;
  accessKey: string;
  info?: KeyInfo;
  durationMs: number;
  ok: boolean;
  errMsg?: string;
  resultCount?: number;
}) {
  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const chatIds = getAdminChatIds();
  if (!botToken || chatIds.length === 0) return;

  SEARCH_SEQ += 1;
  const ts = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: true,
  });
  const who = args.info?.label || "Unknown";
  const masked = maskKey(args.accessKey);
  const pay = args.info?.razorpay_payment_id
    ? `<code>${args.info.razorpay_payment_id}</code> ✅ PAID`
    : `<i>No payment linked</i> ⚠️`;
  const tg = args.info?.telegram_chat_id
    ? `<code>${args.info.telegram_chat_id}</code>`
    : `<i>—</i>`;
  const expiry = args.info?.expires_at
    ? new Date(args.info.expires_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })
    : "Never";
  const status = args.ok
    ? `✅ <b>SUCCESS</b> · ${args.resultCount ?? 0} posts`
    : `❌ <b>FAILED</b> · ${args.errMsg ?? "unknown"}`;

  const msg =
    `🛰️ <b>𝗗𝗔𝗥𝗞𝗦𝗜𝗗𝗘𝗫 • 𝗔𝗖𝗖𝗢𝗨𝗡𝗧 𝗖𝗟𝗢𝗡𝗘</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `👤 <b>User:</b> <code>${who}</code>\n` +
    `🔑 <b>Key:</b> <code>${masked}</code>\n` +
    `💳 <b>Payment:</b> ${pay}\n` +
    `💬 <b>TG Chat:</b> ${tg}\n` +
    `⏳ <b>Expires:</b> ${expiry}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🔎 <b>Target:</b> <code>@${args.username}</code>\n` +
    `📊 <b>Status:</b> ${status}\n` +
    `⚡ <b>Duration:</b> ${args.durationMs}ms\n` +
    `🆔 <b>Trace:</b> <code>${args.traceId}</code>\n` +
    `🔢 <b>Search #</b> <code>${SEARCH_SEQ}</code>\n` +
    `⏱ <b>Time:</b> ${ts} IST\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🚀 Powered by Apify · Real-time admin sync 🌙`;

  const task = (async () => {
    await Promise.allSettled(
      chatIds.map((id) =>
        fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: id, text: msg, parse_mode: "HTML",
            disable_web_page_preview: true,
          }),
        }).catch(() => null),
      ),
    );
  })();
  // @ts-ignore EdgeRuntime is a Supabase Deno global
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) {
    // @ts-ignore
    EdgeRuntime.waitUntil(task);
  }
}

function firstUrl(...values: any[]): string {
  for (const value of values) {
    if (!value) continue;
    if (typeof value === "string" && /^https?:\/\//i.test(value)) return value;
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = firstUrl(item?.url, item?.src, item?.link, item?.videoUrl, item?.video_url, item?.displayUrl, item?.thumbnailUrl, item);
        if (found) return found;
      }
    }
    if (typeof value === "object") {
      const found = firstUrl(
        value.url,
        value.src,
        value.link,
        value.videoUrl,
        value.video_url,
        value.displayUrl,
        value.display_url,
        value.thumbnailUrl,
        value.thumbnail_url,
        value.imageUrl,
        value.image_url,
        value.candidates,
      );
      if (found) return found;
    }
  }
  return "";
}

function normalizePost(p: any) {
  const videoUrl = firstUrl(
    p?.videoUrl,
    p?.video_url,
    p?.videoUrls,
    p?.video_urls,
    p?.video?.url,
    p?.video?.videoUrl,
    p?.video?.video_url,
    p?.video?.versions,
    p?.video?.videoVersions,
    p?.video?.video_versions,
    p?.videoVersions,
    p?.video_versions,
    p?.videoResources,
    p?.video_resources,
    p?.clips?.videoUrl,
    p?.clips?.video_url,
    p?.clips?.videoVersions,
    p?.clips?.video_versions,
  );
  const thumbnail = firstUrl(p?.displayUrl, p?.display_url, p?.thumbnailUrl, p?.thumbnail_url, p?.imageUrl, p?.image_url, p?.images, p?.displayResources, p?.display_resources);
  const isVideo = p?.type === "Video" || p?.productType === "clips" || !!videoUrl || !!p?.videoViewCount || !!p?.videoPlayCount;
  return {
    id: String(p?.id ?? p?.shortCode ?? crypto.randomUUID()),
    code: String(p?.shortCode ?? ""),
    caption: String(p?.caption ?? ""),
    thumbnail,
    videoUrl: isVideo ? videoUrl : "",
    duration: Number(p?.videoDuration ?? 0),
    views: Number(
      p?.videoViewCount ??
      p?.videoPlayCount ??
      p?.playsCount ??
      p?.igPlayCount ??
      p?.viewsCount ??
      p?.viewCount ??
      p?.playCount ??
      p?.video?.viewCount ??
      p?.video?.playCount ??
      0,
    ),
    likes: Number(p?.likesCount ?? p?.likes ?? p?.likeCount ?? p?.edge_liked_by?.count ?? 0),
    comments: Number(p?.commentsCount ?? p?.comments ?? p?.commentCount ?? p?.edge_media_to_comment?.count ?? 0),
    shares: 0,
    ownerUsername: String(
      p?.ownerUsername ?? p?.owner?.username ?? p?.owner?.userName ?? p?.username ?? "",
    ),
    takenAt: p?.timestamp
      ? Math.floor(new Date(p.timestamp).getTime() / 1000)
      : 0,
  };
}

function belongsToProfile(post: any, profileUsername: string) {
  const owner = String(
    post?.ownerUsername ?? post?.owner?.username ?? post?.owner?.userName ?? post?.username ?? "",
  ).trim().toLowerCase();
  return !owner || owner === profileUsername.toLowerCase();
}

async function runApify(
  username: string,
  limit: number,
  resultsType: "details" | "posts" | "reels",
  timeoutSec = 55,
) {
  const url = `https://api.apify.com/v2/acts/${ACTOR_ID}/run-sync-get-dataset-items?token=${encodeURIComponent(APIFY_TOKEN)}&timeout=${timeoutSec}`;
  const body = {
    directUrls: [`https://www.instagram.com/${username}/`],
    resultsType,
    resultsLimit: limit,
    addParentData: true,
  };
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout((timeoutSec + 10) * 1000),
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
  const auth = await validateAccessKey(accessKey, fp);
  if (!auth.ok) return json({ error: "unauthorized" }, 401, extra);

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
  const requestType = String(payload?.type ?? "all").toLowerCase();
  const limit = Math.min(80, Math.max(20, Number(payload?.pages ?? 1) * 20));

  // Speed + complete grid strategy: `details` gives profile + the first
  // `latestPosts` batch (often only 11 items), while `posts` returns the larger
  // grid requested by the UI. Run both together for clone/search so the page is
  // not capped by Instagram's small latestPosts payload.
  let profileItems: any[] = [];
  let feedItems: any[] = [];
  const shouldFetchGrid = requestType !== "profile";
  const [detailsRes, postsRes] = await Promise.allSettled([
    runApify(username, Math.min(limit, 30), "details", 70),
    shouldFetchGrid
      ? runApify(username, limit, "posts", 70)
      : Promise.resolve([] as any[]),
  ]);
  if (detailsRes.status === "fulfilled") {
    profileItems = detailsRes.value;
  } else {
    console.warn(`[${traceId}] details failed:`, (detailsRes.reason as Error)?.message);
  }
  if (postsRes.status === "fulfilled") {
    feedItems = postsRes.value;
  } else {
    console.warn(`[${traceId}] posts supplement failed:`, (postsRes.reason as Error)?.message);
  }
  // If details failed but posts succeeded, synthesize a minimal profileItem
  // from the first post so we can still render the account instead of 502ing.
  if ((!profileItems || profileItems.length === 0) && feedItems.length > 0) {
    const first = feedItems.find((p: any) => p?.ownerUsername || p?.owner?.username) ?? feedItems[0];
    const owner = first?.owner ?? {};
    profileItems = [{
      username: first?.ownerUsername ?? owner?.username ?? username,
      fullName: owner?.fullName ?? owner?.full_name ?? "",
      biography: "",
      profilePicUrl: owner?.profilePicUrl ?? owner?.profile_pic_url ?? "",
      profilePicUrlHD: owner?.profilePicUrlHD ?? owner?.profile_pic_url_hd ?? "",
      verified: !!(owner?.verified ?? owner?.is_verified),
      followersCount: Number(owner?.followersCount ?? 0),
      followsCount: Number(owner?.followsCount ?? 0),
      postsCount: Number(owner?.postsCount ?? feedItems.length),
      externalUrl: "",
      businessCategoryName: "",
      latestPosts: [],
    }];
  }
  if ((!profileItems || profileItems.length === 0) && feedItems.length === 0) {
    const detErr = detailsRes.status === "rejected" ? (detailsRes.reason as Error)?.message : "";
    const postErr = postsRes.status === "rejected" ? (postsRes.reason as Error)?.message : "";
    notifyAdmins({
      username, traceId, accessKey, info: auth.info,
      durationMs: Date.now() - startedAt, ok: false,
      errMsg: (detErr || postErr || "scraper_failed").slice(0, 120),
    });
    return json(
      { error: "scraper_failed", detail: detErr || postErr || "Both Apify runs failed" },
      502,
      extra,
    );
  }

  const profileItem = profileItems?.find((i) => i?.username || i?.fullName) ?? profileItems?.[0];
  if (!profileItem) {
    notifyAdmins({
      username, traceId, accessKey, info: auth.info,
      durationMs: Date.now() - startedAt, ok: false, errMsg: "not_found",
    });
    return json({ error: "not_found" }, 404, extra);
  }

  const profileUsername = String(profileItem.username ?? username).trim().toLowerCase();
  if (profileUsername && profileUsername !== username) {
    notifyAdmins({
      username, traceId, accessKey, info: auth.info,
      durationMs: Date.now() - startedAt, ok: false, errMsg: `username_mismatch:${profileUsername}`,
    });
    return json({ error: "username_mismatch", actual: profileUsername }, 502, extra);
  }

  const fallbackLatest = Array.isArray(profileItem.latestPosts) ? profileItem.latestPosts : [];
  const rawLatest: any[] = [...(feedItems ?? []), ...fallbackLatest];
  // Group all source entries for the same post (it can appear in BOTH `posts`
  // and `reels` Apify datasets, often with different fields populated — e.g.
  // the `posts` row has likesCount but no play count, while the `reels` row
  // has videoPlayCount). Merge them by id/shortCode and pick the MAX of every
  // numeric field so views/likes never silently fall back to 0.
  const groups = new Map<string, any[]>();
  let anonIdx = 0;
  for (const post of rawLatest) {
    if (!belongsToProfile(post, profileUsername)) continue;
    const key = String(
      post?.id ?? post?.shortCode ?? post?.code ?? post?.url ??
      post?.displayUrl ?? post?.videoUrl ?? `__anon_${anonIdx++}`,
    );
    const list = groups.get(key) ?? [];
    list.push(post);
    groups.set(key, list);
  }
  const allPosts = Array.from(groups.values()).map((entries) => {
    const normalized = entries.map(normalizePost);
    // Merge: keep first non-empty string/url, MAX of numeric counters so the
    // entry that actually carried the public count wins.
    const merged = normalized.reduce((acc, cur) => {
      acc.id = acc.id || cur.id;
      acc.code = acc.code || cur.code;
      acc.caption = acc.caption || cur.caption;
      acc.thumbnail = acc.thumbnail || cur.thumbnail;
      acc.videoUrl = acc.videoUrl || cur.videoUrl;
      acc.ownerUsername = acc.ownerUsername || cur.ownerUsername;
      acc.duration = Math.max(acc.duration || 0, cur.duration || 0);
      acc.views = Math.max(acc.views || 0, cur.views || 0);
      acc.likes = Math.max(acc.likes || 0, cur.likes || 0);
      acc.comments = Math.max(acc.comments || 0, cur.comments || 0);
      acc.shares = Math.max(acc.shares || 0, cur.shares || 0);
      acc.takenAt = Math.max(acc.takenAt || 0, cur.takenAt || 0);
      return acc;
    });
    return merged;
  });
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

  notifyAdmins({
    username, traceId, accessKey, info: auth.info,
    durationMs: Date.now() - startedAt, ok: true,
    resultCount: allPosts.length,
  });

  return json(result, 200, {
    ...extra,
    "x-duration-ms": String(Date.now() - startedAt),
  });
});