export interface MappedApifyProfile {
  username: string;
  fullName: string;
  bio: string;
  avatarUrl: string;
  isVerified: boolean;
  followers: number;
  following: number;
  postsCount: number;
  category: string;
  externalUrl: string;
  isPrivate: boolean;
}

export interface MappedApifyItem {
  id: string;
  code: string;
  caption: string;
  thumbnail: string;
  videoUrl: string;
  duration: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  reposts: number;
  takenAt: number;
  isVideo: boolean;
  width: number;
  height: number;
  src: "reels" | "posts";
}

function str(...vals: unknown[]): string {
  for (const v of vals) {
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function num(...vals: unknown[]): number {
  for (const v of vals) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return Math.round(n);
  }
  return 0;
}

function parseTakenAt(ts: unknown): number {
  if (typeof ts === "number" && Number.isFinite(ts) && ts > 0) {
    return ts < 1e12 ? Math.round(ts * 1000) : Math.round(ts);
  }
  if (typeof ts === "string" && ts.trim()) {
    const parsed = Date.parse(ts);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

export function mapApifyProfile(raw: any, fallbackUsername: string): MappedApifyProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const username = str(raw.username, fallbackUsername);
  if (!username) return null;
  const extUrl = str(
    raw.externalUrl,
    Array.isArray(raw.externalUrls) ? raw.externalUrls[0]?.url : "",
  );
  return {
    username,
    fullName: str(raw.fullName),
    bio: str(raw.biography),
    avatarUrl: str(raw.profilePicUrlHD, raw.profilePicUrl),
    isVerified: !!raw.verified,
    followers: num(raw.followersCount),
    following: num(raw.followsCount),
    postsCount: num(raw.postsCount),
    category: str(raw.businessCategoryName),
    externalUrl: extUrl,
    isPrivate: !!raw.private,
  };
}

export function mapApifyItem(p: any, idx: number): MappedApifyItem {
  const type = String(p?.type || "").toLowerCase();
  const videoUrl = str(p?.videoUrl);
  const isVideo = type === "video" || Boolean(videoUrl);
  const thumbnail = str(
    p?.displayUrl,
    Array.isArray(p?.images) ? p.images[0] : "",
  );
  const code = str(p?.shortCode, p?.code, String(p?.id ?? "")) || `apify_post_${idx}`;
  return {
    id: str(String(p?.id ?? ""), code),
    code,
    caption: str(p?.caption),
    thumbnail,
    videoUrl,
    duration: Math.round(Number(p?.videoDuration || 0)) || 0,
    views: num(p?.videoPlayCount, p?.videoViewCount, p?.playCount, p?.viewCount),
    likes: num(p?.likesCount),
    comments: num(p?.commentsCount),
    shares: num(p?.sharesCount),
    reposts: num(p?.repostsCount),
    takenAt: parseTakenAt(p?.timestamp),
    isVideo,
    width: Math.round(Number(p?.dimensionsWidth || p?.originalWidth || 0)) || 0,
    height: Math.round(Number(p?.dimensionsHeight || p?.originalHeight || 0)) || 0,
    src: isVideo ? "reels" : "posts",
  };
}

export function mapApifyDataset(dataset: unknown, fallbackUsername: string) {
  const rows = Array.isArray(dataset) ? dataset : [];
  const first = rows[0];
  if (!first || typeof first !== "object" || (first as any).error) return null;
  const profile = mapApifyProfile(first, fallbackUsername);
  if (!profile) return null;
  const rawPosts = [
    ...(Array.isArray((first as any).latestPosts) ? (first as any).latestPosts : []),
    ...(Array.isArray((first as any).latestIgtvVideos) ? (first as any).latestIgtvVideos : []),
  ];
  const seen = new Set<string>();
  const items: MappedApifyItem[] = [];
  for (let i = 0; i < rawPosts.length; i++) {
    const item = mapApifyItem(rawPosts[i], i);
    if (!item.code || seen.has(item.code)) continue;
    seen.add(item.code);
    items.push(item);
  }
  return { profile, items };
}