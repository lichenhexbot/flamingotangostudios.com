// Spot — Side Panel & Drawer Controller (v0.4.0, 100% local, zero external requests)

(function () {
  const MAX_FILE_BYTES = 256 * 1024;          // 256 KB per text file
  const MAX_FOLDER_FILES = 35;                // Max text files per folder item
  const MAX_FOLDER_TOTAL_BYTES = 1500 * 1024; // 1.5 MB total text per folder

  let state = null;
  let pendingSecretAction = null;
  let toastTimer = null;

  const el = {
    appRoot: document.getElementById('appRoot'),
    liveCountPill: document.getElementById('liveCountPill'),
    convIdBtn: document.getElementById('convIdBtn'),
    convIdText: document.getElementById('convIdText'),
    editConvBtn: document.getElementById('editConvBtn'),
    convEditForm: document.getElementById('convEditForm'),
    convEditInput: document.getElementById('convEditInput'),
    convAutoBtn: document.getElementById('convAutoBtn'),
    convCancelBtn: document.getElementById('convCancelBtn'),
    pauseToggleBtn: document.getElementById('pauseToggleBtn'),
    pauseToggleText: document.getElementById('pauseToggleText'),
    pauseSubtext: document.getElementById('pauseSubtext'),
    secretGuardBtn: document.getElementById('secretGuardBtn'),
    sampleBanner: document.getElementById('sampleBanner'),
    clearSamplesBtn: document.getElementById('clearSamplesBtn'),
    addFileBtn: document.getElementById('addFileBtn'),
    addFolderBtn: document.getElementById('addFolderBtn'),
    addRuleBtn: document.getElementById('addRuleBtn'),
    ruleForm: document.getElementById('ruleForm'),
    ruleInput: document.getElementById('ruleInput'),
    cancelRuleBtn: document.getElementById('cancelRuleBtn'),
    hiddenFileInput: document.getElementById('hiddenFileInput'),
    hiddenFolderInput: document.getElementById('hiddenFolderInput'),
    permissionList: document.getElementById('permissionList'),
    saveChatMdBtn: document.getElementById('saveChatMdBtn'),
    copyContextBtn: document.getElementById('copyContextBtn'),
    exportZipBtn: document.getElementById('exportZipBtn'),
    openLogBtn: document.getElementById('openLogBtn'),
    logCountBadge: document.getElementById('logCountBadge'),
    mainView: document.getElementById('mainView'),
    logView: document.getElementById('logView'),
    logList: document.getElementById('logList'),
    clearLogBtn: document.getElementById('clearLogBtn'),
    backFromLogBtn: document.getElementById('backFromLogBtn'),
    secretModal: document.getElementById('secretModal'),
    secretFindingsList: document.getElementById('secretFindingsList'),
    secretExcludeBtn: document.getElementById('secretExcludeBtn'),
    secretCancelBtn: document.getElementById('secretCancelBtn'),
    secretProceedBtn: document.getElementById('secretProceedBtn'),
    toast: document.getElementById('toast')
  };

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 3200);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function tierIcon(item) {
    if (item.tier === 'off') return '⛔';
    if (item.kind === 'folder') return '📁';
    if (item.kind === 'rule') return '🛡️';
    return '📄';
  }

  async function detectActiveConversationId() {
    const params = new URLSearchParams(window.location.search);
    const paramConv = params.get('conv');
    if (paramConv) {
      state.activeConversationId = paramConv;
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      try {
        const info = await chrome.runtime.sendMessage({ type: 'GET_ACTIVE_TAB_INFO' });
        state.activeConversationId = SpotStore.extractConversationIdFromUrl(info?.url || '');
      } catch (_) {}
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const cleanup = () => setTimeout(() => URL.revokeObjectURL(url), 15000);

    if (typeof chrome !== 'undefined' && chrome.downloads && chrome.downloads.download) {
      return chrome.downloads
        .download({ url, filename, saveAs: true })
        .finally(cleanup);
    }

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    cleanup();
    return Promise.resolve();
  }

  function t(key, subs, fallback) {
    return SpotStore.t(key, subs, fallback);
  }

  function applyStaticI18n() {
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const msg = t(node.dataset.i18n, undefined, '');
      if (msg) node.textContent = msg;
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
      const msg = t(node.dataset.i18nPlaceholder, undefined, '');
      if (msg) node.setAttribute('placeholder', msg);
    });
    document.querySelectorAll('[data-i18n-title]').forEach((node) => {
      const msg = t(node.dataset.i18nTitle, undefined, '');
      if (msg) node.setAttribute('title', msg);
    });
    if (typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getUILanguage) {
      document.documentElement.lang = chrome.i18n.getUILanguage();
    }
  }

  function render() {
    if (!state) return;

    const counts = SpotStore.getSpotlightCounts(state);

    // Pause state
    el.appRoot.classList.toggle('is-paused', Boolean(state.paused));
    el.pauseToggleBtn.setAttribute('aria-pressed', String(Boolean(state.paused)));
    el.pauseToggleText.textContent = state.paused
      ? t('pausePaused', undefined, 'Paused')
      : t('pauseOff', undefined, 'Off');
    el.pauseSubtext.textContent = state.paused
      ? t('pauseResting', undefined, 'Spot is resting (guardrails paused)')
      : t('pauseActive', undefined, 'Guardrails & audit active');

    // Secret Guard toggle
    const sgOn = Boolean(state.secretGuard);
    el.secretGuardBtn.className = `pill-badge ${sgOn ? 'on' : 'off'}`;
    el.secretGuardBtn.textContent = sgOn
      ? t('stateOn', undefined, 'ON')
      : t('stateOff', undefined, 'OFF');
    el.secretGuardBtn.setAttribute('aria-pressed', String(sgOn));

    // Live pill count
    if (state.paused) {
      el.liveCountPill.textContent = t('pillPaused', undefined, 'Spot: Paused');
    } else if (counts.active === 1) {
      el.liveCountPill.textContent = t('pillOneFile', undefined, 'Spot: 1 file');
    } else {
      el.liveCountPill.textContent = t('pillManyFiles', [String(counts.active)], `Spot: ${counts.active} files`);
    }

    // Effective Conversation / Session ID
    const effectiveId = SpotStore.getEffectiveConversationId(state);
    const isLiveGemini = !state.customConversationId && Boolean(state.activeConversationId);
    el.convIdText.textContent = effectiveId;
    el.convIdBtn.classList.toggle('is-live', isLiveGemini);

    const sourceHint = state.customConversationId
      ? 'Custom ID'
      : isLiveGemini
        ? 'Live Gemini chat ID'
        : 'Local session ID (no Gemini chat URL active)';
    el.convIdBtn.title = `${sourceHint}: ${effectiveId}`;

    // Sample banner
    const hasSamples = (state.items || []).some((i) => i.isSample);
    el.sampleBanner.classList.toggle('hidden', !hasSamples);

    const offLabel = escapeHtml(t('tierOff', undefined, 'Off'));
    const lookLabel = escapeHtml(t('tierLook', undefined, 'Look'));
    const sampleLabel = escapeHtml(t('sampleTag', undefined, 'Sample'));

    // Compact single-line Permissions List
    if (!state.items || state.items.length === 0) {
      el.permissionList.innerHTML =
        `<li class="empty-state">${escapeHtml(t('emptyItems', undefined, 'No items yet. Click + File, + Folder, or + Block above!'))}</li>`;
    } else {
      el.permissionList.innerHTML = state.items
        .map((item) => {
          const sampleBadge = item.isSample ? `<span class="sample-tag">${sampleLabel}</span>` : '';
          const folderCount =
            item.kind === 'folder' && Array.isArray(item.children)
              ? `<span class="folder-count-badge">${item.children.length}</span>`
              : '';

          return `
            <li class="perm-item" data-id="${escapeHtml(item.id)}">
              <div class="perm-icon tier-${escapeHtml(item.tier)}" aria-hidden="true">${tierIcon(item)}</div>
              <div class="perm-meta">
                <span class="perm-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
                ${folderCount}
                ${sampleBadge}
              </div>
              <div class="tier-slider" role="group" aria-label="${escapeHtml(item.name)}">
                <button
                  type="button"
                  class="tier-stop stop-off ${item.tier === 'off' ? 'is-active' : ''}"
                  data-action="set-tier"
                  data-id="${escapeHtml(item.id)}"
                  data-tier="off"
                  aria-pressed="${item.tier === 'off'}"
                >${offLabel}</button>
                <button
                  type="button"
                  class="tier-stop stop-look ${item.tier === 'look' ? 'is-active' : ''}"
                  data-action="set-tier"
                  data-id="${escapeHtml(item.id)}"
                  data-tier="look"
                  aria-pressed="${item.tier === 'look'}"
                >${lookLabel}</button>
              </div>
              <button
                type="button"
                class="remove-btn"
                data-action="remove-item"
                data-id="${escapeHtml(item.id)}"
                title="Remove ${escapeHtml(item.name)}"
                aria-label="Remove ${escapeHtml(item.name)}"
              >&times;</button>
            </li>
          `;
        })
        .join('');
    }

    // Log count & list
    const logs = state.logs || [];
    el.logCountBadge.textContent = String(logs.length);
    if (logs.length === 0) {
      el.logList.innerHTML = `<li class="empty-state">${escapeHtml(t('emptyLog', undefined, 'No activity logged yet.'))}</li>`;
    } else {
      el.logList.innerHTML = logs
        .map((entry) => {
          const dt = new Date(entry.timestamp);
          const timeStr = isNaN(dt.getTime()) ? entry.timestamp : dt.toLocaleString();
          return `
            <li class="log-entry type-${escapeHtml(entry.type || 'info')}">
              <span class="log-time">${escapeHtml(timeStr)}</span>
              <div>${escapeHtml(entry.message)}</div>
            </li>
          `;
        })
        .join('');
    }
  }

  async function commit(logType, logMsg) {
    if (logMsg) {
      SpotStore.appendLog(state, logType || 'info', logMsg);
    }
    await SpotStore.saveState(state);
    render();
  }

  function closeSecretModal() {
    el.secretModal.classList.add('hidden');
    pendingSecretAction = null;
  }

  /**
   * Filters flagged file paths out of a copy of lookItems, and marks standalone flagged items Off in state.
   */
  function buildSanitizedLookItems(lookItems, flaggedPaths) {
    const flaggedSet = new Set(flaggedPaths);
    const cleanItems = [];

    for (const item of lookItems) {
      if (item.kind === 'folder' && Array.isArray(item.children)) {
        const cleanChildren = item.children.filter((c) => {
          const path = c.relPath || `${item.name}/${c.name}`;
          return !flaggedSet.has(path);
        });
        if (cleanChildren.length > 0) {
          cleanItems.push(Object.assign({}, item, { children: cleanChildren }));
        }
      } else {
        if (!flaggedSet.has(item.name)) {
          cleanItems.push(item);
        }
      }
    }
    return cleanItems;
  }

  async function runWithSecretGuard(actionName, onRun) {
    if (state.paused) {
      showToast('Spot is paused — unpause to bundle context.');
      return;
    }

    const lookItems = (state.items || []).filter((i) => i.kind !== 'rule' && i.tier === 'look');
    if (lookItems.length === 0) {
      showToast(`No Look (Green) files or folders active to ${actionName}.`);
      return;
    }

    if (!state.secretGuard) {
      await onRun(lookItems, false);
      return;
    }

    const findings = SpotStore.scanItemsForSecrets(lookItems);
    if (findings.length === 0) {
      await onRun(lookItems, false);
      return;
    }

    // Pause and alert the user!
    await commit(
      'block',
      `Secret Guard paused ${actionName}: found ${findings.length} secret(s) (${findings.map((f) => `${f.label} in ${f.filePath}`).join('; ')}).`
    );

    el.secretFindingsList.innerHTML = findings
      .map(
        (f) => `
        <li class="secret-finding-row">
          <div class="secret-finding-file">📄 ${escapeHtml(f.filePath)}</div>
          <div class="secret-finding-meta">${escapeHtml(f.label)} &middot; ${escapeHtml(f.preview)}</div>
        </li>
      `
      )
      .join('');

    pendingSecretAction = { actionName, lookItems, findings, onRun };
    el.secretModal.classList.remove('hidden');
  }

  async function executeCopyContext(itemsToShare, overridden) {
    const convId = SpotStore.getEffectiveConversationId(state);
    const bundle = SpotStore.formatContextBundle({
      conversationId: convId,
      lookItems: itemsToShare,
      now: new Date()
    });

    if (bundle.includedFileCount === 0) {
      showToast('All files were excluded — nothing copied.');
      return;
    }

    try {
      await navigator.clipboard.writeText(bundle.text);
      const tag = overridden ? ' (Secret Guard overridden)' : '';
      await commit('export', `Copied <spot_bundle> with ${bundle.includedFileCount} file(s)${tag}.`);
      showToast(`Copied ${bundle.includedFileCount} file(s) to clipboard!`);
    } catch (_) {
      showToast('Clipboard blocked — try Export Folder (.zip) instead.');
    }
  }

  async function executeExportZip(itemsToShare, overridden) {
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const convId = SpotStore.getEffectiveConversationId(state);
    const offItems = (state.items || []).filter((i) => i.tier === 'off');
    const allIncluded = itemsToShare.flatMap(SpotStore.flattenShareableItem);

    if (allIncluded.length === 0) {
      showToast('All files were excluded — nothing exported.');
      return;
    }

    const readme = [
      'SPOT CONTEXT HANDOFF BUNDLE',
      '===========================',
      '',
      'IMPORTANT: AI can make mistakes. Please check your work before uploading to Antigravity.',
      '',
      `Exported At:     ${now.toISOString()}`,
      `Conversation ID: ${convId}`,
      `Included Files:  ${allIncluded.length} (Look / Green)`,
      `Excluded (Red):  ${offItems.length} Off-Limits item(s)/rule(s) kept strictly out of this archive`,
      `Secret Guard:    ${state.secretGuard ? (overridden ? 'ON (manual override)' : 'ON (verified clean)') : 'OFF'}`,
      ''
    ].join('\n');

    const manifestObj = {
      spotVersion: '0.4.0',
      exportedAt: now.toISOString(),
      conversationId: convId,
      reminder: 'AI can make mistakes. Please check your work before uploading to Antigravity.',
      secretGuardEnabled: Boolean(state.secretGuard),
      includedFiles: allIncluded.map((f) => ({ path: f.path, tier: 'look' })),
      excludedOffLimitsCount: offItems.length,
      recentLog: (state.logs || []).slice(0, 25)
    };

    const zipEntries = [
      { name: 'README_CHECK_YOUR_WORK.txt', data: readme },
      { name: 'spot-manifest.json', data: JSON.stringify(manifestObj, null, 2) }
    ];

    for (const file of allIncluded) {
      const cleanPath = String(file.path)
        .split('/')
        .filter(Boolean)
        .map((seg) => seg.replace(/[\\:*?"<>|]+/g, '_'))
        .join('/');
      zipEntries.push({
        name: `files/${cleanPath}`,
        data: file.content || ''
      });
    }

    const blob = SpotZip.createZipBlob(zipEntries, now);
    const filename = `spot-context-${stamp}.zip`;

    try {
      await downloadBlob(blob, filename);
      const tag = overridden ? ' (Secret Guard overridden)' : '';
      await commit(
        'export',
        `Exported ${filename} (${allIncluded.length} file(s); ${offItems.length} Red excluded)${tag}.`
      );
      showToast(`Exported ${filename}! Check your work before uploading.`);
    } catch (_) {
      showToast('Export cancelled or failed.');
    }
  }

  async function handleSaveChatMarkdown() {
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 16);

    let capture = null;
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      try {
        capture = await chrome.runtime.sendMessage({ type: 'CAPTURE_ACTIVE_CHAT' });
      } catch (_) {}
    }

    if (capture?.conversationId && !state.customConversationId) {
      state.activeConversationId = capture.conversationId;
    }

    const effectiveId = SpotStore.getEffectiveConversationId(state);
    const activeFiles = (state.items || [])
      .filter((i) => i.tier === 'look' && i.kind !== 'rule')
      .map((i) => i.name);

    const mdContent = SpotStore.buildChatMarkdown({
      title: capture?.title || 'Spot AI Notes',
      conversationId: effectiveId,
      url: capture?.url || '',
      turns: capture?.ok ? capture.turns : [],
      selectedText: capture?.ok ? capture.selectedText : '',
      activeFiles,
      now
    });

    const filename = `spot-chat-${stamp}.md`;
    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });

    try {
      await downloadBlob(blob, filename);
      const detail = capture?.selectedText
        ? 'highlighted selection'
        : capture?.turns?.length
          ? `${capture.turns.length} chat turn(s)`
          : 'Markdown template';
      await commit('export', `Saved ${filename} (${detail}, ID: ${effectiveId}).`);
      showToast(`Saved ${filename} for VS Code / Obsidian!`);
    } catch (_) {
      showToast('Save cancelled.');
    }
  }

  function wireEvents() {
    // Pause Spot
    el.pauseToggleBtn.addEventListener('click', async () => {
      state.paused = !state.paused;
      await commit('info', state.paused ? 'Paused Spot guardrails.' : 'Resumed Spot guardrails.');
      showToast(state.paused ? 'Spot paused.' : 'Spot is back on watch!');
    });

    // Secret Guard toggle
    el.secretGuardBtn.addEventListener('click', async () => {
      state.secretGuard = !state.secretGuard;
      await commit('info', `Secret Guard ${state.secretGuard ? 'enabled' : 'disabled'}.`);
      showToast(`Secret Guard: ${state.secretGuard ? 'ON' : 'OFF'}`);
    });

    // Copy session / conversation ID
    el.convIdBtn.addEventListener('click', async () => {
      const value = SpotStore.getEffectiveConversationId(state);
      try {
        await navigator.clipboard.writeText(value);
        showToast(`Copied ${value}`);
      } catch (_) {
        showToast(value);
      }
    });

    // Edit custom ID
    el.editConvBtn.addEventListener('click', () => {
      el.convEditInput.value = state.customConversationId || '';
      el.convEditForm.classList.toggle('hidden');
      if (!el.convEditForm.classList.contains('hidden')) {
        el.convEditInput.focus();
      }
    });

    el.convCancelBtn.addEventListener('click', () => {
      el.convEditForm.classList.add('hidden');
    });

    el.convAutoBtn.addEventListener('click', async () => {
      state.customConversationId = '';
      state.localSessionId = SpotStore.makeLocalSessionId();
      await detectActiveConversationId();
      el.convEditForm.classList.add('hidden');
      await commit('info', `Reset session ID to auto (${SpotStore.getEffectiveConversationId(state)}).`);
      showToast('Using automatic session ID.');
    });

    el.convEditForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      state.customConversationId = el.convEditInput.value.trim();
      el.convEditForm.classList.add('hidden');
      const eff = SpotStore.getEffectiveConversationId(state);
      await commit('info', `Set session ID to "${eff}".`);
      showToast(`Session ID: ${eff}`);
    });

    // Clear samples
    el.clearSamplesBtn.addEventListener('click', async () => {
      state.items = (state.items || []).filter((i) => !i.isSample);
      await commit('info', 'Cleared starter sample items.');
      showToast('Starter samples cleared.');
    });

    // Add Local Files
    el.addFileBtn.addEventListener('click', () => {
      el.hiddenFileInput.value = '';
      el.hiddenFileInput.click();
    });

    el.hiddenFileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      let added = 0;
      let secretHits = 0;

      for (const file of files) {
        if (file.size > MAX_FILE_BYTES) {
          showToast(`Skipped ${file.name} (over 256 KB text limit).`);
          continue;
        }
        const text = await file.text();
        if (state.secretGuard && SpotStore.scanTextForSecrets(text).length > 0) {
          secretHits++;
        }
        state.items.unshift({
          id: SpotStore.makeId('file'),
          name: file.name,
          kind: 'file',
          tier: 'look',
          isSample: false,
          size: file.size,
          content: text,
          updatedAt: new Date().toISOString()
        });
        added++;
      }

      if (added > 0) {
        await commit('info', `Added ${added} local file(s) to Spot.`);
        if (secretHits > 0) {
          showToast(`Added ${added} file(s) — ⛔ Secret Guard spotted a key (will warn on Copy/Export)!`);
        } else {
          showToast(`Added ${added} file(s) to Spot!`);
        }
      }
    });

    // Add Local Folder
    el.addFolderBtn.addEventListener('click', () => {
      el.hiddenFolderInput.value = '';
      el.hiddenFolderInput.click();
    });

    el.hiddenFolderInput.addEventListener('change', async (e) => {
      const rawFiles = Array.from(e.target.files || []);
      if (!rawFiles.length) return;

      const firstRel = rawFiles[0].webkitRelativePath || rawFiles[0].name;
      const folderName = firstRel.includes('/') ? firstRel.split('/')[0] : 'Local Folder';

      const children = [];
      let totalBytes = 0;
      let skippedCount = 0;
      let blockedCount = 0;
      let secretHits = 0;

      for (const file of rawFiles) {
        const relPath = file.webkitRelativePath || `${folderName}/${file.name}`;
        if (SpotStore.shouldIgnoreRelativePath(relPath) || !SpotStore.isSupportedTextFilename(file.name)) {
          skippedCount++;
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          skippedCount++;
          continue;
        }
        if (children.length >= MAX_FOLDER_FILES || totalBytes + file.size > MAX_FOLDER_TOTAL_BYTES) {
          skippedCount++;
          continue;
        }
        const redHit = SpotStore.checkOffLimitsMatch(state, relPath);
        if (redHit) {
          blockedCount++;
          continue;
        }

        const text = await file.text();
        if (state.secretGuard && SpotStore.scanTextForSecrets(text).length > 0) {
          secretHits++;
        }
        children.push({
          relPath,
          name: file.name,
          size: file.size,
          content: text
        });
        totalBytes += file.size;
      }

      if (children.length === 0) {
        showToast(`No supported text/markdown/code files found in "${folderName}".`);
        return;
      }

      state.items.unshift({
        id: SpotStore.makeId('folder'),
        name: folderName,
        kind: 'folder',
        tier: 'look',
        isSample: false,
        size: totalBytes,
        children,
        updatedAt: new Date().toISOString()
      });

      const extras = [];
      if (skippedCount) extras.push(`${skippedCount} skipped`);
      if (blockedCount) extras.push(`${blockedCount} Off-Limits excluded`);
      const extraText = extras.length ? ` (${extras.join(', ')})` : '';

      await commit('info', `Added folder "${folderName}" with ${children.length} file(s)${extraText}.`);
      if (secretHits > 0) {
        showToast(`Added "${folderName}" — ⛔ Secret Guard spotted key(s) in ${secretHits} file(s)!`);
      } else {
        showToast(`Added folder "${folderName}" (${children.length} files)!`);
      }
    });

    // Add Off-Limits Rule
    el.addRuleBtn.addEventListener('click', () => {
      el.ruleForm.classList.remove('hidden');
      el.ruleInput.focus();
    });

    el.cancelRuleBtn.addEventListener('click', () => {
      el.ruleForm.classList.add('hidden');
      el.ruleInput.value = '';
    });

    el.ruleForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = el.ruleInput.value.trim();
      if (!name) return;
      state.items.unshift({
        id: SpotStore.makeId('rule'),
        name,
        kind: 'rule',
        tier: 'off',
        isSample: false,
        size: 0,
        content: '',
        updatedAt: new Date().toISOString()
      });
      el.ruleInput.value = '';
      el.ruleForm.classList.add('hidden');
      await commit('info', `Locked "${name}" as Off-Limits (Red).`);
      showToast(`"${name}" is now Off-Limits!`);
    });

    // Permission List actions (direct 2-stop Off/Look slider & remove)
    el.permissionList.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      const idx = (state.items || []).findIndex((i) => i.id === id);
      if (idx === -1) return;

      if (action === 'set-tier') {
        const nextTier = btn.dataset.tier;
        if (!SpotStore.TIERS[nextTier]) return;
        const item = state.items[idx];
        if (item.tier === nextTier) return;
        item.tier = nextTier;
        item.updatedAt = new Date().toISOString();
        const label = SpotStore.TIERS[nextTier].label;
        await commit('info', `Set "${item.name}" to ${label}.`);
      } else if (action === 'remove-item') {
        const [removed] = state.items.splice(idx, 1);
        await commit('info', `Removed "${removed.name}" from Spot.`);
      }
    });

    // Handoff buttons
    el.saveChatMdBtn.addEventListener('click', handleSaveChatMarkdown);
    el.copyContextBtn.addEventListener('click', () => runWithSecretGuard('Copy Context', executeCopyContext));
    el.exportZipBtn.addEventListener('click', () => runWithSecretGuard('Export Folder (.zip)', executeExportZip));

    // Secret Guard modal actions
    el.secretCancelBtn.addEventListener('click', () => {
      closeSecretModal();
      showToast('Cancelled — nothing shared.');
    });

    el.secretExcludeBtn.addEventListener('click', async () => {
      if (!pendingSecretAction) return;
      const { lookItems, findings, onRun } = pendingSecretAction;
      closeSecretModal();

      const flaggedPaths = findings.map((f) => f.filePath);
      const flaggedStandaloneIds = new Set(
        findings
          .filter((f) => {
            const match = state.items.find((i) => i.id === f.itemId);
            return match && match.kind === 'file';
          })
          .map((f) => f.itemId)
      );

      // Automatically flip standalone flagged files to Off (Red) for safety
      for (const item of state.items) {
        if (flaggedStandaloneIds.has(item.id)) {
          item.tier = 'off';
        }
      }

      const cleanLookItems = buildSanitizedLookItems(lookItems, flaggedPaths);
      await commit(
        'block',
        `Secret Guard excluded ${new Set(flaggedPaths).size} flagged file(s) before sharing.`
      );
      await onRun(cleanLookItems, false);
    });

    el.secretProceedBtn.addEventListener('click', async () => {
      if (!pendingSecretAction) return;
      const { lookItems, onRun } = pendingSecretAction;
      closeSecretModal();
      await onRun(lookItems, true);
    });

    // Log view
    el.openLogBtn.addEventListener('click', () => {
      el.mainView.classList.add('hidden');
      el.logView.classList.remove('hidden');
    });

    el.backFromLogBtn.addEventListener('click', () => {
      el.logView.classList.add('hidden');
      el.mainView.classList.remove('hidden');
    });

    el.clearLogBtn.addEventListener('click', async () => {
      state.logs = [];
      await commit('info', 'Permissions log cleared.');
    });

    // Live sync across tabs / floating drawer / native side panel
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[SpotStore.STORAGE_KEY]?.newValue) {
          state = SpotStore.normalizeState(changes[SpotStore.STORAGE_KEY].newValue);
          render();
        }
      });
    }
  }

  async function init() {
    applyStaticI18n();
    state = await SpotStore.loadState();
    await detectActiveConversationId();
    await SpotStore.saveState(state);
    wireEvents();
    render();
  }

  init();
})();
