---
name: pwa-responsive-architecture
description: Arquitectura PWA instalable (manifest, iconos, navegación inferior en móvil, barra lateral en escritorio y separación de contratos en packages/shared para Fase 2 móvil).
---

# Arquitectura PWA Responsive y Preparación Fase 2

1. **Contratos Compartidos:** Mantener tipos TypeScript, esquemas Zod y utilidades de enlaces WhatsApp/Google Maps dentro de `packages/shared/src/` para reutilización directa en la Fase 2 (Expo / React Native).
2. **Navegación Adaptativa:** Barra lateral fija en escritorio (`md:flex`) y barra inferior fija de 5 accesos en móvil (**Directorio**, **Invitar**, **Mensajes**, **Acuerdos**, **Fotos**).
3. **Instalable como PWA:** Mantener `public/manifest.json` y `public/icon.svg` actualizados junto con `themeColor` en el viewport raíz.
4. **Estados de Carga:** Mostrar esqueletos (*skeletons*) y mensajes vacíos claros mientras cargan las vistas.
