import crypto from "node:crypto";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { createPhotoSchema } from "@shared/schemas";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { assertGroupMember, getProtectedPhotos } from "@/lib/privacy";
import { emitGroupEvent } from "@/lib/realtime";

function mimeFromStoragePath(storagePath: string): string {
  const ext = path.extname(storagePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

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

  const photos = getProtectedPhotos(groupId, user.id);
  return NextResponse.json({ photos });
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
  const parsed = createPhotoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos de la foto inválidos", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // Prevent path traversal
  const safePath = path.basename(parsed.data.storagePath);
  if (safePath !== parsed.data.storagePath) {
    return NextResponse.json({ error: "Ruta de archivo inválida." }, { status: 400 });
  }

  const db = getDb();
  const validMemberIds = new Set(
    (
      db
        .prepare("SELECT user_id FROM group_members WHERE group_id = ? AND user_id != ?")
        .all(groupId, user.id) as Array<{ user_id: string }>
    ).map((m) => m.user_id)
  );

  const photoId = `pho_${crypto.randomBytes(6).toString("hex")}`;
  const now = new Date().toISOString();

  db.exec("BEGIN");
  try {
    db.prepare(
      `
      INSERT INTO photos (id, group_id, uploader_id, storage_path, mime_type, caption, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `
    ).run(
      photoId,
      groupId,
      user.id,
      safePath,
      mimeFromStoragePath(safePath),
      parsed.data.caption ?? null,
      now
    );

    const insertBlock = db.prepare(
      "INSERT OR IGNORE INTO photo_blocks (photo_id, blocked_user_id) VALUES (?, ?)"
    );
    for (const blockedId of parsed.data.blockedUserIds) {
      if (validMemberIds.has(blockedId)) {
        insertBlock.run(photoId, blockedId);
      }
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  emitGroupEvent(groupId, "photo");
  return NextResponse.json({ photoId }, { status: 201 });
}
