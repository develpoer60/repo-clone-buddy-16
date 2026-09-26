# Edit save and thumbnail fix

## Changes
- Make Reel edit save wait for permanent media persistence before closing, and show failure instead of reporting a false success.
- Preserve the edited reel by stable media identity so sorting or cloned-content refreshes cannot save into the wrong item.
- Ensure uploaded thumbnails always use a permanent URL; do not retain temporary blob/base64 values that disappear after reload.
- Use the same resilient thumbnail renderer in the Profile grid and Professional Dashboard, with video-frame fallback when an image URL fails.
- Refresh both Profile and Insights immediately after a successful edit.

## Validation
- Edit a reel thumbnail and values, press Done, reload, and verify the same reel retains them.
- Confirm thumbnails render in the Profile grid and “Top content by views”.
- Check desktop and phone-sized layouts, runtime errors, and the app build.

## Technical details
- Keep overrides keyed by `sourceId` with index only as a fallback.
- Propagate persistence success/failure through the edit modal instead of closing optimistically.
- Avoid storing oversized inline media in browser storage.
