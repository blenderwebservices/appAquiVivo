import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { updatePhotoSchema } from "@shared/schemas";
import { getSessionUser } from "@/lib/auth";
import { getDb, getUploadsDir } from "@/lib/db";
import { emitGroupEvent } from "@/lib/realtime";

/**
 * Edit photo caption and/or selective blocks (uploader only).
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ photoId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { photoId } = await context.params;
  const db = getDb();

  const photo = db
    .prepare("SELECT id, group_id, uploader_id FROM photos WHERE id = ?")
    .get(photoId) as { id: string; group_id: string; uploader_id: string } | undefined;

  if (!photo) {
    return NextResponse.json({ error: "Foto no encontrada" }, { status: 404 });
  }
  if (photo.uploader_id !== user.id && !user.is_superadmin) {
    return NextResponse.json(
      { error: "Solo quien subió la foto puede editarla." },
      { status: 403 }
    );
  }

  const body = await request.json();
  const parsed = updatePhotoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  db.exec("BEGIN");
  try {
    if (parsed.data.caption !== undefined) {
      db.prepare("UPDATE photos SET caption = ? WHERE id = ?").run(
        parsed.data.caption?.trim() || null,
        photoId
      );
    }

    if (parsed.data.blockedUserIds !== undefined) {
      const validMemberIds = new Set(
        (
          db
            .prepare("SELECT user_id FROM group_members WHERE group_id = ? AND user_id != ?")
            .all(photo.group_id, photo.uploader_id) as Array<{ user_id: string }>
        ).map((m) => m.user_id)
      );

      db.prepare("DELETE FROM photo_blocks WHERE photo_id = ?").run(photoId);
      const insertBlock = db.prepare(
        "INSERT OR IGNORE INTO photo_blocks (photo_id, blocked_user_id) VALUES (?, ?)"
      );
      for (const blockedId of parsed.data.blockedUserIds) {
        if (validMemberIds.has(blockedId)) {
          insertBlock.run(photoId, blockedId);
        }
      }
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  emitGroupEvent(photo.group_id, "photo");
  return NextResponse.json({ ok: true });
}

/**
 * Delete a photo and its private file (uploader only).
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ photoId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { photoId } = await context.params;
  const db = getDb();

  const photo = db
    .prepare("SELECT id, group_id, uploader_id, storage_path FROM photos WHERE id = ?")
    .get(photoId) as
    | { id: string; group_id: string; uploader_id: string; storage_path: string }
    | undefined;

  if (!photo) {
    return NextResponse.json({ error: "Foto no encontrada" }, { status: 404 });
  }
  if (photo.uploader_id !== user.id && !user.is_superadmin) {
    return NextResponse.json(
      { error: "Solo quien subió la foto puede eliminarla." },
      { status: 403 }
    );
  }

  db.prepare("DELETE FROM photos WHERE id = ?").run(photoId);

  // Remove underlying private file if no other photo row references it
  const remaining = db
    .prepare("SELECT COUNT(*) as count FROM photos WHERE storage_path = ?")
    .get(photo.storage_path) as { count: number };

  if (remaining.count === 0) {
    const safeName = path.basename(photo.storage_path);
    const fullPath = path.join(getUploadsDir(), safeName);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }

  emitGroupEvent(photo.group_id, "photo");
  return NextResponse.json({ ok: true });
}
