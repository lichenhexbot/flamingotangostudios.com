// Spot — Background Service Worker (Manifest V3, v0.2.0)
// Opens the Chrome Side Panel on toolbar click, syncs badge count & active Gemini conversation:id,
// and bridges Save Chat (.md) requests to the active Gemini tab.

const STORAGE_KEY = 'spotStateV1';

function extractConvId(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const u = new URL(url);
    if (!u.hostname.includes('gemini.google.com')) return '';
    const appMatch = u.pathname.match(/\/app\/([A-Za-z0-9_-]{4,})/);
    if (appMatch) return `conversation:${appMatch[1]}`;
    const gemMatch = u.pathname.match(/\/gem\/[^/]+\/([A-Za-z0-9_-]{4,})/);
    if (gemMatch) return `conversation:${gemMatch[1]}`;
    const shareMatch = u.pathname.match(/\/share\/([A-Za-z0-9_-]{4,})/);
    if (shareMatch) return `conversation:${shareMatch[1]}`;
  } catch (_) {}
  return '';
}

async function syncBadge() {
  try {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    const state = data[STORAGE_KEY];
    if (!state) {
      await chrome.action.setBadgeText({ text: '2' });
      await chrome.action.setBadgeBackgroundColor({ color: '#5CB85C' });
      return;
    }

    if (state.paused) {
      await chrome.action.setBadgeText({ text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ color: '#8A8178' });
      return;
    }

    const activeCount = (state.items || [])
      .filter((item) => item.tier === 'look' && item.kind !== 'rule')
      .reduce((acc, item) => acc + (item.kind === 'folder' && Array.isArray(item.children) ? item.children.length : 1), 0);

    await chrome.action.setBadgeText({ text: activeCount > 0 ? String(activeCount) : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#5CB85C' });
  } catch (err) {
    console.warn('[Spot] Badge sync error:', err);
  }
}

async function syncActiveTabConvId(url) {
  try {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    const state = data[STORAGE_KEY];
    if (!state) return;
    const nextConv = extractConvId(url || '');
    if ((state.activeConversationId || '') !== nextConv) {
      state.activeConversationId = nextConv;
      await chrome.storage.local.set({ [STORAGE_KEY]: state });
    }
  } catch (_) {}
}

chrome.runtime.onInstalled.addListener(async () => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
  await syncBadge();
});

chrome.runtime.onStartup.addListener(syncBadge);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) {
    syncBadge();
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await syncActiveTabConvId(tab?.url || '');
  } catch (_) {}
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url && tab?.active) {
    await syncActiveTabConvId(changeInfo.url);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return;

  if (message.type === 'OPEN_SIDE_PANEL') {
    const windowId = sender?.tab?.windowId;
    if (chrome.sidePanel && chrome.sidePanel.open && windowId !== undefined) {
      chrome.sidePanel
        .open({ windowId })
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
      return true;
    }
    sendResponse({ ok: false, error: 'sidePanel API unavailable' });
    return;
  }

  if (message.type === 'GET_ACTIVE_TAB_INFO') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      sendResponse({
        tabId: tab?.id ?? null,
        url: tab?.url || '',
        title: tab?.title || ''
      });
    });
    return true;
  }

  if (message.type === 'CAPTURE_ACTIVE_CHAT') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || tab.id === undefined) {
        sendResponse({ ok: false, reason: 'no-active-tab' });
        return;
      }
      chrome.tabs.sendMessage(tab.id, { type: 'CAPTURE_CHAT' }, (resp) => {
        if (chrome.runtime.lastError || !resp) {
          sendResponse({
            ok: false,
            reason: 'not-gemini-tab',
            url: tab.url || '',
            title: tab.title || ''
          });
          return;
        }
        sendResponse(resp);
      });
    });
    return true;
  }
});
