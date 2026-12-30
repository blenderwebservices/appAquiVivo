---
name: cercadeti-ui-design-system
description: Identidad visual cálida, confiable y accesible para CercaDeTi (paleta, tipografía legible para todas las edades, diseño mobile-first y cero fricción social para datos privados).
---

# Sistema de Diseño - CercaDeTi

1. **Tono Visual:** Fondo cálido (`#FAF8F5`), tarjetas blancas limpias (`#FFFFFF`) con bordes suaves (`#E7E5E0`), color primario verde azulado sereno (`#0F766E`) y acentos ámbar (`#D97706`) para acuerdos pendientes.
2. **Accesibilidad para Todas las Edades:** Objetivos táctiles de al menos 44px, alto contraste, etiquetas `<label>` explícitas y atributos `autocomplete` estándar en formularios de contacto y domicilio.
3. **Cero Fricción Social:** Cuando un miembro no comparte sus datos con el lector, mostrar únicamente un distintivo neutro en tono piedra (*"Datos privados"*), nunca alertas rojas ni textos que sugieran bloqueo.
4. **Diálogos Nativos:** Usar `<dialog>` con `showModal()`, `closedby="any"` y contención de scroll en `dialog:modal` y `dialog::backdrop`.
