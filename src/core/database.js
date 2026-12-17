import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export class Store {
  constructor(path) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS cases (
        id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL,
        target_id TEXT NOT NULL, actor_id TEXT NOT NULL, action TEXT NOT NULL,
        reason TEXT NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS cases_target ON cases(guild_id, target_id, id DESC);
      PRAGMA user_version = 1;
    `);
  }
  get(key) {
    const row = this.db.prepare('SELECT value FROM state WHERE key = ?').get(key);
    return row ? JSON.parse(row.value) : null;
  }
  set(key, value) {
    this.db
      .prepare(
        'INSERT INTO state(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      )
      .run(key, JSON.stringify(value));
    return value;
  }
  delete(key) {
    this.db.prepare('DELETE FROM state WHERE key = ?').run(key);
  }
  list(prefix) {
    return this.db
      .prepare('SELECT key, value FROM state WHERE substr(key, 1, ?) = ?')
      .all(prefix.length, prefix)
      .map((row) => ({ key: row.key, value: JSON.parse(row.value) }));
  }
  addCase({ guildId, targetId, actorId, action, reason }) {
    return Number(
      this.db
        .prepare(
          'INSERT INTO cases(guild_id, target_id, actor_id, action, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(guildId, targetId, actorId, action, reason, Date.now()).lastInsertRowid,
    );
  }
  cases(guildId, targetId, limit = 10) {
    return this.db
      .prepare('SELECT * FROM cases WHERE guild_id = ? AND target_id = ? ORDER BY id DESC LIMIT ?')
      .all(guildId, targetId, limit);
  }
  close() {
    this.db.close();
  }
}
