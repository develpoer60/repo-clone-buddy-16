import { useEffect, useState } from "react";
import { fetchInstagramData, proxyIgImage } from "@/lib/instagramApi";

export const DISCOVER_USERNAMES = [
  "selenagomez",
  "therock",
  "kyliejenner",
  "arianagrande",
  "kimkardashian",
  "mrbeast",
  "realdonaldtrump",
  "cristiano",
  "leomessi",
  "theclips.agency",
  "getclipify",
  "jannatzubair29",
  "anushkasen0408",
  "bhuvan.bam22",
  "avneetkaur_13",
  "mostlysane",
  "lelepons",
  "ashishchanchlani",
  "barkhasingh03",
  "ahsaaschanna_",
];

// Cached records contain short-lived signed CDN URLs. Keeping this cache for a
// year made story/profile images permanently broken after the signatures
// expired. The version bump immediately drops those stale records on devices.
const CACHE_KEY = "discover_feed_v5_celebs";
const CACHE_TTL_MS = 30 * 60 * 1000;

export interface DiscoverProfile {
  username: string;
  fullName: string;
  avatar: string;
  isVerified: boolean;
}

export interface DiscoverPost {
  id: string;
  profile: DiscoverProfile;
  caption: string;
  thumbnail: string;
  videoUrl?: string;
  likes: number;
  comments: number;
  views: number;
  takenAt: number;
  timeAgo: string;
}

export interface DiscoverReel extends DiscoverPost {
  videoUrl: string;
}

interface DiscoverCache {
  fetchedAt: number;
  posts: DiscoverPost[];
  reels: DiscoverReel[];
}

const timeAgo = (takenAt: number): string => {
  if (!takenAt) return "recently";
  const ms = Date.now() - takenAt * (takenAt < 1e12 ? 1000 : 1);
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  const d = Math.floor(s / 86400);
  if (d < 7) return `${d}d`;
  if (d < 30) return `${Math.floor(d / 7)}w`;
  return `${Math.floor(d / 30)}mo`;
};

const seededShuffle = <T,>(arr: T[], seed: number): T[] => {
  const a = arr.slice();
  let s = (seed | 0) || 1;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s & 0x7fffffff) / 2147483647;
  };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const dailySeed = (): number => {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
};

const synthViews = (likes: number, seed: number): number => {
  if (likes <= 0) return 1200 + (seed % 800);
  const mult = 8 + (seed % 7);
  return Math.round(likes * mult);
};

// Run at most N background scrapes at once so user-initiated clones are never
// starved by the browser's per-origin connection limit.
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = { status: "fulfilled", value: await fn(items[i], i) };
      } catch (reason) {
        out[i] = { status: "rejected", reason };
      }
    }
  });
  await Promise.all(workers);
  return out;
}

/** Extracts posts/reels for a single scraped account. */
function extractAccount(
  d: any,
  i: number,
): { posts: DiscoverPost[]; reels: DiscoverReel[] } {
  const posts: DiscoverPost[] = [];
  const reels: DiscoverReel[] = [];
  const p = d?.profile;
  if (!p?.username) return { posts, reels };
  const profile: DiscoverProfile = {
    username: p.username,
    fullName: p.fullName || p.username,
    avatar: proxyIgImage(p.avatarUrl) || p.avatarUrl || "",
    isVerified: !!p.isVerified,
  };

  (d.posts ?? []).forEach((m: any, idx: number) => {
    const thumb = proxyIgImage(m.thumbnail) || m.thumbnail;
    if (!thumb) return;
    const likes = Math.max(0, Number(m.likes) || 0);
    const rawViews = Math.max(0, Number(m.views) || 0);
    const views = rawViews > 0 ? rawViews : synthViews(likes, i * 31 + idx);
    posts.push({
      id: `${profile.username}_p_${m.id || m.code || idx}`,
      profile,
      caption: m.caption || "",
      thumbnail: thumb,
      videoUrl: m.videoUrl ? proxyIgImage(m.videoUrl) || m.videoUrl : undefined,
      likes,
      comments: Math.max(0, Number(m.comments) || 0),
      views,
      takenAt: Number(m.takenAt) || 0,
      timeAgo: timeAgo(Number(m.takenAt) || 0),
    });
  });

  (d.reels ?? []).forEach((m: any, idx: number) => {
    const videoUrl = m.videoUrl ? proxyIgImage(m.videoUrl) || m.videoUrl : "";
    if (!videoUrl) return;
    const thumb = proxyIgImage(m.thumbnail) || m.thumbnail || "";
    const likes = Math.max(0, Number(m.likes) || 0);
    const rawViews = Math.max(0, Number(m.views) || 0);
    const views = rawViews > 0 ? rawViews : synthViews(likes, i * 53 + idx);
    reels.push({
      id: `${profile.username}_r_${m.id || m.code || idx}`,
      profile,
      caption: m.caption || "",
      thumbnail: thumb,
      videoUrl,
      likes,
      comments: Math.max(0, Number(m.comments) || 0),
      views,
      takenAt: Number(m.takenAt) || 0,
      timeAgo: timeAgo(Number(m.takenAt) || 0),
    });
  });

  return { posts, reels };
}

async function fetchDiscoverData(
  onPartial?: (snapshot: DiscoverCache) => void,
): Promise<DiscoverCache> {
  const posts: DiscoverPost[] = [];
  const reels: DiscoverReel[] = [];

  await mapLimit(DISCOVER_USERNAMES, 4, async (u, i) => {
    try {
      const d = await fetchInstagramData(u, "all", {
        pages: 1,
        background: true,
      });
      const part = extractAccount(d, i);
      if (!part.posts.length && !part.reels.length) return;
      posts.push(...part.posts);
      reels.push(...part.reels);
      // Emit as soon as the first account lands so the UI never waits for all.
      onPartial?.({ fetchedAt: Date.now(), posts: [...posts], reels: [...reels] });
    } catch (e: any) {
      console.warn("[discover] fail", u, e?.message);
    }
  });

  return { fetchedAt: Date.now(), posts, reels };
}

let inflight: Promise<DiscoverCache> | null = null;

export function loadDiscover(force = false): Promise<DiscoverCache> {
  if (!force) {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const cached: DiscoverCache = JSON.parse(raw);
        if (
          cached &&
          Date.now() - cached.fetchedAt < CACHE_TTL_MS &&
          (cached.posts?.length || cached.reels?.length)
        ) {
          return Promise.resolve(cached);
        }
      }
    } catch {}
  }
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const data = await fetchDiscoverData();
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
      } catch {}
      return data;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export function useDiscoverFeed() {
  const [posts, setPosts] = useState<DiscoverPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const d = await loadDiscover();
        if (cancelled) return;
        setPosts(seededShuffle(d.posts, dailySeed()));
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Failed to load feed");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { posts, loading, error };
}

export function useDiscoverReels() {
  const [reels, setReels] = useState<DiscoverReel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const d = await loadDiscover();
        if (cancelled) return;
        setReels(seededShuffle(d.reels, dailySeed() + 7));
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Failed to load reels");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { reels, loading, error };
}

// ─── Stories ────────────────────────────────────────────────────────────────
export interface DiscoverStory {
  id: string;
  username: string;
  avatar: string;
  hasStory: true;
  isVerified?: boolean;
}

const STORIES_CACHE_KEY = "discover_stories_v4_celebs";

interface StoriesCache {
  fetchedAt: number;
  stories: DiscoverStory[];
}

const buildStoriesFromCache = (cache: DiscoverCache): DiscoverStory[] => {
  const byUser = new Map<string, DiscoverStory>();
  const collect = (profile: DiscoverProfile) => {
    const u = profile.username.toLowerCase();
    if (byUser.has(u)) return;
    byUser.set(u, {
      id: `story_${u}`,
      username: profile.username,
      avatar: profile.avatar,
      hasStory: true,
      isVerified: profile.isVerified,
    });
  };
  cache.posts.forEach((p) => collect(p.profile));
  cache.reels.forEach((r) => collect(r.profile));
  // Preserve curated order when possible
  const orderIdx = new Map(
    DISCOVER_USERNAMES.map((u, i) => [u.toLowerCase(), i] as const),
  );
  return Array.from(byUser.values()).sort(
    (a, b) =>
      (orderIdx.get(a.username.toLowerCase()) ?? 99) -
      (orderIdx.get(b.username.toLowerCase()) ?? 99),
  );
};

async function loadDiscoverStories(): Promise<DiscoverStory[]> {
  try {
    const raw = localStorage.getItem(STORIES_CACHE_KEY);
    if (raw) {
      const cached: StoriesCache = JSON.parse(raw);
      if (
        cached &&
        Date.now() - cached.fetchedAt < CACHE_TTL_MS &&
        cached.stories?.length
      ) {
        return cached.stories;
      }
    }
  } catch {}

  const data = await loadDiscover();
  const stories = buildStoriesFromCache(data);
  try {
    localStorage.setItem(
      STORIES_CACHE_KEY,
      JSON.stringify({ fetchedAt: Date.now(), stories } satisfies StoriesCache),
    );
  } catch {}
  return stories;
}

export function useDiscoverStories() {
  const [stories, setStories] = useState<DiscoverStory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const all = await loadDiscoverStories();
        if (cancelled) return;
        setStories(seededShuffle(all, dailySeed() + 13));
      } catch (e) {
        console.warn("[discover] stories failed", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { stories, loading };
}