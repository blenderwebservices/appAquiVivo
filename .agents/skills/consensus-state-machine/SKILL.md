---
name: consensus-state-machine
description: Guía la implementación transaccional e idempotente del flujo de acuerdos consensuados (pending_consent -> published | rejected) evitando condiciones de carrera y publicación prematura.
---

# Máquina de Estados de Consenso - CercaDeTi

1. **Estado Inicial Privado:** Todo acuerdo nace en `pending_consent` y solo es visible para los usuarios listados en `agreement_approvals`.
2. **Transacciones Atómicas:** Toda votación (`POST /api/v1/agreements/:id/vote`) debe ejecutarse dentro de una transacción (`BEGIN IMMEDIATE` en SQLite o `SELECT ... FOR UPDATE` en PostgreSQL) para evitar condiciones de carrera cuando dos participantes votan simultáneamente.
3. **Regla de Publicación:** Un acuerdo pasa a `published` únicamente cuando el 100% de los participantes en `agreement_approvals` registran `decision = 'approved'`.
4. **Regla de Rechazo:** Si cualquier participante marca `rejected`, el acuerdo pasa inmediatamente a `rejected` y nunca se publica en el Muro Común.
5. **Idempotencia:** Reenviar el mismo voto sobre un acuerdo ya finalizado (`published` o `rejected`) no debe alterar su estado ni sobrescribir `published_at`.
