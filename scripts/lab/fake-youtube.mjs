// A local stand-in for a YouTube watch page, for long Listen/frames runs on Krishna's own clips:
// the real YouTube stops playback in the automated lab Chrome after ~45 s. Served through Playwright
// routes at youtube.com addresses, so the extension runs unchanged and nothing reaches YouTube.
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from 'node:fs';

const CHUNK = 4 * 1024 * 1024;

/** The bytes to send for a Range header: at most one chunk, null if it starts past the end. */
export function byteRange(header, size, chunk = CHUNK) {
  const m = /^bytes=(\d+)-(\d*)$/.exec(header ?? 'bytes=0-');
  const start = m ? Number(m[1]) : 0;
  if (start >= size) return null;
  const asked = m?.[2] ? Number(m[2]) : size - 1;
  return { start, end: Math.min(asked, start + chunk - 1, size - 1) };
}

const sec = (t) => t.split(':').reduce((a, x) => a * 60 + Number(x.replace(',', '.')), 0);
function cues(srt) {
  return readFileSync(srt, 'utf8').replace(/\r/g, '').split(/\n{2,}/).flatMap((b) => {
    const lines = b.trim().split('\n');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) return [];
    const [start, end] = lines[i].split('-->').map((x) => sec(x.trim()));
    const text = lines.slice(i + 1).join(' ').trim();
    return text ? [{ start, end, text }] : [];
  });
}
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Runs in the page: the parts of YouTube's page and player that the lab's hook and content script use.
function pageScript(rows) {
  const id = new URLSearchParams(location.search).get('v');
  const p = document.getElementById('movie_player');
  const v = document.querySelector('video');
  document.querySelector('ytd-watch-flexy').setAttribute('video-id', id);
  const raw = rows.length ? [{ languageCode: 'en', vssId: '.en', name: { simpleText: 'English' } }] : [];
  let track = {};
  Object.assign(p, {
    getPlayerResponse: () => ({ playabilityStatus: { status: 'OK' }, captions: { playerCaptionsTracklistRenderer: { captionTracks: raw, audioTracks: [], defaultAudioTrackIndex: 0 } } }),
    getVideoData: () => ({ video_id: id }),
    getDuration: () => v.duration,
    getCurrentTime: () => v.currentTime,
    seekTo: (s) => (v.currentTime = s),
    setPlaybackRate: (r) => (v.playbackRate = r),
    setPlaybackQualityRange: () => {},
    getPlaybackQuality: () => 'local',
    loadModule: () => {},
    unloadModule: () => {},
    getOption: (_m, k) => (k === 'track' ? track : raw.map((t) => ({ languageCode: t.languageCode, vss_id: t.vssId }))),
    setOption: (_m, _k, t) => {
      track = t;
      document.querySelector('.ytp-caption-segment')?.remove();
      if (!t.languageCode) return;
      const x = new XMLHttpRequest();
      x.open('GET', `/api/timedtext?v=${id}&lang=${t.languageCode}&fmt=json3`);
      x.onload = () => p.insertAdjacentHTML('beforeend', '<span class="ytp-caption-segment">CC</span>');
      x.send();
    },
  });
  document.querySelector('ytd-video-description-transcript-section-renderer button')?.addEventListener('click', () => {
    const panel = document.createElement('ytd-engagement-panel-section-list-renderer');
    panel.setAttribute('visibility', 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED');
    panel.innerHTML = '<div id="visibility-button"><button>Close</button></div>';
    panel.querySelector('button').onclick = () => panel.remove();
    for (const r of rows) {
      const row = document.createElement('ytd-transcript-segment-renderer');
      for (const [cls, text] of [['segment-timestamp', r.time], ['segment-text', r.text]]) row.append(Object.assign(document.createElement('span'), { className: cls, textContent: text }));
      panel.append(row);
    }
    document.body.append(panel);
  });
}

/** The driver checks this title, so a run can never use the real YouTube by mistake. */
export const LOCAL_TITLE = 'Kinora local test page (not YouTube)';

const html = (rows) => `<!doctype html><meta charset="utf-8"><title>${LOCAL_TITLE}</title>
<style>body{margin:16px;font:16px system-ui}video{width:100%;max-height:75vh;background:black}.ytp-progress-bar{position:relative;height:6px;background:gray}</style>
<p>Kinora local test page. Not YouTube: this plays a clip from this laptop.</p>
<ytd-watch-flexy><div id="movie_player" class="html5-video-player"><video class="html5-main-video" src="/kinora-clip.mp4" preload="auto"></video><div class="ytp-progress-bar"></div></div></ytd-watch-flexy>
${rows.length ? '<ytd-video-description-transcript-section-renderer><button>Show transcript</button></ytd-video-description-transcript-section-renderer>' : ''}
<script>(${pageScript})(${JSON.stringify(rows).replace(/</g, '\\u003c')})</script>`;

/** Every youtube.com request of this page is answered from disk; anything unknown gets a 404. */
export async function serveFakeYouTube(page, clip) {
  // A profile that has visited YouTube keeps its service worker, which loads the real site past page.route.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Storage.clearDataForOrigin', { origin: 'https://www.youtube.com', storageTypes: 'service_workers' });
  await cdp.detach();
  const srt = clip.replace(/\.mp4$/i, '.srt');
  const list = existsSync(srt) ? cues(srt) : [];
  const rows = list.map((c) => ({ time: clock(c.start), text: c.text }));
  const json3 = JSON.stringify({ events: list.map((c) => ({ tStartMs: Math.round(c.start * 1000), dDurationMs: Math.round((c.end - c.start) * 1000), segs: [{ utf8: c.text }] })) });
  const size = statSync(clip).size;
  await page.route('https://www.youtube.com/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/watch') return route.fulfill({ contentType: 'text/html', body: html(rows) });
    if (path === '/api/timedtext') return route.fulfill({ contentType: 'application/json', body: json3 });
    if (path !== '/kinora-clip.mp4') return route.fulfill({ status: 404, body: '' });
    const r = byteRange(route.request().headers().range, size);
    if (!r) return route.fulfill({ status: 416, headers: { 'content-range': `bytes */${size}` } });
    const body = Buffer.alloc(r.end - r.start + 1);
    const fd = openSync(clip, 'r');
    try {
      readSync(fd, body, 0, body.length, r.start);
    } finally {
      closeSync(fd);
    }
    return route.fulfill({ status: 206, contentType: 'video/mp4', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${r.start}-${r.end}/${size}` }, body });
  });
}
