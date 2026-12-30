---
name: antigravity-browser-qa-privacy
description: Flujo de verificación E2E con el navegador integrado de Antigravity para validar aislamiento de privacidad entre dos usuarios, consenso de acuerdos y bloqueo selectivo de fotos.
---

# QA Visual de Privacidad con Navegador Integrado

Al validar cambios en flujos de privacidad:
1. **Directorio (Allowlist):** Inicia como Elena, abre Directorio (ves a Carlos con domicilio y teléfono); cambia al usuario Mateo y verifica que Carlos muestre únicamente *"Datos privados"* sin dirección ni teléfono.
2. **Galería (Denylist):** Como Elena, verifica que la foto sorpresa muestre la etiqueta *"Oculta para 1 persona"*; cambia a Carlos y confirma que esa foto desaparece por completo de la galería.
3. **Muro de Acuerdos (Consenso):** Como Carlos, entra a *Acuerdos → Pendientes de aprobación*, aprueba el acuerdo de turnos médicos y confirma que aparece automáticamente en *Muro Común* con insignia de consenso.
4. **Invitación WhatsApp:** Abre `/invite/familia-morales-lucia-demo` y verifica que muestre únicamente nombre del grupo y nombre de pila de quien invita, sin exponer datos de miembros.
