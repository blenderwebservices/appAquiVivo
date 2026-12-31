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

export function signJwt(userId: string, email: string, ttlSeconds = ACCESS_TOKEN_TTL_SECONDS): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: userId,
      email,
      iat: now,
      exp: now + ttlSeconds,
    } satisfies JwtPayload)
  );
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

export function getUserById(userId: string): User | null {
  const db = getDb();
  const row = db
    .prepare("SELECT id, auth_provider_id, display_name, email, phone, avatar_url, created_at FROM users WHERE id = ?")
    .get(userId) as User | undefined;
  return row ?? null;
}

export function listDemoUsers(): User[] {
  const db = getDb();
  return db
    .prepare(
      "SELECT id, auth_provider_id, display_name, email, phone, avatar_url, created_at FROM users WHERE auth_provider_id LIKE 'demo:%' ORDER BY created_at ASC, display_name ASC"
    )
    .all() as unknown as User[];
}

export async function getSessionUser(request?: NextRequest): Promise<User | null> {
  // 1. Check Authorization: Bearer <JWT> header first (API-First / Phase 2 Mobile ready)
  if (request) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      const payload = verifyJwt(token);
      if (payload) {
        return getUserById(payload.sub);
      }
      return null;
    }
    const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (cookieToken) {
      const payload = verifyJwt(cookieToken);
      if (payload) {
        return getUserById(payload.sub);
      }
    }
    return null;
  }

  // 2. Fallback to Next.js Server Component cookies()
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!cookieToken) return null;
  const payload = verifyJwt(cookieToken);
  if (!payload) return null;
  return getUserById(payload.sub);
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
