---
name: postgres-rls-privacy-guard
description: Diseña, implementa y audita políticas de privacidad granular (Allowlist de directorio, Denylist de fotos y consenso de acuerdos) en PostgreSQL y la API. Usar al crear migraciones, endpoints de datos sensibles o pruebas de seguridad.
---

# Reglas de Privacidad Granular - CercaDeTi

Cuando implementes o modifiques tablas o endpoints relacionados con datos de usuarios, fotos o acuerdos, sigue estrictamente estas reglas:

1. **Principio de Denegación por Defecto:** Toda tabla con datos de usuario debe tener `ENABLE ROW LEVEL SECURITY` y ninguna política abierta (`USING (true)`).
2. **Directorio (Allowlist):** Nunca devuelvas `address_text`, `phone` o `email` si `is_sharing_enabled = false` o si no existe permiso explícito en `contact_visibility`.
3. **Fotos (Denylist):** Verifica siempre `NOT EXISTS` en `photo_blocks` antes de listar metadatos **y** antes de firmar o servir cualquier URL del almacenamiento privado.
4. **Cero Fricción Social:** Si un usuario no tiene permiso para ver un dato, el endpoint debe omitir los campos o devolver `null` con estado `isPrivate: true`, sin indicar si el dueño lo excluyó o simplemente no llenó el perfil.
5. **Verificación Obligatoria:** Por cada política o endpoint creado, genera al menos un test automatizado negativo (un usuario no autorizado intentando leer el recurso debe recibir 0 filas o HTTP 403).
