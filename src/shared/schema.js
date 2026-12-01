import { z } from 'zod';
import { shortcutActions } from './defaults.js';

export const idSchema = z.uuid();
export const scopeSchema = z.enum(['compact', 'expanded', 'full']);
export { defaults } from './defaults.js';
const model = z.string().trim().max(160);
const shortcut = z.string().max(70).regex(/^[A-Za-z0-9+]*$/);
export const settingsSchema = z.object({
  ollamaPort: z.number().int().min(1024).max(65535),
  provider: z.enum(['openai', 'ollama']), models: z.object({ openai: model, ollama: model }),
  system: z.string().max(12000), mode: scopeSchema, opacity: z.number().min(.55).max(1),
  blur: z.boolean(), font: z.number().int().min(12).max(21), scale: z.number().min(.8).max(1.25),
  animations: z.boolean(), alwaysOnTop: z.boolean(), startup: z.boolean(),
  keepAttachments: z.boolean(), inputUSD: z.number().min(0).max(100000), outputUSD: z.number().min(0).max(100000),
  retention: z.number().int().min(0).max(3650), contextTurns: z.number().int().min(2).max(24),
  maxOutput: z.number().int().min(128).max(8192), dailyTokens: z.number().int().min(0).max(10000000),
  microphone: z.string().max(256), transcriptionModel: model, speechLanguage: z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/),
  localSpeech: z.boolean(), speak: z.boolean(), shortcuts: z.object(Object.fromEntries(shortcutActions.map(key => [key, shortcut])))
});
export const attachmentSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(['image/jpeg', 'image/png', 'application/pdf', 'text/plain']),
  data: z.string().min(4).max(7_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/)
}).refine(({type,data}) => {
  if (data.length % 4 !== 0) return false;
  const signature = {'image/png':'\x89PNG\r\n\x1a\n', 'image/jpeg':'\xff\xd8\xff', 'application/pdf':'%PDF-'}[type];
  try { return !signature || atob(data.slice(0,12)).startsWith(signature); }
  catch { return false; }
}, 'The attachment bytes do not match the selected file type.');
export const messageSchema = z.object({
  id: idSchema, role: z.enum(['user', 'assistant']), content: z.string().max(100000),
  attachments: z.array(attachmentSchema).max(6).default([])
});
export const conversationSchema = z.object({
  id: idSchema, title: z.string().min(1).max(100), pinned: z.boolean(),
  created: z.number().int().nonnegative(), updated: z.number().int().nonnegative(),
  messages: z.array(messageSchema).max(500)
});
export const requestSchema = z.object({
  id: idSchema, messages: z.array(messageSchema).min(1).max(24)
}).superRefine(({messages}, ctx) => {
  const size = messages.flatMap(item => item.attachments).reduce((total, item) => total + item.data.length, 0);
  if (size > 13_000_000) ctx.addIssue({code:'custom', message:'Remove attachments to reduce the selected context.'});
  if (messages.at(-1).role !== 'user') ctx.addIssue({code:'custom', message:'A prompt must be the final message.'});
});
