// Spot — Content Script for https://gemini.google.com/* (v0.2.0)
// Injects an isolated Shadow DOM Live Audit Pill, toggleable comic drawer,
// client-side Off-Limits paste/drop guardrails, live conversation:id sync,
// and local Gemini chat-to-Markdown capture.

(function () {
  if (window.__spotExtensionInjected) return;
  window.__spotExtensionInjected = true;

  let state = null;
  let drawerOpen = false;
  let bypassNextPaste = false;
  let lastUrl = location.href;
  let alertTimer = null;

  const host = document.createElement('div');
  host.id = 'spot-extension-root';
  host.style.cssText = 'all: initial; position: fixed; z-index: 2147483640; bottom: 22px; right: 22px;';
  const shadow = host.attachShadow({ mode: 'open' });

  const spotSvgUrl =
    typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL
      ? chrome.runtime.getURL('icons/spot.svg')
      : 'icons/spot.svg';

  shadow.innerHTML = `
    <style>
      :host {
        font-family: "Trebuchet MS", "Segoe UI", system-ui, sans-serif;
      }

      .spot-wrap {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 10px;
      }

      .spot-drawer {
        width: 356px;
        height: min(660px, calc(100vh - 110px));
        border: 3px solid #221c18;
        border-radius: 14px;
        background: #eadcbe;
        box-shadow: 6px 6px 0 #221c18;
        overflow: hidden;
        display: none;
        flex-direction: column;
        animation: popIn 0.16s ease-out;
      }

      .spot-drawer.open {
        display: flex;
      }

      .drawer-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 5px 10px;
        background: #221c18;
        color: #f6eed7;
        font-size: 11.5px;
        font-weight: 800;
      }

      .drawer-bar-actions {
        display: flex;
        gap: 6px;
      }

      .bar-btn {
        background: #f6eed7;
        color: #221c18;
        border: 1.5px solid #221c18;
        border-radius: 6px;
        padding: 2px 7px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
      }

      .bar-btn:hover {
        background: #fdf0c2;
      }

      .drawer-iframe {
        width: 100%;
        flex: 1;
        border: none;
        background: #eadcbe;
      }

      .spot-alert {
        max-width: 340px;
        padding: 10px 12px;
        background: #fbd9d3;
        color: #221c18;
        border: 3px solid #221c18;
        border-radius: 12px;
        box-shadow: 4px 4px 0 #221c18;
        display: none;
        flex-direction: column;
        gap: 6px;
        font-size: 12px;
        animation: popIn 0.15s ease-out;
      }

      .spot-alert.visible {
        display: flex;
      }

      .alert-title {
        font-weight: 900;
        color: #b52d1d;
        font-size: 13px;
      }

      .alert-actions {
        display: flex;
        justify-content: flex-end;
        gap: 6px;
      }

      .alert-btn {
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 800;
        border: 2px solid #221c18;
        border-radius: 7px;
        background: #fbf6e8;
        color: #221c18;
        cursor: pointer;
      }

      .alert-btn-warn {
        background: #f0bf42;
      }

      .spot-pill {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 13px 6px 8px;
        background: #fbf6e8;
        color: #221c18;
        border: 3px solid #221c18;
        border-radius: 999px;
        box-shadow: 4px 4px 0 #221c18;
        cursor: pointer;
        font-family: inherit;
        font-size: 13px;
        font-weight: 900;
        transition: transform 0.12s ease, box-shadow 0.12s ease;
        user-select: none;
      }

      .spot-pill:hover {
        transform: translate(-1px, -1px);
        box-shadow: 5px 5px 0 #221c18;
        background: #fffdf5;
      }

      .spot-pill:active {
        transform: translate(2px, 2px);
        box-shadow: 2px 2px 0 #221c18;
      }

      .spot-pill.paused {
        background: #e5dfd2;
        color: #5d534a;
      }

      .pill-avatar {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        display: block;
      }

      .pill-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        border: 1.5px solid #221c18;
        background: #58b368;
      }

      .spot-pill.paused .pill-dot {
        background: #8f877d;
      }

      @keyframes popIn {
        from {
          opacity: 0;
          transform: translateY(8px) scale(0.97);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }
    </style>

    <div class="spot-wrap">
      <div class="spot-alert" id="spotAlert" role="alert">
        <div class="alert-title" id="alertTitle"></div>
        <div id="alertBody"></div>
        <div class="alert-actions">
          <button type="button" class="alert-btn alert-btn-warn" id="allowOnceBtn"></button>
          <button type="button" class="alert-btn" id="dismissAlertBtn"></button>
        </div>
      </div>

      <div class="spot-drawer" id="spotDrawer">
        <div class="drawer-bar">
          <span id="drawerTitle"></span>
          <div class="drawer-bar-actions">
            <button type="button" class="bar-btn" id="dockSidePanelBtn"></button>
            <button type="button" class="bar-btn" id="closeDrawerBtn" title="Close">&times;</button>
          </div>
        </div>
        <iframe class="drawer-iframe" id="drawerIframe" title="Spot's Context Menu"></iframe>
      </div>

      <button type="button" class="spot-pill" id="spotPill" aria-expanded="false">
        <img class="pill-avatar" src="${spotSvgUrl}" alt="" />
        <span class="pill-dot" aria-hidden="true"></span>
        <span id="pillText">Spot</span>
      </button>
    </div>
  `;

  document.documentElement.appendChild(host);

  const pillEl = shadow.getElementById('spotPill');
  const pillTextEl = shadow.getElementById('pillText');
  const drawerEl = shadow.getElementById('spotDrawer');
  const drawerTitleEl = shadow.getElementById('drawerTitle');
  const iframeEl = shadow.getElementById('drawerIframe');
  const closeDrawerBtn = shadow.getElementById('closeDrawerBtn');
  const dockSidePanelBtn = shadow.getElementById('dockSidePanelBtn');
  const alertEl = shadow.getElementById('spotAlert');
  const alertTitleEl = shadow.getElementById('alertTitle');
  const alertBodyEl = shadow.getElementById('alertBody');
  const dismissAlertBtn = shadow.getElementById('dismissAlertBtn');
  const allowOnceBtn = shadow.getElementById('allowOnceBtn');

  // Localize Shadow DOM chrome via chrome.i18n
  alertTitleEl.textContent = SpotStore.t('alertBlockedTitle', undefined, '⛔ Spot Blocked an Off-Limits Item!');
  allowOnceBtn.textContent = SpotStore.t('alertAllowOnce', undefined, 'Allow Next Paste Once');
  dismissAlertBtn.textContent = SpotStore.t('alertGotIt', undefined, 'Got it');
  drawerTitleEl.textContent = '🐶 ' + SpotStore.t('headerTitle', undefined, "Spot's Context Menu");
  dockSidePanelBtn.textContent = SpotStore.t('drawerDockSide', undefined, 'Dock Side');
  pillEl.title = SpotStore.t('actionTitle', undefined, "Open Spot's Context Menu");

  function updatePill() {
    if (!state) return;
    pillEl.classList.toggle('paused', Boolean(state.paused));
    if (state.paused) {
      pillTextEl.textContent = SpotStore.t('pillPaused', undefined, 'Spot: Paused');
      return;
    }
    const counts = SpotStore.getSpotlightCounts(state);
    if (counts.active === 1) {
      pillTextEl.textContent = SpotStore.t('pillOneFile', undefined, 'Spot: 1 file');
    } else {
      pillTextEl.textContent = SpotStore.t('pillManyFiles', [String(counts.active)], `Spot: ${counts.active} files`);
    }
  }

  function showGuardrailAlert(reason, canAllowOnce) {
    alertBodyEl.textContent = reason;
    allowOnceBtn.style.display = canAllowOnce ? 'inline-block' : 'none';
    alertEl.classList.add('visible');
    clearTimeout(alertTimer);
    alertTimer = setTimeout(() => {
      alertEl.classList.remove('visible');
    }, 8000);
  }

  function toggleDrawer(forceOpen) {
    drawerOpen = typeof forceOpen === 'boolean' ? forceOpen : !drawerOpen;
    pillEl.setAttribute('aria-expanded', String(drawerOpen));
    drawerEl.classList.toggle('open', drawerOpen);

    if (drawerOpen) {
      syncUrlConversationId();
      const convId = SpotStore.extractConversationIdFromUrl(location.href);
      const base =
        typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL
          ? chrome.runtime.getURL('sidepanel.html')
          : 'sidepanel.html';
      const targetSrc = convId ? `${base}?conv=${encodeURIComponent(convId)}` : base;
      if (!iframeEl.src || iframeEl.src.split('?')[0] !== base) {
        iframeEl.src = targetSrc;
      }
    }
  }

  // Extract clean text/code from a Gemini message node
  function extractNodeMarkdown(node) {
    if (!node) return '';
    const clone = node.cloneNode(true);
    // Strip UI chrome buttons (copy/thumbs/menu) if inside the node
    clone.querySelectorAll('button, mat-icon, [role="toolbar"], .response-footer').forEach((el) => el.remove());

    // Format fenced code blocks cleanly
    clone.querySelectorAll('pre').forEach((pre) => {
      const code = pre.querySelector('code');
      const raw = (code ? code.innerText : pre.innerText || '').trim();
      const langClass = code?.className || '';
      const langMatch = langClass.match(/language-([a-z0-9_+-]+)/i);
      const lang = langMatch ? langMatch[1] : '';
      const replacement = document.createTextNode(`\n\`\`\`${lang}\n${raw}\n\`\`\`\n`);
      pre.replaceWith(replacement);
    });

    return (clone.innerText || clone.textContent || '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function captureGeminiChat() {
    const selectedText = (window.getSelection ? window.getSelection().toString() : '').trim();
    const convId = SpotStore.extractConversationIdFromUrl(location.href);
    const title = (document.title || 'Gemini Chat').replace(/\s*-\s*Google Gemini$/i, '').trim() || 'Gemini Chat';

    if (selectedText) {
      return {
        ok: true,
        url: location.href,
        title,
        conversationId: convId,
        selectedText,
        turns: []
      };
    }

    // Collect user & model nodes in document order
    const nodes = Array.from(
      document.querySelectorAll(
        'user-query, model-response, [data-test-id="user-query"], [data-test-id="model-response"]'
      )
    );

    const turns = [];
    const seen = new Set();

    for (const node of nodes) {
      // Avoid nested duplicates
      if (nodes.some((other) => other !== node && other.contains(node))) continue;
      const tag = node.tagName.toLowerCase();
      const testId = (node.getAttribute('data-test-id') || '').toLowerCase();
      const role = tag === 'user-query' || testId.includes('user') ? 'user' : 'model';

      const contentTarget =
        role === 'user'
          ? node.querySelector('.query-text, .user-query-text, p') || node
          : node.querySelector('message-content, .model-response-text, .markdown') || node;

      const text = extractNodeMarkdown(contentTarget);
      if (text && !seen.has(role + ':' + text.slice(0, 80))) {
        seen.add(role + ':' + text.slice(0, 80));
        turns.push({ role, text });
      }
    }

    // Fallback: grab main chat text if Gemini changed custom tags
    if (turns.length === 0) {
      const mainEl = document.querySelector('main, [role="main"]');
      const mainText = extractNodeMarkdown(mainEl);
      if (mainText) {
        turns.push({ role: 'model', text: mainText });
      }
    }

    return {
      ok: true,
      url: location.href,
      title,
      conversationId: convId,
      selectedText: '',
      turns
    };
  }

  pillEl.addEventListener('click', () => toggleDrawer());
  closeDrawerBtn.addEventListener('click', () => toggleDrawer(false));

  dockSidePanelBtn.addEventListener('click', () => {
    toggleDrawer(false);
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'OPEN_SIDE_PANEL' });
    }
  });

  dismissAlertBtn.addEventListener('click', () => {
    alertEl.classList.remove('visible');
  });

  allowOnceBtn.addEventListener('click', () => {
    bypassNextPaste = true;
    alertEl.classList.remove('visible');
  });

  // Listen for CAPTURE_CHAT from background/side panel
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message && message.type === 'CAPTURE_CHAT') {
        sendResponse(captureGeminiChat());
      }
    });
  }

  // Client-Side Off-Limits Guardrail: Paste interception
  document.addEventListener(
    'paste',
    async (event) => {
      if (!state || state.paused) return;
      if (bypassNextPaste) {
        bypassNextPaste = false;
        return;
      }

      const dt = event.clipboardData;
      if (!dt) return;

      const text = dt.getData('text/plain') || '';
      const fileNames = Array.from(dt.files || []).map((f) => f.name);
      const combined = [text, ...fileNames].filter(Boolean).join('\n');
      if (!combined) return;

      const hit = SpotStore.checkOffLimitsMatch(state, combined);
      if (hit) {
        event.preventDefault();
        event.stopImmediatePropagation();
        showGuardrailAlert(
          `${hit.reason}. Paste was stopped so it doesn't enter Gemini chat.`,
          true
        );
        SpotStore.appendLog(state, 'block', `Blocked paste on Gemini: ${hit.reason}`);
        await SpotStore.saveState(state);
      }
    },
    true
  );

  // Client-Side Off-Limits Guardrail: Drag-and-drop file check
  document.addEventListener(
    'drop',
    async (event) => {
      if (!state || state.paused) return;
      const files = Array.from(event.dataTransfer?.files || []);
      if (!files.length) return;

      for (const f of files) {
        const hit = SpotStore.checkOffLimitsMatch(state, f.name);
        if (hit) {
          event.preventDefault();
          event.stopImmediatePropagation();
          showGuardrailAlert(
            `${hit.reason} (file "${f.name}"). Drag-and-drop upload was blocked.`,
            false
          );
          SpotStore.appendLog(state, 'block', `Blocked dropped file "${f.name}": ${hit.reason}`);
          await SpotStore.saveState(state);
          return;
        }
      }
    },
    true
  );

  // Client-Side Off-Limits Guardrail: <input type="file"> check
  document.addEventListener(
    'change',
    async (event) => {
      if (!state || state.paused) return;
      const target = event.target;
      if (!target || target.tagName !== 'INPUT' || target.type !== 'file') return;
      const files = Array.from(target.files || []);
      for (const f of files) {
        const hit = SpotStore.checkOffLimitsMatch(state, f.name);
        if (hit) {
          showGuardrailAlert(
            `Heads up! "${f.name}" matched ${hit.reason}. Remove it from the chat input before sending.`,
            false
          );
          SpotStore.appendLog(state, 'block', `Warned on attached file "${f.name}": ${hit.reason}`);
          await SpotStore.saveState(state);
          return;
        }
      }
    },
    true
  );

  async function syncUrlConversationId() {
    if (!state) return;
    const convId = SpotStore.extractConversationIdFromUrl(location.href);
    if ((state.activeConversationId || '') !== convId) {
      state.activeConversationId = convId;
      await SpotStore.saveState(state);
    }
  }

  // Watch SPA navigation on Gemini (catches /app -> /app/<id> right after first message)
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      syncUrlConversationId();
    }
  }, 1000);

  window.addEventListener('popstate', syncUrlConversationId);

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[SpotStore.STORAGE_KEY]?.newValue) {
        state = changes[SpotStore.STORAGE_KEY].newValue;
        updatePill();
      }
    });
  }

  async function boot() {
    state = await SpotStore.loadState();
    await syncUrlConversationId();
    updatePill();
  }

  boot();
})();
