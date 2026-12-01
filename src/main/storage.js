import { DatabaseSync } from 'node:sqlite';
import { defaults, settingsSchema } from '../shared/schema.js';

export function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, updated INTEGER NOT NULL, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS usage (created INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, input INTEGER NOT NULL, output INTEGER NOT NULL);
  `);
  return {
    close: () => db.close(),
    settings() {
      const saved = db.prepare('SELECT value FROM settings WHERE id = 1').get();
      const previous = saved ? JSON.parse(saved.value) : {};
      const provider = previous.provider === 'Claude' ? 'Claude' : 'ChatGPT';
      return settingsSchema.parse({...defaults, ...previous, provider});
    },
    saveSettings(value) {
      db.prepare('INSERT OR REPLACE INTO settings VALUES (1, ?)').run(JSON.stringify(value));
    },
    list() {
      return db.prepare('SELECT value FROM chats ORDER BY updated DESC').all().map(({value}) => JSON.parse(value));
    },
    save(chat) {
      db.prepare('INSERT OR REPLACE INTO chats VALUES (?, ?, ?)').run(chat.id, chat.updated, JSON.stringify(chat));
    },
    remove(id) { db.prepare('DELETE FROM chats WHERE id = ?').run(id); },
    clear() { db.exec('DELETE FROM chats; PRAGMA wal_checkpoint(TRUNCATE);'); },
    prune(days) {
      if (days) db.prepare('DELETE FROM chats WHERE updated < ?').run(Date.now() - days * 86400000);
    },
    addUsage(provider, model, input, output) {
      db.prepare('INSERT INTO usage VALUES (?, ?, ?, ?, ?)').run(Date.now(), provider, model, input, output);
    },
    usage() { return db.prepare('SELECT * FROM usage ORDER BY created DESC LIMIT 200').all(); },
    tokensSince(time, provider) {
      return db.prepare('SELECT COALESCE(SUM(input + output), 0) AS total FROM usage WHERE created >= ? AND provider = ?')
        .get(time, provider).total;
    }
  };
}
