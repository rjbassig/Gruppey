import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { app } from 'electron';

const path = () => app.isPackaged ? join(process.resourcesPath,'gruppey-ocr') : join(app.getAppPath(),'resources/native/bin/gruppey-ocr');
export const canOCR = () => process.platform === 'darwin' && existsSync(path());
export async function inspectImage(file) {
  if (!canOCR() || !file.type.startsWith('image/')) throw new Error('OCR is unavailable on this platform.');
  return new Promise((resolve,reject) => {
    const child = spawn(path(),[],{stdio:['pipe','pipe','ignore'],timeout:60000});
    const chunks = [];
    let size = 0;
    child.stdout.on('data',chunk => { size+=chunk.length; if (size <= 500_000) chunks.push(chunk); else child.kill(); });
    child.stdin.on('error',reject);
    child.on('error',reject);
    child.on('close',code => code === 0 ? resolve(Buffer.concat(chunks).toString('utf8').slice(0,30000)) : reject(new Error('OCR failed.')));
    child.stdin.end(Buffer.from(file.data,'base64'));
  });
}
