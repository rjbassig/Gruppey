# Security review

Historical first-release documentation. For current account, capture and privacy behavior see the [current README](../README.md).


Review of Gruppey covered IPC, model output rendering, key and data storage, attachment handling, stream cancellation, permissions and Electron packaging. The OpenAI base URL is fixed and Ollama is confined to loopback with redirects disallowed. The renderer has no outbound network permission, model content cannot open links or load remote images, and error responses avoid exposing raw provider messages. The optional OpenAI token budget is a local estimate, with one active generation at a time.

Verification used source review, dependency advisories, unit checks and local integration tests. The release lockfile returned zero known advisories after updates to KaTeX and minimatch. Local data is accessible to processes running with the same operating-system identity.
