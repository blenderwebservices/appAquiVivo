import { NextRequest, NextResponse } from "next/server";
import { getAuthContext, listDemoUsers } from "@/lib/auth";
import { describeServerError, getDb } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const ctx = await getAuthContext(request);

    if (!ctx) {
      return NextResponse.json({
        authenticated: false,
        user: null,
        impersonatedBy: null,
        groups: [],
        demoUsers: listDemoUsers(),
      });
    }

    const { user, impersonatedBy } = ctx;
    const isDemoUser = Boolean(user.auth_provider_id?.startsWith("demo:"));
    const demoUsers = isDemoUser ? listDemoUsers() : [];

    const db = getDb();
    const pwdRow = db
      .prepare("SELECT password_hash IS NOT NULL AS has_password FROM users WHERE id = ?")
      .get(user.id) as { has_password: number } | undefined;

    const groups = db
      .prepare(
        `
        SELECT
          g.id,
          g.name,
          g.description,
          g.created_by,
          g.created_at,
          gm.role,
          (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count
        FROM groups g
        JOIN group_members gm ON gm.group_id = g.id
        WHERE gm.user_id = ?
        ORDER BY g.created_at ASC
        `
      )
      .all(user.id);

    return NextResponse.json({
      authenticated: true,
      user,
      impersonatedBy,
      hasPassword: Boolean(pwdRow?.has_password),
      isDemoUser,
      groups,
      demoUsers,
    });
  } catch (err) {
    console.error("[auth/me] Server error:", err);
    return NextResponse.json(
      {
        authenticated: false,
        user: null,
        impersonatedBy: null,
        groups: [],
        demoUsers: [],
        serverError: describeServerError(err),
      },
      { status: 500 }
    );
  }
}
