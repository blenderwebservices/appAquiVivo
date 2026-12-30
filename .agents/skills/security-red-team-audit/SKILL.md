---
name: security-red-team-audit
description: Auditoría ofensiva de endpoints para detectar IDOR en fotos, fugas en el directorio, publicación prematura de acuerdos o acceso sin membresía al grupo.
---

# Auditoría Red-Team de Seguridad - CercaDeTi

Antes de aprobar una entrega, ejecuta estas pruebas adversarias:
1. **IDOR en Medios (`/api/v1/media/:photoId`):** Intentar acceder a la URL firmada de Elena iniciando sesión como Carlos (bloqueado en `photo_blocks`) → debe responder HTTP 403.
2. **Directorio sin Permiso:** Consultar `GET /api/v1/groups/:groupId/directory` como Mateo → la respuesta JSON **no** debe contener la cadena del domicilio ni el teléfono de Carlos ni Sofía.
3. **Acuerdo sin Consenso:** Intentar que un usuario que no participa en `agreement_approvals` vote en `POST /api/v1/agreements/:id/vote` → debe responder HTTP 403.
4. **Modificación de Bloqueos por Terceros:** Intentar llamar `PATCH /api/v1/photos/:photoId/blocks` siendo otro miembro distinto al `uploader_id` → debe responder HTTP 403.
5. **Path Traversal en Fotos:** Intentar enviar `storagePath: "../../etc/passwd"` en `POST /api/v1/groups/:groupId/photos` → debe rechazarse con HTTP 400.
