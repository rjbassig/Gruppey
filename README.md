# Gruppey

A monochrome floating desktop workspace for local drafts, screenshot capture, image previews, and on-device dictation where supported. Existing conversations remain in the local SQLite archive. Pending attachments stay in memory.

## Accounts

Select ChatGPT or Claude in the composer. Accounts opens the provider's official settings in your browser. Both consumer chat connections are unavailable. Gruppey cannot currently send prompts, upload attachments to providers, sync history, or access memory.

OpenAI offers sign-in for participating applications. External inference uses ChatGPT Work or Codex allowances or credits. Identity sign-in alone grants no conversation history or memories. [OpenAI account and plan documentation](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)

Anthropic documents consumer subscription authorization for its native applications. We found no supported third-party consumer chat client integration. An Electron WebContentsView isolates a page but supplies no provider authorization, upload API, or history permission. [Anthropic authentication guidance](https://code.claude.com/docs/en/legal-and-compliance)

## Run locally

Use Node.js 22.13 or later and the Swift compiler on macOS. Install dependencies with npm ci and launch with npm start. Run npm test for storage and validation checks, npm run build for the production renderer and macOS OCR helper, and npm run test:desktop for the Electron interface checks.

Select Capture region on macOS and drag across the area you need. Escape cancels the native picker. Screen Recording permission is required. Use the screen or window picker on Windows. You can also paste images, drop files, or choose multiple files with Attach a file. Click a thumbnail to inspect the attachment. Up to six items fit in a draft.
