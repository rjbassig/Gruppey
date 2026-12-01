# Contributing

Use Node.js 24 and npm. On macOS install the Xcode Command Line Tools for Vision OCR. Run `npm ci`, `npm test`, and `npm run build`. On a GUI host run `npm run test:desktop` for the loopback fixture.

Keep renderer calls in the fixed preload interface. Validate new privileged handlers in the main process. Keep provider requests out of the renderer. Use synthetic fixtures and remove private material from any screenshots before committing them.

Record what was verified on each OS and whether a provider response was real or fixture-backed.
