import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(request: NextRequest) {
  const ctx = await getAuthContext(request);
  const actingAdmin = ctx?.impersonatedBy ?? (ctx?.user.is_superadmin ? ctx.user : null);
  if (!actingAdmin) {
    return NextResponse.json({ error: "Acceso restringido a superadmin." }, { status: 403 });
  }

  const db = getDb();
  const users = db
    .prepare(
      `
      SELECT
        u.id,
        u.auth_provider_id,
        u.display_name,
        u.email,
        u.phone,
        u.email_verified,
        u.is_superadmin,
        u.created_at,
        COALESCE(cp.is_sharing_enabled, 0) AS is_sharing_enabled,
        (SELECT COUNT(*) FROM group_members gm WHERE gm.user_id = u.id) AS group_count
      FROM users u
      LEFT JOIN contact_profiles cp ON cp.user_id = u.id
      ORDER BY u.is_superadmin DESC, u.created_at DESC
      `
    )
    .all() as Array<{
      id: string;
      auth_provider_id: string | null;
      display_name: string;
      email: string;
      phone: string | null;
      email_verified: number;
      is_superadmin: number;
      created_at: string;
      is_sharing_enabled: number;
      group_count: number;
    }>;

  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      email_verified: Boolean(u.email_verified),
      is_superadmin: Boolean(u.is_superadmin),
      is_sharing_enabled: Boolean(u.is_sharing_enabled),
      is_demo: Boolean(u.auth_provider_id?.startsWith("demo:")),
    })),
  });
}
