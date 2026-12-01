import { app, BrowserWindow, Menu, Tray, clipboard, dialog, globalShortcut, ipcMain, nativeImage, net, protocol, safeStorage, screen, session, systemPreferences } from 'electron';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync, existsSync, renameSync, rmSync } from 'node:fs';
import { z } from 'zod';
import { attachmentSchema, conversationSchema, idSchema, requestSchema, scopeSchema, settingsSchema } from '../shared/schema.js';
import { shortcutActions } from '../shared/defaults.js';
import { openStore } from './storage.js';
import { providerFor, ProviderError, publicError, transcribe } from './providers.js';
import { captureRegion, captureSources, encodeImage } from './capture.js';
import { canOCR, inspectImage } from './ocr.js';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const dist = join(root, 'dist');
const pageURL = 'gruppey://app/index.html';
const pageOrigin = 'gruppey://app';
protocol.registerSchemesAsPrivileged([{scheme:'gruppey', privileges:{standard:true,secure:true,stream:true}}]);
const sizes = {compact:[642,87], expanded:[660,650], full:[1090,750]};
let window, tray, store, settings, keyPath, boundsPath;
let mode = 'full';
let bounds = {};
let captureBusy = false;
let candidates = [];
let microphoneApproved = false;
let active;
let quitting = false;
const diagnostic = process.argv.includes('--diagnostic');

function credentialAvailable() {
  return safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
}
function credential() {
  if (!credentialAvailable() || !existsSync(keyPath)) return '';
  try { return safeStorage.decryptString(readFileSync(keyPath)); }
  catch { throw new ProviderError('The stored key cannot be read. Replace it in Settings.'); }
}
function setCredential(key) {
  if (!key) {
    rmSync(keyPath, {force:true});
    return;
  }
  if (!credentialAvailable()) throw new Error('Secure credential storage is unavailable on this system.');
  writeFileSync(keyPath + '.tmp', safeStorage.encryptString(key), {mode:0o600});
  renameSync(keyPath + '.tmp', keyPath);
}
function persistedSettings() {
  return {settings, hasKey:existsSync(keyPath), version:app.getVersion()};
}
function assertSender(event) {
  if (event.sender !== window?.webContents || event.senderFrame?.url !== pageURL || event.senderFrame !== event.sender.mainFrame) {
    throw new Error('Untrusted window.');
  }
}
function handle(name, schema, callback, classify = () => 'Gruppey could not complete that action. Try again.') {
  ipcMain.handle(name, async (event, input) => {
    assertSender(event);
    const result = schema.safeParse(input);
    if (!result.success) return {error:'The request is invalid or exceeds Gruppey’s size limits.'};
    try { return {value:await callback(result.data)}; }
    catch (error) { return {error:classify(error)}; }
  });
}
const noInput = z.undefined();
const notify = (name, value) => {
  if (window && !window.isDestroyed()) window.webContents.send(name, value);
};
function action(name) {
  if (name === 'toggle' && window.isVisible()) return window.hide();
  window.show();
  window.focus();
  if (name !== 'toggle') notify('shortcut', name);
}
function bindShortcuts(accelerators) {
  globalShortcut.unregisterAll();
  const unavailable = [];
  for (const name of shortcutActions) {
    if (!accelerators[name]) continue;
    try {
      if (!globalShortcut.register(accelerators[name], () => action(name))) unavailable.push(name);
    } catch { unavailable.push(name); }
  }
  return unavailable;
}
function keepBounds() {
  if (quitting || !window || window.isDestroyed()) return;
  bounds[mode] = window.getBounds();
  try { writeFileSync(boundsPath + '.tmp', JSON.stringify(bounds), {mode:0o600}); renameSync(boundsPath + '.tmp', boundsPath); }
  catch { /* Window state is optional. */ }
}
function setMode(next) {
  if (next !== mode) keepBounds();
  mode = next;
  const saved = bounds[next];
  const display = saved ? screen.getDisplayMatching(saved) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const area = display.workArea;
  const [initialWidth, initialHeight] = sizes[next];
  const width = Math.min(area.width, Math.max(420, saved?.width || initialWidth));
  const height = Math.min(area.height, Math.max(next === 'compact' ? 87 : 370, saved?.height || initialHeight));
  const x = Math.max(area.x, Math.min(saved?.x ?? area.x + (area.width - width) / 2, area.x + area.width - width));
  const y = Math.max(area.y, Math.min(saved?.y ?? area.y + (area.height - height) / 2, area.y + area.height - height));
  window.setMinimumSize(420, next === 'compact' ? 87 : 370);
  window.setBounds({x:Math.round(x), y:Math.round(y), width, height});
  window.setAlwaysOnTop(next !== 'full' && settings.alwaysOnTop);
}
function visualSettings() {
  window.setOpacity(settings.opacity);
  if (process.platform === 'darwin') window.setVibrancy(settings.blur ? 'under-window' : null);
  window.webContents.setZoomFactor(settings.scale);
  window.setAlwaysOnTop(mode !== 'full' && settings.alwaysOnTop);
}
function privateText(error) { return error instanceof ProviderError ? error.message : publicError(error); }
function registerIPC() {
  handle('state:get', noInput, () => {
    store.prune(settings.retention);
    return {...persistedSettings(), chats:store.list(), usage:store.usage(), mode, canOCR:canOCR()};
  });
  handle('settings:set', settingsSchema, next => {
    const failures = bindShortcuts(next.shortcuts);
    if (failures.length) {
      bindShortcuts(settings.shortcuts);
      throw new ProviderError(`Shortcut unavailable: ${failures.join(', ')}. Choose another key combination.`);
    }
    try {
      if (next.startup !== settings.startup && process.platform !== 'linux') app.setLoginItemSettings({openAtLogin:next.startup});
      store.saveSettings(next);
    } catch (error) {
      bindShortcuts(settings.shortcuts);
      throw error;
    }
    settings = next;
    store.prune(settings.retention);
    visualSettings();
    return persistedSettings();
  }, privateText);
  handle('key:set', z.string().trim().max(512), value => { setCredential(value); return persistedSettings(); }, () => 'Could not update the API key in secure credential storage.');
  handle('models:list', z.object({provider:z.enum(['openai','ollama']),port:z.number().int().min(1024).max(65535)}),
    ({provider,port}) => providerFor(provider).models(provider === 'openai' ? credential() : '',port), privateText);
  handle('chat:save', conversationSchema, chat => store.save(settings.keepAttachments ? chat : {
    ...chat, messages:chat.messages.map(message => ({...message,attachments:[]}))
  }));
  handle('chat:delete', idSchema, id => store.remove(id));
  handle('chat:clear', noInput, () => store.clear());
  handle('chat:export', z.object({chat:conversationSchema, format:z.enum(['json','md'])}), async ({chat,format}) => {
    const {canceled,filePath} = await dialog.showSaveDialog(window, {defaultPath:`gruppey-conversation.${format}`, filters:[{name:format,extensions:[format]}]});
    if (canceled) return false;
    const content = format === 'json' ? JSON.stringify(chat, null, 2) : `# ${chat.title}\n\n` + chat.messages.map(item =>
      `## ${item.role === 'user' ? 'You' : 'Gruppey'}\n\n${item.content}\n\n` +
      item.attachments.map(file => `Attachment: ${file.name}\n`).join('')).join('\n');
    writeFileSync(filePath, content, {mode:0o600});
    return true;
  });
  handle('generate:start', requestSchema, request => {
    if (active) throw new ProviderError('Stop the current response before sending another prompt.');
    const state = settings;
    const provider = state.provider;
    const model = state.models[provider];
    if (!model) throw new ProviderError('Choose a model in Settings first.');
    const key = provider === 'openai' ? credential() : '';
    const messages = request.messages.slice(-state.contextTurns);
    if (provider === 'openai' && state.dailyTokens) {
      const midnight = new Date().setHours(0,0,0,0);
      const roughInput = messages.reduce((sum, message) => sum + message.content.length +
        message.attachments.reduce((total, file) => total + file.data.length, 0), state.system.length);
      if (store.tokensSince(midnight, provider) + roughInput + state.maxOutput > state.dailyTokens) {
        throw new ProviderError('This request exceeds your estimated daily token budget. Reduce context or adjust the budget in Settings.');
      }
    }
    const controller = new AbortController();
    active = {id:request.id, controller};
    const update = payload => notify('generation', {id:request.id,...payload});
    void (async () => {
      try {
        let length = 0;
        const [input,output] = await providerFor(provider).stream({key,model,messages,settings:state,signal:controller.signal,emit(delta) {
          length += delta.length;
          if (length > 100000) throw new ProviderError('The response exceeded the local storage limit.');
          update({type:'delta',delta});
        }});
        store.addUsage(provider,model,input,output);
        if (!length) throw new ProviderError('The model returned no text. Try a shorter prompt or choose a different model.');
        update({type:'done',usage:store.usage()});
      } catch (error) {
        update({type:controller.signal.aborted ? 'stopped' : 'error', error:privateText(error)});
      } finally { active = undefined; }
    })();
    return true;
  }, privateText);
  handle('generate:stop', idSchema, id => { if (active?.id === id) active.controller.abort(); });
  handle('window:mode', scopeSchema, value => { setMode(value); return mode; });
  handle('window:hide', noInput, () => window.hide());
  handle('window:minimize', noInput, () => window.minimize());
  handle('clipboard:copy', z.string().max(100000), text => clipboard.writeText(text));
  handle('capture:region', noInput, async () => {
    if (captureBusy) return null;
    captureBusy = true;
    try { return await captureRegion(window); }
    finally { captureBusy = false; }
  }, () => 'Region capture failed. Check Screen Recording permission and use the screen picker on Windows.');
  handle('capture:list', noInput, async () => {
    candidates = await captureSources();
    return candidates.map(source => ({id:source.id,name:source.name,preview:source.thumbnail.resize({width:240}).toDataURL()}));
  }, () => 'No sources are available. Check Screen Recording permission.');
  handle('capture:select', z.string().max(200), id => {
    const source = candidates.find(item => item.id === id);
    candidates = [];
    return source ? encodeImage(source.thumbnail, source.name.slice(0,190) + '.jpg') : null;
  });
  handle('capture:clear', noInput, () => { candidates = []; });
  handle('capture:ocr', attachmentSchema, inspectImage, () => 'Could not extract text from this image.');
  handle('audio:authorize', noInput, async () => {
    microphoneApproved = process.platform !== 'darwin' || await systemPreferences.askForMediaAccess('microphone');
    return microphoneApproved;
  }, () => 'Allow microphone access in system settings and try again.');
  handle('audio:transcribe', z.object({
    data:z.custom(data => ArrayBuffer.isView(data) && data.byteLength > 0 && data.byteLength <= 18_000_000),
    mime:z.enum(['audio/webm','audio/ogg','audio/mp4'])
  }), ({data,mime}) => transcribe(credential(),settings.transcriptionModel,data,mime), privateText);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => window && action('focus'));
  app.whenReady().then(async () => {
    if (diagnostic) console.time('ready-to-show');
    app.setName('gruppey.');
    const data = app.getPath('userData');
    keyPath = join(data,'openai.key');
    boundsPath = join(data,'window.json');
    try { bounds = JSON.parse(readFileSync(boundsPath,'utf8')); } catch { bounds = {}; }
    store = openStore(join(data,'gruppey.sqlite'));
    settings = store.settings();
    mode = settings.mode;
    protocol.handle('gruppey', request => {
      const url = new URL(request.url);
      if (request.method !== 'GET' || url.host !== 'app') return new Response(null, {status:404});
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch { return new Response(null, {status:400}); }
      const path = resolve(dist, '.' + pathname);
      const local = relative(dist,path);
      if (!local || isAbsolute(local) || local === '..' || local.startsWith('..' + sep) || !existsSync(path)) {
        return new Response(null, {status:404});
      }
      return net.fetch(pathToFileURL(path).href);
    });
    const trustedMedia = (contents, origin, permission, types, mainFrame) =>
      contents === window?.webContents && origin === pageOrigin && mainFrame !== false &&
      permission === 'media' && microphoneApproved && types.length === 1 && types[0] === 'audio';
    session.defaultSession.setPermissionRequestHandler((contents,permission,callback,details) => {
      const origin = details.requestingUrl === pageURL ? pageOrigin : '';
      callback(trustedMedia(contents,origin,permission,details.mediaTypes ?? [],details.isMainFrame));
    });
    session.defaultSession.setPermissionCheckHandler((contents,permission,origin,details) =>
      trustedMedia(contents,origin,permission,[details.mediaType],details.isMainFrame));
    window = new BrowserWindow({
      ...Object.fromEntries(['width','height'].map((key,index) => [key,sizes[mode][index]])),
      show:false, frame:false, transparent:true, backgroundColor:'#00000000',
      title:'gruppey.', fullscreenable:false,
      icon:join(root,'resources/icons/icon.png'),
      webPreferences:{preload:join(root,'src/preload/bridge.cjs'), contextIsolation:true, nodeIntegration:false, sandbox:true,
        webviewTag:false, devTools:false, spellcheck:false}
    });
    window.webContents.setWindowOpenHandler(() => ({action:'deny'}));
    window.webContents.on('will-navigate', event => event.preventDefault());
    registerIPC();
    bindShortcuts(settings.shortcuts);
    setMode(mode);
    visualSettings();
    window.on('moved',keepBounds);
    window.on('resized',keepBounds);
    window.on('close',event => { if (!quitting) { event.preventDefault(); window.hide(); } });
    const icon = nativeImage.createFromPath(join(root,'resources/icons/trayTemplate.png'));
    icon.setTemplateImage(process.platform === 'darwin');
    if (!icon.isEmpty()) {
      tray = new Tray(icon);
      tray.setToolTip('gruppey.');
      tray.setContextMenu(Menu.buildFromTemplate([
        {label:'Show Gruppey',click:() => action('focus')}, {label:'Hide Gruppey',click:() => window.hide()},
        {type:'separator'}, {role:'quit'}
      ]));
    }
    Menu.setApplicationMenu(Menu.buildFromTemplate([{role:'appMenu'},{role:'editMenu'},{role:'windowMenu'}]));
    window.once('ready-to-show', () => {
      if (diagnostic) {
        console.timeEnd('ready-to-show');
        console.log(JSON.stringify(app.getAppMetrics().map(({type,memory,cpu}) => ({type,memory,cpu}))));
      }
      window.show();
    });
    await window.loadURL(pageURL);
  }).catch(() => {
    dialog.showErrorBox('Gruppey couldn’t start', 'Check that the application is installed correctly and its local data folder is writable.');
    app.quit();
  });
  app.on('activate', () => window?.show());
  app.on('before-quit', () => { keepBounds(); quitting = true; active?.controller.abort(); globalShortcut.unregisterAll(); });
}
