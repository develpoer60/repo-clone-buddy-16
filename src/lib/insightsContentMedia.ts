interface ReelMedia {
  sourceId?: string;
  thumbnail?: string;
  videoUrl?: string;
}

/** Refill transient media from the current reel, without disturbing saved stats. */
export function refillContentMedia<T extends ReelMedia>(items: T[], reels: ReelMedia[]): (T & ReelMedia)[] {
  const byId = new Map(reels.filter((reel) => reel.sourceId).map((reel) => [reel.sourceId, reel]));
  return items.map((item, index) => {
    const reel = item.sourceId ? byId.get(item.sourceId) : reels[index];
    return {
      ...item,
      sourceId: item.sourceId || reel?.sourceId,
      thumbnail: reel?.thumbnail || item.thumbnail || "",
      videoUrl: reel?.videoUrl || item.videoUrl,
    };
  });
}