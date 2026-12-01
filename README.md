<p align="center"><img src="resources/branding/lockup.svg" alt="gruppey." width="210"></p>

# Gruppey

A monochrome desktop assistant with a floating composer, an expandable chat, and a full workspace. Use your own OpenAI API key or an on-device Ollama model. Gruppey has no subscription or account.

![Gruppey full workspace](portfolio/screenshots/full.png)

[Compact overlay](portfolio/screenshots/compact.png) · [Expanded overlay](portfolio/screenshots/expanded.png) · [OpenAI settings](portfolio/screenshots/openai-settings.png) · [Ollama settings](portfolio/screenshots/ollama-settings.png) · [Attachment preview](portfolio/screenshots/attachment-preview.png) · [Live screenshot analysis](portfolio/screenshots/screenshot-analysis.png)

## Install and run

The Apple Silicon disk image is in the local `release/` folder. Mount it, copy `gruppey.app` to Applications, then launch it. The test image is locally ad-hoc signed. Broad distribution requires a Developer ID signature and Apple notarization. Following the source instructions is an alternative for local development. The Windows x64 portable ZIP is also in `release/`. Extract it and open `gruppey.exe` on a Windows x64 computer.

```sh
npm ci
npm start
```

You need Node.js 24 and npm. Install Xcode Command Line Tools on macOS to build the Apple Vision OCR helper. Grant Screen Recording and microphone access in operating-system settings when you choose to use those features. macOS can require relaunching after permission changes.

### OpenAI

Open **Settings → AI Providers**, choose **OpenAI**, save your API key, discover models, and select a Responses-compatible model. OpenAI API usage is billed separately from consumer ChatGPT. Image and PDF support depend on the model. Set an audio transcription model under **Settings → Audio** to enable cloud transcription. Gruppey prompts you before uploading a recording.

### Ollama

Start [Ollama](https://ollama.com/download) locally, then install a model. For example, `ollama pull smollm2:135m` installs the small text model used in the live smoke test. Choose **Ollama** in **Settings → AI Providers**, set the loopback port if it differs from 11434, discover models, and save a selection. Choose a vision-capable model for pictures. Run the Ollama daemon with `OLLAMA_NO_CLOUD=1` if you require local-only behavior from the daemon itself.

## Features

- Compact, expanded, and full modes using the same conversation and composer. Global shortcuts, system tray, remembered window geometry, and adjustable transparency.
- OpenAI Responses and Ollama streaming. Stop, retry, edit and resend, system instructions, configurable context, Markdown, equations, and copyable highlighted code.
- Explicit screen and window capture, macOS region selection, JPEG compression, attachment previews, and Apple Vision text extraction. PNG, JPEG, PDF and text attachments.
- Optional microphone recording, consent indicator, audio meter, discard before upload, editable transcript in the composer, and spoken replies using the system synthesizer. On-device live speech depends on Chromium and installed language packs.
- Local SQLite conversations, full-content search, pinning, Markdown and JSON export, temporary chats, retention and usage history.

## Shortcuts

| macOS default | Action |
| --- | --- |
| Command + Shift + Space | Show or hide |
| Command + Shift + G | Focus prompt |
| Command + Shift + S | Capture a region |
| Command + Shift + M | Toggle microphone |
| Command + Shift + N | New conversation |
| Command + Enter | Submit |
| Escape | Close a sheet, collapse, or hide |

Windows uses Control in place of Command. Global shortcuts can be customized or disabled under **Settings → Shortcuts**.

## Build and test

```sh
npm test
npm run build
npm run test:desktop
npm run test:desktop -- --live
npm run test:desktop -- --live --vision
npm run dist:mac -- --arm64 --publish never
npm run dist:win -- --x64 --publish never
```

The local text check expects `smollm2:135m`. The local vision check expects `qwen2.5vl:3b`. Add `--screenshots` to capture actual windows. The general desktop test uses a private ephemeral loopback port for deterministic streamed responses. See [verification](docs/VERIFICATION.md) for results.

Run macOS packaging on the matching architecture so the native OCR executable has the same target. For a local Apple Silicon image without a Developer ID, append `-c.mac.identity=- -c.mac.hardenedRuntime=false` to the macOS build command. For public distribution, use Developer ID signing, hardened runtime, and notarization. Use a Windows host for the NSIS build and verify it on Windows.

## Security and privacy

Electron isolates and sandboxes the React renderer. A validated preload bridge connects to a privileged main process that owns providers, SQLite, capture, and encrypted credential storage. Conversation history remains on disk locally. Temporary sessions disable conversation history. Normal operating-system screen-sharing behavior applies to Gruppey windows. See [security review](docs/SECURITY-REVIEW.md), [architecture](docs/ARCHITECTURE.md), and [privacy](docs/PRIVACY.md).

## Limitations and roadmap

macOS region capture and OCR are platform-specific. Model capabilities vary. Local speech depends on Electron and operating system support, and usage costs are estimates based on rates you configure. The desktop currently uses English. Planned work includes localization, stronger large-history indexing, and cross-platform native screen and microphone validation.

Original branding and application code are under the [MIT License](LICENSE). See [third-party attribution](docs/THIRD-PARTY.md). Portfolio text and original screenshots are in [portfolio](portfolio/PROJECT.md).
