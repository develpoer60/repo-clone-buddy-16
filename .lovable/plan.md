# Partial graph save fix

## Changes
- Stop extending a finger-drawn line beyond the point where the finger is released.
- Save untouched space after a partial stroke as empty graph data, so the visible line ends at the same position.
- Keep existing full-width drawings and the other graph line unchanged.

## Validation
- Draw a Reel Insights curve only halfway, save it, and confirm the line ends halfway.
- Reopen the editor and verify the same partial curve remains.
- Check the app build and phone-sized graph display.
