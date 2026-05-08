# Plan de mejoras por fases (alineado a Better Auth)

Este plan incorpora mejores practicas de:

- `better-auth-best-practices`
- `better-auth-security-best-practices`
- `organization-best-practices`
- `email-and-password-best-practices`

Tambien se contrasto con documentacion de Better Auth (Context7 + MCP), especialmente para organizaciones, permisos y roles personalizados.

## Decisiones base

- Usar **Organization Plugin de Better Auth** como fuente de verdad para roles/permisos de organizacion.
- Usar **active organization** de sesion (`organization.setActive`) para scoping multitenant.
- Hacer **cutover directo** de endpoints de negocio (sin legacy): backend completo, luego frontend completo.
- Mantener seguridad backend-first: UI solo oculta, API realmente bloquea.
- No duplicar motor de roles en tablas propias si Better Auth ya lo resuelve.

---

## Fase 0 - Hardening de autenticacion y seguridad

## Objetivo

Blindar la capa de auth antes de ampliar permisos de negocio.

## Implementar

1. Secretos y entorno
   - `BETTER_AUTH_SECRET` fuerte (>= 32 chars, alta entropia).
   - `BETTER_AUTH_URL` correcto por ambiente.
   - no commitear secretos.
2. Seguridad Better Auth
   - `rateLimit.enabled = true` (produccion), storage persistente (`database` o `secondary-storage`).
   - `trustedOrigins` configurado (dominios app/admin/previews confiables).
   - mantener CSRF/origin checks activos (`disableCSRFCheck: false`, `disableOriginCheck: false`).
   - cookies seguras (`useSecureCookies`, `sameSite` adecuado).
3. Auditoria
   - registrar eventos de sesion/cambios de cuenta con `databaseHooks` o hooks equivalentes.
4. Cifrado en reposo (dominio app)
   - cifrar `customer.password` y `media_server.apiToken` con AES-GCM.
   - script de migracion one-shot para datos existentes.

## Criterio de salida

- Auth y sesiones endurecidas + secretos/tokens sensibles protegidos.

---

## Fase 1 - Email/password robusto

## Objetivo

Formalizar flujos de credenciales con seguridad operativa.

## Implementar

1. Config base
   - `emailAndPassword.enabled: true`
   - `requireEmailVerification: true` (si modelo negocio lo permite)
   - politicas: `minPasswordLength >= 12`, `maxPasswordLength` razonable.
2. Correos
   - `emailVerification.sendVerificationEmail`
   - `emailAndPassword.sendResetPassword` (no bloquear respuesta esperando envio).
3. Reset seguro
   - `resetPasswordTokenExpiresIn` corto (ej. 30-60 min).
   - `revokeSessionsOnPasswordReset: true`.
4. Opcional
   - hashing custom (Argon2id) con plan de migracion si reemplaza hash actual.

## Criterio de salida

- Sign-up/sign-in/reset con verificaciones y revocacion de sesiones seguras.

---

## Fase 2 - Organizaciones y RBAC con Better Auth

## Objetivo

Pasar de chequeos manuales a un modelo consistente de roles y permisos.

## Implementar

1. Plugin organization
   - habilitar `organization()` en server y `organizationClient()` en client.
   - ejecutar migraciones de Better Auth tras cambios de plugin/esquema.
2. Access control tipado
   - definir `ac` con `createAccessControl`.
   - incluir `defaultStatements` y extender con recursos de negocio:
     - `customers`, `plans`, `servers`, `subscriptions`, `payments`, `access`, `settings`, `reseller`, `ac`.
3. Roles base (ejemplo)
   - `owner`, `admin`, `member`, `reseller`.
   - pasar `ac` + `roles` tanto a plugin server como client.
4. Dynamic access control
   - `dynamicAccessControl.enabled: true` para roles custom runtime por organizacion.
   - gestionar `createRole`, `updateRole`, `deleteRole`, `listRoles` solo por usuarios con permiso en recurso `ac`.
5. Validacion backend
   - para checks dinamicos usar `hasPermission` server-side.
   - no confiar solo en `checkRolePermission` del cliente para autorizacion real.

## Criterio de salida

- Permisos coherentes por organizacion con soporte de roles personalizados.

---

## Fase 3 - Reseller con restricciones de negocio

## Objetivo

Implementar reseller real, combinando RBAC de Better Auth + reglas de dominio.

## Regla clave

Better Auth resuelve membresia/roles/permisos; las restricciones de negocio (cuotas, planes permitidos, visibilidad own-records) se implementan en tablas de dominio y en handlers.

## Implementar

1. Datos de dominio adicionales
   - `member_quota` (limite clientes, null = ilimitado).
   - `member_plan_scope` (planes permitidos por miembro).
   - `member_server_scope` (servidores permitidos por miembro).
   - `customer.createdByUserId` para ownership.
2. Reglas reseller
   - crea clientes solo si:
     - tiene permiso `customers:create`
     - plan/servidor dentro de su scope
     - no excede cuota
   - ve solo clientes propios con permiso `customers:read_own`.
   - no crea planes/servidores sin permisos explícitos.
3. Hooks organization (opcional recomendado)
   - usar `organizationHooks` para reglas al cambiar rol, invitar miembros, altas/bajas.

## Criterio de salida

- Reseller aislado por ownership/scope/cuota, sin escalar privilegios.

---

## Fase 4 - Migracion de usuarios entre servidores

## Objetivo

Migrar cuentas entre servidores conservando credenciales.

## Implementar

1. Endpoint
   - `POST /api/access/:mediaAccountId/migrate`
2. Seguridad
   - permiso `access:migrate`
   - validar ownership y scope del miembro sobre origen/destino.
3. Flujo tecnico
   - descifrar password de cliente (si aplica).
   - crear usuario remoto en destino.
   - actualizar/crear `media_account` destino y estado origen.
4. Operacion
   - preferir job asincrono con estados (`pending`, `running`, `success`, `failed`).
   - auditar todo el proceso.

## Criterio de salida

- Migracion trazable y estable, con rollback operativo.

---

## Fase 5 - Cutover directo de endpoints (sin `:orgSlug`)

## Objetivo

Simplificar contrato API de negocio y centralizar contexto de organizacion en sesion.

## Contrato final

- Negocio app:
  - `/api/dashboard`
  - `/api/customers`
  - `/api/plans`
  - `/api/servers`
  - `/api/subscriptions`
  - `/api/access`
  - `/api/payments`
  - `/api/settings`
- Auth Better Auth permanece en su base path (ej. `/api/auth/*`).

## Resolucion de organizacion

- La org objetivo se obtiene de `activeOrganizationId` en sesion.
- Si no hay org activa: `409` con mensaje accionable.
- Cambio de org desde cliente via `organization.setActive`.

## Nota

Se hace cutover directo: no se mantiene capa legacy.

## Criterio de salida

- Ningun endpoint de negocio depende de `:orgSlug` en path.

---

## Fase 6 - Estandarizacion y operacion

## Implementar

1. Respuestas y errores
   - formato consistente: `{ ok, data, errorCode, message }`.
   - errores canonicos: `AUTH_REQUIRED`, `ORG_REQUIRED`, `FORBIDDEN`, `OUT_OF_SCOPE`, `QUOTA_EXCEEDED`, `VALIDATION_ERROR`.
2. Auditoria
   - alta/baja/cambio en customers, plans, servers, access migration, settings, roles.
3. Pruebas
   - matriz de permisos por rol.
   - ownership/scope/cuota.
   - flujo setActive + endpoints sin slug.

## Criterio de salida

- Plataforma consistente, segura y lista para escalar permisos avanzados.

---

## Matriz de roles inicial recomendada

- `owner`: control total.
- `admin`: gestion operativa casi total, sin privilegios exclusivos owner.
- `reseller`: clientes propios + create dentro de scope/cuota + migrate propios en scope.
- `member`: lectura acotada (global u own segun politica).

---

## Resumen practico

1. Primero seguridad/auth y email-password.
2. Luego RBAC con Organization Plugin + dynamic roles.
3. Encima, reglas reseller de dominio (scope/cuota/ownership).
4. Despues migracion de accesos.
5. Finalmente cutover directo de endpoints y limpieza final.

Con esto, el plan queda alineado a mejores practicas reales de Better Auth para organizaciones y permisos personalizados.
