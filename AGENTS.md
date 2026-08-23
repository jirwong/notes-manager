# AGENTS.md

Guidance for AI agents and contributors working in **Noted**, a local/self-hosted SQLite task + notes organizer on TanStack Start (Vite + Nitro).

Product spec + handover requirements: `dev-instructions.md` (in-repo). Treat it as the requirements for any feature work.

## Commands

```bash
pnpm install                          # install
pnpm dev                              # dev server (default http://localhost:3000)
pnpm build                            # vite build + tsc --noEmit (MUST pass before merge)
pnpm start                            # run production build: node .output/server/index.mjs
pnpm typecheck                        # tsr generate + tsc --noEmit
node scripts/smoke-data.ts            # data-layer smoke test → "SMOKE OK", exit 0
```

- There is no lint or test runner. The verification gates are `pnpm typecheck`, `pnpm build`, and `node scripts/smoke-data.ts`.
- Run all three before claiming work is done. The smoke test must exit 0 and print `SMOKE OK`.

## Architecture invariants

- **Three layers, imported in one direction only:** client components → `src/lib/tasks.functions.ts` (server functions) → `src/lib/tasks.server.ts` (SQLite) → DB.
- **Client components must import ONLY `@/lib/tasks.functions`** (values and types). Never import `@/lib/tasks.server` by value from client code or route files — it opens a DB connection at import time. Type-only imports from it are erased, but prefer re-exported types from `tasks.functions`.
- Server functions return a structured union: `{ ok: true }` or `{ ok: false; error: string }` (`MutationResult`) and `{ ok: true; data } | { ok: false; error }` (`OverviewResult`). The client never sees raw exceptions.
- `tasks.server.ts` catches every DB error in `guard(...)`, logs with `console.error('[task-store]', ...)`, and throws `TaskStoreError` with a generic message. Server functions map it to `{ ok: false }` and log unexpected errors with `console.error('[task-fn]', ...)`. Keep this contract.
- Mutations refresh the UI with `router.invalidate()` from `@tanstack/react-router` (never a hard reload, never `revalidatePath`).
- `src/routeTree.gen.ts` is generated. It is committed and pinned LP via `.gitattributes`. If `tsr generate` or `vite` dirtier it, `git checkout -- src/routeTree.gen.ts` before committing — do not commit tool churn.

## Conventions

- **Validation:** every server function validates input with zod (`task-schema.ts`). Empty titles are rejected; tags are normalized (trim + lowercase + dedupe, max 12) in `tasks.functions.ts`; the data layer trims title/notes/category itself.
- **CJK IME guard:** every free-text form that submits (quick-add, edit dialog, search) must block submission while an IME is composing — a `composing` `useRef` toggled by `onCompositionStart`/`onCompositionEnd` plus a check in the submit handler (`event.nativeEvent as Event & { isComposing?: boolean }`; `isComposing` only exists on `KeyboardEvent`, hence the cast).
- **Theme:** GitHub-dark, semantic tokens only (`bg-background`, `bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`). Never hardcode colors; never use green accents or gradients. Palette lives in `src/globals.css`.
- **Accessibility:** visible labels or `aria-label` on every control; dialogs get `DialogTitle`/`DialogDescription`; keyboard-operable; focus-visible states.
- **Security:** SQLite stays server-side (no `localStorage`). Never expose DB paths or raw SQL/DB errors to the client. Keep the four baseline headers (`plugins/headers.ts`): `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`.
- **Style:** follow the surrounding file. App code: single quotes, no semicolons. `src/components/ui/*` (shadcn): double quotes, no semicolons, no edits unless required.
- **No comments** unless asked.
- **Commits:** conventional prefixes (`feat:`, `fix:`, `refactor:`, `chore:`). Commit only what the task touches.
- **No permanent file deletion** — move files to trash instead (never `rm`).

## Verification before declaring done

1. `pnpm typecheck` — exit 0.
2. `node scripts/smoke-data.ts` — `SMOKE OK`, exit 0.
3. `pnpm build` — `vite build` success and `tsc --noEmit` clean.
4. If behavior changed, also sanity-check in dev browser and confirm: dark theme intact, no console errors, no raw DB errors in the UI, no new debug logging.