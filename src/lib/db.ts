import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { seedDatabaseIfEmpty } from "./seed";
import { hashPassword } from "./passwords";

const DATA_DIR = process.env.CERCADETI_DATA_DIR || path.join(process.cwd(), "data");
const DB_PATH = process.env.CERCADETI_DB_PATH || path.join(DATA_DIR, "cercadeti.db");

export function getDataDir(): string {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  return DATA_DIR;
}

export function getUploadsDir(): string {
  const dir = path.join(getDataDir(), "uploads");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  auth_provider_id TEXT,
  display_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  password_hash TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0,
  is_superadmin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'member')) DEFAULT 'member',
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_name TEXT,
  target_phone TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'declined', 'expired')) DEFAULT 'pending',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contact_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  is_sharing_enabled INTEGER NOT NULL DEFAULT 0,
  full_name TEXT,
  phone TEXT,
  email TEXT,
  address_text TEXT,
  address_lat REAL,
  address_lng REAL,
  emergency_notes TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contact_visibility (
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  can_view_address INTEGER NOT NULL DEFAULT 0,
  can_view_phone INTEGER NOT NULL DEFAULT 0,
  can_view_email INTEGER NOT NULL DEFAULT 0,
  granted_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (owner_user_id, viewer_user_id, group_id)
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('direct', 'group')),
  title TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS conversation_participants (
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TEXT,
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'call_summary')) DEFAULT 'text',
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS agreements (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  source_conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
  source_message_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
  proposed_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending_consent', 'published', 'rejected')) DEFAULT 'pending_consent',
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS agreement_approvals (
  agreement_id TEXT NOT NULL REFERENCES agreements(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  decided_at TEXT,
  PRIMARY KEY (agreement_id, user_id)
);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  uploader_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  caption TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS photo_blocks (
  photo_id TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  blocked_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (photo_id, blocked_user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_contact_visibility_lookup ON contact_visibility(group_id, viewer_user_id, owner_user_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_agreements_group_status ON agreements(group_id, status);
CREATE INDEX IF NOT EXISTS idx_photos_group_created ON photos(group_id, created_at);
CREATE INDEX IF NOT EXISTS idx_photo_blocks_user ON photo_blocks(blocked_user_id, photo_id);
CREATE INDEX IF NOT EXISTS idx_invitations_token ON invitations(token);
CREATE INDEX IF NOT EXISTS idx_email_verif_user ON email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_pwd_reset_user ON password_reset_tokens(user_id);
`;

function ensureAuthSchemaMigrations(db: DatabaseSync) {
  const cols = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));

  if (!colNames.has("password_hash")) {
    db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT;");
  }
  if (!colNames.has("email_verified")) {
    db.exec("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;");
    db.exec("UPDATE users SET email_verified = 1 WHERE auth_provider_id LIKE 'demo:%';");
  }
  if (!colNames.has("is_superadmin")) {
    db.exec("ALTER TABLE users ADD COLUMN is_superadmin INTEGER NOT NULL DEFAULT 0;");
  }

  // Optional env-configured superadmin bootstrap/promotion
  const envAdminEmail = process.env.CERCADETI_SUPERADMIN_EMAIL?.trim().toLowerCase();
  const envAdminPass = process.env.CERCADETI_SUPERADMIN_PASSWORD?.trim();
  if (envAdminEmail) {
    const existing = db
      .prepare("SELECT id FROM users WHERE lower(email) = ?")
      .get(envAdminEmail) as { id: string } | undefined;
    if (existing) {
      db.prepare("UPDATE users SET is_superadmin = 1, email_verified = 1 WHERE id = ?").run(
        existing.id
      );
      if (envAdminPass) {
        db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
          hashPassword(envAdminPass),
          existing.id
        );
      }
    } else if (envAdminPass) {
      db.prepare(
        `INSERT INTO users (id, auth_provider_id, display_name, email, password_hash, email_verified, is_superadmin)
         VALUES ('usr_superadmin_env', ?, 'Superadmin CercaDeTi', ?, ?, 1, 1)`
      ).run(`local:${envAdminEmail}`, envAdminEmail, hashPassword(envAdminPass));
    }
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __cercadetiDb: DatabaseSync | undefined;
}

export function getDb(): DatabaseSync {
  if (!globalThis.__cercadetiDb) {
    if (DB_PATH !== ":memory:") {
      getDataDir();
    }
    const db = new DatabaseSync(DB_PATH);
    db.exec(SCHEMA_SQL);
    ensureAuthSchemaMigrations(db);
    if (process.env.CERCADETI_SKIP_SEED !== "1") {
      seedDatabaseIfEmpty(db, getUploadsDir());
    }
    globalThis.__cercadetiDb = db;
  }
  return globalThis.__cercadetiDb;
}

export function resetDbForTests(db: DatabaseSync) {
  db.exec(SCHEMA_SQL);
  ensureAuthSchemaMigrations(db);
  globalThis.__cercadetiDb = db;
}
