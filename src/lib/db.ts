import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { seedDatabaseIfEmpty } from "./seed";
import { hashPassword } from "./passwords";

function cleanEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  const unquoted = trimmed.replace(/^["']|["']$/g, "").trim();
  return unquoted || undefined;
}

let resolvedDataDir: string | null = null;
let resolvedDataDirStrategy: "env" | "cwd" | "home" | "tmp" = "cwd";

function isDirWritable(dir: string): boolean {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, `.write-probe-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, "ok");
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

export function getDataDir(): string {
  if (resolvedDataDir) return resolvedDataDir;

  const envDir = cleanEnvValue(process.env.CERCADETI_DATA_DIR);
  const candidates: Array<{ dir: string; strategy: "env" | "cwd" | "home" | "tmp" }> = [];

  if (envDir) {
    candidates.push({ dir: envDir, strategy: "env" });
  }
  candidates.push({ dir: path.join(process.cwd(), "data"), strategy: "cwd" });

  try {
    const home = os.homedir();
    if (home) {
      candidates.push({ dir: path.join(home, ".cercadeti-data"), strategy: "home" });
    }
  } catch {
    // ignore homedir lookup errors
  }

  candidates.push({ dir: path.join(os.tmpdir(), "cercadeti-data"), strategy: "tmp" });

  for (const candidate of candidates) {
    if (isDirWritable(candidate.dir)) {
      if (candidate.strategy !== "cwd" && candidate.strategy !== "env") {
        console.warn(
          `[db] Directorio ./data no tiene permisos de escritura; usando respaldo escribible (${candidate.strategy}): ${candidate.dir}`
        );
      }
      resolvedDataDir = candidate.dir;
      resolvedDataDirStrategy = candidate.strategy;
      return candidate.dir;
    }
  }

  // Last resort fallback
  const fallback = path.join(os.tmpdir(), "cercadeti-data");
  resolvedDataDir = fallback;
  resolvedDataDirStrategy = "tmp";
  return fallback;
}

export function getDataDirStrategy(): string {
  getDataDir();
  return resolvedDataDirStrategy;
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
PRAGMA busy_timeout = 5000;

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

function configureJournalMode(db: DatabaseSync) {
  try {
    db.exec("PRAGMA journal_mode = WAL;");
  } catch {
    try {
      db.exec("PRAGMA journal_mode = DELETE;");
    } catch {
      // ignore if in-memory or restricted pragma
    }
  }
}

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

  // Optional env-configured superadmin bootstrap/promotion (collision-safe when email changes)
  const envAdminEmail = cleanEnvValue(process.env.CERCADETI_SUPERADMIN_EMAIL)?.toLowerCase();
  const envAdminPass = cleanEnvValue(process.env.CERCADETI_SUPERADMIN_PASSWORD);
  if (envAdminEmail) {
    try {
      const existingByEmail = db
        .prepare("SELECT id FROM users WHERE lower(email) = ?")
        .get(envAdminEmail) as { id: string } | undefined;

      if (existingByEmail) {
        db.prepare("UPDATE users SET is_superadmin = 1, email_verified = 1 WHERE id = ?").run(
          existingByEmail.id
        );
        if (envAdminPass) {
          db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
            hashPassword(envAdminPass),
            existingByEmail.id
          );
        }
      } else {
        const existingEnvRow = db
          .prepare("SELECT id FROM users WHERE id = 'usr_superadmin_env'")
          .get() as { id: string } | undefined;

        if (existingEnvRow) {
          db.prepare(
            "UPDATE users SET auth_provider_id = ?, email = ?, email_verified = 1, is_superadmin = 1 WHERE id = 'usr_superadmin_env'"
          ).run(`local:${envAdminEmail}`, envAdminEmail);
          if (envAdminPass) {
            db.prepare("UPDATE users SET password_hash = ? WHERE id = 'usr_superadmin_env'").run(
              hashPassword(envAdminPass)
            );
          }
        } else if (envAdminPass) {
          db.prepare(
            `INSERT INTO users (id, auth_provider_id, display_name, email, password_hash, email_verified, is_superadmin)
             VALUES ('usr_superadmin_env', ?, 'Superadmin CercaDeTi', ?, ?, 1, 1)`
          ).run(`local:${envAdminEmail}`, envAdminEmail, hashPassword(envAdminPass));
        }
      }
    } catch (err) {
      console.error("[db] Superadmin bootstrap warning:", err);
    }
  }

  // Migrate legacy demo SVG placeholders to realistic JPGs in existing DBs
  const svgToJpgMap: Array<[string, string]> = [
    ["seed-cena-dominical.svg", "seed-cena-dominical.jpg"],
    ["seed-sorpresa-carlos.svg", "seed-sorpresa-carlos.jpg"],
    ["seed-parque-abuela.svg", "seed-parque-abuela.jpg"],
  ];
  const seedAssetsDir = path.join(process.cwd(), "src", "lib", "seed-assets");
  const hasLegacySvg = db
    .prepare(
      "SELECT 1 FROM photos WHERE storage_path IN ('seed-cena-dominical.svg', 'seed-sorpresa-carlos.svg', 'seed-parque-abuela.svg') LIMIT 1"
    )
    .get();
  if (hasLegacySvg) {
    const uploadsDir = getUploadsDir();
    for (const [svgName, jpgName] of svgToJpgMap) {
      const srcPath = path.join(seedAssetsDir, jpgName);
      const destPath = path.join(uploadsDir, jpgName);
      if (fs.existsSync(srcPath) && !fs.existsSync(destPath)) {
        fs.copyFileSync(srcPath, destPath);
      }
      db.prepare(
        "UPDATE photos SET storage_path = ?, mime_type = 'image/jpeg' WHERE storage_path = ?"
      ).run(jpgName, svgName);
    }
  }

  // Unify demo contact_profiles emails with users.email (@cercadeti.app)
  const demoEmailUpdates: Array<[string, string, string]> = [
    ["usr_elena", "elena@cercadeti.app", "elena.morales@ejemplo.mx"],
    ["usr_carlos", "carlos@cercadeti.app", "carlos.m@ejemplo.mx"],
    ["usr_sofia", "sofia@cercadeti.app", "sofia.herrera@ejemplo.mx"],
    ["usr_mateo", "mateo@cercadeti.app", "mateo@ejemplo.mx"],
    ["usr_carmen", "carmen@cercadeti.app", "carmen.morales@ejemplo.mx"],
  ];
  for (const [userId, nextEmail, oldEmail] of demoEmailUpdates) {
    db.prepare(
      "UPDATE contact_profiles SET email = ? WHERE user_id = ? AND email = ?"
    ).run(nextEmail, userId, oldEmail);
  }
}

function loadDatabaseSyncConstructor(): typeof DatabaseSync {
  try {
    // Lazy require so Node < 22.5 throws a catchable runtime error instead of crashing module import
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqliteMod = require("node:sqlite") as { DatabaseSync: typeof DatabaseSync };
    return sqliteMod.DatabaseSync;
  } catch {
    throw new Error(
      `El servidor está ejecutando Node.js ${process.version}, pero CercaDeTi requiere Node.js >= 22.5.0 para soporte nativo de node:sqlite.`
    );
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __cercadetiDb: DatabaseSync | undefined;
}

export function getDb(): DatabaseSync {
  if (!globalThis.__cercadetiDb) {
    const SqliteDatabase = loadDatabaseSyncConstructor();
    const configuredDbPath = cleanEnvValue(process.env.CERCADETI_DB_PATH);
    const dbPath =
      configuredDbPath ||
      path.join(getDataDir(), "cercadeti.db");

    if (dbPath !== ":memory:") {
      const parentDir = path.dirname(dbPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
    }

    const db = new SqliteDatabase(dbPath);
    configureJournalMode(db);
    db.exec(SCHEMA_SQL);
    if (cleanEnvValue(process.env.CERCADETI_SKIP_SEED) !== "1") {
      seedDatabaseIfEmpty(db, getUploadsDir());
    }
    ensureAuthSchemaMigrations(db);
    globalThis.__cercadetiDb = db;
  }
  return globalThis.__cercadetiDb;
}

export function resetDbForTests(db: DatabaseSync) {
  configureJournalMode(db);
  db.exec(SCHEMA_SQL);
  ensureAuthSchemaMigrations(db);
  globalThis.__cercadetiDb = db;
}

export function describeServerError(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message.slice(0, 260);
  }
  return "Error interno inesperado en el servidor.";
}
