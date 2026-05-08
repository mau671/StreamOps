# TODO Maestro de ejecucion (alineado a Better Auth)

Estado: completado.

## Checklist global

- [x] Cutover directo sin rutas legacy de negocio.
- [x] Endpoints de negocio migrados a `/api/*` sin `:orgSlug`.
- [x] Resolucion de organizacion por sesion activa (`activeOrganizationId`).
- [x] Seguridad base Better Auth endurecida (rate limit, trusted origins, cookies, CSRF/origin checks activos).
- [x] Email/password hardening base (reset seguro, revocacion de sesiones, politicas de password).
- [x] Organization plugin con `ac` y roles personalizados base.
- [x] Dynamic access control habilitado.
- [x] Restricciones reseller de dominio (ownership/cuota/scope plan/scope server).
- [x] Cifrado en reposo para `customer.password` y `media_server.apiToken`.
- [x] Enforcement backend-first por permisos en endpoints.
- [x] Migracion de accesos entre servidores (`POST /api/access/:mediaAccountId/migrate`).
- [x] Endpoints de settings para administracion de miembros/roles/cuotas/scopes.
- [x] Cliente web actualizado al nuevo contrato API sin slug en path.
- [x] Validacion final `pnpm check` en verde.

## Verificacion final ejecutada

- [x] `pnpm --filter api check`
- [x] `pnpm --filter web check`
- [x] `pnpm check`

## Resultado

- [x] Implementacion aplicada de punta a punta en backend y frontend.
