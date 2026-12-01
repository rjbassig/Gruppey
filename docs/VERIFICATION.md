# Verification

Historical first-release documentation. For current account, capture and privacy behavior see the [current README](../README.md).


Tested on an Apple M3 Pro using Electron 45.5.0 and Node.js 24 for the harness. Tests use fresh temporary profiles and public sample assets.

| Check | Result |
| --- | --- |
| Node tests | 5 passed. Covered IPC schema limits, persistence and retention after reopen, OpenAI and Ollama payloads, split NDJSON frames, and safe error messages. |
| Electron fixture | Passed. Launched all window modes, checked always-on-top and shortcut registration, streamed a fixture over actual loopback IPC, previewed and sent image context, rendered a code block, verified local OCR, and exercised record, stop, review and discard with Chromium’s synthetic microphone. Checked history search, restart and manual hide. |
| Live Ollama text | Passed with SmolLM2 135M. Real generated reply was streamed, stored, and recovered on restart. |
| Live Ollama image | Passed with Qwen2.5-VL 3B. An actual Gruppey screenshot was resized and sent to the model, which identified the app and its Dictate control. |
| Dependency advisories | Latest npm audit for the resolved Gruppey lockfile reported 0. Reference audits are in [Security review](SECURITY-REVIEW.md). |
| Physical microphone, live on-device speech, and OS capture consent flows | Require OS-granted access or an installed speech pack. The automated microphone verification used the synthetic device and the image-analysis check used an app screenshot. |
| OpenAI generation and transcription | Request mapping and UI are implemented. Real requests require a user-supplied API key and provider usage. |
| Apple Silicon distribution | DMG produced, checksum validated, application signature verified, and the packaged application reached a rendered window in an isolated profile. Local ad-hoc signature, without Developer ID notarization. |
| Windows x64 distribution | Portable ZIP produced and archive tested. The NSIS compiler could not run on this Apple Silicon host (spawn error -86). Installer and in-OS testing remain for a Windows host. |
| Intel Mac | Build configuration supports the matching host build. No Intel run was performed. |

## Performance sample

The packaged app reached Electron’s ready-to-show event in 193.5 ms after the app-ready callback on one local launch. This interval excludes Electron initialization before that callback.

The two-second idle sample after restarting and loading the completed vision chat reported about 0.11% CPU summed across the four Electron processes. Reported working sets summed to about 464 MiB, with shared pages potentially counted in more than one process. The browser process itself reported about 193 MiB. The local model runtime and its memory are outside these figures.

In a separate direct run, Apple Vision recognized the full Retina screenshot in 31.8 seconds. The OCR subprocess uses a 60-second bound to accommodate cold starts. These are development observations on one host.
