export const shortcutActions = ['toggle', 'focus', 'capture', 'record', 'newChat'];
export const defaults = {
  provider: 'ChatGPT',
  mode: 'full', opacity: 0.96, blur: true, font: 14, scale: 1,
  animations: true, alwaysOnTop: true, startup: false, retention: 0, keepAttachments: true,
  microphone: '', speechLanguage: 'en-US', localSpeech: true, speak: false, shortcuts: {
    toggle: 'CommandOrControl+Shift+Space', focus: 'CommandOrControl+Shift+G',
    capture: 'CommandOrControl+Shift+S', record: 'CommandOrControl+Shift+M',
    newChat: 'CommandOrControl+Shift+N'
  }
};
