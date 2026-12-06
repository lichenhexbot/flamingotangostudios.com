// Spot — Shared State, Permission Store & Secret Guard Scanner (v0.4.0, 100% local)

(function (global) {
  const STORAGE_KEY = 'spotStateV1';
  const MAX_LOG_ENTRIES = 120;

  const TIERS = {
    off: {
      id: 'off',
      label: 'Off-Limits',
      shortLabel: 'Off',
      shortDesc: 'Excluded from exports & blocked in chat',
      color: '#E05A47'
    },
    look: {
      id: 'look',
      label: 'Look',
      shortLabel: 'Look',
      shortDesc: 'Included in context & ZIP exports',
      color: '#5CB85C'
    }
  };

  const ALLOWED_TEXT_EXTS = new Set([
    'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'json', 'yaml', 'yml',
    'html', 'htm', 'css', 'scss', 'sql', 'sh', 'bash', 'zsh', 'go', 'rs',
    'java', 'kt', 'c', 'cpp', 'cc', 'h', 'hpp', 'xml', 'toml', 'ini', 'cfg',
    'md', 'markdown', 'txt', 'csv', 'tsv', 'rst', 'org', 'rtf', 'log', 'env'
  ]);

  const IGNORED_PATH_SEGMENTS = new Set([
    '.git', 'node_modules', '__pycache__', '.venv', 'venv', 'dist', 'build', '.obsidian'
  ]);

  // Comprehensive local Secret Guard patterns (never leaves the browser)
  const SECRET_PATTERNS = [
    {
      id: 'private_key',
      label: 'Private Key Block',
      regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/i
    },
    {
      id: 'github_pat_fine',
      label: 'GitHub Fine-Grained Token (github_pat_)',
      regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/
    },
    {
      id: 'github_classic',
      label: 'GitHub Token (ghp_/gho_/ghs_)',
      regex: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/
    },
    {
      id: 'google_api',
      label: 'Google API Key (AIza…)',
      regex: /\bAIza[0-9A-Za-z_-]{30,}\b/
    },
    {
      id: 'aws_key',
      label: 'AWS Access Key (AKIA…)',
      regex: /\bAKIA[0-9A-Z]{16}\b/
    },
    {
      id: 'openai_anthropic',
      label: 'API Secret Key (sk-…)',
      regex: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/
    },
    {
      id: 'gitlab_pat',
      label: 'GitLab Token (glpat-…)',
      regex: /\bglpat-[A-Za-z0-9_-]{20,}\b/
    },
    {
      id: 'slack_token',
      label: 'Slack Token (xox…)',
      regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/
    }
  ];

  function makeId(prefix = 'item') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function makeLocalSessionId(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const rand = Math.random().toString(36).slice(2, 6);
    return `local:${y}${m}${d}-${rand}`;
  }

  function isSupportedTextFilename(filename) {
    if (!filename || typeof filename !== 'string') return false;
    const lower = filename.trim().toLowerCase();
    if (lower === '.env' || lower === 'dockerfile' || lower === 'makefile') return true;
    const dot = lower.lastIndexOf('.');
    if (dot === -1 || dot === lower.length - 1) return false;
    return ALLOWED_TEXT_EXTS.has(lower.slice(dot + 1));
  }

  function shouldIgnoreRelativePath(relPath) {
    if (!relPath) return true;
    const parts = String(relPath).split('/').filter(Boolean);
    for (const part of parts) {
      if (IGNORED_PATH_SEGMENTS.has(part)) return true;
      if (part.startsWith('.') && part !== '.env' && part !== '.env.example') return true;
    }
    return false;
  }

  function getItemFileCount(item) {
    if (!item) return 0;
    if (item.kind === 'folder' && Array.isArray(item.children)) {
      return item.children.length;
    }
    if (item.kind === 'rule') return 0;
    return 1;
  }

  function createDefaultState() {
    const now = new Date().toISOString();
    return {
      paused: false,
      secretGuard: true,
      activeConversationId: '',
      customConversationId: '',
      localSessionId: makeLocalSessionId(),
      items: [
        {
          id: 'sample_q4_folder',
          name: 'Q4 Marketing Plan',
          kind: 'folder',
          tier: 'look',
          isSample: true,
          size: 268,
          children: [
            {
              relPath: 'Q4 Marketing Plan/overview.md',
              name: 'overview.md',
              size: 164,
              content:
                '# Q4 Marketing Plan (Sample)\n\n- Launch Spot beta for non-technical users\n- Focus on accessibility and multilingual browser tabs\n- Keep everything 100% local & privacy-first\n'
            },
            {
              relPath: 'Q4 Marketing Plan/goals.txt',
              name: 'goals.txt',
              size: 104,
              content: 'Goal 1: Zero setup Chrome Web Store install.\nGoal 2: Friendly retro comic permission controls.\n'
            }
          ],
          updatedAt: now
        },
        {
          id: 'sample_pw',
          name: 'Password DB',
          kind: 'rule',
          tier: 'off',
          isSample: true,
          size: 0,
          content: '',
          updatedAt: now
        }
      ],
      logs: [
        {
          id: 'log_init',
          timestamp: now,
          type: 'info',
          message: 'Spot initialized with Secret Guard ON (100% local).'
        }
      ]
    };
  }

  function normalizeState(raw) {
    const base = createDefaultState();
    const s = Object.assign({}, base, raw || {});
    if (!s.localSessionId) s.localSessionId = makeLocalSessionId();
    if (typeof s.customConversationId !== 'string') s.customConversationId = '';
    if (typeof s.secretGuard !== 'boolean') s.secretGuard = true;
    if (!Array.isArray(s.items)) s.items = [];
    // Cleanly migrate any legacy v0.1-v0.3 "ask" tier items to "look"
    s.items = s.items.map((item) => {
      const tier = item.tier === 'off' ? 'off' : 'look';
      return Object.assign({}, item, { tier });
    });
    if (!Array.isArray(s.logs)) s.logs = [];
    return s;
  }

  function getEffectiveConversationId(state) {
    if (!state) return makeLocalSessionId();
    if (state.customConversationId && state.customConversationId.trim()) {
      return state.customConversationId.trim();
    }
    if (state.activeConversationId && state.activeConversationId.trim()) {
      return state.activeConversationId.trim();
    }
    return state.localSessionId || makeLocalSessionId();
  }

  async function loadState() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      const result = await chrome.storage.local.get(STORAGE_KEY);
      if (result && result[STORAGE_KEY]) {
        return normalizeState(result[STORAGE_KEY]);
      }
      const initial = createDefaultState();
      await chrome.storage.local.set({ [STORAGE_KEY]: initial });
      return initial;
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalizeState(JSON.parse(raw));
    } catch (_) {}
    const initial = createDefaultState();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    } catch (_) {}
    return initial;
  }

  async function saveState(state) {
    if (state.logs && state.logs.length > MAX_LOG_ENTRIES) {
      state.logs = state.logs.slice(0, MAX_LOG_ENTRIES);
    }
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ [STORAGE_KEY]: state });
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (_) {}
    }
    return state;
  }

  function appendLog(state, type, message) {
    const entry = {
      id: makeId('log'),
      timestamp: new Date().toISOString(),
      type,
      message
    };
    state.logs = [entry, ...(state.logs || [])].slice(0, MAX_LOG_ENTRIES);
    return entry;
  }

  function getSpotlightCounts(state) {
    const items = state.items || [];
    const lookItems = items.filter((i) => i.tier === 'look' && i.kind !== 'rule');
    const lookFiles = lookItems.reduce((acc, i) => acc + Math.max(1, getItemFileCount(i)), 0);
    const off = items.filter((i) => i.tier === 'off').length;
    return {
      look: lookItems.length,
      lookFiles,
      off,
      active: lookFiles,
      total: items.length
    };
  }

  function extractConversationIdFromUrl(url) {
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

  function maskSecret(raw) {
    const str = String(raw || '');
    if (str.length <= 10) return '••••••';
    return `${str.slice(0, 6)}••••${str.slice(-4)}`;
  }

  /**
   * Scans a text string for any Secret Guard regex matches.
   * Returns array of { id, label, preview }.
   */
  function scanTextForSecrets(text) {
    if (!text || typeof text !== 'string') return [];
    const findings = [];
    for (const pat of SECRET_PATTERNS) {
      const match = text.match(pat.regex);
      if (match) {
        findings.push({
          id: pat.id,
          label: pat.label,
          preview: maskSecret(match[0])
        });
      }
    }
    return findings;
  }

  /**
   * Scans an array of shareable Look items (files & folders) for embedded secrets.
   * Returns array of { itemId, itemName, filePath, label, preview }.
   */
  function scanItemsForSecrets(items) {
    const findings = [];
    for (const item of items || []) {
      if (!item || item.kind === 'rule' || item.tier === 'off') continue;
      const flat = flattenShareableItem(item);
      for (const file of flat) {
        const hits = scanTextForSecrets(file.content || '');
        for (const hit of hits) {
          findings.push({
            itemId: item.id,
            itemName: item.name,
            filePath: file.path,
            label: hit.label,
            preview: hit.preview
          });
        }
      }
    }
    return findings;
  }

  function checkOffLimitsMatch(state, textOrFilename) {
    if (!state || state.paused || !textOrFilename) return null;
    const needle = String(textOrFilename).toLowerCase();

    const offItems = (state.items || []).filter((i) => i.tier === 'off');
    for (const item of offItems) {
      const ruleName = (item.name || '').trim().toLowerCase();
      if (ruleName.length >= 2 && needle.includes(ruleName)) {
        return {
          reason: `Matched Off-Limits item "${item.name}"`,
          itemName: item.name
        };
      }
      const stem = ruleName.replace(/\.[^.]+$/, '');
      if (stem.length >= 4 && needle.includes(stem)) {
        return {
          reason: `Matched Off-Limits rule "${item.name}"`,
          itemName: item.name
        };
      }
    }

    if (state.secretGuard) {
      const secretHits = scanTextForSecrets(String(textOrFilename));
      if (secretHits.length > 0) {
        const first = secretHits[0];
        return {
          reason: `Detected sensitive secret (${first.label}: ${first.preview})`,
          itemName: first.label
        };
      }
    }

    return null;
  }

  function flattenShareableItem(item) {
    if (!item || item.kind === 'rule' || item.tier === 'off') return [];
    if (item.kind === 'folder' && Array.isArray(item.children)) {
      return item.children.map((child) => ({
        path: child.relPath || `${item.name}/${child.name}`,
        tier: 'look',
        content: child.content || ''
      }));
    }
    return [
      {
        path: item.name,
        tier: 'look',
        content: item.content || ''
      }
    ];
  }

  function escapeXmlAttr(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /**
   * Builds a clean XML-wrapped <spot_bundle> (safe even when Markdown files contain triple backticks).
   */
  function formatContextBundle({ conversationId, lookItems, now }) {
    const dt = now instanceof Date ? now : new Date();
    const lookFiles = (lookItems || []).flatMap(flattenShareableItem);

    const lines = [
      `<spot_bundle conversation_id="${escapeXmlAttr(conversationId || 'local')}" exported_at="${dt.toISOString()}">`,
      '<spot_permissions_instruction>',
      'SPOT CONTEXT RULES FOR AI:',
      '- Only files explicitly approved as LOOK (Green) are included below.',
      '- Off-Limits (Red) items have been strictly excluded and are invisible.',
      '</spot_permissions_instruction>',
      ''
    ];

    for (const file of lookFiles) {
      lines.push(`<spot_file path="${escapeXmlAttr(file.path)}" tier="LOOK">`);
      lines.push((file.content || '').trimEnd());
      lines.push('</spot_file>', '');
    }

    lines.push('</spot_bundle>');
    return {
      text: lines.join('\n'),
      includedFileCount: lookFiles.length
    };
  }

  function buildChatMarkdown({ title, conversationId, url, turns, selectedText, activeFiles, now }) {
    const dt = now instanceof Date ? now : new Date();
    const iso = dt.toISOString();
    const safeTitle = (title || 'Gemini Chat Notes').replace(/[\r\n]+/g, ' ').trim();
    const yamlFiles = (activeFiles || []).length
      ? `[${activeFiles.map((f) => JSON.stringify(f)).join(', ')}]`
      : '[]';

    const lines = [
      '---',
      `title: ${JSON.stringify(safeTitle)}`,
      `source: ${url && url.includes('gemini.google.com') ? 'gemini' : 'browser-local'}`,
      `conversation_id: ${JSON.stringify(conversationId || 'local')}`,
      `exported_at: ${JSON.stringify(iso)}`,
      `spot_files: ${yamlFiles}`,
      'tags: [spot, ai-notes, check-before-upload]',
      '---',
      '',
      `# ${safeTitle}`,
      '',
      '> **Reminder:** AI can make mistakes. Please check your work in VS Code or Obsidian before re-zipping and uploading to Antigravity.',
      ''
    ];

    if (selectedText && selectedText.trim()) {
      lines.push('## Highlighted Selection', '', selectedText.trim(), '');
    } else if (Array.isArray(turns) && turns.length > 0) {
      turns.forEach((turn, idx) => {
        const heading = turn.role === 'user' ? `## User (Turn ${idx + 1})` : `## AI Response (Turn ${idx + 1})`;
        lines.push(heading, '', (turn.text || '').trim(), '');
      });
    } else {
      lines.push(
        '## Notes',
        '',
        '_No Gemini chat turns were detected on this tab. Paste your notes here, review them, then add this `.md` back into Spot to export as a `.zip`!_',
        ''
      );
    }

    return lines.join('\n');
  }

  function t(key, substitutions, fallback) {
    if (typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getMessage) {
      const msg = chrome.i18n.getMessage(key, substitutions);
      if (msg) return msg;
    }
    return fallback !== undefined ? fallback : key;
  }

  global.SpotStore = {
    STORAGE_KEY,
    TIERS,
    SECRET_PATTERNS,
    t,
    makeId,
    makeLocalSessionId,
    isSupportedTextFilename,
    shouldIgnoreRelativePath,
    getItemFileCount,
    createDefaultState,
    normalizeState,
    getEffectiveConversationId,
    loadState,
    saveState,
    appendLog,
    getSpotlightCounts,
    extractConversationIdFromUrl,
    scanTextForSecrets,
    scanItemsForSecrets,
    checkOffLimitsMatch,
    flattenShareableItem,
    formatContextBundle,
    buildChatMarkdown
  };
})(typeof self !== 'undefined' ? self : window);
