import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { assertGroupMember } from "@/lib/privacy";
import { MAX_PHOTO_BYTES, savePrivateUploadedImage } from "@/lib/signed-urls";

/**
 * Accepts multipart/form-data image upload (compressed & EXIF-stripped on client),
 * validates MIME and size, stores it in the private uploads directory (never public/),
 * and returns a storagePath handle to commit with POST /api/v1/groups/:groupId/photos.
 */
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

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Debes adjuntar una imagen." }, { status: 400 });
    }

    if (file.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "La imagen excede el límite máximo de 5 MB." },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const saved = savePrivateUploadedImage({
      buffer: Buffer.from(arrayBuffer),
      mimeType: file.type,
    });

    return NextResponse.json(
      {
        storagePath: saved.storagePath,
        mimeType: saved.mimeType,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error subiendo imagen.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
