# Plan de Implementación — Ajustes de Consistencia, Privacidad y Flujo de Invitaciones

**Fecha:** 2027-01-01  
**Fuente:** `docs/especificacion-ajustes-2027-01-01.md`  
**Responsable de privacidad (ARCO):** Francisco Gomez de S.F.S. (`contacto@solutions-factory-studio.app`)

---

## Resumen de hallazgos y objetivos

A partir de `docs/especificacion-ajustes-2027-01-01.md` y la revisión del código actual, se identificaron 7 ajustes necesarios para alinear la experiencia real con la promesa de privacidad Zero-Trust:

1. **Contraseña obligatoria en registro y login (eliminar texto "opcional por ahora").**
2. **Separación limpia de estados en la Landing** (sin sesión vs. sesión demo vs. sesión real).
3. **Privacidad en historial de invitaciones y reflejo inmediato en el directorio** tras aceptar invitación.
4. **Invitación de Lucía vista como Carlos**: detectar si ya es miembro, deshabilitar aceptación y mostrar el nombre de la persona invitada (`Lucía`).
5. **Migración automática de fotos demo reales** en bases SQLite existentes (reemplazando `seed-*.svg` por `seed-*.jpg`).
6. **Consistencia de correo de Carlos** (y resto de personajes demo) entre `users` y `contact_profiles`.
7. **Aviso de Privacidad completo** con Responsable, Contacto Directo y Derechos ARCO.

---

## Cambios propuestos por módulo

### 1. Autenticación con contraseña obligatoria
- **[packages/shared/src/schemas.ts](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/packages/shared/src/schemas.ts)**:
  - Restaurar `password` como campo obligatorio en `authRegisterSchema` (mín. 8 caracteres) y `authLoginSchema` (mín. 1 carácter).
- **[src/app/api/v1/auth/register/route.ts](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/api/v1/auth/register/route.ts)** y **[src/app/api/v1/auth/login/route.ts](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/api/v1/auth/login/route.ts)**:
  - Exigir contraseña en el registro (siempre hasheada con `scrypt`).
  - En `login`, si una cuenta heredada aún tiene `password_hash === NULL`, devolver `403` con mensaje claro indicando usar **"¿Olvidaste tu contraseña?"** para definir una contraseña segura.
- **[src/app/page.tsx](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/page.tsx)** y **[src/app/invite/[token]/page.tsx](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/invite/[token]/page.tsx)**:
  - Eliminar los textos *"Contraseña (opcional por ahora)"*, *"o dejar vacío"* y *"o vacío si aún no tienes"*.
  - Marcar los campos de contraseña como `required` (y `minLength={8}` en registro).

---

### 2. Estados limpios en la Landing (`/`)
- **[src/app/page.tsx](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/page.tsx)**:
  - Calcular `isRealSession = Boolean(me?.authenticated && me.user && !me.user.auth_provider_id?.startsWith("demo:"))` e `isDemoSession = Boolean(me?.authenticated && me.user?.auth_provider_id?.startsWith("demo:"))`.
  - **Con sesión real (`isRealSession`)**:
    - En el header mostrar únicamente accesos de usuario autenticado (*Ir a mi grupo*, *Superadmin* si aplica, *Cerrar sesión*).
    - En el hero ocultar *"Crear mi grupo gratis"* y *"Probar demo interactiva"*; mostrar botón directo a su grupo.
    - En la columna derecha reemplazar el formulario de registro/login y la tarjeta de demo por una tarjeta limpia de sesión activa (*"Sesión activa como ..."*, selector rápido de sus grupos y botón *Cerrar sesión*).
  - **Con sesión demo (`isDemoSession`)**:
    - No mostrar *"Ir a mi grupo"* como si fuera sesión real; en su lugar mostrar un indicador claro *"Modo Demo activo: {nombre}"* con botones *"Continuar en la demo"* y *"Salir de la demo"* (`POST /api/v1/auth/logout`).
    - Mantener visibles las opciones para crear una cuenta real o cambiar de personaje demo.
  - **Sin sesión**:
    - Mostrar el embudo completo (*Crear mi grupo gratis*, *Probar demo interactiva*, formulario de registro/login y tarjeta demo).

---

### 3. Historial de invitaciones sin fuga de PII y reflejo en el directorio
- **[src/app/api/v1/groups/[groupId]/invitations/route.ts](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/api/v1/groups/[groupId]/invitations/route.ts)**:
  - Para invitaciones cuyo estado efectivo ya no sea `"pending"` (`accepted`, `expired`, `declined`):
    - Enmascarar `targetPhone` (mostrar solo últimos 4 dígitos, ej. `•••• 5678`).
    - Omitir/limpiar `inviteUrl`, `token` y `whatsappUrl` (devolver cadenas vacías) para no exponer enlaces ya consumidos o expirados.
- **[src/app/groups/[groupId]/invites/page.tsx](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/groups/[groupId]/invites/page.tsx)**:
  - Renderizar `inv.inviteUrl` y los botones *Enviar por WhatsApp*, *Copiar enlace* y *Probar* **únicamente** cuando `inv.status === "pending"`.
- **[src/app/verify-email/page.tsx](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/verify-email/page.tsx)** y **[src/app/api/v1/invitations/[token]/accept/route.ts](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/api/v1/invitations/[token]/accept/route.ts)**:
  - Cuando un usuario se registra desde `/invite/[token]` y confirma su correo en `/verify-email?token=...&inviteToken=...`, ejecutar automáticamente la aceptación de la invitación (`POST /api/v1/invitations/[token]/accept`) si aún está pendiente, garantizando que quede registrado en `group_members` y aparezca de inmediato en el directorio del grupo.

---

### 4. Flujo de invitación (`/invite/[token]`): nombrar a Lucía y detectar membresía previa
- **[packages/shared/src/types.ts](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/packages/shared/src/types.ts)** (`InvitationPublicDTO`):
  - Agregar `targetFirstName?: string | null` (solo primer nombre, sin teléfono ni correo) y `alreadyMember?: boolean`.
- **[src/app/api/v1/invitations/[token]/route.ts](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/api/v1/invitations/[token]/route.ts)**:
  - Extraer `targetFirstName` de `i.target_name` (p. ej. `"Lucía"`).
  - Consultar `getSessionUser(request)` y verificar si ya existe en `group_members` para `i.group_id` para poblar `alreadyMember` (y `groupId` solo cuando `alreadyMember === true`).
- **[src/app/invite/[token]/page.tsx](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/invite/[token]/page.tsx)**:
  - Mostrar el nombre de la persona invitada cuando exista (`"Invitación privada para Lucía de parte de Elena"`).
  - Si `currentUser` ya es miembro (`invitation.alreadyMember === true`):
    - Mostrar aviso claro: *"Ya eres miembro de «{groupName}» como {currentUser.display_name}."*
    - Deshabilitar/ocultar el botón de aceptar invitación y ofrecer *"Ir al directorio del grupo"* y *"Cerrar sesión para entrar con otra cuenta"*.

---

### 5. Migración de fotos reales en galería demo y consistencia de correo de Carlos
- **[src/lib/seed.ts](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/lib/seed.ts)**:
  - Unificar los correos en `contact_profiles` para que coincidan con `users`:
    - `carlos@cercadeti.app` (en lugar de `carlos.m@ejemplo.mx`)
    - `elena@cercadeti.app`, `sofia@cercadeti.app`, `mateo@cercadeti.app`, `carmen@cercadeti.app`.
- **[src/lib/db.ts](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/lib/db.ts)** (`ensureAuthSchemaMigrations`):
  - Agregar migración idempotente para bases SQLite ya existentes en producción:
    1. Si `photos` aún apunta a `seed-cena-dominical.svg`, `seed-sorpresa-carlos.svg` o `seed-parque-abuela.svg`, copiar los `.jpg` reales desde `src/lib/seed-assets/` a `getUploadsDir()` y actualizar `storage_path` y `mime_type = 'image/jpeg'`.
    2. Actualizar `contact_profiles.email` de los usuarios demo (`usr_carlos`, `usr_elena`, `usr_sofia`, `usr_mateo`, `usr_carmen`) a `@cercadeti.app` si aún tienen `@ejemplo.mx`.

---

### 6. Política de Privacidad con Responsable, Contacto Directo y Derechos ARCO
- **[src/app/privacy/page.tsx](file:///Users/franciscogomezbarragan/Herd/appAquiVivo/src/app/privacy/page.tsx)**:
  - Incluir sección explícita de **Responsable del tratamiento**:
    - **Responsable:** Francisco Gomez de S.F.S.
    - **Correo de contacto directo:** `contacto@solutions-factory-studio.app`
  - Incluir sección detallada de **Derechos ARCO** (Acceso, Rectificación, Cancelación y Oposición):
    - Qué comprende cada derecho en CercaDeTi.
    - Cómo ejercerlos desde la propia plataforma (*Configurar mi privacidad*, edición/eliminación de fotos) o enviando solicitud directa a `contacto@solutions-factory-studio.app` (con plazo de respuesta y verificación de identidad).

---

## Plan de verificación
1. **Pruebas automatizadas (`npm test`)**:
   - Verificar que `authRegisterSchema` y `authLoginSchema` rechazan contraseñas vacías.
   - Verificar que `GET /api/v1/groups/[groupId]/invitations` enmascara el teléfono y oculta `inviteUrl` cuando la invitación está `accepted` o `expired`.
   - Verificar que `GET /api/v1/invitations/[token]` devuelve `targetFirstName` y `alreadyMember: true` cuando un miembro actual consulta la invitación.
   - Verificar que `contact_profiles` y `users` de `usr_carlos` usan `carlos@cercadeti.app` y que las fotos seed usan `.jpg` reales.
2. **Validación de tipos y compilación**:
   - Ejecutar `npm run typecheck` (`tsc --noEmit`).
   - Ejecutar `npm run build` (`next build`) sin errores.
3. **Verificación manual en navegador** (móvil y escritorio) en `/`, `/privacy`, `/invite/familia-morales-lucia-demo`, `/groups/grp_familia/invites` y `/groups/grp_familia/photos`.
