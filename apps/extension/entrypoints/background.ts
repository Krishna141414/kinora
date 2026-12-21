// Phase X: routes lab messages only. Phase 7 rewrites this as the production router.
import { call, serve } from '../lab/rpc';

const OFFSCREEN = 'lab-offscreen.html';
const isWatch = (url?: string) => !!url && /^https:\/\/www\.youtube\.com\/watch\?/.test(url);
let creating: Promise<void> | null = null; // one createDocument at a time (only one document may exist)

async function ensureOffscreen(): Promise<void> {
  const url = browser.runtime.getURL(`/${OFFSCREEN}`);
  const found = await browser.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [url] });
  if (found.length) return;
  creating ??= browser.offscreen
    .createDocument({
      url: OFFSCREEN,
      reasons: ['WORKERS', 'USER_MEDIA'],
      justification: 'Runs the speech, search and image models and Listen mode where closing the panel does not stop them.',
    })
    .finally(() => (creating = null));
  await creating;
}

export default defineBackground(() => {
  // Lab router only: a release build drops it (constant mode check), until Phase 7 writes the real one.
  if (import.meta.env.MODE !== 'development') return;
  // The icon and the shortcut both land here. open() must run inside the click, so nothing is awaited before it.
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  browser.action.onClicked.addListener((tab) => {
    if (tab.id === undefined || !isWatch(tab.url)) return;
    void browser.sidePanel.setOptions({ tabId: tab.id, path: 'lab.html', enabled: true });
    browser.sidePanel.open({ tabId: tab.id }).catch((e: unknown) => console.error('side panel did not open:', e));
  });
  // The panel exists only on YouTube watch pages (SECURITY §10); off by default, on per tab.
  void browser.sidePanel.setOptions({ enabled: false });
  browser.tabs.onUpdated.addListener((tabId, _info, tab) => {
    void browser.sidePanel.setOptions({ tabId, path: 'lab.html', enabled: isWatch(tab.url) });
  });
  serve('lab:', {
    'lab:ensure-offscreen': () => ensureOffscreen(),
    // X4/X5: a stream id for the tab's audio/video, for the offscreen document's getUserMedia.
    'lab:stream-id': async (m) => {
      if (!browser.tabCapture) throw new Error('tabCapture not granted (optional permission)');
      await ensureOffscreen();
      const tabId = Number(m.tabId);
      // A Listen or frame capture whose panel went away (closed, reloaded, or the run threw) keeps the
      // tab captured, and Chrome then refuses every new capture of it ("active stream", 2026-12-21).
      // Only one capture runs at a time, so a capture of this tab still on is that orphan: stop it.
      const held = (await browser.tabCapture.getCapturedTabs()).some((c) => c.tabId === tabId && c.status === 'active');
      if (held) await call({ type: 'off:capture-release' });
      return browser.tabCapture.getMediaStreamId({ targetTabId: tabId });
    },
    // Diagnosis (2026-12-21 "active stream" bug): Chrome's own list of tabs it is capturing for us.
    'lab:captured-tabs': async () => (browser.tabCapture ? browser.tabCapture.getCapturedTabs() : null),
    // X5: a small separate window that times its own frames (another window's smoothness).
    'lab:jank-window': async (m) => {
      if (m.close) return browser.windows.remove(Number(m.close));
      const w = await browser.windows.create({ url: browser.runtime.getURL('/lab.html?jank=1'), type: 'popup', width: 320, height: 200, left: 0, top: 0, focused: false });
      return w?.id ?? null;
    },
    // Review Focus 5: is the tab still making sound (during capture and after stopping)?
    'lab:tab-audible': async (m) => {
      const t = await browser.tabs.get(Number(m.tabId));
      return { audible: t.audible ?? null, muted: t.mutedInfo?.muted ?? null };
    },
  });
});
