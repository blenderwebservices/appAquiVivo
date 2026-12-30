import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { canUserAccessPhoto } from "@/lib/privacy";
import { readPrivatePhotoFile, verifySignedPhotoParams } from "@/lib/signed-urls";

/**
 * Private Media Broker:
 * 1. Verifies cryptographic HMAC signature & TTL expiration.
 * 2. Verifies authenticated session matches the signed `uid` (prevents sharing signed URLs to blocked users!).
 * 3. Re-checks group membership and `NOT EXISTS photo_blocks` live in DB (immediate revocation!).
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ photoId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { photoId } = await context.params;
  const uid = request.nextUrl.searchParams.get("uid") || "";
  const exp = Number(request.nextUrl.searchParams.get("exp") || "0");
  const sig = request.nextUrl.searchParams.get("sig") || "";

  if (uid !== user.id || !verifySignedPhotoParams({ photoId, viewerUserId: uid, exp, sig })) {
    return NextResponse.json({ error: "URL firmada inválida o expirada." }, { status: 403 });
  }

  const access = canUserAccessPhoto(photoId, user.id);
  if (!access.allowed || !access.storagePath) {
    return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
  }

  const fileBytes = readPrivatePhotoFile(access.storagePath);
  if (!fileBytes) {
    return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(fileBytes), {
    status: 200,
    headers: {
      "Content-Type": access.mimeType || "image/jpeg",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
