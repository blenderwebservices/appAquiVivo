---
name: secure-media-signed-urls
description: Reglas para subida segura de fotografías, eliminación de metadatos EXIF/GPS, almacenamiento privado sin URLs públicas y emisión/verificación de URLs firmadas temporales con control de photo_blocks.
---

# Medios Privados con URLs Firmadas - CercaDeTi

1. **Nunca en `public/`:** Las fotos subidas deben residir exclusivamente en almacenamiento privado (`data/uploads/` localmente o bucket privado S3/GCS/Supabase Storage en producción).
2. **Limpieza EXIF y Compresión:** Antes de subir, recomprimir la imagen en el cliente mediante `<canvas>` para eliminar metadatos EXIF (ubicación GPS accidental) y limitar el peso máximo a 5 MB.
3. **Validación Estricta:** Permitir solo MIME types de imagen seguros (`image/jpeg`, `image/png`, `image/webp`, `image/gif`) y sanitizar `storage_path` con `path.basename()` para impedir path traversal.
4. **URLs Firmadas Temporales (TTL 5–15 min):** Firmar con HMAC-SHA256 ligando `photoId + viewerUserId + exp`.
5. **Revalidación en Entrega:** El endpoint `/api/v1/media/:photoId` debe validar firma, vigencia, coincidencia de sesión y re-verificar `NOT EXISTS photo_blocks` en vivo para que un bloqueo recién agregado revoque el acceso de inmediato.
