import { describe, expect, it } from "vitest";
import { mapApifyDataset } from "../../supabase/functions/instagram-scraper/apifyMapper";

describe("mapApifyDataset", () => {
  it("maps Apify profile and deduped video/photo posts", () => {
    const result = mapApifyDataset([
      {
        username: "instagram",
        fullName: "Instagram",
        biography: "Discover",
        profilePicUrlHD: "https://cdn.example/hd.jpg",
        verified: true,
        followersCount: 684236360,
        followsCount: 181,
        postsCount: 8662,
        externalUrl: "http://help.instagram.com",
        private: false,
        latestPosts: [
          {
            id: "1",
            type: "Video",
            shortCode: "DgYNo9lBlfi",
            caption: "Reel 1",
            displayUrl: "https://cdn.example/t1.jpg",
            videoUrl: "https://cdn.example/v1.mp4",
            videoDuration: 25.4,
            videoPlayCount: 12000,
            likesCount: 500,
            commentsCount: 40,
            timestamp: "2026-11-30T20:02:27.000Z",
            dimensionsWidth: 720,
            dimensionsHeight: 1280,
          },
          {
            id: "2",
            type: "Sidecar",
            shortCode: "DgIxT9JG6no",
            caption: "Photo 1",
            displayUrl: "https://cdn.example/p1.jpg",
            likesCount: 300,
            commentsCount: 10,
            timestamp: "2026-11-24T20:04:07.000Z",
          },
        ],
      },
    ], "instagram");

    expect(result?.profile.username).toBe("instagram");
    expect(result?.profile.followers).toBe(684236360);
    expect(result?.items).toHaveLength(2);
    expect(result?.items[0].isVideo).toBe(true);
    expect(result?.items[0].views).toBe(12000);
    expect(result?.items[0].duration).toBe(25);
    expect(result?.items[1].isVideo).toBe(false);
    expect(result?.items[1].src).toBe("posts");
  });

  it("returns null on empty or error dataset", () => {
    expect(mapApifyDataset([], "test")).toBeNull();
    expect(mapApifyDataset([{ error: "not_found" }], "test")).toBeNull();
  });
});