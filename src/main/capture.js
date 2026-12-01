import { desktopCapturer, nativeImage, systemPreferences } from 'electron';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
export async function captureSources() {
  const sources = await desktopCapturer.getSources({
    types: ['screen', 'window'], thumbnailSize: { width: 1600, height: 1000 }
  });
  if (!sources.length || sources.every(source => source.thumbnail.isEmpty())) {
    throw new Error('No screen content is available. Check Screen Recording permission in system settings.');
  }
  return sources.filter(source => !source.thumbnail.isEmpty());
}

export function encodeImage(image, name) {
  if (image.isEmpty()) throw new Error('The selected region could not be read.');
  if (image.getSize().width > 1280) image = image.resize({ width: 1280 });
  if (image.getSize().height > 960) image = image.resize({ height: 960 });
  return {name, type:'image/jpeg', data:image.toJPEG(85).toString('base64')};
}

export async function captureRegion(window) {
  if (process.platform !== 'darwin') throw new Error('Native region selection is available on macOS. Use the screen or window picker here.');
  if (systemPreferences.getMediaAccessStatus('screen') === 'denied') {
    throw new Error('Allow Screen Recording in macOS System Settings, then restart Gruppey.');
  }
  const directory = await mkdtemp(join(tmpdir(), 'gruppey-capture-'));
  const path = join(directory, 'region.png');
  window.hide();
  try {
    await run('/usr/sbin/screencapture', ['-i', '-s', '-x', path], {timeout: 120_000});
    const image = nativeImage.createFromPath(path);
    return image.isEmpty() ? null : encodeImage(image, 'Screen region.jpg');
  } finally {
    window.show();
    window.focus();
    await rm(directory, {recursive:true, force:true});
  }
}
