# Privacy

Historical first-release documentation. For current account, capture and privacy behavior see the [current README](../README.md).


Gruppey sends the submitted prompt, chosen recent context, system instructions, model identifier, and compatible attachments to the configured provider. Gruppey sends Ollama requests only to the configured loopback port and excludes cloud-tagged models. Ollama daemon settings determine whether the daemon has its own cloud access. OpenAI inference and audio transcription leave the machine and follow OpenAI's API data policies. OpenAI Responses requests set `store: false`.

Screen capture requires a user action. Attachment previews allow review before submission. The window is visible under normal screen sharing and can be hidden manually. Microphone capture starts only from a user action. Recordings are kept in memory until discarded or explicitly sent for cloud transcription. On-device recognition requests local processing when Chromium supports it. OCR uses Apple Vision locally.

Saved conversations, settings and usage are in the application’s user data folder. Saved chats can include attachments. Disable attachment persistence in Settings to omit attachments from new history writes. Temporary conversations skip history writes while provider usage is still counted. Retention and history deletion apply to conversations. Local chats are ordinary SQLite data protected by the operating-system user account and any enabled disk encryption. Exported files and system backups have their own copies. API keys are encrypted using Electron safeStorage and stored separately from chats.
