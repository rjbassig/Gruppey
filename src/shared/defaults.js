export const shortcutActions = ['toggle', 'focus', 'capture', 'record', 'newChat'];
export const defaults = {
  provider: 'ollama', ollamaPort: 11434, models: { openai: '', ollama: '' }, system: '',
  mode: 'full', opacity: 0.96, blur: true, font: 14, scale: 1,
  animations: true, alwaysOnTop: true, startup: false, retention: 0, keepAttachments: true,
  contextTurns: 12, maxOutput: 2048, dailyTokens: 0, microphone: '', inputUSD: 0, outputUSD: 0,
  transcriptionModel: '', speechLanguage: 'en-US', localSpeech: false, speak: false, shortcuts: {
    toggle: 'CommandOrControl+Shift+Space', focus: 'CommandOrControl+Shift+G',
    capture: 'CommandOrControl+Shift+S', record: 'CommandOrControl+Shift+M',
    newChat: 'CommandOrControl+Shift+N'
  }
};
