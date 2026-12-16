// Phase X: routes lab messages only. Phase 7 rewrites this as the production router.
import { serve } from '../lab/rpc';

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
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  // The panel exists only on YouTube watch pages (SECURITY §10); off by default, on per tab.
  void browser.sidePanel.setOptions({ enabled: false });
  browser.tabs.onUpdated.addListener((tabId, _info, tab) => {
    void browser.sidePanel.setOptions({ tabId, path: 'lab.html', enabled: isWatch(tab.url) });
  });
  serve('lab:', {
    'lab:ensure-offscreen': () => ensureOffscreen(),
  });
});
