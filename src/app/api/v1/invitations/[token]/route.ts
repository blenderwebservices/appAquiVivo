import { NextRequest, NextResponse } from "next/server";
import type { InvitationPublicDTO, InvitationStatus } from "@shared/types";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { assertGroupMember } from "@/lib/privacy";

/**
 * Public limited endpoint: returns ONLY group name, description, inviter's first name,
 * and invitee's first name (if provided). Never exposes phone numbers, emails, addresses,
 * or member lists. If the caller is authenticated, indicates whether they are already a member.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const db = getDb();

  const row = db
    .prepare(
      `
      SELECT
        i.token,
        i.group_id,
        i.target_name,
        i.status,
        i.expires_at,
        g.name AS group_name,
        g.description AS group_description,
        u.display_name AS inviter_name,
        u.auth_provider_id AS inviter_auth_provider_id
      FROM invitations i
      JOIN groups g ON g.id = i.group_id
      JOIN users u ON u.id = i.invited_by
      WHERE i.token = ?
      `
    )
    .get(token) as
    | {
        token: string;
        group_id: string;
        target_name: string | null;
        status: InvitationStatus;
        expires_at: string;
        group_name: string;
        group_description: string | null;
        inviter_name: string;
        inviter_auth_provider_id: string | null;
      }
    | undefined;

  if (!row) {
    return NextResponse.json({ error: "Invitación no encontrada." }, { status: 404 });
  }

  const isExpired = new Date(row.expires_at).getTime() < Date.now() || row.status === "expired";
  const inviterFirstName = row.inviter_name.trim().split(/\s+/)[0] || "Un contacto";
  const targetFirstName = row.target_name?.trim() || null;

  const user = await getSessionUser(request);
  const alreadyMember = user ? Boolean(assertGroupMember(row.group_id, user.id)) : false;

  const isDemoInvite =
    row.token === "familia-morales-lucia-demo" ||
    Boolean(row.inviter_auth_provider_id?.startsWith("demo:"));

  const payload: InvitationPublicDTO = {
    token: row.token,
    groupName: row.group_name,
    groupDescription: row.group_description,
    inviterFirstName,
    targetFirstName,
    alreadyMember,
    groupId: alreadyMember ? row.group_id : undefined,
    isDemoInvite,
    status: isExpired && row.status === "pending" ? "expired" : row.status,
    isExpired,
  };

  return NextResponse.json({ invitation: payload });
}
