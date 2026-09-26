# Project architecture rules

- Persist reel edits by stable `sourceId`, using the list index only as a fallback, so cloned-media reordering cannot move edits to another reel.
- Only close media editors after permanent storage succeeds; temporary blob/base64 uploads must never be reported as saved.
- Render reel thumbnails through `VideoThumbnail` when a video URL exists so failed image URLs can fall back to a video frame.