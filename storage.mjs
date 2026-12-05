import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const eventNames = ['result_made', 'share_clicked', 'waitlist_clicked', 'referred_visit'];
const dir = process.env.DATA_DIR || fileURLToPath(new URL('./data/', import.meta.url));
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, 'counts.sqlite'));
db.exec('PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS counts (name TEXT PRIMARY KEY, total INTEGER NOT NULL)');
const upsert = db.prepare('INSERT INTO counts VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET total = total + 1');
const select = db.prepare('SELECT total FROM counts WHERE name = ?');
export const record = name => upsert.run(name);
export const counts = () => Object.fromEntries(eventNames.map(name => [name, select.get(name)?.total || 0]));
