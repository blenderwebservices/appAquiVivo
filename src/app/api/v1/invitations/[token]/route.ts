import { NextRequest, NextResponse } from "next/server";
import type { InvitationPublicDTO, InvitationStatus } from "@shared/types";
import { getDb } from "@/lib/db";

/**
 * Public limited endpoint: returns ONLY group name, description, and inviter's first name.
 * Never exposes phone numbers, emails, addresses, or member lists.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const db = getDb();

  const row = db
    .prepare(
      `
      SELECT
        i.token,
        i.status,
        i.expires_at,
        g.name AS group_name,
        g.description AS group_description,
        u.display_name AS inviter_name
      FROM invitations i
      JOIN groups g ON g.id = i.group_id
      JOIN users u ON u.id = i.invited_by
      WHERE i.token = ?
      `
    )
    .get(token) as
    | {
        token: string;
        status: InvitationStatus;
        expires_at: string;
        group_name: string;
        group_description: string | null;
        inviter_name: string;
      }
    | undefined;

  if (!row) {
    return NextResponse.json({ error: "Invitación no encontrada." }, { status: 404 });
  }

  const isExpired = new Date(row.expires_at).getTime() < Date.now() || row.status === "expired";
  const inviterFirstName = row.inviter_name.trim().split(/\s+/)[0] || "Un contacto";

  const payload: InvitationPublicDTO = {
    token: row.token,
    groupName: row.group_name,
    groupDescription: row.group_description,
    inviterFirstName,
    status: isExpired && row.status === "pending" ? "expired" : row.status,
    isExpired,
  };

  return NextResponse.json({ invitation: payload });
}
