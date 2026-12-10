// Quote funnel video introduction (Randy, November 2026, v1.2): a short
// portrait (9:16) video message that opens over the pricing results right
// after SEE MY RATES, plays once per quote session and closes itself when it
// ends (src/scripts/quote-intro.ts; markup in QuoteFunnelPage.astro).
//
// To replace the video: put the new files in public/videos/quote-intro/ under
// a NEW file name (the files are cached long-term), then change the paths and
// `id` below. No overlay code changes. Encoding (720x1280, about 20-30 s):
//   ffmpeg -i in.mov -vf scale=720:1280 -c:v libx264 -profile:v high -level 4.0 -pix_fmt yuv420p -preset slow -crf 26 -maxrate 550k -bufsize 1100k -g 60 -keyint_min 30 -c:a aac -b:a 96k -movflags +faststart out.mp4
// (keep the MP4 small, about 2 MB: the funnel downloads it in full while the
// visitor answers the questions; src/scripts/quote-intro.ts warm())
//   ffmpeg -i out.mp4 -c:v libvpx-vp9 -b:v 0 -crf 36 -row-mt 1 -c:a libopus -b:a 64k out.webm
//   ffmpeg -ss 0.2 -i out.mp4 -frames:v 1 -q:v 5 out.jpg
// plus a WebVTT captions file with the exact spoken words.
// Leaving `mp4` empty turns the overlay off (nothing is rendered).
export const QUOTE_INTRO = {
  /** Sent to GA4 as video_id (letters, digits, hyphens). */
  // Automatic quote video V3.0 (Randy, December 2026): "Let Me Do My Job"
  // (41.3 s, 1080x1920 H.264/AAC, 28.1 MB) encoded with the recipe above:
  // 720x1280 H.264 High, AAC 96 kbps, faststart, 3.41 MB MP4, 4.03 MB WebM.
  // No burned-in text; captions (line:80%) transcribed from the audio.
  // Replaced randy-intro-v3 (24.2 s).
  // V3.1 (Randy, December 2026): the same recording with the phone number and URL burned in
  // (randy-intro-v5; source 19.5 MB, MP4 3.42 MB, WebM 4.20 MB); same audio and captions.
  // Quote video V4.0 (Randy, December 2026): "Get Custom Proposal - 5K-25K" (20.5 s, 1080x1920
  // H.264/AAC, 19.7 MB) encoded with the recipe above: MP4 1.71 MB, WebM 2.13 MB; captions
  // (line:80%) transcribed from the audio. Replaced randy-intro-v6. The overlay opens five
  // seconds after the results show (OPEN_DELAY_MS in src/scripts/quote-intro.ts).
  id: 'randy-intro-v6',
  mp4: '/videos/quote-intro/randy-intro-v6.mp4',
  webm: '/videos/quote-intro/randy-intro-v6.webm',
  captions: '/videos/quote-intro/randy-intro-v6.vtt',
  poster: '/videos/quote-intro/randy-intro-v6.jpg',
  /** The dialog's accessible name. */
  label: 'Video message from Funeral Funds',
} as const;
