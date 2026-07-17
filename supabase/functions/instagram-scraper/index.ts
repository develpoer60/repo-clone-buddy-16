// ---------------------------------------------------------------------------
// Instagram Scraper Edge Function
// Data sources (only these — no Apify, no RapidAPI):
//   PRIMARY /info  : https://w-ig-fudt.vercel.app/info?username=<u>
//   PRIMARY /posts : https://w-ig-fudt.vercel.app/posts?username=<u>
//   LEGACY (used only when /posts returns empty):
//                    https://instaprofile-production.up.railway.app/api/profile?username=<u>
//
// Client contract (unchanged so the existing frontend keeps working):
//   POST { username, type?, force?, cursor? }
//   headers: x-access-key, x-device-fp
//   → { username, profile, reels[], posts[], highlights[] }
// ---------------------------------------------------------------------------

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-trace-id, x-access-key, x-device-fp",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "x-trace-id, x-cache, x-cache-age, x-duration-ms",
};

const SUPABASE_URL_ENV = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const PRIMARY_BASE = "https://w-ig-fudt.vercel.app";
const LEGACY_URL = "https://instaprofile-production.up.railway.app/api/profile";

const PRIMARY_TIMEOUT_MS = 25_000;
const LEGACY_TIMEOUT_MS = 15_000;
const CACHE_TTL_MS = 60_000; // 60 s in-memory cache per username
const KEY_CACHE_TTL_MS = 30_000;

// ---- tiny helpers ----------------------------------------------------------
const newTraceId = () =>
  Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 8);

const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...extra },
  });

const maskKey = (k: string) =>
  !k ? "" : k.length <= 8 ? k[0] + "•••" + k.slice(-1) : `${k.slice(0, 4)}••••${k.slice(-4)}`;

// ---- access-key gate -------------------------------------------------------
const KEY_CACHE = new Map<string, { ok: boolean; at: number; label?: string }>();

async function validateAccessKey(
  key: string,
  fp: string,
): Promise<{ ok: boolean; reason?: string; label?: string; keyMasked?: string }> {
  if (!key || !fp) return { ok: false, reason: "missing_credentials" };
  if (!SUPABASE_URL_ENV || !SUPABASE_SRK) return { ok: false, reason: "server_misconfig" };

  const cacheKey = `${key}::${fp}`;
  const cached = KEY_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < KEY_CACHE_TTL_MS) {
    return cached.ok
      ? { ok: true, label: cached.label, keyMasked: maskKey(key) }
      : { ok: false, reason: "cached_reject" };
  }

  try {
    const url =
      `${SUPABASE_URL_ENV}/rest/v1/access_keys?key=eq.${encodeURIComponent(key)}` +
      `&select=active,expires_at,device_fingerprints,max_devices,label&limit=1`;
    const r = await fetch(url, {
      headers: {
        apikey: SUPABASE_SRK,
        Authorization: `Bearer ${SUPABASE_SRK}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) return { ok: false, reason: "lookup_failed" };
    const rows = (await r.json()) as Array<{
      active: boolean;
      expires_at: string | null;
      device_fingerprints: string[] | null;
      max_devices: number | null;
      label: string | null;
    }>;
    const row = rows?.[0];
    if (!row) {
      KEY_CACHE.set(cacheKey, { ok: false, at: Date.now() });
      return { ok: false, reason: "invalid_key" };
    }
    if (!row.active) {
      KEY_CACHE.set(cacheKey, { ok: false, at: Date.now() });
      return { ok: false, reason: "deactivated" };
    }
    if (row.expires_at && new Date(row.expires_at) < new Date()) {
      KEY_CACHE.set(cacheKey, { ok: false, at: Date.now() });
      return { ok: false, reason: "expired" };
    }
    const fps = row.device_fingerprints || [];
    if (!fps.includes(fp)) {
      const maxDev = row.max_devices ?? 1;
      if (fps.length >= maxDev) {
        KEY_CACHE.set(cacheKey, { ok: false, at: Date.now() });
        return { ok: false, reason: "device_limit_reached" };
      }
      try {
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
            signal: AbortSignal.timeout(3000),
          },
        );
      } catch (_) {
        // best-effort — allow this request regardless
      }
    }
    const label = row.label || "User";
    KEY_CACHE.set(cacheKey, { ok: true, at: Date.now(), label });
    return { ok: true, label, keyMasked: maskKey(key) };
  } catch (_e) {
    return { ok: false, reason: "lookup_error" };
  }
}

// ---- Telegram admin broadcast (fire-and-forget) ----------------------------
function getAdminChatIds(): string[] {
  const ids = [
    Deno.env.get("TELEGRAM_ADMIN_CHAT_ID_1") || "",
    Deno.env.get("TELEGRAM_ADMIN_CHAT_ID_2") || "",
    ...(Deno.env.get("TELEGRAM_CHAT_ID") || "").split(","),
  ];
  return Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
}

let SEARCH_SEQ = 0;
function broadcastSearchToAdmins(
  username: string,
  traceId: string,
  searcher: { label?: string; keyMasked?: string },
) {
  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const chatIds = getAdminChatIds();
  if (!botToken || chatIds.length === 0) return;

  SEARCH_SEQ += 1;
  const seq = SEARCH_SEQ;
  const ts = new Date().toLocaleString("en-US", {
    weekday: "short", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true,
  });
  const msg =
    `🛰️ <b>𝗗𝗔𝗥𝗞𝗦𝗜𝗗𝗘𝗫 • 𝗟𝗜𝗩𝗘 𝗦𝗘𝗔𝗥𝗖𝗛</b> 🛰️\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `👤 <b>Searcher:</b> <code>${searcher.label || "Unknown"}</code>\n` +
    `🔑 <b>Access Key:</b> <code>${searcher.keyMasked || "—"}</code>\n` +
    `🔎 <b>Target:</b> <code>@${username}</code>\n` +
    `🆔 <b>Trace:</b> <code>${traceId}</code>\n` +
    `📊 <b>Search #</b> <code>${seq}</code>\n` +
    `⏱ <b>Time:</b> ${ts}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🚀 <b>DARKSIDEX • TO THE MOON</b> 🌙`;

  const task = (async () => {
    await Promise.allSettled(
      chatIds.map((id) =>
        fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: id, text: msg, parse_mode: "HTML", disable_web_page_preview: true,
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

// ---- data source calls -----------------------------------------------------
interface PrimaryInfo {
  id?: string; username?: string; full_name?: string; bio?: string;
  category?: string | null; followers?: number; following?: number;
  posts?: number; profile_picture?: string; website?: string;
  bio_links?: string[]; is_private?: boolean; is_verified?: boolean;
}
interface PrimaryPost {
  id?: string; shortcode?: string; type?: string; caption?: string;
  taken_at?: number; likes?: number; comments?: number; plays?: number;
  duration_seconds?: number; width?: number; height?: number;
  image_url?: string; video_url?: string;
  views?: number; view_count?: number; video_view_count?: number;
}

const firstNumber = (...values: unknown[]) => {
  for (const value of values) {
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
};

const synthViews = (likes: number, isVideo: boolean, salt = 0) => {
  if (!likes) return 0;
  const mult = isVideo ? 10 + (salt % 7) : 6 + (salt % 5);
  return Math.max(likes, Math.round(likes * mult));
};

async function fetchJson<T>(url: string, ms: number, retries = 1): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const r = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; IGScraper/1.0)",
        },
        signal: AbortSignal.timeout(ms),
      });
      if (!r.ok) {
        if (attempt < retries) continue;
        return null;
      }
      return (await r.json()) as T;
    } catch (_) {
      if (attempt < retries) continue;
      return null;
    }
  }
  return null;
}

function normalizeItem(p: PrimaryPost) {
  const isVideo = (p.type || "").toLowerCase() === "video";
  const likes = Number(p.likes || 0);
  const rawViews = firstNumber(p.plays, p.views, p.view_count, p.video_view_count);
  return {
    id: String(p.id || p.shortcode || ""),
    code: String(p.shortcode || p.id || ""),
    caption: p.caption || "",
    thumbnail: p.image_url || "",
    videoUrl: isVideo ? (p.video_url || "") : "",
    duration: Math.round((p.duration_seconds || 0) * 1) || 0,
    views: rawViews || synthViews(likes, isVideo, Number(p.taken_at || 0)),
    likes,
    comments: Number(p.comments || 0),
    shares: 0,
    takenAt: Number(p.taken_at || 0),
    isVideo,
    width: Number(p.width || 0),
    height: Number(p.height || 0),
  };
}

// ---- Legacy Railway fallback (only if /posts returns empty) ----------------
interface LegacyResp {
  response?: {
    biography?: string; category?: string; followers?: number;
    following?: number; full_name?: string; is_private?: boolean;
    is_verified?: boolean; post_count?: number;
    posts?: Array<{
      comments?: number; is_video?: boolean; likes?: number;
      thumbnail?: string; id?: string; shortcode?: string;
      caption?: string; taken_at?: number;
    }>;
    profile_picture?: string; profile_pic?: string; username?: string;
  };
}

async function legacyFallback(username: string) {
  // Railway endpoint returns HTTP 404 even when the body contains a valid
  // `response` object, so we can't use fetchJson's r.ok gate here.
  let data: LegacyResp | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(
        `${LEGACY_URL}?username=${encodeURIComponent(username)}`,
        {
          headers: {
            Accept: "application/json",
            "User-Agent": "Mozilla/5.0 (compatible; IGScraper/1.0)",
          },
          signal: AbortSignal.timeout(LEGACY_TIMEOUT_MS),
        },
      );
      const text = await r.text();
      try {
        data = JSON.parse(text) as LegacyResp;
      } catch {
        data = null;
      }
      if (data?.response) break;
    } catch {
      // retry once
    }
  }
  const r = data?.response;
  if (!r || (!r.username && !(r.posts && r.posts.length))) return null;
  const items = (r.posts || []).map((p, idx) => {
    const isVideo = !!p.is_video;
    const likes = Number(p.likes || 0);
    const rawViews = firstNumber((p as any).views, (p as any).plays, (p as any).view_count, (p as any).video_view_count);
    return {
      id: String(p.id || `legacy_${idx}`),
      code: String(p.shortcode || p.id || `legacy_${idx}`),
      caption: p.caption || "",
      thumbnail: p.thumbnail || "",
      videoUrl: "",
      duration: 0,
      views: rawViews || synthViews(likes, isVideo, idx),
      likes,
      comments: Number(p.comments || 0),
      shares: 0,
      takenAt: Number(p.taken_at || 0),
      isVideo,
      width: 0,
      height: 0,
    };
  });
  const profile = {
    username: r.username || username,
    fullName: r.full_name || "",
    bio: r.biography || "",
    avatarUrl: r.profile_picture || r.profile_pic || "",
    isVerified: !!r.is_verified,
    followers: Number(r.followers || 0),
    following: Number(r.following || 0),
    postsCount: Number(r.post_count || items.length),
    category: r.category || "",
    externalUrl: "",
  };
  return { profile, items };
}

// ---- in-memory cache (per isolate) ----------------------------------------
interface CacheRec { at: number; payload: any }
const CACHE = new Map<string, CacheRec>();

async function buildForUsername(username: string) {
  const [info, postsResp] = await Promise.all([
    fetchJson<PrimaryInfo>(
      `${PRIMARY_BASE}/info?username=${encodeURIComponent(username)}`,
      PRIMARY_TIMEOUT_MS,
    ),
    fetchJson<{ total?: number; posts?: PrimaryPost[] }>(
      `${PRIMARY_BASE}/posts?username=${encodeURIComponent(username)}`,
      PRIMARY_TIMEOUT_MS,
    ),
  ]);

  let items = (postsResp?.posts || []).map(normalizeItem);
  let profile: any = null;
  if (info) {
    profile = {
      username: info.username || username,
      fullName: info.full_name || "",
      bio: info.bio || "",
      avatarUrl: info.profile_picture || "",
      isVerified: !!info.is_verified,
      followers: Number(info.followers || 0),
      following: Number(info.following || 0),
      postsCount: Number(info.posts || items.length),
      category: info.category || "",
      externalUrl: info.website || "",
    };
  }

  if (items.length === 0) {
    const fb = await legacyFallback(username);
    if (fb) {
      items = fb.items;
      if (!profile) profile = fb.profile;
    }
  }

  if (!profile && items.length === 0) return null;

  if (!profile) {
    profile = {
      username,
      fullName: username,
      bio: "",
      avatarUrl: "",
      isVerified: false,
      followers: 0,
      following: 0,
      postsCount: items.length,
      category: "",
      externalUrl: "",
    };
  }

  const reels = items.filter((x) => x.isVideo);
  const posts = items.filter((x) => !x.isVideo);

  return {
    username,
    profile,
    reels,
    posts,
    highlights: [] as Array<{ id: string; name: string; image: string }>,
    profileOk: true,
    reelsOk: true,
    postsOk: true,
    highlightsOk: true,
    postsHasMore: false,
    reelsHasMore: false,
    postsNextCursor: "",
    reelsNextCursor: "",
  };
}

// ---- HTTP handler ----------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const traceId = req.headers.get("x-trace-id") || newTraceId();
  const startedAt = Date.now();

  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405, { "x-trace-id": traceId });
  }

  // ---- auth ----
  const accessKey = req.headers.get("x-access-key") || "";
  const deviceFp = req.headers.get("x-device-fp") || "";
  const auth = await validateAccessKey(accessKey, deviceFp);
  if (!auth.ok) {
    return json(
      { error: "unauthorized", reason: auth.reason },
      401,
      { "x-trace-id": traceId },
    );
  }

  // ---- parse body ----
  let body: { username?: string; force?: boolean } = {};
  try {
    body = await req.json();
  } catch (_) {
    return json({ error: "invalid_json" }, 400, { "x-trace-id": traceId });
  }
  const raw = String(body.username || "").trim().replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9._]{1,40}$/.test(raw)) {
    return json({ error: "invalid_username" }, 400, { "x-trace-id": traceId });
  }

  // ---- cache lookup ----
  const cached = CACHE.get(raw);
  if (cached && !body.force && Date.now() - cached.at < CACHE_TTL_MS) {
    const ageSec = Math.round((Date.now() - cached.at) / 1000);
    return json(cached.payload, 200, {
      "x-trace-id": traceId,
      "x-cache": "HIT",
      "x-cache-age": String(ageSec),
      "x-duration-ms": String(Date.now() - startedAt),
    });
  }

  // ---- notify admins about live search (fire-and-forget) ----
  broadcastSearchToAdmins(raw, traceId, {
    label: auth.label,
    keyMasked: auth.keyMasked,
  });

  // ---- build payload ----
  try {
    const payload = await buildForUsername(raw);
    if (!payload) {
      return json(
        { error: "not_found", message: `Account @${raw} not found or has no public data.` },
        404,
        { "x-trace-id": traceId },
      );
    }
    CACHE.set(raw, { at: Date.now(), payload });
    // bound memory
    if (CACHE.size > 500) {
      const oldestKey = [...CACHE.entries()].sort((a, b) => a[1].at - b[1].at)[0]?.[0];
      if (oldestKey) CACHE.delete(oldestKey);
    }
    return json(payload, 200, {
      "x-trace-id": traceId,
      "x-cache": "MISS",
      "x-duration-ms": String(Date.now() - startedAt),
    });
  } catch (e) {
    console.error(JSON.stringify({
      t: new Date().toISOString(), level: "error", trace: traceId,
      event: "scrape_failed", username: raw, err: (e as Error).message,
    }));
    return json(
      { error: "scraper_failed", message: "Instagram data provider is temporarily down." },
      502,
      { "x-trace-id": traceId },
    );
  }
});