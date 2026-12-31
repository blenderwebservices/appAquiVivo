function isLocalHost(host: string): boolean {
  const bare = host.split(":")[0]?.toLowerCase() ?? "";
  return bare === "localhost" || bare === "127.0.0.1" || bare === "0.0.0.0" || bare === "::1";
}

function firstHeaderValue(value: string | null): string {
  if (!value) return "";
  return value.split(",")[0]?.trim() ?? "";
}

function safeOriginFromUrl(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves the public origin of the app behind reverse proxies (Nginx, Traefik, Cloudflare, etc.).
 * Priority:
 * 1. Explicit env var NEXT_PUBLIC_APP_URL or APP_URL
 * 2. Non-local X-Forwarded-Host / Host headers paired with X-Forwarded-Proto
 * 3. Browser Origin / Referer header (covers proxies that overwrite Host with localhost:3000)
 * 4. Host header or request.nextUrl.origin (for local development)
 */
export function getPublicOrigin(request: {
  headers: Headers;
  nextUrl: Pick<URL, "protocol" | "origin">;
}): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "").trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  const forwardedHost = firstHeaderValue(request.headers.get("x-forwarded-host"));
  const host = firstHeaderValue(request.headers.get("host"));
  const forwardedProto = firstHeaderValue(request.headers.get("x-forwarded-proto"));

  const pickProto = (candidateHost: string): string => {
    if (forwardedProto === "http" || forwardedProto === "https") {
      return forwardedProto;
    }
    if (!isLocalHost(candidateHost)) {
      return "https";
    }
    return request.nextUrl.protocol.replace(":", "") || "http";
  };

  if (forwardedHost && !isLocalHost(forwardedHost)) {
    return `${pickProto(forwardedHost)}://${forwardedHost}`;
  }

  if (host && !isLocalHost(host)) {
    return `${pickProto(host)}://${host}`;
  }

  // Reverse proxy may overwrite Host with localhost:3000; fall back to browser Origin/Referer
  const originHeader = safeOriginFromUrl(request.headers.get("origin"));
  if (originHeader && !isLocalHost(new URL(originHeader).host)) {
    return originHeader;
  }

  const refererOrigin = safeOriginFromUrl(request.headers.get("referer"));
  if (refererOrigin && !isLocalHost(new URL(refererOrigin).host)) {
    return refererOrigin;
  }

  if (host) {
    return `${pickProto(host)}://${host}`;
  }

  return request.nextUrl.origin || "http://localhost:3000";
}
