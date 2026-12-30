---
name: whatsapp-invite-flow
description: Generación segura de tokens criptográficos de invitación, manejo de expiración, deep-links wa.me codificados y vinculación segura post-autenticación sin exponer PII.
---

# Flujo de Invitaciones desde WhatsApp - CercaDeTi

1. **Tokens Criptográficos:** Generar tokens con al menos 160 bits de entropía (`crypto.randomBytes(20).toString('base64url')`) y fecha explícita `expires_at`.
2. **Deep-Link WhatsApp:** Construir `https://wa.me/{soloDigitos}?text={encodeURIComponent(mensaje)}` explicando claramente que compartir datos de contacto es 100% opcional.
3. **Landing Pública Limitada (`GET /api/v1/invitations/:token`):** Devolver únicamente nombre del grupo, descripción y nombre de pila de quien invita; jamás exponer teléfonos, correos o lista de integrantes.
4. **Vinculación Segura:** Al aceptar (`POST /api/v1/invitations/:token/accept`), verificar autenticación y expiración, insertar en `group_members`, inicializar `contact_profiles` con `is_sharing_enabled = false` y redirigir a `/onboarding/privacy`.
