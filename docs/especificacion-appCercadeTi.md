Voy a redactar la especificación técnica y funcional completa de **CercaDeTi**, abarcando la arquitectura del sistema, el diseño de software, el esquema de base de datos, el frontend descriptivo, el backend autenticado con privacidad granular, la comparativa de stacks y el catálogo de *Skills* de **Antigravity Pro** para los agentes de Gemini.  
Especificación Técnica y Funcional \- CercaDeTi

# **Especificación Técnica y Funcional: CercaDeTi**

**Versión:** 1.0

**Enfoque de Desarrollo:** Agentic Engineering con **Google Antigravity Pro (Agentes Gemini)**

**Estrategia de Lanzamiento:** Fase 1: Aplicación Web (PWA Responsive) → Fase 2: Apps Móviles (iOS y Android)

## **1\. Visión General y Propósito del Software**

**CercaDeTi** es una plataforma privada de cuidado mutuo y coordinación para grupos originados en WhatsApp (familia, amigos cercanos, vecinos o equipos). Su objetivo principal es permitir que los integrantes conozcan datos vitales de sus contactos (domicilio, teléfono, correo y nombre completo) para estar al pendiente de ellos, **bajo un modelo estricto de consentimiento y privacidad granular**.

### **Pilares Funcionales**

1. **Invitaciones desde WhatsApp:** Flujo sin fricción mediante enlaces únicos con token de invitación para integrar miembros de un grupo específico.  
2. **Privacidad Granular por Contacto (Opt-in \+ Allowlist):** Cada usuario decide si comparte sus datos y elige exactamente **quién sí y quién no** puede ver su información.  
3. **Directorio Protegido:** Consulta centralizada de contactos autorizados con acceso rápido a ubicación (Google Maps) y contacto directo.  
4. **Comunicación y Muro de Acuerdos Consensuados:** Mensajería personal/grupal y registro de llamadas; los acuerdos derivados solo se publican en el Muro Común cuando los participantes involucrados otorgan su aprobación explícita.  
5. **Galería con Bloqueo Selectivo (Denylist):** Compartición de fotografías dentro del grupo excluyendo a miembros específicos, garantizando que los usuarios bloqueados no puedan ver ni acceder a los archivos.

## **2\. Arquitectura del Sistema**

La plataforma adopta una arquitectura **API-First y Monorepo Modular** diseñada para operar como aplicación web progresiva (PWA) en la **Fase 1**, y escalar sin reescritura de lógica hacia aplicaciones móviles nativas (iOS/Android) en la **Fase 2**.

```
+-------------------------------------------------------------------+
|                     CAPA DE CLIENTES (MONOREPO)                   |
|  [ Fase 1: Web App / PWA ]      [ Fase 2: App iOS & Android ]     |
|        (apps/web)                       (apps/mobile)             |
|              \                               /                    |
|               +---> [ packages/shared ] <---+                     |
|              (Tipos TS, Esquemas Zod, Hooks API, Reglas UI)       |
+---------------------------------+---------------------------------+
                                  | HTTPS (REST / RPC) + WSS (Realtime)
                                  v
+-------------------------------------------------------------------+
|                BACKEND AUTENTICADO (API & SEGURIDAD)              |
|  +-----------------------+  +----------------------------------+  |
|  |  Auth & Identity      |  |  Motor de Privacidad (ABAC/RLS)  |  |
|  |  (JWT / OTP / Magic)  |  |  - Allowlist de Directorio       |  |
|  +-----------------------+  |  - Denylist de Fotos             |  |
|  +-----------------------+  |  - Consenso de Acuerdos          |  |
|  |  Realtime & WebSockets|  +----------------------------------+  |
|  |  (Chat y Muro en vivo)|  +----------------------------------+  |
|  +-----------------------+  |  Media Broker (Signed URLs)      |  |
|                             +----------------------------------+  |
+-------------------+-----------------------------+-----------------+
                    |                             |
                    v                             v
+-----------------------------------+   +---------------------------+
|     BASE DE DATOS RELACIONAL      |   |   ALMACENAMIENTO PRIVADO  |
|   PostgreSQL (con Políticas RLS)  |   |   Object Storage (S3/GCS) |
|   Tablas, Índices, Triggers       |   |   Buckets sin acceso pub. |
+-----------------------------------+   +---------------------------+
```

### **Decisiones Arquitectónicas Clave**

* **Defensa en Profundidad (Zero-Trust en Privacidad):** El filtrado de datos sensibles (domicilios, teléfonos) y fotos bloqueadas **nunca** se delega solo al Frontend. Se aplica obligatoriamente en el Backend y a nivel de fila en la Base de Datos (*Row-Level Security*).  
* **Medios Privados con URLs Firmadas:** Las fotografías nunca se alojan en URLs públicas predecibles. El backend valida que el usuario solicitante no esté en la lista de bloqueados (photo\_blocks) antes de emitir una URL firmada temporal (TTL de 5 a 15 minutos).  
* **Preparación Fase 2 (Web → Mobile):** Toda la lógica de validación, contratos de datos y cliente HTTP vive en un paquete compartido (packages/shared), permitiendo que las apps móviles consuman exactamente los mismos endpoints, WebSockets y sesiones JWT.

## **3\. Diseño de Base de Datos (Modelo Relacional)**

Se define un esquema relacional en **PostgreSQL** optimizado para integridad referencial y consultas de permisos en milisegundos.

### **3.1 Entidades Principales**

| Tabla | Descripción | Campos Clave |
| :---- | :---- | :---- |
| **users** | Identidad base de usuarios autenticados. | id (UUID PK), auth\_provider\_id, display\_name, avatar\_url, created\_at |
| **groups** | Grupos creados a partir de grupos de WhatsApp. | id (UUID PK), name, description, created\_by (FK users), created\_at |
| **group\_members** | Relación N:M de pertenencia a grupos. | group\_id (FK), user\_id (FK), role ('admin'\|'member'), joined\_at |
| **invitations** | Invitaciones enviadas por WhatsApp. | id (UUID PK), group\_id (FK), invited\_by (FK), target\_phone, token (UNIQUE), status ('pending'\|'accepted'\|'declined'\|'expired'), expires\_at |
| **contact\_profiles** | Datos sensibles que el usuario decide (o no) compartir. | user\_id (PK, FK users), is\_sharing\_enabled (BOOL), full\_name, phone, email, address\_text, address\_lat, address\_lng, emergency\_notes, updated\_at |
| **contact\_visibility** | **Allowlist granular:** quién puede ver el perfil de un usuario dentro de un grupo. | owner\_user\_id (FK), viewer\_user\_id (FK), group\_id (FK), can\_view\_address (BOOL), can\_view\_phone (BOOL), can\_view\_email (BOOL), granted\_at |
| **conversations** | Hilos de mensajería personal (1:1) o grupal. | id (UUID PK), group\_id (FK), type ('direct'\|'group'), created\_at |
| **conversation\_participants** | Participantes de cada conversación. | conversation\_id (FK), user\_id (FK), last\_read\_at |
| **messages** | Mensajes y registros de llamadas. | id (UUID PK), conversation\_id (FK), sender\_id (FK), kind ('text'\|'call\_summary'), content, created\_at |
| **agreements** | Acuerdos propuestos para el Muro Común. | id (UUID PK), group\_id (FK), source\_conversation\_id (FK), source\_message\_id (FK nullable), proposed\_by (FK), title, summary, status ('pending\_consent'\|'published'\|'rejected'), published\_at |
| **agreement\_approvals** | Consenso individual requerido por participante. | agreement\_id (FK), user\_id (FK), decision ('pending'\|'approved'\|'rejected'), decided\_at |
| **photos** | Metadatos de fotos compartidas en el grupo. | id (UUID PK), group\_id (FK), uploader\_id (FK), storage\_path, caption, created\_at |
| **photo\_blocks** | **Denylist granular:** usuarios bloqueados para una foto. | photo\_id (FK), blocked\_user\_id (FK) *(PK compuesta)* |

### **3.2 Reglas de Integridad y Políticas de Seguridad (RLS)**

* **Directorio (contact\_profiles):** Una consulta SELECT solo devuelve la fila si auth.uid() \= owner\_user\_id **O** si is\_sharing\_enabled \= true **Y** existe un registro activo en contact\_visibility para (owner\_user\_id, auth.uid()).  
* **Muro de Acuerdos (agreements):**  
  * Un acuerdo en estado pending\_consent solo es visible para los usuarios listados en agreement\_approvals.  
  * Un *trigger* o servicio transaccional cambia automáticamente el estado a published únicamente cuando **el 100% de los participantes requeridos** (o el quórum configurado) registran decision \= 'approved'. Si alguno marca rejected, pasa a rejected y nunca se publica en el muro común.  
* **Galería (photos):** Una consulta SELECT filtra estrictamente:

```
WHERE group_id IN (SELECT group_id FROM group_members WHERE user_id = auth.uid())
  AND NOT EXISTS (
    SELECT 1 FROM photo_blocks pb
    WHERE pb.photo_id = photos.id AND pb.blocked_user_id = auth.uid()
  )
```

## **4\. Especificación del Frontend Descriptivo (Fase 1: Web App / PWA)**

El frontend debe sentirse cercano, confiable, limpio y orientado a la tranquilidad familiar/grupal (*mobile-first*, instalable como PWA).

### **4.1 Mapa de Vistas y Rutas**

1. **Landing de Invitación (/invite/:token)**  
   * **Descripción:** Pantalla de bienvenida personalizada que recibe al usuario tras abrir el enlace enviado por WhatsApp.  
   * **Contenido:** Nombre del grupo, quién lo invita, explicación transparente de que **compartir sus datos es 100% opcional** y que él controla quién los ve.  
   * **Acción:** Botón de inicio de sesión / registro rápido y redirección al asistente de privacidad.  
2. **Onboarding de Privacidad (/onboarding/privacy)**  
   * **Descripción:** Flujo guiado en 2 pasos:  
     * *Paso 1:* Interruptor maestro *"¿Deseas compartir tus datos de contacto con el grupo?"* \+ Formulario (Nombre completo, Teléfono, Correo, Domicilio con autocompletado de mapa).  
     * *Paso 2:* Matriz visual de miembros del grupo con switches individuales (*"Elige quién puede ver tus datos"*, opción rápida *"Todos"*, *"Ninguno"* o selección manual).  
3. **Dashboard / Selector de Grupo (/groups/:groupId)**  
   * **Navegación Principal:** Barra lateral en escritorio / Barra inferior fija (*Bottom Nav*) en móvil con 5 secciones: **Directorio**, **Invitar**, **Mensajes**, **Muro de Acuerdos** y **Fotos**.  
4. **Sección: Invitaciones WhatsApp (/groups/:groupId/invites)**  
   * **Descripción:** Lista de contactos pendientes de invitar o invitados.  
   * **Interacción:** Botón *"Enviar por WhatsApp"* que genera el enlace https\://wa.me/{telefono}?text={mensaje\_codificado\_con\_token} prellenado, botón de copiar enlace directo y etiquetas de estado (Pendiente, Aceptada, Rechazada).  
5. **Sección: Directorio Protegido (/groups/:groupId/directory)**  
   * **Descripción:** Cuadrícula de tarjetas de miembros con buscador instantáneo.  
   * **Estados visuales de cada tarjeta:**  
     * *Autorizado:* Muestra nombre completo, teléfono (con botón de llamada/WhatsApp), correo y domicilio con enlace directo a Google Maps.  
     * *Privado / Restringido:* Muestra únicamente el nombre/alias del miembro con un badge discreto (*"Datos privados"*), sin revelar si el usuario no llenó sus datos o si excluyó al lector (prevención de fricción social).  
   * **Acceso rápido:** Botón prominente *"Configurar mi privacidad"* para editar datos o revocar permisos en tiempo real.  
6. **Sección: Mensajes y Llamadas (/groups/:groupId/messages)**  
   * **Descripción:** Interfaz de chat dividida en conversaciones **Grupales** y **Personales (1:1)**.  
   * **Acciones especiales:**  
     * Botón *"Registrar resumen de llamada"* (crea una tarjeta diferenciada en el chat con fecha, participantes y notas).  
     * Botón *"Proponer como Acuerdo al Muro"* disponible sobre cualquier mensaje o resumen de llamada. Abre un modal para redactar el título/resumen del acuerdo y muestra quiénes deben aprobarlo antes de hacerse público.  
7. **Sección: Muro de Acuerdos (/groups/:groupId/agreements)**  
   * **Descripción:** Dividido en dos pestañas:  
     * **Muro Común (Publicados):** Tablón cronológico de acuerdos validados por consenso, con insignia de participantes que aprobaron y fecha.  
     * **Pendientes de mi Aprobación (con contador):** Tarjetas con botones claros de **Aprobar publicación** o **Rechazar** (mantener privado en el chat).  
8. **Sección: Fotos del Grupo (/groups/:groupId/photos)**  
   * **Descripción:** Galería tipo *Masonry* o cuadrícula limpia con visor modal (*Lightbox*).  
   * **Modal "Subir Foto":** Selector de imagen (con compresión cliente previa), campo de descripción y una sección obligatoria/clara de **"¿Ocultar esta foto a alguien?"** donde se pueden marcar los avatares de los miembros bloqueados.  
   * **Privacidad visual:** El autor puede ver un indicador discreto *"Oculta para X personas"* (solo visible para él) y editar la lista de bloqueos después de subirla.

## **5\. Especificación del Backend Autenticado**

### **5.1 Autenticación y Gestión de Sesiones**

* **Métodos de Acceso:** Magic Link por correo electrónico y/o OTP vía SMS/WhatsApp (ideal para usuarios menos técnicos que llegan desde un grupo de WhatsApp).  
* **Tokens:** JWT de acceso de corta duración (15 min) \+ Refresh Token seguro en cookie HttpOnly, SameSite=Lax, Secure (Web) o Secure Storage (Fase 2 Móvil).  
* **Vinculación de Invitación:** Al completar el login con un invite\_token válido, el backend valida expiración, agrega al usuario en group\_members y marca la invitación como accepted.

### **5.2 Contratos de API Principales (REST / RPC)**

Todas las rutas bajo /api/v1/\* requieren cabecera Authorization: Bearer \<JWT\> (excepto validación pública básica de invitación).

#### **Invitaciones y Grupos**

* POST /api/v1/groups — Crea un grupo y asigna al creador como admin.  
* POST /api/v1/groups/:groupId/invitations — Genera invite\_token único y devuelve la URL lista para WhatsApp.  
* GET /api/v1/invitations/:token *(Público limitado)* — Devuelve solo nombre del grupo y nombre de pila de quien invita (sin exponer datos sensibles).  
* POST /api/v1/invitations/:token/accept — Vincula al usuario autenticado al grupo.

#### **Privacidad y Directorio**

* PUT /api/v1/me/profile — Actualiza is\_sharing\_enabled, domicilio, teléfono, correo y nombre completo.  
* PUT /api/v1/groups/:groupId/my-visibility — Recibe matriz de permisos { viewerUserId, canViewAddress, canViewPhone, canViewEmail }\[\] y sincroniza contact\_visibility.  
* GET /api/v1/groups/:groupId/directory — Devuelve la lista de miembros del grupo; el servidor inyecta los campos sensibles **únicamente** donde el solicitante tiene permiso explícito.

#### **Mensajería y Muro de Acuerdos**

* GET /api/v1/groups/:groupId/conversations — Lista chats grupales y personales del usuario.  
* POST /api/v1/conversations/:id/messages — Envía mensaje (text o call\_summary) y emite evento por WebSocket.  
* POST /api/v1/groups/:groupId/agreements — Crea un acuerdo en estado pending\_consent y genera filas pending en agreement\_approvals para todos los participantes de la conversación/llamada origen.  
* POST /api/v1/agreements/:id/vote — Payload { decision: 'approved' \| 'rejected' }. Recalcula consenso de forma atómica; si todos aprueban, actualiza a published y notifica al grupo.  
* GET /api/v1/groups/:groupId/agreements — Devuelve acuerdos published del grupo \+ acuerdos pending\_consent donde el usuario participa.

#### **Galería y Bloqueo Selectivo**

* POST /api/v1/groups/:groupId/photos/upload-url — Genera URL pre-firmada de subida directa al bucket privado.  
* POST /api/v1/groups/:groupId/photos — Registra metadatos de la foto e inserta los blockedUserIds en photo\_blocks dentro de una sola transacción.  
* GET /api/v1/groups/:groupId/photos — Devuelve solo fotos donde el usuario no está bloqueado, adjuntando **Signed URLs temporales** para visualización y miniaturas.  
* PATCH /api/v1/photos/:photoId/blocks — *(Solo autor)* Actualiza la lista de usuarios bloqueados.

## **6\. Recomendación de Stacks Tecnológicos**

### **Opción 1: Stack Favorito / Ecosistema Full-Stack TypeScript Moderno**

*(Orientado al ecosistema JS/TS moderno con control total del servidor, máxima portabilidad y transición natural de Web a Móvil. Si prefieres otro backend base como Python/FastAPI o Vue/Nuxt, los contratos de la Sección 5 permanecen intactos).*

* **Monorepo:** Turborepo \+ pnpm workspaces.  
* **Frontend Web (Fase 1):** **Next.js (App Router)** \+ TypeScript \+ **Tailwind CSS** \+ shadcn/ui \+ TanStack Query.  
* **Apps Móviles (Fase 2):** **React Native con Expo** (reutilizando tipos, validación Zod y hooks de packages/shared).  
* **Backend:** **Node.js con NestJS** (o Fastify) \+ Socket.io (para chat y acuerdos en tiempo real) \+ Prisma ORM o Drizzle ORM.  
* **Base de Datos y Storage:** **PostgreSQL** \+ AWS S3 / Cloudflare R2 (buckets privados con Signed URLs).  
* **Autenticación:** Auth.js / Lucia o Clerk.

### **Opción 2: Stack Óptimo para Este Caso Específico (Recomendado para Máxima Velocidad y Seguridad)**

Para **CercaDeTi**, el reto técnico número uno es la **privacidad granular (allowlists, denylists y consenso)** junto con **tiempo real** y **salto rápido a móvil**.

* **Backend-as-a-Service / Datos:** **Supabase** (PostgreSQL administrado).  
  * **Por qué es óptimo:** Su motor nativo de **Row-Level Security (RLS)** ejecuta las reglas de privacidad directamente en PostgreSQL; incluye **Supabase Auth** (Magic Link / Phone OTP), **Supabase Realtime** (para chat y aprobaciones del Muro sin montar servidores Socket.io) y **Supabase Storage** con políticas RLS nativas para bloquear fotos y generar Signed URLs automáticamente.  
* **Monorepo Compartido:** **Turborepo** con **Next.js (Fase 1 Web PWA)** \+ **Expo / React Native (Fase 2 iOS y Android)** compartiendo packages/supabase-types y lógica de negocio.  
* **Estilos:** Tailwind CSS (Web) \+ NativeWind (Móvil) para reutilizar tokens de diseño y componentes mentales.  
* **Edge Functions (Deno/TS):** Para lógica crítica como la máquina de estados del consenso de acuerdos y generación de notificaciones push/WhatsApp.

| Criterio | Opción 1 (TS \+ NestJS \+ Postgres) | Opción 2 (Next.js \+ Expo \+ Supabase) |
| :---- | :---- | :---- |
| **Control de infraestructura** | Total (ideal para microservicios futuros) | Alto (Postgres estándar, migrable) |
| **Seguridad de Privacidad** | Implementada en Guards/Middleware \+ ORM | **Nativa en BD (RLS)** \+ Storage Policies |
| **Tiempo de entrega Fase 1** | Medio (4–6 semanas) | **Muy rápido (2–3 semanas con Antigravity)** |
| **Transición a Fase 2 Móvil** | Excelente (mismo SDK REST/WS) | **Inmediata (SDK oficial para React Native)** |

## **7\. Estrategia de Desarrollo con Antigravity Pro y Skills para Agentes Gemini**

Para que los agentes de **Google Antigravity Pro** construyan **CercaDeTi** con calidad de producción, se deben configurar **Agent Skills** dentro del repositorio en .agents/skills/\<nombre-skill\>/SKILL.md. Antigravity utilizará divulgación progresiva (cargando el SKILL.md automáticamente cuando la tarea corresponda o al invocar /nombre-skill).

### **7.1 Skills Recomendadas para Frontend (UI/UX y QA Visual)**

1. **cercadeti-ui-design-system**  
   * **Propósito:** Definir la identidad visual cálida, confiable y accesible (paleta de colores, tipografía legible para usuarios de todas las edades, componentes *mobile-first* y diseño sin fricción social para datos privados).  
   * **Cuándo se activa:** Al crear pantallas, modales de privacidad, tarjetas de directorio o galería.  
2. **pwa-responsive-architecture**  
   * **Propósito:** Asegurar que la Fase 1 Web funcione como PWA instalable (manifest, iconos, navegación inferior en móvil, estados de carga *skeleton*, manejo offline básico) y mantenga la lógica separada en packages/shared pensando en Fase 2\.  
3. **antigravity-browser-qa-privacy**  
   * **Propósito:** Aprovechar el **navegador integrado de Antigravity (Browser-in-the-loop)** para que el agente abra dos sesiones/usuarios en paralelo, verifique flujos E2E (ej. Usuario A bloquea a Usuario B en una foto → Usuario B recarga y no ve la foto) y capture *Visual Artifacts* para tu revisión.  
4. **ui-motion-and-feedback**  
   * **Propósito:** Micro-interacciones sutiles y claras (confirmación de guardado de permisos, transición de un acuerdo de "Pendiente" a "Publicado en Muro", toasts accesibles).

### **7.2 Skills Recomendadas para Backend (Seguridad, BD y Contratos)**

1. **postgres-rls-privacy-guard**  
   * **Propósito:** Especializar al agente en escribir políticas SQL de Row-Level Security y pruebas automatizadas de aislamiento de datos (pgTAP o Vitest) para garantizar cero fugas en contact\_profiles, agreements y photos.  
2. **consensus-state-machine**  
   * **Propósito:** Guiar la implementación transaccional e idempotente del flujo de acuerdos (evitar condiciones de carrera cuando dos personas aprueban al mismo tiempo, auditoría de votos y publicación automática).  
3. **secure-media-signed-urls**  
   * **Propósito:** Asegurar la subida segura de imágenes (validación MIME, límite de peso, eliminación de metadatos EXIF con ubicación GPS accidental, compresión y emisión de Signed URLs con verificación de photo\_blocks).  
4. **whatsapp-invite-flow**  
   * **Propósito:** Generación segura de tokens criptográficos de invitación, manejo de expiración, deep-links wa.me codificados correctamente y vinculación segura post-autenticación.

### **7.3 Skills Transversales y Comunitarias (Instalables vía CLI)**

Puedes complementar tus skills propias con el ecosistema oficial de Antigravity:

```
# Instalar skills oficiales según el stack elegido
npx skills add vercel-labs/agent-skills -a antigravity
npx skills add supabase/agent-skills -a antigravity   # Si eliges Opción 2
```

* **security-red-team-audit (Custom):** Skill de revisión final que instruye al agente a intentar romper sus propios endpoints (probar IDOR en /photos/:id, acceder al directorio sin permiso, forzar publicación de un acuerdo sin consenso).

### **7.4 Ejemplo de Manifiesto SKILL.md para Antigravity Pro**

Guarda este archivo como .agents/skills/postgres-rls-privacy-guard/SKILL.md:

```
---
name: postgres-rls-privacy-guard
description: Diseña, implementa y audita políticas de privacidad granular (Allowlist de directorio, Denylist de fotos y consenso de acuerdos) en PostgreSQL y la API. Usar al crear migraciones, endpoints de datos sensibles o pruebas de seguridad.
---

# Reglas de Privacidad Granular - CercaDeTi

Cuando implementes o modifiques tablas o endpoints relacionados con datos de usuarios, fotos o acuerdos, sigue estrictamente estas reglas:

1. **Principio de Denegación por Defecto:** Toda tabla con datos de usuario debe tener `ENABLE ROW LEVEL SECURITY` y ninguna política abierta (`USING (true)`).
2. **Directorio (Allowlist):** Nunca devuelvas `address_text`, `phone` o `email` si `is_sharing_enabled = false` o si no existe permiso explícito en `contact_visibility`.
3. **Fotos (Denylist):** Verifica siempre `NOT EXISTS` en `photo_blocks` antes de listar metadatos **y** antes de firmar cualquier URL del bucket privado.
4. **Cero Fricción Social:** Si un usuario no tiene permiso para ver un dato, el endpoint debe omitir los campos o devolver `null` con estado `private`, sin indicar si el dueño lo bloqueó o simplemente no llenó el perfil.
5. **Verificación Obligatoria:** Por cada política o endpoint creado, genera al menos un test automatizado negativo (un usuario no autorizado intentando leer el recurso debe recibir 0 filas o HTTP 403).
```

## **8\. Roadmap de Implementación**

### **Fase 1: Aplicación Web (PWA) — MVP Completo**

* **Sprint 1 (Fundación y Auth):** Monorepo, esquema PostgreSQL \+ políticas RLS, autenticación y flujo de invitaciones por WhatsApp.  
* **Sprint 2 (Privacidad y Directorio):** Onboarding de privacidad granular, matriz de permisos por miembro y Directorio protegido con Google Maps.  
* **Sprint 3 (Comunicación y Consenso):** Chat personal/grupal en tiempo real, registro de llamadas y Muro Común con flujo de aprobación.  
* **Sprint 4 (Galería y QA):** Subida de fotos con compresión/limpieza EXIF, bloqueo selectivo con Signed URLs y auditoría E2E con el navegador de Antigravity.

### **Fase 2: Aplicaciones Móviles (iOS y Android)**

* Inicialización de apps/mobile (Expo / React Native) consumiendo packages/shared.  
* Integración nativa con **Agenda de Contactos** (para agilizar invitaciones de WhatsApp), **Notificaciones Push** (nuevos mensajes, solicitudes de aprobación de acuerdos) y **Cámara/Galería nativa**.  
* Publicación en App Store y Google Play Store.

Editar directamente o con Gemini

Haz clic en cualquier parte para escribir y editar directamente, o selecciona texto para pedirle cambios a Gemini.

He redactado la especificación completa en SPEC\_CERCADETI.md, estructurada para que puedas entregársela directamente a los agentes de **Antigravity Pro** como documento maestro del proyecto.  
Si tienes algún stack favorito distinto al ecosistema TypeScript/Next.js/Node que incluí en la Opción 1 (por ejemplo, Python/FastAPI, Vue/Nuxt o Flutter), dímelo y ajusto la especificación. También puedo generarte los archivos SKILL.md completos listos para colocar en la carpeta .agents/skills/ de tu repositorio.