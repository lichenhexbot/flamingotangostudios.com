# Contributing to Spot

Spot is intentionally **zero-build, zero-dependency vanilla JavaScript** so anyone can inspect, tweak, or translate it in minutes.

## Adding a New Language (Takes ~5 Minutes!)

Spot uses Chrome's built-in `chrome.i18n` system. To add a new language:

1. Check Chrome's supported locale code (for example: `fr` for French, `de` for German, `pt_BR` for Brazilian Portuguese, `ko` for Korean, `ar` for Arabic, `gu` for Gujarati, `kn` for Kannada, `ml` for Malayalam, `vi` for Vietnamese, `tr` for Turkish).
2. Copy `_locales/en/messages.json` to `_locales/<your_locale>/messages.json`.
3. Translate each `"message"` value into your language.
   * Keep `"$COUNT$"` intact inside `pillManyFiles` so Chrome inserts the file count properly!
   * Keep the `"placeholders"` object intact.
4. Test locally by reloading Spot in `chrome://extensions` (or launching Chrome/Brave with `--lang=<your_locale>`).
5. Open a Pull Request—or paste your translated `messages.json` in a GitHub Issue if you don't use Git!

## Quick Local Checks Before Opening a PR

Run these checks from the repository root:

```bash
node --check background.js store.js zip.js sidepanel.js content.js
```

Make sure every locale file under `_locales/*/messages.json` is valid JSON and matches all keys in `_locales/en/messages.json`.
