import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createInvitationSchema } from "@shared/schemas";
import { buildWhatsAppInviteUrl } from "@shared/whatsapp";
import type { InvitationDTO, InvitationStatus } from "@shared/types";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { assertGroupMember } from "@/lib/privacy";
import { emitGroupEvent } from "@/lib/realtime";
import { getPublicOrigin } from "@/lib/url";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { groupId } = await context.params;
  if (!assertGroupMember(groupId, user.id)) {
    return NextResponse.json({ error: "Sin acceso a este grupo" }, { status: 403 });
  }

  const db = getDb();
  const group = db.prepare("SELECT name FROM groups WHERE id = ?").get(groupId) as { name: string };
  const rows = db
    .prepare(
      `
      SELECT
        i.id,
        i.group_id,
        i.invited_by,
        u.display_name AS invited_by_name,
        i.target_name,
        i.target_phone,
        i.token,
        i.status,
        i.expires_at,
        i.created_at
      FROM invitations i
      JOIN users u ON u.id = i.invited_by
      WHERE i.group_id = ?
      ORDER BY i.created_at DESC
      `
    )
    .all(groupId) as Array<{
    id: string;
    group_id: string;
    invited_by: string;
    invited_by_name: string;
    target_name: string | null;
    target_phone: string;
    token: string;
    status: InvitationStatus;
    expires_at: string;
    created_at: string;
  }>;

  const origin = getPublicOrigin(request);
  const now = Date.now();

  const maskPhone = (phone: string) => {
    const digits = phone.replace(/\D/g, "");
    return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : "••••";
  };

  const invitations: InvitationDTO[] = rows.map((row) => {
    const isExpired =
      row.status === "pending" && new Date(row.expires_at).getTime() < now;
    const effectiveStatus: InvitationStatus = isExpired ? "expired" : row.status;
    const isPending = effectiveStatus === "pending";
    const inviteUrl = isPending ? `${origin}/invite/${row.token}` : "";
    return {
      id: row.id,
      groupId: row.group_id,
      invitedBy: row.invited_by,
      invitedByName: row.invited_by_name,
      targetName: row.target_name,
      targetPhone: isPending ? row.target_phone : maskPhone(row.target_phone),
      token: isPending ? row.token : "",
      status: effectiveStatus,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      inviteUrl,
      whatsappUrl: isPending
        ? buildWhatsAppInviteUrl({
            phone: row.target_phone,
            groupName: group.name,
            inviterName: row.invited_by_name,
            inviteUrl,
            targetName: row.target_name,
          })
        : "",
    };
  });

  return NextResponse.json({ invitations });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { groupId } = await context.params;
  if (!assertGroupMember(groupId, user.id)) {
    return NextResponse.json({ error: "Sin acceso a este grupo" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = createInvitationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const group = db.prepare("SELECT name FROM groups WHERE id = ?").get(groupId) as { name: string };
  const id = `inv_${crypto.randomBytes(6).toString("hex")}`;
  const token = crypto.randomBytes(20).toString("base64url");
  const expiresAt = new Date(
    Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000
  ).toISOString();

  db.prepare(
    `
    INSERT INTO invitations (id, group_id, invited_by, target_name, target_phone, token, status, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    `
  ).run(
    id,
    groupId,
    user.id,
    parsed.data.targetName ?? null,
    parsed.data.targetPhone,
    token,
    expiresAt
  );

  const origin = getPublicOrigin(request);
  const inviteUrl = `${origin}/invite/${token}`;
  const invitation: InvitationDTO = {
    id,
    groupId,
    invitedBy: user.id,
    invitedByName: user.display_name,
    targetName: parsed.data.targetName ?? null,
    targetPhone: parsed.data.targetPhone,
    token,
    status: "pending",
    expiresAt,
    createdAt: new Date().toISOString(),
    inviteUrl,
    whatsappUrl: buildWhatsAppInviteUrl({
      phone: parsed.data.targetPhone,
      groupName: group.name,
      inviterName: user.display_name,
      inviteUrl,
      targetName: parsed.data.targetName ?? null,
    }),
  };

  emitGroupEvent(groupId, "invite");
  return NextResponse.json({ invitation }, { status: 201 });
}
