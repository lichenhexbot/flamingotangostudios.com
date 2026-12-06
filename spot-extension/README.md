<img width="1213" height="640" alt="image" src="https://github.com/user-attachments/assets/dc2896e1-e626-4f6f-a3e0-7502d84ced5e" />
# Spot — Visual AI Context & Permissions (Chrome Extension v0.5)

A playful retro-comic browser extension that sits beside Gemini Chat (or any AI tab via Chrome/Brave's Side Panel) to give everyday users simple **Green (`Look`) / Red (`Off`)** control over what files, folders, and secrets leave their machine—**100% locally in your browser**, with zero servers, zero tracking, and zero build steps.

---

## Install in 60 Seconds (No Coding Needed)

Works in **Chrome**, **Brave**, **Microsoft Edge**, **Arc**, and other Chromium browsers.

1. **Download Spot:**
   * Click the green **`<> Code`** button at the top of this repository and choose **Download ZIP** (then unzip the folder anywhere safe, like your `Documents` folder).
   * *(Developers: you can also run `git clone <repo-url>` instead.)*
2. **Open your browser's Extensions page:**
   * Chrome: go to `chrome://extensions`
   * Brave: go to `brave://extensions`
   * Edge: go to `edge://extensions`
3. **Turn on Developer mode:**
   * Flip the **Developer mode** toggle in the top-right corner.
4. **Load Spot:**
   * Click **Load unpacked** (top-left) and select the unzipped `spot-extension` folder (the folder containing `manifest.json`).
5. **Pin & Go!**
   * Click the puzzle-piece icon in your browser toolbar and pin **Spot**.
   * Click Spot's icon on any tab to open the Side Panel—or visit `https://gemini.google.com` to see the floating **Spot** pill in the bottom-right corner!

### How to Update Later
Download & replace the folder (or run `git pull`), then go to `chrome://extensions` and click the **Reload (`↻`)** button on Spot's card.

---

## Features

* **Compact Single-Page Controls**: Simple top toggles for **Pause Spot** and **Secret Guard**, plus clean single-line file/folder rows with direct **`Off` (Red) | `Look` (Green)** switches.
* **Active Secret Guard (Files, Folders & Chat Pastes)**: Locally scans the contents of every queued file and folder right before **Copy Context** or **Export Folder (`.zip`)** runs—catching classic & fine-grained GitHub tokens (`ghp_…`, `github_pat_…`), Google API keys (`AIza…`), OpenAI/Anthropic keys (`sk-…`), AWS keys (`AKIA…`), GitLab/Slack tokens, and `PRIVATE KEY` blocks. Pops up a warning with one-click **Exclude Flagged File(s) & Continue**, **Cancel**, or **Proceed Anyway**.
* **Real `+ Folder` Upload**: Add an entire local folder (like an Obsidian subfolder or code directory) as one clean card. Automatically skips `.git/`, `node_modules/`, binaries, and Off-Limits matches, and preserves nested paths inside exported `.zip` archives.
* **1-Click Save Chat to Markdown (`.md`)**: Saves highlighted text or the active Gemini conversation with **VS Code & Obsidian-ready YAML frontmatter** so you can review notes locally, then re-bundle them into a `.zip` for Antigravity.
* **Backtick-Safe `<spot_bundle>` Output**: Uses clean XML tags so Markdown files with triple backticks (```` ``` ````) never break chat formatting.
* **Live & Editable Session / Conversation ID**: Automatically reads live `gemini.google.com/app/<id>` URLs (Free & Pro/Advanced), falls back to a unique on-device `local:YYYYMMDD-xxxx` ID elsewhere, and lets you set a custom ID via `✎`.
* **Permissions Log**: Timestamped local audit trail of permission changes, Secret Guard alerts, and exports.

---

## Automatic Multi-Language Support (11 Languages Built In)

Spot uses Chrome's built-in `chrome.i18n` localization, so it **automatically appears in your browser's native language** (falling back cleanly to English if your language isn't added yet):

| Language | Locale Code |
| :--- | :--- |
| English (Default) | `en` |
| Simplified Chinese (简体中文) | `zh_CN` |
| Russian (Русский) | `ru` |
| Ukrainian (Українська) | `uk` |
| Spanish (Español) | `es` |
| Japanese (日本語) | `ja` |
| Hindi (हिन्दी) | `hi` |
| Bengali (বাংলা) | `bn` |
| Tamil (தமிழ்) | `ta` |
| Telugu (తెలుగు) | `te` |
| Marathi (मराठी) | `mr` |

**Want another language?** Adding one takes ~5 minutes with zero coding—see [CONTRIBUTING.md](./CONTRIBUTING.md) or open an Issue!

---

## Privacy & Optional Chrome Web Store Publishing

* **100% Local & Private:** Zero servers, zero telemetry, zero cookies. See [PRIVACY.md](./PRIVACY.md).
* **Chrome Web Store Non-Trader Ready:** If you ever decide to publish Spot on the Chrome Web Store alongside GitHub:
  1. Register a Chrome Web Store developer account (one-time **\$5** fee) and declare **Non-Trader** status (keeps your address & phone private as long as Spot stays 100% free with no ads or paid tiers).
  2. Host [PRIVACY.md](./PRIVACY.md) via GitHub Pages.
  3. Zip the repository contents (excluding `.git`) and upload—`manifest.json` already uses minimal permissions (`storage`, `sidePanel`, `downloads`, `activeTab`, `https://gemini.google.com/*`) and `__MSG_...__` store localization keys.

---

## License

MIT License — see [LICENSE](./LICENSE).
