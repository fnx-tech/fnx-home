# video

The video engine (id `video`, order 30): a muted, looping, inline video behind the page. On or off only: `usesColourMode` is false, so there is no light and dark variant.

## Settings

`{ current?, videos }`, version 1. `videos` are the visitor's own files in the file area. `current` is the id of one of them, or the id of a listed video (`motionbgs:<page>`); a listed id takes precedence, else the current own video, else the first.

The dialog shows, top to bottom:

1. **Picked from motionbgs.com**: a tile per listed video, its poster; while the pointer is over a tile (or pressing it) the video plays in its place, unless motion is reduced. A tile opens the preview panel: the video, Play/Pause, a timeline `Slider` bound to the video's `currentTime` (dragging seeks), the time, the file size, **Use as background**, **Download** (the video's page on motionbgs.com, new tab, `rel="noopener"`) and the credit. With a listed video in use and no panel open, its title and the credit show under the tiles.
2. **Your videos**: the visitor's files as still tiles, and Remove.
3. **Add a video**: the file pick (MP4) and the link to motionbgs.com.

## The list (`motionbgs.ts`)

Twelve calm nature loops from https://motionbgs.com/tag:nature/: title in English and Arabic, page, MP4, poster and size. Every address was read from the video's page on 2026-10-22: the MP4 is the 960x540 file their own page plays (`/media/<n>/<page>.960x540.mp4`, 0.1 to 3.2 MB), not the HD or 4K download (`/dl/hd/<n>/`, about 30 MB, counted by their site as a download). The poster is their 960x540 picture (`/i/c/960x540/media/...`).

We point to their files and copy nothing. The credit "Video: motionbgs.com" links to the video's page wherever a listed video is in use in the dialog (the preview panel and under the tiles). The page background itself carries no credit (the layer is `aria-hidden` and never takes a pointer); instead the footer strip shows "Background video: motionbgs.com" linked to the video's page while a listed video is active (`videoCreditPage` in `motionbgs.ts`).

## Outside address (FT-C5)

`VIDEO_OUTSIDE` in `motionbgs.ts`: https://motionbgs.com, its video files and posters, contacted when the visitor picks or uses a listed video, and while the picker shows its posters. The background engine contract has no `outside` field yet, so nothing reads it.

## Reduced motion

Unchanged: the video in use never starts (an own video shows its first frame, a listed one its poster), and the tile and dialog previews stay still. The preview panel's Play still plays on request.
