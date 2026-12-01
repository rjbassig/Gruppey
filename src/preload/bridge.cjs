const { contextBridge, ipcRenderer } = require('electron');
const invoke = channel => async value => {
  const result = await ipcRenderer.invoke(channel, value);
  if (result.error) throw new Error(result.error);
  return result.value;
};
const subscribe = channel => callback => {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};
contextBridge.exposeInMainWorld('gruppey', {
  state:invoke('state:get'), saveSettings:invoke('settings:set'), accountSettings:invoke('account:settings'),
  saveChat:invoke('chat:save'), deleteChat:invoke('chat:delete'),
  clearChats:invoke('chat:clear'), exportChat:invoke('chat:export'),
  mode:invoke('window:mode'), hide:invoke('window:hide'), minimize:invoke('window:minimize'),
  copy:invoke('clipboard:copy'), region:invoke('capture:region'), sources:invoke('capture:list'),
  selectSource:invoke('capture:select'), clearSources:invoke('capture:clear'), ocr:invoke('capture:ocr'), audio:invoke('audio:authorize'),
  generation:subscribe('generation'), shortcut:subscribe('shortcut')
});
