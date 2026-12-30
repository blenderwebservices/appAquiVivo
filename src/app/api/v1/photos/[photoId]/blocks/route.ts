import { NextRequest, NextResponse } from "next/server";
import { updatePhotoBlocksSchema } from "@shared/schemas";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emitGroupEvent } from "@/lib/realtime";

/**
 * Only the original photo uploader can edit the selective denylist (photo_blocks).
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
  if (photo.uploader_id !== user.id) {
    return NextResponse.json(
      { error: "Solo el autor de la foto puede modificar los bloqueos." },
      { status: 403 }
    );
  }

  const body = await request.json();
  const parsed = updatePhotoBlocksSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Lista de bloqueos inválida" }, { status: 400 });
  }

  const validMemberIds = new Set(
    (
      db
        .prepare("SELECT user_id FROM group_members WHERE group_id = ? AND user_id != ?")
        .all(photo.group_id, user.id) as Array<{ user_id: string }>
    ).map((m) => m.user_id)
  );

  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM photo_blocks WHERE photo_id = ?").run(photoId);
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

  emitGroupEvent(photo.group_id, "photo");
  return NextResponse.json({ ok: true });
}
