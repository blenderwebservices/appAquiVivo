# CercaDeTi

Plataforma privada de cuidado mutuo y coordinación para grupos cercanos (familia, amigos, vecinos) con **privacidad granular Zero-Trust**, **Muro de Acuerdos por consenso** y **galería con bloqueo selectivo**.

Construida a partir de [docs/especificacion-appCercadeTi.md](docs/especificacion-appCercadeTi.md).

## Funcionalidades implementadas (Fase 1 · Web App / PWA)

1. **Invitaciones desde WhatsApp (`/groups/:groupId/invites` y `/invite/:token`):**
   - Generación de tokens criptográficos únicos con vencimiento.
   - Enlaces `https://wa.me/{telefono}?text=...` prellenados.
   - Landing pública limitada (solo muestra nombre del grupo y primer nombre de quien invita).
2. **Privacidad Granular por Contacto (`/onboarding/privacy` y `/groups/:groupId/directory`):**
   - Asistente en 2 pasos: switch maestro de opt-in + matriz de permisos por miembro (Domicilio, Teléfono, Correo).
   - Directorio protegido con acceso rápido a Google Maps, llamada y WhatsApp.
   - **Cero fricción social:** quien no tiene permiso ve únicamente *"Datos privados"*.
3. **Mensajes y Llamadas (`/groups/:groupId/messages`):**
   - Chat grupal y conversaciones personales (1:1) con actualizaciones en tiempo real vía SSE.
   - Registro diferenciado de resúmenes de llamada (`call_summary`).
   - Acción *"Proponer como Acuerdo al Muro"* desde cualquier mensaje o llamada.
4. **Muro de Acuerdos Consensuados (`/groups/:groupId/agreements`):**
   - Estado inicial privado (`pending_consent`) visible solo para los participantes.
   - Transición atómica a `published` únicamente con 100% de aprobación; cualquier rechazo lo mantiene privado (`rejected`).
5. **Galería con Bloqueo Selectivo (`/groups/:groupId/photos`):**
   - Compresión cliente con limpieza automática de metadatos EXIF/GPS.
   - Almacenamiento privado en `data/uploads/` (nunca en `public/`).
   - Entrega mediante URLs firmadas temporales HMAC-SHA256 con revalidación en vivo de `photo_blocks`.

## Inicio rápido

```bash
npm install
npm run dev
```

Abre `http://localhost:3000`. Incluye datos de demostración (**Familia Morales y Cercanos**) y un selector rápido de usuario en la barra lateral para verificar en vivo el aislamiento de privacidad entre Elena, Carlos, Sofía, Mateo y Doña Carmen.

## Pruebas automatizadas de privacidad y consenso

```bash
npm test
```

## Migración a PostgreSQL / Supabase

El esquema completo de PostgreSQL con políticas nativas de **Row-Level Security (RLS)** y trigger de consenso está listo en [db/postgres-rls.sql](db/postgres-rls.sql).

## Antigravity Agent Skills

Las skills definidas en la sección 7 de la especificación se encuentran en `.agents/skills/`.
