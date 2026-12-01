import assert from 'node:assert/strict';
import { _electron } from 'playwright';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';

const profile = await mkdtemp(join(tmpdir(),'gruppey-e2e-'));
const live = process.argv.includes('--live');
const vision = process.argv.includes('--vision');
const fixture = vision ? 'qwen2.5vl:3b' : live ? 'smollm2:135m' : 'test-fixture';
const record = process.argv.includes('--screenshots');
const target = resolve('portfolio/screenshots');
let app, server, posted;
const usage = {prompt_eval_count:18,eval_count:11,done:true};

async function launch() {
  app = await _electron.launch({args:['.',`--user-data-dir=${profile}`,'--use-fake-device-for-media-stream'],timeout:25_000,
    env:{...process.env, ELECTRON_ENABLE_LOGGING:'1'}});
  const page = await app.firstWindow();
  await page.getByRole('heading',{name:'A second set of eyes.'}).waitFor({timeout:15000});
  return page;
}
async function screenshot(page, name) {
  if (!record) return;
  await mkdir(target,{recursive:true});
  await page.screenshot({path:join(target,`${name}.png`),animations:'disabled',omitBackground:true});
}
const click = (page, name) => page.getByRole('button',{name,exact:true}).click();
try {
  if (!live) {
    server = createServer(async (request,response) => {
      if (request.url === '/api/tags') return response.end(JSON.stringify({models:[{name:fixture}]}));
      if (request.url !== '/api/chat') { response.statusCode=404; return response.end(); }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      posted = JSON.parse(Buffer.concat(chunks));
      response.setHeader('Content-Type','application/x-ndjson');
      const frame = content => JSON.stringify({message:{content}})+'\n';
      response.write(frame('Visible **stream fragment**'));
      setTimeout(() => response.end(frame(' from test fixture.\n\n```js\nconsole.log("safe");\n```')+JSON.stringify(usage)+'\n'),400);
    }).listen(0,'127.0.0.1');
    await once(server,'listening');
  }
  let page = await launch();
  const failures = [];
  page.on('pageerror',error => failures.push(error.message));
  assert.equal(await page.evaluate(() => typeof window.require),'undefined');
  assert.equal(await page.evaluate(async () => {try {await window.gruppey.mode('invalid');return false;} catch {return true;}}),true);
  await screenshot(page,'full');
  await click(page,'Expanded overlay');
  await page.locator('.shell.expanded').waitFor();
  assert.ok(await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].isAlwaysOnTop()));
  assert.ok(await app.evaluate(({globalShortcut}) => globalShortcut.isRegistered('CommandOrControl+Shift+Space')));
  await screenshot(page,'expanded');
  await click(page,'Compact overlay');
  await page.locator('.shell.compact').waitFor();
  await screenshot(page,'compact');
  await click(page,'Expand overlay');
  await click(page,'Full application');
  await click(page,'Settings');
  await page.getByRole('heading',{name:'Settings'}).waitFor();
  if (!live) await page.getByRole('spinbutton',{name:'Ollama loopback port'}).fill(String(server.address().port));
  await page.getByRole('button',{name:'Discover'}).click();
  await page.getByText(/models? found/).waitFor();
  await page.getByPlaceholder('Model identifier').fill(fixture);
  if (vision) await page.getByRole('spinbutton',{name:'Maximum output tokens per request'}).fill('192');
  await screenshot(page,'ollama-settings');
  await click(page,'Save changes');
  await page.getByRole('heading',{name:'Settings'}).waitFor({state:'detached'});
  await click(page,'Settings');
  await page.locator('.settings-form select').first().selectOption('openai');
  await screenshot(page,'openai-settings');
  await click(page,'Cancel');
  if (!live) {
    await app.evaluate(({systemPreferences}) => {
      if (process.platform === 'darwin') systemPreferences.askForMediaAccess = async () => true;
    });
    await click(page,'Settings');
    await click(page,'Audio');
    await page.getByPlaceholder('Enter a supported model identifier').fill('fixture-transcriber');
    await click(page,'Save changes');
    await click(page,'Record microphone');
    await page.getByText('Recording · Get consent from everyone present').waitFor({timeout:8000});
    await click(page,'Stop');
    await page.getByText('Recording ready').waitFor();
    await click(page,'Discard recording');
    await page.getByText('Recording ready').waitFor({state:'detached'});
    console.log('Microphone recording and deletion passed with Chromium’s synthetic device.');
  }
  const prompt = page.getByRole('textbox',{name:'Prompt'});
  const sample = await page.locator('.hero-mark').screenshot();
  await page.locator('input[type=file]').setInputFiles({name:'Gruppey interface sample.png',mimeType:'image/png',buffer:sample});
  await page.getByRole('button',{name:'Gruppey interface sample.png'}).waitFor();
  await click(page,'Gruppey interface sample.png');
  await screenshot(page,'attachment-preview');
  await click(page,'Close preview');
  if (vision) {
    await click(page,'Remove attachment');
    const image = await page.screenshot();
    await page.locator('input[type=file]').setInputFiles({name:'Gruppey desktop.png',mimeType:'image/png',buffer:image});
    await page.getByRole('button',{name:'Gruppey desktop.jpg'}).waitFor();
  } else if (live) await click(page,'Remove attachment');
  if (!live && await page.evaluate(async () => (await window.gruppey.state()).canOCR)) {
    const source = await page.screenshot();
    const text = await page.evaluate(data => window.gruppey.ocr({name:'test.png',type:'image/png',data}),source.toString('base64'));
    assert.match(text,/Gruppey|conversation|Desktop assistant/i);
  }
  await prompt.fill(vision ? 'Describe the application shown in this screenshot and name one visible control.' : live ? 'What is the capital city of France? Give a one-sentence answer.' : 'Explain this screenshot.');
  await click(page,'Send prompt');
  if (!live) {
    await page.getByText('stream fragment',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Copy code'}).waitFor();
    assert.equal(posted.messages[0].images.length,1);
  }
  const reply = page.locator('.message.assistant .message-body');
  await Promise.race([reply.waitFor({timeout:120000}),page.getByRole('alert').waitFor({timeout:120000}).then(async () => {throw new Error(await page.getByRole('alert').innerText());})]);
  await page.getByRole('button',{name:'Regenerate response'}).waitFor({timeout:120000});
  assert.ok((await reply.innerText()).trim().length > 0);
  if (live) {
    console.log('Live Ollama response:',(await reply.innerText()).trim().slice(0,160));
    if (!vision) assert.match(await reply.innerText(),/Paris/i);
    await screenshot(page,vision ? 'screenshot-analysis' : 'local-response');
  }
  assert.deepEqual(failures,[]);
  await app.close();app=null;
  app = await _electron.launch({args:['.',`--user-data-dir=${profile}`],timeout:25000});
  page = await app.firstWindow();
  await page.locator('.message.assistant').waitFor();
  await page.getByPlaceholder('Search conversations').fill('unrelated search');
  await page.getByText('No matching conversations').waitFor();
  await click(page,'Temporary conversation');
  await page.getByText('Temporary · history is off').waitFor();
  const idle = await app.evaluate(async ({app}) => {
    app.getAppMetrics();
    await new Promise(resolve => setTimeout(resolve,2000));
    return app.getAppMetrics().map(({type,memory,cpu}) => ({type,rssKiB:memory.workingSetSize,cpuPercent:cpu.percentCPUUsage}));
  });
  console.log('Two-second idle sample:',JSON.stringify(idle));
  await click(page,'Hide Gruppey');
  assert.equal(await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].isVisible()),false);
  console.log('Desktop checks passed:',live ? 'live Ollama' : 'stream fixture');
} finally {
  if (app) await app.close();
  if (server) { server.closeAllConnections(); server.close(); }
  await rm(profile,{recursive:true,force:true});
}
