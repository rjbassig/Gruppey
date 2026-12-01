import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { defaults, requestSchema, settingsSchema, conversationSchema } from '../src/shared/schema.js';
import { openStore } from '../src/main/storage.js';
const prompt = (attachments = [], content = 'Hello') => ({id:randomUUID(),role:'user',content,attachments});
test('IPC rejects invalid settings, non-user terminal messages, and oversized context', () => {
  assert.ok(settingsSchema.safeParse(defaults).success);
  assert.equal(settingsSchema.safeParse({...defaults, opacity:1.5}).success,false);
  assert.equal(requestSchema.safeParse({id:randomUUID(),messages:[{...prompt(),role:'assistant'}]}).success,false);
  const file = {name:'a.png',type:'image/png',data:'A'.repeat(7_000_000)};
  assert.equal(requestSchema.safeParse({id:randomUUID(),messages:[prompt([file,file])]}).success,false);
});
test('local conversation, settings, usage, export inputs, and retention persist through restart', () => {
  const directory = mkdtempSync(join(tmpdir(),'gruppey-test-'));
  try {
    const path = join(directory,'test.sqlite');
    const first = openStore(path);
    const now = Date.now();
    const chat = {id:randomUUID(),title:'Test',pinned:true,created:now,updated:now,messages:[prompt()]};
    assert.ok(conversationSchema.safeParse(chat).success);
    first.save(chat);
    first.save({...chat,id:randomUUID(),updated:now-172800000});
    first.saveSettings({...defaults,provider:'legacy',opacity:.77});
    first.addUsage('openai','test',120,10);
    first.close();
    const second = openStore(path);
    assert.deepEqual(second.list()[0],chat);
    assert.equal(second.settings().opacity,.77);
    assert.equal(second.settings().provider,'ChatGPT');
    assert.equal(second.tokensSince(now-1000,'openai'),130);
    second.prune(1);
    assert.equal(second.list().length,1);
    second.clear();
    assert.deepEqual(second.list(),[]);
    second.close();
  } finally { rmSync(directory,{recursive:true,force:true}); }
});
