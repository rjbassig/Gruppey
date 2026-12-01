import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { defaults, requestSchema, settingsSchema, conversationSchema } from '../src/shared/schema.js';
import { openStore } from '../src/main/storage.js';
import { ollamaInput, openAIInput, publicError, readNDJSON } from '../src/main/providers.js';

const prompt = (attachments = [], content = 'Hello') => ({id:randomUUID(),role:'user',content,attachments});
test('IPC rejects invalid settings, non-user terminal messages, and oversized context', () => {
  assert.ok(settingsSchema.safeParse(defaults).success);
  assert.equal(settingsSchema.safeParse({...defaults, opacity:1.5}).success,false);
  assert.equal(requestSchema.safeParse({id:randomUUID(),messages:[{...prompt(),role:'assistant'}]}).success,false);
  const file = {name:'a.png',type:'image/png',data:'A'.repeat(7_000_000)};
  assert.equal(requestSchema.safeParse({id:randomUUID(),messages:[prompt([file,file])]}).success,false);
});
test('provider payloads keep image, text, and PDF formats explicit', () => {
  const image = {name:'a.png',type:'image/png',data:'iVBORw0KGgo='};
  const text = {name:'log.txt',type:'text/plain',data:Buffer.from('failure at line 10').toString('base64')};
  const pdf = {name:'file.pdf',type:'application/pdf',data:'JVBERi0='};
  const [message] = openAIInput([prompt([image,text,pdf])]);
  assert.deepEqual(message.content.map(part => part.type),['input_text','input_image','input_text','input_file']);
  assert.equal(ollamaInput([prompt([image,text])])[0].images[0],image.data);
  assert.match(ollamaInput([prompt([image,text])])[0].content,/failure at line 10/);
  assert.throws(() => ollamaInput([prompt([pdf])]),/does not accept PDFs/);
});
test('NDJSON parser preserves UTF-8 and unfinished lines across network frames', async () => {
  const content = Buffer.from('{"text":"café"}\n\n{"done":true}');
  const parts = [content.subarray(0,13),content.subarray(13,20),content.subarray(20)];
  const result = [];
  for await (const part of readNDJSON(parts)) result.push(part);
  assert.deepEqual(result,[{text:'café'},{done:true}]);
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
    first.saveSettings({...defaults,opacity:.77});
    first.addUsage('openai','test',120,10);
    first.close();
    const second = openStore(path);
    assert.deepEqual(second.list()[0],chat);
    assert.equal(second.settings().opacity,.77);
    assert.equal(second.tokensSince(now-1000,'openai'),130);
    second.prune(1);
    assert.equal(second.list().length,1);
    second.clear();
    assert.deepEqual(second.list(),[]);
    second.close();
  } finally { rmSync(directory,{recursive:true,force:true}); }
});
test('provider errors do not surface credentials or raw error content', () => {
  assert.doesNotMatch(publicError(Object.assign(new Error('secret-value'),{status:401})),/secret-value/);
  assert.match(publicError({status:429}),/quota/);
});
