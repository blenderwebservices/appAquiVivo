import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import type { User } from "@shared/types";
import { getDb } from "./db";

const SESSION_COOKIE_NAME = "cercadeti_session";
const JWT_SECRET =
  process.env.CERCADETI_JWT_SECRET || "cercadeti-dev-secret-change-in-production-2026";
const ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days for local dev convenience

interface JwtPayload {
  sub: string;
  email: string;
  impersonatedBy?: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): string {
  const pad = 4 - (input.length % 4);
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/") + (pad < 4 ? "=".repeat(pad) : "");
  return Buffer.from(normalized, "base64").toString("utf8");
}

export function signJwt(
  userId: string,
  email: string,
  ttlSeconds = ACCESS_TOKEN_TTL_SECONDS,
  impersonatedBy?: string
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payloadObj: JwtPayload = {
    sub: userId,
    email,
    iat: now,
    exp: now + ttlSeconds,
  };
  if (impersonatedBy) {
    payloadObj.impersonatedBy = impersonatedBy;
  }
  const payload = base64UrlEncode(JSON.stringify(payloadObj));
  const signature = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest();
  return `${header}.${payload}.${base64UrlEncode(signature)}`;
}

export function verifyJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${payload}`).digest()
    );
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(base64UrlDecode(payload)) as JwtPayload;
    if (!decoded.sub || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

interface RawUserRow {
  id: string;
  auth_provider_id: string | null;
  display_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  email_verified: number;
  is_superadmin: number;
  created_at: string;
}

function mapUserRow(row: RawUserRow): User {
  return {
    id: row.id,
    auth_provider_id: row.auth_provider_id,
    display_name: row.display_name,
    email: row.email,
    phone: row.phone,
    avatar_url: row.avatar_url,
    email_verified: Boolean(row.email_verified),
    is_superadmin: Boolean(row.is_superadmin),
    created_at: row.created_at,
  };
}

export function getUserById(userId: string): User | null {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT id, auth_provider_id, display_name, email, phone, avatar_url, email_verified, is_superadmin, created_at FROM users WHERE id = ?"
    )
    .get(userId) as RawUserRow | undefined;
  return row ? mapUserRow(row) : null;
}

export function listDemoUsers(): User[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT id, auth_provider_id, display_name, email, phone, avatar_url, email_verified, is_superadmin, created_at FROM users WHERE auth_provider_id LIKE 'demo:%' ORDER BY created_at ASC, display_name ASC"
    )
    .all() as unknown as RawUserRow[];
  return rows.map(mapUserRow);
}

export interface AuthContext {
  user: User;
  impersonatedBy: User | null;
}

export async function getAuthContext(request?: NextRequest): Promise<AuthContext | null> {
  let token: string | undefined;

  if (request) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else {
      token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    }
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }

  if (!token) return null;
  const payload = verifyJwt(token);
  if (!payload) return null;

  const user = getUserById(payload.sub);
  if (!user) return null;

  let impersonatedBy: User | null = null;
  if (payload.impersonatedBy) {
    const admin = getUserById(payload.impersonatedBy);
    if (admin?.is_superadmin) {
      impersonatedBy = admin;
    }
  }

  return { user, impersonatedBy };
}

export async function getSessionUser(request?: NextRequest): Promise<User | null> {
  const ctx = await getAuthContext(request);
  return ctx?.user ?? null;
}

export function getSessionCookieConfig(token: string) {
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ACCESS_TOKEN_TTL_SECONDS,
  };
}

export function getClearSessionCookieConfig() {
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };
}
