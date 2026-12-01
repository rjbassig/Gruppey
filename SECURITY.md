# Security

Report security problems privately to the maintainer. Include affected versions and the expected security boundary. Leave credentials and private data out of reports.

Gruppey isolates its renderer, disables renderer Node and developer tools, blocks external navigation and new windows, and serves static assets from a restricted local protocol. The main process checks the calling window and validates each IPC payload. It owns provider networking, SQLite, clipboard, capture, export, and operating-system-backed credential encryption.

See [review results](docs/SECURITY-REVIEW.md) and [privacy](docs/PRIVACY.md) for reviewed surfaces and verification limits.
