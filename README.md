# Noted

A private, self-hosted task and notes organizer. Capture quick tasks and longer notes, organize them with categories and tags, search and filter them, mark them complete, and delete them — all stored in a local SQLite database that never leaves your machine.

Built on **TanStack Start** (Vite + Nitro), with a GitHub-inspired dark theme.

![Stack](https://img.shields.io/badge/TanStack%20Start-Vite%20%2B%20Nitro-blue)
![DB](https://img.shields.io/badge/SQLite-better--sqlite3-gray)

## Features

- Quick-add capture form (task, note, category, tags)
- Full-text style search across titles and notes
- Filters: all / open / completed, by category, by tag — combinable
- Edit in place with validation; complete/uncomplete with one click
- Delete with confirmation
- Responsive desktop + mobile layout
- GitHub-dark theme (`#0d1117`) with semantic design tokens, no distraction
- CJK IME-safe forms (no accidental mid-composition submits)

## Requirements

- Node.js >= 22.6 (Node 24 recommended — the smoke test relies on native TypeScript type-stripping)
- pnpm 10+

## Getting started

```bash
pnpm install
pnpm dev
```

Then open the printed URL (default `http://localhost:3000`).

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Start the dev server (Vite + Nitro, hot reload) |
| `pnpm build` | Production build (`vite build`) then typecheck (`tsc --noEmit`); fails on type errors |
| `pnpm start` | Run the production server (`node .output/server/index.mjs`) |
| `pnpm typecheck` | Regenerate the route tree and typecheck |
| `pnpm routes:generate` | Regenerate `src/routeTree.gen.ts` only |
| `node scripts/smoke-data.ts` | Data-layer smoke test against a throwaway temp DB (`SMOKE OK`) |

## Configuration

- **Database location** defaults to `data/tasks.db` (auto-created) and is gitignored. Override with the `SQLITE_PATH` environment variable, e.g. `SQLITE_PATH=/var/lib/noted/tasks.db pnpm start`.
- The production server is a self-contained Nitro build in `.output/`. `better-sqlite3` is a native module: on a fresh host, run `npm install` inside `.output/server/` (or copy `node_modules`) so the binary matches the target OS/arch.

## Architecture

```
src/
├── routes/            # TanStack Router file routes (__root.tsx, index.tsx)
├── lib/
│   ├── tasks.server.ts    # SQLite data layer (server-only, parameterized queries)
│   ├── task-schema.ts     # Shared zod schemas
│   └── tasks.functions.ts # Server functions (RPC boundary, the ONLY thing the UI imports)
├── components/        # Feature components + shadcn/ui primitives
└── globals.css        # Theme tokens (fontsource Geist + Tailwind v4)
plugins/headers.ts     # Nitro response plugin restoring baseline security headers
server.ts              # Nitro server entry (TanStack Start handler)
scripts/smoke-data.ts  # Node-native data-layer smoke test
```

Data flow: client components call server functions (`createServerFn`) → `tasks.functions.ts` validates with zod and normalizes → `tasks.server.ts` queries SQLite. Mutations refresh the UI via `router.invalidate()`.

## Deployment (local / self-hosted)

```bash
pnpm build
pnpm start
```

- All persistence is server-side SQLite; the app never touches `localStorage`.
- Server functions are CSRF-protected (TanStack Start's built-in middleware) and same-origin only.
- Baseline security headers are restored by the Nitro plugin (`plugins/headers.ts`).

## Development notes

See [AGENTS.md](AGENTS.md) for agent/contributor conventions, and `dev-instructions.md` for the original handover spec and the full acceptance checklist.