import { defineConfig } from 'vite';
export default defineConfig({ esbuild: { jsx: 'automatic' }, base: './', build: { target: 'chrome130' } });
