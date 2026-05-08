# panel

Monorepo con `pnpm`:

- `apps/web`: frontend (Vite + React + TanStack + shadcn)
- `apps/api`: backend (Hono + Better Auth + SQLite)

## Requisitos

- Node.js 20+
- pnpm 10+

## Primer inicio

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm dev
```

## Scripts útiles

```bash
pnpm dev         # web + api en paralelo
pnpm dev:web
pnpm dev:api
pnpm build
pnpm check
```

## Estructura

```text
apps/
  web/
  api/
packages/
```
