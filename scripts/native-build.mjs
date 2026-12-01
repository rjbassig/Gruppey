import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

if (process.platform === 'darwin') {
  const input = resolve('resources/native/OCR.swift');
  const output = resolve('resources/native/bin/gruppey-ocr');
  mkdirSync(dirname(output),{recursive:true});
  const current = () => { try { return statSync(output).mtimeMs >= statSync(input).mtimeMs; } catch { return false; } };
  if (!current()) execFileSync('/usr/bin/swiftc',['-O','-module-cache-path','resources/native/bin/cache',input,'-o',output],{stdio:'inherit'});
}
