import assert from 'node:assert/strict';
import { _electron } from 'playwright';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const profile = await mkdtemp(join(tmpdir(),'gruppey-phase2-test-'));
const args = ['.', '--user-data-dir='+profile];
let app;
try {
  app = await _electron.launch({args});
  const page = await app.firstWindow();
  await page.getByRole('heading',{name:'A second set of eyes.'}).waitFor();
  await page.getByLabel('Provider',{exact:true}).selectOption('Claude');
  await page.waitForFunction(async () => (await window.gruppey.state()).settings.provider === 'Claude');
  await page.getByRole('button',{name:'Accounts',exact:true}).click();
  await page.getByText('Consumer chat connection unavailable.',{exact:false}).first().waitFor();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  const png = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
  const file = {name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
  await page.locator('input[type=file]').setInputFiles([file,{...file,name:'second.png'}]);
  await page.locator('.attachment').nth(1).waitFor();
  for (const type of ['paste','drop']) {
    await page.evaluate(async ({type,png}) => {
      const bytes = Uint8Array.from(atob(png), ch => ch.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes],type+'.png',{type:'image/png'}));
      const event = type === 'paste' ? new ClipboardEvent(type,{clipboardData:transfer,bubbles:true}) : new DragEvent(type,{dataTransfer:transfer,bubbles:true});
      document.querySelector('textarea').dispatchEvent(event);
    },{type,png});
    await page.getByTitle(type+'.png',{exact:true}).waitFor();
  }
  await page.getByTitle('fixture.png',{exact:true}).click();
  await page.keyboard.press('Escape');
  await page.getByLabel('Remove attachment').first().click();
  assert.equal(await page.locator('.attachment').count(),3);
  assert.equal(await page.getByLabel('Send prompt').isDisabled(),true);
  await app.close();
  app = await _electron.launch({args});
  assert.equal(await (await app.firstWindow()).getByLabel('Provider',{exact:true}).inputValue(),'Claude');
  console.log('Desktop launch, accounts, restart, file selection, paste, drop, preview and removal passed.');
} finally {
  await app?.close();
  await rm(profile,{recursive:true,force:true});
}
