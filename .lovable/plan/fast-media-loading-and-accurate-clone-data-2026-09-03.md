# Fast media loading and accurate clone data

## Goal
Make videos, posts, story avatars/clips, and cloned profiles appear quickly and play smoothly, while preserving the real public engagement numbers returned for each Instagram media item.

## Implementation

### 1. Repair scraper normalization and metric matching
- Fix provider normalizers that currently reference undefined variables when reading share counts.
- Normalize views, plays, likes, comments, shares, and reposts from all known provider field variants, including nested statistics fields.
- Match the same media across providers using normalized shortcode first, then stable ID fallback, so counts and playable URLs enrich the correct reel instead of another item.
- Preserve legitimate zero values and never generate fake counts. If Instagram/public providers do not expose a private metric such as saves, shares, or reposts, show zero rather than inventing it.
- Sort every mixed result newest-first even when some timestamps are missing, without dropping newly uploaded posts.

### 2. Reduce clone waiting time
- Run usable providers concurrently and stop making a successful clone wait for slow optional enrichment.
- Return the fastest complete media/profile result, enriched with already-resolved provider data; keep strict time limits on slow fallbacks.
- Request enough media in one clone call and keep the short server cache so repeat clones open quickly.
- Deploy and verify the updated backend function.

### 3. Make video playback responsive
- Prevent video components from reloading merely because mute state changes.
- Keep only the active video playing, preload one adjacent video, and release farther decoders to avoid mobile resource congestion.
- Use direct playable video URLs first and switch to the proxy fallback only after a real media error.
- Avoid expensive always-on canvas work for profile thumbnails and use image posters whenever available.
- Correct active-reel detection and stable keys so scrolling does not restart the wrong video.

### 4. Improve Home stories and feed
- Keep cached story avatars/posters visible immediately while signed video URLs refresh in the background.
- Warm the selected story and next story without preloading the whole story bar.
- Ensure video posts render as videos on Home instead of static post images, with a poster shown until the first frame is ready.
- Remove synthetic Home/Reels engagement values and pass through actual scraped shares/reposts where available.

### 5. Validate
- Run focused tests/build checks for metric normalization, merge ordering, and timestamp handling.
- Exercise Home, stories, profile clone, profile reel scrolling, and reel detail playback in the mobile-sized preview.
- Confirm no runtime/build errors and verify that failed direct media URLs correctly switch to fallback playback.

## Technical notes
- Changes will stay within the existing React app and Lovable Cloud scraper function.
- Exact public views/likes/comments can only be as accurate as Instagram’s public/provider response. Private or unavailable metrics will not be fabricated.
