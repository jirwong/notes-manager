# TanStack Start Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the Noted task/notes app from Next.js App Router to TanStack Start (Vite + Nitro) while preserving the existing GitHub-inspired dark UI and closing every gap in `dev-instructions.md` (CJK composition guard, graceful DB errors, analytics removal, strict build typechecking, security headers).

**Architecture:** Replace the Next.js shell (`app/`, `next.config.mjs`, server actions, `next/link`, `next/font`) with a TanStack Start app: file routes in `src/`, server&#8594;client data flow via `createServerFn` RPC server functions, a `getRouter()` router in `src/router.tsx`, and a Nitro node-server build (`.output/`) for local/self-hosted deployment. The SQLite data layer carries over into `src/lib/tasks.server.ts` with added structured error handling. The shadcn/base-ui design-token UI is preserved verbatim; only `Link` imports and mutation plumbing change.

**Tech Stack:** TanStack Start (`@tanstack/react-start` + `@tanstack/react-router`), Vite, Nitro (v3, node preset), React 19, better-sqlite3, zod, Tailwind CSS v4, shadcn/base-ui, Fontsource Geist. Managed with pnpm.

## Global Constraints

- UI must stay GitHub-inspired dark with **no green accents or gradients**: background `#0d1117`, surface/card `#161b22`, borders `#30363d`, primary blue `#2f81f7`, muted foreground `#8b949e`, text `#f0f6fc`. Use semantic design tokens (`bg-background`, `bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`), never literal color classes.
- Keep the existing shadcn `@/components/ui/*` components byte-for-byte identical (except nothing — they do not change).
- SQLite stays entirely server-side. No `localStorage`. No DB paths or raw SQL errors in the client bundle or in user-facing messages.
- Database files live under `data/` and are gitignored. The `data/` directory is created automatically. All queries are parameterized. Errors from the DB are logged server-side and surfaced to the client only as generic structured messages.
- Every server function validates input with zod. Empty titles are rejected. Tags are normalized (trim + lowercase + dedupe, max 12). Categories are trimmed. Client UI refreshes after every mutation via `router.invalidate()`.
- Forms must not submit while a CJK input method is composing (`compositionstart`/`compositionend` + `event.nativeEvent.isComposing` guard).
- Keep the existing baseline security headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- `@vercel/analytics` and `next/font` are removed entirely.
- Type errors must fail the production build (`tsc --noEmit` runs as part of `pnpm build`).
- Package manager: pnpm. Node runtime: local v24.12.0 (native TS type-stripping, used by the smoke script).
- Commit after every task (conventional messages). This stops being a rule only if you (the user) opt out.
- Final acceptance = run the full verification checklist from `dev-instructions.md` (build, CRUD, search, filters, toggle, delete w/ confirmation, SQLite persistence across reload, desktop + mobile layout, dark theme, clean console/server logs, no temp debug logging).

---

### Task 1: Scaffold TanStack Start and relocate shared sources into `src/`

**Files:**

- Create: `vite.config.ts`
- Create: `server.ts`
- Create: `tsconfig.json` (replace)
- Create: `src/router.tsx`
- Create: `src/routes/__root.tsx`
- Create: `src/routes/index.tsx` (placeholder)
- Create: `src/globals.css` (moved + font imports)
- Modify: `package.json`
- Modify: `components.json`
- Modify: `.gitignore`
- Move: `components/ui/**` → `src/components/ui/**`
- Move: `lib/utils.ts` → `src/lib/utils.ts`
- Delete (trash): `app/`, `components/task-form.tsx`, `components/task-item.tsx`, `components/task-filters.tsx`, `lib/tasks.ts`, `next.config.mjs`, `postcss.config.mjs`

**Interfaces:**

- Consumes: nothing.
- Produces: `src/router.tsx` exporting `getRouter()`, routes `__root` and `/` (placeholder) so a route tree can be generated; `@/*` path alias now resolving to `./src/*`.

- [ ] **Step 1: Rewrite `package.json` scripts + deps**

Run:

```bash
pnpm remove next @vercel/analytics @tailwindcss/postcss postcss
pnpm add @tanstack/react-router @tanstack/react-start @fontsource-variable/geist @fontsource-variable/geist-mono
pnpm add -D @vitejs/plugin-react @tailwindcss/vite vite nitro @tanstack/router-cli
```

Then set the scripts and `"type"` field via the `write` tool. Final `package.json` scripts block (deps resolved by pnpm):

```json
{
  "type": "module",
  "scripts": {
    "dev": "vite dev",
    "build": "vite build && tsc --noEmit",
    "start": "node .output/server/index.mjs",
    "typecheck": "tsr generate && tsc --noEmit",
    "routes:generate": "tsr generate"
  }
}
```

Expected: `pnpm install` completes; `pnpm -v` still 10.x; `better-sqlite3` still listed in dependencies.

Note: if pnpm refuses to run `better-sqlite3`'s build script ("Ignored build scripts"), run `pnpm approve-builds` and approve `better-sqlite3`, then `pnpm rebuild better-sqlite3`.

- [ ] **Step 2: Write `vite.config.ts`**

```ts
import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { nitro } from 'nitro/vite';

export default defineConfig({
  plugins: [tanstackStart(), viteReact(), tailwindcss(), nitro()],
  resolve: { tsconfigPaths: true },
  environments: {
    ssr: { build: { rollupOptions: { input: './server.ts' } } },
  },
});
```

Contingency: if `resolve: { tsconfigPaths: true }` is rejected by the installed Vite version, `pnpm add -D vite-tsconfig-paths`, add `import tsconfigPaths from 'vite-tsconfig-paths'`, and add `tsconfigPaths()` to `plugins`.

- [ ] **Step 3: Write `server.ts` (Nitro server entry)**

```ts
import handler, { createServerEntry } from '@tanstack/react-start/server-entry';

export default createServerEntry({
  fetch(request) {
    return handler.fetch(request);
  },
});
```

- [ ] **Step 4: Replace `tsconfig.json`**

```json
{
  "extends": "nitro/tsconfig",
  "compilerOptions": {
    "baseUrl": ".",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "types": ["vite/client"],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["server.ts", "plugins", "src", "scripts"]
}
```

- [ ] **Step 5: Move shared files into `src/` and trash the Next.js shell**

```bash
mkdir -p src/components src/lib src/routes
mv app/globals.css src/globals.css
mv components/ui src/components/ui
mv lib/utils.ts src/lib/utils.ts
trash app components lib next.config.mjs postcss.config.mjs
```

Expected: only `src/`, `public/`, `data/` (if any), config files, `docs/`, and `node_modules` remain at the root. `src/components/ui/**` and `src/lib/utils.ts` are in place. (If `trash` is not installed for Windows bash, `npx trash-cli ... ` or move them to a `.trash/` folder instead — never a permanent delete.)

- [ ] **Step 6: Update `components.json` css path**

Edit `components.json`: `"css": "app/globals.css"` → `"css": "src/globals.css"`.

- [ ] **Step 7: Update `.gitignore`**

Add these lines (keep existing `data/*.db`, `data/*.db-*`, `node_modules`, `.env*.local` entries):

```gitignore
.output/
.vite/
.next/
```

- [ ] **Step 8: Write `src/globals.css` (existing theme + local fonts)**

Replace the current file content with (fontsource imports first, then the unchanged theme):

```css
@import '@fontsource-variable/geist';
@import '@fontsource-variable/geist-mono';
@import 'tailwindcss';
@import 'tw-animate-css';
@import 'shadcn/tailwind.css';

@custom-variant dark (&:is(.dark *));

@theme inline {
  --font-sans: 'Geist Variable', sans-serif;
  --font-mono: 'Geist Mono Variable', monospace;
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --radius-sm: calc(var(--radius) * 0.65);
  --radius-md: calc(var(--radius) * 0.82);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) * 1.35);
  --radius-2xl: calc(var(--radius) * 1.7);
}

:root,
.dark {
  color-scheme: dark;
  --background: #0d1117;
  --foreground: #f0f6fc;
  --card: #161b22;
  --card-foreground: #f0f6fc;
  --popover: #161b22;
  --popover-foreground: #f0f6fc;
  --primary: #2f81f7;
  --primary-foreground: #ffffff;
  --secondary: #21262d;
  --secondary-foreground: #f0f6fc;
  --muted: #21262d;
  --muted-foreground: #8b949e;
  --accent: #30363d;
  --accent-foreground: #f0f6fc;
  --destructive: #f85149;
  --border: #30363d;
  --input: #30363d;
  --ring: #58a6ff;
  --radius: 0.75rem;
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }
  html {
    @apply bg-background;
  }
  body {
    @apply bg-background text-foreground;
  }
  ::selection {
    @apply bg-primary text-primary-foreground;
  }
}
```

Contingency: if the font-family strings `'Geist Variable'`/`'Geist Mono Variable'` do not match the `@font-face` family names emitted by the fontsource packages (text falls back to a system font), grep `node_modules/@fontsource-variable/geist/index.css` for the actual `font-family:` value and update the two `--font-sans`/`--font-mono` lines accordingly.

- [ ] **Step 9: Write `src/router.tsx`**

```tsx
import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  const router = createRouter({
    routeTree,
    defaultPreload: 'intent',
    scrollRestoration: true,
  });
  return router;
}
```

- [ ] **Step 10: Write `src/routes/__root.tsx`**

```tsx
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router';
import appCss from '../globals.css?url';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'color-scheme', content: 'dark' },
      { name: 'theme-color', content: '#0d1117' },
      { title: 'Noted — Local task organizer' },
      {
        name: 'description',
        content: 'A private, SQLite-backed workspace for tasks, notes, categories, and tags.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/icon-dark-32x32.png' },
      { rel: 'apple-touch-icon', href: '/apple-icon.png' },
    ],
  }),
  component: RootDocument,
});

function RootDocument() {
  return (
    <html lang="en" className="bg-background">
      <head>
        <HeadContent />
      </head>
      <body className="font-sans antialiased">
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
```

- [ ] **Step 11: Write placeholder `src/routes/index.tsx`**

```tsx
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/')({
  component: Home,
});

function Home() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-10 md:px-8">
      <h1 className="font-sans text-2xl font-bold tracking-tight">Noted</h1>
      <p className="mt-2 font-mono text-xs uppercase tracking-widest text-muted-foreground">
        Scaffold bootstrap placeholder
      </p>
    </main>
  );
}
```

- [ ] **Step 12: Initialize git and baseline commit**

```bash
git init -b main
pnpm routes:generate
pnpm typecheck
```

Expected: `tsr generate` writes `src/routeTree.gen.ts`; `tsc --noEmit` passes (placeholder route + moved ui files compile; the moved `src/components/ui/**` import `@/lib/utils`, which now resolves to `src/lib/utils.ts`).

```bash
git add -A
git commit -m "chore: scaffold TanStack Start (Vite + Nitro) and move shared sources into src/"
```

Contingency: if `scripts/smoke-data.ts` does not exist yet, `include` in tsconfig referencing it is harmless (empty globs are allowed). If `tsr generate` emits an error about a missing `@tanstack/react-router` plugin, confirm `@tanstack/react-router` and `@tanstack/router-cli` are installed.

---

### Task 2: Data layer — `src/lib/tasks.server.ts` with structured error handling

**Files:**

- Create: `src/lib/tasks.server.ts`
- Create: `src/lib/task-schema.ts`
- Create: `scripts/smoke-data.ts`

**Interfaces:**

- Consumes: nothing (standalone).
- Produces:
  - `export type Task = { id: number; title: string; notes: string; category: string | null; completed: boolean; createdAt: string; updatedAt: string; tags: string[] }`
  - `export type TaskFilters = { q?: string; status?: 'all' | 'open' | 'completed'; category?: string; tag?: string }`
  - `export type TaskOverview = { tasks: Task[]; categories: Array<{ name: string; count: number }>; tags: Array<{ name: string; count: number }>; counts: { all: number; open: number; completed: number } }`
  - `export class TaskStoreError extends Error`
  - `export function createTask(input: { title: string; notes: string; category: string; tags: string[] }): void`
  - `export function updateTask(id: number, input: { title: string; notes: string; category: string; tags: string[] }): void`
  - `export function toggleTask(id: number): void`
  - `export function deleteTask(id: number): void`
  - `export function getTaskOverview(filters: TaskFilters): TaskOverview`
  - `export const taskSchema`, `export const idSchema`, `export type TaskFormData`, `export type TaskId` (from `task-schema.ts`)

- [ ] **Step 1: Write `src/lib/task-schema.ts`**

```ts
import { z } from 'zod';

export const taskSchema = z.object({
  title: z.string().trim().min(1, 'Give this item a title.').max(160, 'Keep the title under 160 characters.'),
  notes: z.string().trim().max(5000, 'Keep notes under 5,000 characters.'),
  category: z.string().trim().max(50, 'Keep the category under 50 characters.'),
  tags: z.string().max(300, 'Keep tags under 300 characters.'),
});

export type TaskFormData = z.infer<typeof taskSchema>;

export const idSchema = z.object({
  id: z.number().int().min(1),
});

export type TaskId = z.infer<typeof idSchema>;
```

- [ ] **Step 2: Write `src/lib/tasks.server.ts`** (same schema/query logic as the current `lib/tasks.ts`, wrapped so every public function throws `TaskStoreError` with a generic message; drop the `import 'server-only'` line; the `.server.ts` suffix marks it server-only)

```ts
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type Task = {
  id: number;
  title: string;
  notes: string;
  category: string | null;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
  tags: string[];
};

export type TaskFilters = {
  q?: string;
  status?: 'all' | 'open' | 'completed';
  category?: string;
  tag?: string;
};

export type TaskOverview = {
  tasks: Task[];
  categories: Array<{ name: string; count: number }>;
  tags: Array<{ name: string; count: number }>;
  counts: { all: number; open: number; completed: number };
};

export class TaskStoreError extends Error {}

const dbPath = process.env.SQLITE_PATH ?? path.join(process.cwd(), 'data', 'tasks.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
  );
  CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
  );
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS task_tags (
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, tag_id)
  );
  CREATE INDEX IF NOT EXISTS tasks_status_idx ON tasks(completed);
  CREATE INDEX IF NOT EXISTS tasks_category_idx ON tasks(category_id);
  CREATE INDEX IF NOT EXISTS task_tags_tag_idx ON task_tags(tag_id);
`);

const ensureCategory = db.prepare(
  'INSERT INTO categories (name) VALUES (?) ON CONFLICT(name) DO UPDATE SET name = excluded.name RETURNING id',
);
const ensureTag = db.prepare(
  'INSERT INTO tags (name) VALUES (?) ON CONFLICT(name) DO UPDATE SET name = excluded.name RETURNING id',
);
const replaceTags = db.transaction((taskId: number, tags: string[]) => {
  db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(taskId);
  const link = db.prepare('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)');
  for (const tag of tags) {
    const { id } = ensureTag.get(tag) as { id: number };
    link.run(taskId, id);
  }
});

function guard<T>(fallback: string, fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    console.error('[task-store]', err);
    throw new TaskStoreError(fallback);
  }
}

export function createTask(input: { title: string; notes: string; category: string; tags: string[] }) {
  return guard('Could not create this item. Please try again.', () => {
    const categoryId = input.category ? (ensureCategory.get(input.category) as { id: number }).id : null;
    const result = db
      .prepare('INSERT INTO tasks (title, notes, category_id) VALUES (?, ?, ?)')
      .run(input.title, input.notes, categoryId);
    replaceTags(Number(result.lastInsertRowid), input.tags);
  });
}

export function updateTask(id: number, input: { title: string; notes: string; category: string; tags: string[] }) {
  return guard('Could not update this item. Please try again.', () => {
    const categoryId = input.category ? (ensureCategory.get(input.category) as { id: number }).id : null;
    db.prepare(
      'UPDATE tasks SET title = ?, notes = ?, category_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    ).run(input.title, input.notes, categoryId, id);
    replaceTags(id, input.tags);
  });
}

export function toggleTask(id: number) {
  return guard('Could not update this item. Please try again.', () => {
    db.prepare(
      'UPDATE tasks SET completed = CASE completed WHEN 1 THEN 0 ELSE 1 END, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    ).run(id);
  });
}

export function deleteTask(id: number) {
  return guard('Could not delete this item. Please try again.', () => {
    db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  });
}

export function getTaskOverview(filters: TaskFilters): TaskOverview {
  return guard('Could not load your items. Please try again.', () => {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.q) {
      conditions.push('(tasks.title LIKE ? OR tasks.notes LIKE ?)');
      params.push(`%${filters.q}%`, `%${filters.q}%`);
    }
    if (filters.status === 'open') conditions.push('tasks.completed = 0');
    if (filters.status === 'completed') conditions.push('tasks.completed = 1');
    if (filters.category) {
      conditions.push('categories.name = ? COLLATE NOCASE');
      params.push(filters.category);
    }
    if (filters.tag) {
      conditions.push(`EXISTS (
        SELECT 1 FROM task_tags filter_tt
        JOIN tags filter_tag ON filter_tag.id = filter_tt.tag_id
        WHERE filter_tt.task_id = tasks.id AND filter_tag.name = ? COLLATE NOCASE
      )`);
      params.push(filters.tag);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `
        SELECT tasks.id, tasks.title, tasks.notes, tasks.completed,
          tasks.created_at AS createdAt, tasks.updated_at AS updatedAt,
          categories.name AS category,
          COALESCE(GROUP_CONCAT(tags.name, '||'), '') AS tagList
        FROM tasks
        LEFT JOIN categories ON categories.id = tasks.category_id
        LEFT JOIN task_tags ON task_tags.task_id = tasks.id
        LEFT JOIN tags ON tags.id = task_tags.tag_id
        ${where}
        GROUP BY tasks.id
        ORDER BY tasks.completed ASC, tasks.updated_at DESC, tasks.id DESC
      `,
      )
      .all(...params) as Array<Omit<Task, 'completed' | 'tags'> & { completed: number; tagList: string }>;

    const tasks = rows.map(({ tagList, completed, ...task }) => ({
      ...task,
      completed: completed === 1,
      tags: tagList ? tagList.split('||') : [],
    }));
    const categories = db
      .prepare(
        `
        SELECT categories.name, COUNT(tasks.id) AS count FROM categories
        JOIN tasks ON tasks.category_id = categories.id
        GROUP BY categories.id ORDER BY count DESC, categories.name ASC
      `,
      )
      .all() as Array<{ name: string; count: number }>;
    const tags = db
      .prepare(
        `
        SELECT tags.name, COUNT(task_tags.task_id) AS count FROM tags
        JOIN task_tags ON task_tags.tag_id = tags.id
        GROUP BY tags.id ORDER BY count DESC, tags.name ASC
      `,
      )
      .all() as Array<{ name: string; count: number }>;
    const counts = db
      .prepare(
        `
        SELECT COUNT(*) AS total,
          SUM(CASE WHEN completed = 0 THEN 1 ELSE 0 END) AS open,
          SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completed
        FROM tasks
      `,
      )
      .get() as { total: number; open: number | null; completed: number | null };

    return {
      tasks,
      categories,
      tags,
      counts: { all: counts.total, open: counts.open ?? 0, completed: counts.completed ?? 0 },
    };
  });
}
```

- [ ] **Step 3: Write `scripts/smoke-data.ts`** (executed with Node's native type-stripping — no ts-jest/vitest needed; writes to a temp DB so `data/` is untouched)

```ts
import os from 'node:os';
import path from 'node:path';
import { mkdtempSync } from 'node:fs';

const dir = mkdtempSync(path.join(os.tmpdir(), 'tasks-smoke-'));
process.env.SQLITE_PATH = path.join(dir, 'smoke.db');

const { createTask, updateTask, toggleTask, deleteTask, getTaskOverview } = await import('../src/lib/tasks.server.ts');

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(`SMOKE FAIL: ${message}`);
}

createTask({ title: '  Buy milk  ', notes: '2%', category: 'Errands', tags: ['Groceries', 'groceries', 'Weekly'] });
createTask({ title: 'Write docs', notes: 'Draft the README', category: 'Work', tags: ['Docs'] });

let overview = getTaskOverview({});
assert(overview.tasks.length === 2, `expected 2 tasks, got ${overview.tasks.length}`);
assert(overview.tasks[0].title === 'Write docs', 'newest task should sort first');
assert(overview.tasks[0].category === 'Work', 'category should round-trip');
assert(overview.tasks[0].tags.join(',') === 'Docs', 'tags should round-trip');
assert(overview.tasks[0].title === 'Write docs', 'title should be trimmed');
assert(
  overview.tags.some((tag) => tag.name === 'groceries'),
  'duplicate tags are stored once, lowercased',
);
assert(overview.counts.all === 2 && overview.counts.open === 2 && overview.counts.completed === 0, 'counts');

overview = getTaskOverview({ tag: 'docs' });
assert(overview.tasks.length === 1 && overview.tasks[0].title === 'Write docs', 'tag filter (case-insensitive)');

overview = getTaskOverview({ category: 'errands' });
assert(overview.tasks.length === 1 && overview.tasks[0].title === 'Buy milk', 'category filter (case-insensitive)');

overview = getTaskOverview({ q: 'milk' });
assert(overview.tasks.length === 1 && overview.tasks[0].title === 'Buy milk', 'search by title');

overview = getTaskOverview({ q: 'draft' });
assert(overview.tasks.length === 1 && overview.tasks[0].title === 'Write docs', 'search by notes');

const docsId = overview.tasks[0].id;
toggleTask(docsId);
overview = getTaskOverview({});
assert(overview.counts.completed === 1 && overview.counts.open === 1, 'toggle marks complete');

toggleTask(docsId);
overview = getTaskOverview({});
assert(overview.counts.completed === 0 && overview.counts.open === 2, 'toggle reopens');

updateTask(docsId, { title: 'Write docs v2', notes: 'Updated', category: 'Open Source', tags: ['Docs', 'Updates'] });
overview = getTaskOverview({ q: 'v2' });
assert(overview.tasks.length === 1, 'update changes title');
assert(overview.tasks[0].tags.join(',') === 'Docs,Updates', 'updated tags replace old set');

deleteTask(docsId);
overview = getTaskOverview({});
assert(overview.tasks.length === 1, 'delete removes task');

console.log('SMOKE OK');
```

Note: Node needs the `"type": "module"` value set in Task 1 for this `.ts` ESM file, and Node ≥ 22.6 with type stripping (v24 does this by default).

- [ ] **Step 4: Run the smoke script**

Run: `node scripts/smoke-data.ts`
Expected: prints `SMOKE OK` and exits 0. Any assertion failure prints `SMOKE FAIL: ...` with a non-zero exit.

- [ ] **Step 5: Verify typecheck**

Run: `pnpm typecheck`
Expected: passes. (`scripts/` is now included in tsconfig via the `scripts` include.)

- [ ] **Step 6: Commit**

```bash
git add src/lib scripts
git commit -m "feat: port SQLite data layer to src/lib with structured error handling and smoke test"
```

---

### Task 3: Server functions — `src/lib/tasks.functions.ts`

**Files:**

- Create: `src/lib/tasks.functions.ts`

**Interfaces:**

- Consumes: `createTask/updateTask/toggleTask/deleteTask/getTaskOverview`, `TaskStoreError`, `Task`, `TaskOverview`, `TaskFilters` from `./tasks.server`; `taskSchema`, `idSchema` from `./task-schema`.
- Produces (used by all later tasks):
  - `export function normalizeTags(tags: string): string[]`
  - `export type MutationResult = { ok: true } | { ok: false; error: string }`
  - `export type OverviewResult = { ok: true; data: TaskOverview } | { ok: false; error: string }`
  - `export const createTaskFn = createServerFn({ method: 'POST' }).validator(taskSchema).handler(...)` returning `Promise<MutationResult>`
  - `export const updateTaskFn = createServerFn({ method: 'POST' }).validator(updateSchema).handler(...)` returning `Promise<MutationResult>`, where `updateSchema = idSchema.extend(taskSchema.shape)` (input `{ id: number; title: string; notes: string; category: string; tags: string }`)
  - `export const toggleTaskFn = createServerFn({ method: 'POST' }).validator(idSchema).handler(...)` returning `Promise<MutationResult>`
  - `export const deleteTaskFn = createServerFn({ method: 'POST' }).validator(idSchema).handler(...)` returning `Promise<MutationResult>`
  - `export const getTasksFn = createServerFn({ method: 'GET' }).validator((data: TaskFilters) => data).handler(...)` returning `Promise<OverviewResult>`
  - `export type { Task, TaskOverview, TaskFilters } from './tasks.server'` re-exported at the top.

- [ ] **Step 1: Write `src/lib/tasks.functions.ts`**

```ts
import { createServerFn } from '@tanstack/react-start';
import {
  createTask,
  deleteTask,
  getTaskOverview,
  toggleTask,
  updateTask,
  TaskStoreError,
  type TaskFilters,
  type TaskOverview,
} from './tasks.server';
import { idSchema, taskSchema } from './task-schema';

export type { Task, TaskOverview, TaskFilters } from './tasks.server';

export type MutationResult = { ok: true } | { ok: false; error: string };
export type OverviewResult = { ok: true; data: TaskOverview } | { ok: false; error: string };

export function normalizeTags(tags: string): string[] {
  return [
    ...new Set(
      tags
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 12);
}

function toMutationError(err: unknown, fallback: string): MutationResult {
  if (err instanceof TaskStoreError) return { ok: false, error: err.message };
  console.error('[task-fn]', err);
  return { ok: false, error: fallback };
}

const updateSchema = idSchema.extend(taskSchema.shape);

export const createTaskFn = createServerFn({ method: 'POST' })
  .validator(taskSchema)
  .handler(async ({ data }) => {
    try {
      createTask({ ...data, tags: normalizeTags(data.tags) });
      return { ok: true } as const;
    } catch (err) {
      return toMutationError(err, 'Could not save this item. Please try again.');
    }
  });

export const updateTaskFn = createServerFn({ method: 'POST' })
  .validator(updateSchema)
  .handler(async ({ data }) => {
    try {
      const { id, ...input } = data;
      updateTask(id, { ...input, tags: normalizeTags(input.tags) });
      return { ok: true } as const;
    } catch (err) {
      return toMutationError(err, 'Could not save this item. Please try again.');
    }
  });

export const toggleTaskFn = createServerFn({ method: 'POST' })
  .validator(idSchema)
  .handler(async ({ data }) => {
    try {
      toggleTask(data.id);
      return { ok: true } as const;
    } catch (err) {
      return toMutationError(err, 'Could not update this item. Please try again.');
    }
  });

export const deleteTaskFn = createServerFn({ method: 'POST' })
  .validator(idSchema)
  .handler(async ({ data }) => {
    try {
      deleteTask(data.id);
      return { ok: true } as const;
    } catch (err) {
      return toMutationError(err, 'Could not delete this item. Please try again.');
    }
  });

export const getTasksFn = createServerFn({ method: 'GET' })
  .validator((data: TaskFilters) => data)
  .handler(async ({ data }) => {
    try {
      return { ok: true, data: getTaskOverview(data) } as const;
    } catch (err) {
      if (err instanceof TaskStoreError) return { ok: false, error: err.message } as const;
      console.error('[task-fn]', err);
      return { ok: false, error: 'Could not load your items. Please refresh.' } as const;
    }
  });
```

The `createServerFn` validator types `data` (input `{ id: number; title: string; notes: string; category: string; tags: string }`), so the handler's `const { id, ...input } = data` destructure needs no annotation.

- [ ] **Step 2: Run typecheck and a production build**

Run: `pnpm typecheck`
Expected: passes. Server-function strict serialization checks accept these inputs/outputs (plain objects/strings).

Run: `pnpm build`
Expected: `vite build` succeeds (`.output/` produced); `tsc --noEmit` passes. If the build fails because Nitro tries to bundle `better-sqlite3`, add to `vite.config.ts`:

```ts
nitro({ externals: { external: ['better-sqlite3'] } }),
```

and re-run. Verify the built client bundle contains no DB symbols: `rg -l "better-sqlite3|tasks.db|journal_mode" .output/public` should print nothing.

- [ ] **Step 3: Commit**

```bash
git add src/lib/tasks.functions.ts vite.config.ts
git commit -m "feat: add TanStack Start server functions for task CRUD and overview"
```

---

### Task 4: Security headers via a Nitro plugin

**Files:**

- Create: `plugins/headers.ts`

**Interfaces:**

- Consumes: nothing.
- Produces: global HTTP response security headers on every response (HTML, assets, API).

- [ ] **Step 1: Write `plugins/headers.ts`**

```ts
import { definePlugin } from 'nitro';

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook('response', (res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      if (!res.headers.has(name)) {
        res.headers.set(name, value);
      }
    }
  });
});
```

Nitro auto-registers files in the root `plugins/` directory. `include` in tsconfig already lists `plugins`.

Contingency: if the `response` hook's `res.headers` turns out immutable in the installed Nitro version, switch to the `request` hook with `import { setResponseHeaders } from 'h3'` — `pnpm add h3` — and:

```ts
import { definePlugin } from 'nitro';
import { setResponseHeaders } from 'h3';

const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    setResponseHeaders(event, HEADERS);
  });
});
```

- [ ] **Step 2: Verify headers in dev**

Run: `pnpm dev` (leave running). Then in a second terminal:

```bash
curl -sI http://localhost:3000/
```

Expected: the response includes `x-content-type-options: nosniff`, `referrer-policy: strict-origin-when-cross-origin`, `x-frame-options: SAMEORIGIN`, and `permissions-policy`.

- [ ] **Step 3: Commit**

```bash
git add plugins/headers.ts
git commit -m "feat: restore baseline security headers via Nitro response plugin"
```

---

### Task 5: Rewrite `TaskFilters` on TanStack Router `Link`

**Files:**

- Modify: `src/components/task-filters.tsx` (rewrite)

**Interfaces:**

- Consumes: `TaskOverview`-shaped props (structural), active filter state.
- Produces: `<TaskFilters categories={...} tags={...} counts={...} active={{ status?, category?, tag?, q? }} />`; internal helper `filterSearch(active, next)` returning a `Record<string, string>` search object consumed by `/` route navigation.

- [ ] **Step 1: Write `src/components/task-filters.tsx`**

```tsx
import { Link } from '@tanstack/react-router';
import { CheckCircle2Icon, CircleIcon, InboxIcon, TagIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Props = {
  categories: Array<{ name: string; count: number }>;
  tags: Array<{ name: string; count: number }>;
  counts: { all: number; open: number; completed: number };
  active: { status?: string; category?: string; tag?: string; q?: string };
};

function filterSearch(active: Props['active'], next: Partial<Props['active']>) {
  const merged = { ...active, ...next };
  const search: Record<string, string> = {};
  if (merged.q) search.q = merged.q;
  if (merged.status && merged.status !== 'all') search.status = merged.status;
  if (merged.category) search.category = merged.category;
  if (merged.tag) search.tag = merged.tag;
  return search;
}

export function TaskFilters({ categories, tags, counts, active }: Props) {
  const statuses = [
    { value: 'all', label: 'All items', count: counts.all, icon: InboxIcon },
    { value: 'open', label: 'Open', count: counts.open, icon: CircleIcon },
    { value: 'completed', label: 'Completed', count: counts.completed, icon: CheckCircle2Icon },
  ];
  return (
    <aside className="flex flex-col gap-6">
      <nav aria-label="Task status" className="flex flex-col gap-1">
        <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">View</p>
        {statuses.map(({ value, label, count, icon: Icon }) => (
          <Link
            key={value}
            to="/"
            search={filterSearch(active, { status: value })}
            className={cn(
              'flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
              active.status === value &&
                'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span className="flex-1">{label}</span>
            <span className="font-mono text-xs opacity-70">{count}</span>
          </Link>
        ))}
      </nav>
      {categories.length > 0 && (
        <nav aria-label="Categories" className="flex flex-col gap-1">
          <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Categories</p>
          {categories.map(({ name, count }) => (
            <Link
              key={name}
              to="/"
              search={filterSearch(active, { category: active.category === name ? undefined : name, tag: undefined })}
              className={cn(
                'flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground',
                active.category === name && 'bg-muted font-medium text-foreground',
              )}
            >
              <span className="size-2 rounded-full bg-primary" />
              <span className="flex-1 truncate">{name}</span>
              <span className="font-mono text-xs">{count}</span>
            </Link>
          ))}
        </nav>
      )}
      {tags.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <TagIcon className="size-3.5" />
            Tags
          </p>
          <div className="flex flex-wrap gap-2 px-2">
            {tags.map(({ name }) => (
              <Link
                key={name}
                to="/"
                search={filterSearch(active, { tag: active.tag === name ? undefined : name, category: undefined })}
              >
                <Badge variant={active.tag === name ? 'default' : 'outline'}>#{name}</Badge>
              </Link>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
```

This is a server-safe component (no hooks); it still renders after client-side navigation because it is a child of the route component.

- [ ] **Step 2: Verify**

Run: `pnpm typecheck`
Expected: passes. The `TagIcon`/`Badge`/`cn` imports and `Link` from `@tanstack/react-router` resolve.

- [ ] **Step 3: Commit**

```bash
git add src/components/task-filters.tsx
git commit -m "refactor: task filters onto TanStack Router links with search params"
```

---

### Task 6: Rewrite `TaskForm` (quick-add) with CJK composition guard

**Files:**

- Modify: `src/components/task-form.tsx` (rewrite)

**Interfaces:**

- Consumes: `createTaskFn` (from `@/lib/tasks.functions`), `useRouter` (from `@tanstack/react-router`).
- Produces: `<TaskForm categories={string[]} />` — a client component that posts to the create server function and calls `router.invalidate()` on success. Blocks submit while a CJK IME is composing.

- [ ] **Step 1: Write `src/components/task-form.tsx`**

```tsx
'use client';

import { useRef, useState, type FormEvent } from 'react';
import { PlusIcon, SaveIcon } from 'lucide-react';
import { useRouter } from '@tanstack/react-router';
import { createTaskFn, type MutationResult } from '@/lib/tasks.functions';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export function TaskForm({ categories }: { categories: string[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const composing = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || event.nativeEvent.isComposing) return;
    const form = new FormData(event.currentTarget);
    const data = {
      title: String(form.get('title') ?? ''),
      notes: String(form.get('notes') ?? ''),
      category: String(form.get('category') ?? ''),
      tags: String(form.get('tags') ?? ''),
    };
    setPending(true);
    setError(undefined);
    const result: MutationResult = await createTaskFn({ data });
    setPending(false);
    if (result.ok) {
      formRef.current?.reset();
      router.invalidate();
    } else {
      setError(result.error);
    }
  }

  const compositionProps = {
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: () => {
      composing.current = false;
    },
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="rounded-2xl border bg-card p-4 shadow-sm md:p-5">
      <FieldGroup className="gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <PlusIcon aria-hidden="true" className="size-4" />
            </span>
            <div>
              <h2 className="font-sans text-sm font-semibold">Capture something</h2>
              <p className="text-sm text-muted-foreground">A task, thought, or reminder.</p>
            </div>
          </div>
          <kbd className="hidden rounded-md border bg-muted px-2 py-1 font-mono text-xs text-muted-foreground sm:block">
            NEW
          </kbd>
        </div>
        <Field>
          <FieldLabel htmlFor="new-title" className="sr-only">
            Title
          </FieldLabel>
          <Input
            id="new-title"
            name="title"
            placeholder="What needs your attention?"
            maxLength={160}
            required
            {...compositionProps}
            className="h-11 border-0 bg-muted/70 px-3 text-base shadow-none focus-visible:bg-background"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="new-notes" className="sr-only">
            Notes
          </FieldLabel>
          <Textarea
            id="new-notes"
            name="notes"
            placeholder="Add context or notes (optional)"
            maxLength={5000}
            {...compositionProps}
            className="min-h-20 resize-y border-0 bg-muted/70 shadow-none focus-visible:bg-background"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <Field>
            <FieldLabel htmlFor="new-category" className="sr-only">
              Category
            </FieldLabel>
            <Input id="new-category" name="category" list="category-options" placeholder="Category" maxLength={50} />
            <datalist id="category-options">
              {categories.map((category) => (
                <option value={category} key={category} />
              ))}
            </datalist>
          </Field>
          <Field>
            <FieldLabel htmlFor="new-tags" className="sr-only">
              Tags
            </FieldLabel>
            <Input id="new-tags" name="tags" placeholder="Tags, comma separated" maxLength={300} />
          </Field>
          <Button type="submit" disabled={pending} className="sm:self-end">
            <SaveIcon data-icon="inline-start" />
            {pending ? 'Saving…' : 'Add item'}
          </Button>
        </div>
        {error && <FieldError>{error}</FieldError>}
      </FieldGroup>
    </form>
  );
}
```

- [ ] **Step 2: Verify**

Run: `pnpm typecheck`
Expected: passes.

- [ ] **Step 3: Commit**

```bash
git add src/components/task-form.tsx
git commit -m "refactor: quick-add form on server functions with CJK composition guard"
```

---

### Task 7: Rewrite `TaskItem` (toggle / edit / delete / confirmation)

**Files:**

- Modify: `src/components/task-item.tsx` (rewrite)

**Interfaces:**

- Consumes: `updateTaskFn`, `toggleTaskFn`, `deleteTaskFn` (from `@/lib/tasks.functions`), type `Task` (re-exported from `@/lib/tasks.functions`), `useRouter`.
- Produces: `<TaskItem task={Task} categories={string[]} />` — checkbox toggle, edit dialog (with CJK guard + validation error display), delete with AlertDialog confirmation. All mutations call `router.invalidate()` on success.

- [ ] **Step 1: Write `src/components/task-item.tsx`**

```tsx
'use client';

import { useRef, useState, type FormEvent } from 'react';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useRouter } from '@tanstack/react-router';
import { deleteTaskFn, toggleTaskFn, updateTaskFn, type Task } from '@/lib/tasks.functions';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(
    new Date(`${value.replace(' ', 'T')}Z`),
  );
}

function EditTask({ task, categories }: { task: Task; categories: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const composing = useRef(false);

  const compositionProps = {
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: () => {
      composing.current = false;
    },
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || event.nativeEvent.isComposing) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(undefined);
    const result = await updateTaskFn({
      data: {
        id: task.id,
        title: String(form.get('title') ?? ''),
        notes: String(form.get('notes') ?? ''),
        category: String(form.get('category') ?? ''),
        tags: String(form.get('tags') ?? ''),
      },
    });
    setPending(false);
    if (result.ok) {
      setOpen(false);
      router.invalidate();
    } else {
      setError(result.error);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Edit ${task.title}`} />}>
        <PencilIcon />
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit item</DialogTitle>
          <DialogDescription>Update the details and organization for this item.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`title-${task.id}`}>Title</FieldLabel>
              <Input
                id={`title-${task.id}`}
                name="title"
                defaultValue={task.title}
                maxLength={160}
                required
                {...compositionProps}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`notes-${task.id}`}>Notes</FieldLabel>
              <Textarea
                id={`notes-${task.id}`}
                name="notes"
                defaultValue={task.notes}
                maxLength={5000}
                {...compositionProps}
                className="min-h-28"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`category-${task.id}`}>Category</FieldLabel>
                <Input
                  id={`category-${task.id}`}
                  name="category"
                  defaultValue={task.category ?? ''}
                  list="edit-category-options"
                  maxLength={50}
                />
                <datalist id="edit-category-options">
                  {categories.map((category) => (
                    <option value={category} key={category} />
                  ))}
                </datalist>
              </Field>
              <Field>
                <FieldLabel htmlFor={`tags-${task.id}`}>Tags</FieldLabel>
                <Input id={`tags-${task.id}`} name="tags" defaultValue={task.tags.join(', ')} maxLength={300} />
              </Field>
            </div>
            {error && <FieldError>{error}</FieldError>}
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TaskItem({ task, categories }: { task: Task; categories: string[] }) {
  const router = useRouter();
  const pending = useRef(false);

  async function handleToggle() {
    if (pending.current) return;
    pending.current = true;
    const result = await toggleTaskFn({ data: { id: task.id } });
    pending.current = false;
    if (result.ok) router.invalidate();
  }

  async function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await deleteTaskFn({ data: { id: task.id } });
    if (result.ok) router.invalidate();
  }

  return (
    <article
      className={cn(
        'group rounded-xl border bg-card p-4 transition-colors hover:border-foreground/20',
        task.completed && 'bg-muted/30',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="pt-1">
          <Checkbox
            checked={task.completed}
            onCheckedChange={handleToggle}
            aria-label={task.completed ? `Mark ${task.title} open` : `Complete ${task.title}`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3
                className={cn(
                  'text-pretty font-sans text-[15px] font-semibold leading-6',
                  task.completed && 'text-muted-foreground line-through',
                )}
              >
                {task.title}
              </h3>
              {task.notes && (
                <p
                  className={cn(
                    'mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground',
                    task.completed && 'opacity-70',
                  )}
                >
                  {task.notes}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <EditTask task={task} categories={categories} />
              <AlertDialog>
                <AlertDialogTrigger
                  render={<Button variant="ghost" size="icon-sm" aria-label={`Delete ${task.title}`} />}
                >
                  <Trash2Icon />
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this item?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This permanently removes “{task.title}” and its notes.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <form onSubmit={handleDelete}>
                      <AlertDialogAction type="submit" variant="destructive">
                        Delete
                      </AlertDialogAction>
                    </form>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {task.category && <Badge variant="secondary">{task.category}</Badge>}
            {task.tags.map((tag) => (
              <Badge variant="outline" key={tag}>
                #{tag}
              </Badge>
            ))}
            <span className="ml-auto font-mono text-xs text-muted-foreground">
              Updated {formatDate(task.updatedAt)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
```

- [ ] **Step 2: Verify**

Run: `pnpm typecheck`
Expected: passes.

- [ ] **Step 3: Commit**

```bash
git add src/components/task-item.tsx
git commit -m "refactor: task item interactions on server functions with edit dialog and delete confirmation"
```

---

### Task 8: Rewrite the home route — `src/routes/index.tsx`

**Files:**

- Modify: `src/routes/index.tsx` (rewrite; replaces the placeholder)

**Interfaces:**

- Consumes: `getTasksFn`, type `TaskOverview`/`OverviewResult` from `@/lib/tasks.functions`; `TaskFilters`, `TaskForm`, `TaskItem`; `useRouter`, `createFileRoute` from `@tanstack/react-router`.
- Produces: `/` route with `validateSearch` (`q`, `status`, `category`, `tag`), `loaderDeps` keyed on search, and a `loader` that calls `getTasksFn`. Renders header, quick-add `TaskForm`, search form (navigates with `router.navigate`), side `TaskFilters`, `TaskItem` list, empty states (including a DB-error state with a retry), and the footer. Desktop sidebar hidden on small screens with a mobile `TaskFilters` block.

- [ ] **Step 1: Write `src/routes/index.tsx`**

```tsx
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { z } from 'zod';
import { ArchiveIcon, SearchIcon, XIcon } from 'lucide-react';
import { useRef, type FormEvent } from 'react';
import { TaskFilters } from '@/components/task-filters';
import { TaskForm } from '@/components/task-form';
import { TaskItem } from '@/components/task-item';
import { getTasksFn, type TaskFilters as FilterData } from '@/lib/tasks.functions';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(['all', 'open', 'completed']).optional().catch(undefined),
  category: z.string().optional().catch(undefined),
  tag: z.string().optional().catch(undefined),
});
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute('/')({
  validateSearch: searchSchema.parse,
  loaderDeps: ({ search }) => ({
    q: search.q,
    status: search.status,
    category: search.category,
    tag: search.tag,
  }),
  loader: async ({ deps }) => getTasksFn({ data: deps }),
  component: HomePage,
});

function HomePage() {
  const router = useRouter();
  const search = Route.useSearch();
  const result = Route.useLoaderData();

  const filters: FilterData = {
    q: search.q,
    status: search.status === 'all' ? undefined : search.status,
    category: search.category,
    tag: search.tag,
  };
  const hasFilters = Boolean(filters.q || filters.status || filters.category || filters.tag);

  if (!result.ok) {
    return (
      <main className="min-h-screen bg-background">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8">
          <span className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ArchiveIcon className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-sans text-base font-bold tracking-tight">Noted</p>
              <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Local workspace</p>
            </div>
          </span>
        </div>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-8">
          <Empty className="min-h-72 border border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ArchiveIcon />
              </EmptyMedia>
              <EmptyTitle>Couldn’t load your items</EmptyTitle>
              <EmptyDescription>{result.error}</EmptyDescription>
            </EmptyHeader>
            <Button variant="outline" onClick={() => router.invalidate()}>
              Try again
            </Button>
          </Empty>
        </div>
      </main>
    );
  }

  const overview = result.data;
  const categories = overview.categories.map(({ name }) => name);
  const composing = useRef(false);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || event.nativeEvent.isComposing) return;
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    router.navigate({
      to: '/',
      search: { q: q || undefined, status: filters.status, category: filters.category, tag: filters.tag },
    });
  }

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8">
          <button
            type="button"
            onClick={() => router.navigate({ to: '/' })}
            className="flex items-center gap-3"
            aria-label="Noted home"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ArchiveIcon className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-sans text-base font-bold tracking-tight">Noted</p>
              <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Local workspace</p>
            </div>
          </button>
          <p className="hidden max-w-sm text-right text-sm text-muted-foreground md:block">
            Your notes stay on this machine, organized and close at hand.
          </p>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-6 md:px-8 md:py-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div className="hidden lg:block">
          <div className="sticky top-6">
            <TaskFilters
              categories={overview.categories}
              tags={overview.tags}
              counts={overview.counts}
              active={filters}
            />
          </div>
        </div>
        <section className="min-w-0">
          <div className="mb-6 flex flex-col gap-2">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">Personal organizer</p>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h1 className="text-balance font-sans text-3xl font-bold tracking-tight md:text-4xl">
                  Keep the loose ends together.
                </h1>
                <p className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-muted-foreground md:text-base">
                  Capture quick tasks and longer notes, then find them by category or tag.
                </p>
              </div>
              <div className="shrink-0 font-mono text-xs text-muted-foreground">
                {overview.counts.open} open · {overview.counts.completed} done
              </div>
            </div>
          </div>

          <TaskForm categories={categories} />

          <div className="mt-6 flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center">
            <form onSubmit={handleSearch} className="flex min-w-0 flex-1 items-center gap-2">
              <div className="relative flex-1">
                <SearchIcon
                  className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  name="q"
                  defaultValue={search.q}
                  placeholder="Search titles and notes"
                  className="pl-9"
                  aria-label="Search tasks"
                  onCompositionStart={() => {
                    composing.current = true;
                  }}
                  onCompositionEnd={() => {
                    composing.current = false;
                  }}
                />
              </div>
              <Button type="submit" variant="secondary">
                Search
              </Button>
            </form>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={() => router.navigate({ to: '/', search: {} })}>
                <XIcon data-icon="inline-start" />
                Clear
              </Button>
            )}
          </div>

          <div className="mt-4 lg:hidden">
            <TaskFilters
              categories={overview.categories}
              tags={overview.tags}
              counts={overview.counts}
              active={filters}
            />
          </div>

          <div className="mt-7 flex items-center justify-between gap-4 border-b pb-3">
            <h2 className="font-sans text-sm font-semibold">{hasFilters ? 'Filtered items' : 'All items'}</h2>
            <span className="font-mono text-xs text-muted-foreground">
              {overview.tasks.length} {overview.tasks.length === 1 ? 'result' : 'results'}
            </span>
          </div>

          {overview.tasks.length > 0 ? (
            <div className="mt-3 flex flex-col gap-3">
              {overview.tasks.map((task) => (
                <TaskItem task={task} categories={categories} key={task.id} />
              ))}
            </div>
          ) : (
            <Empty className="mt-4 min-h-72 border border-dashed">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ArchiveIcon />
                </EmptyMedia>
                <EmptyTitle>{hasFilters ? 'Nothing matches this view' : 'Your workspace is clear'}</EmptyTitle>
                <EmptyDescription>
                  {hasFilters
                    ? 'Try clearing a filter or searching for something else.'
                    : 'Add your first item above. It will be saved to your local SQLite database.'}
                </EmptyDescription>
              </EmptyHeader>
              {hasFilters && (
                <Button variant="outline" onClick={() => router.navigate({ to: '/', search: {} })}>
                  Clear all filters
                </Button>
              )}
            </Empty>
          )}
          <footer className="mt-10 border-t py-6 text-center font-mono text-xs text-muted-foreground">
            SQLite-backed · Built for local and self-hosted use
          </footer>
        </section>
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Run typecheck**

Run: `pnpm typecheck`
Expected: passes. If the route `loader`/`useLoaderData` types complain about `OverviewResult`, cast the loader return: `loader: async ({ deps }) => (await getTasksFn({ data: deps })) as OverviewResult`.

- [ ] **Step 3: Manual smoke in dev**

Run: `pnpm dev`, open `http://localhost:3000/`. Expected: page loads with the dark GitHub theme, header renders, quick-add form present, sidebar and empty state render, and no hydration errors in the browser console.

- [ ] **Step 4: Commit**

```bash
git add src/routes/index.tsx
git commit -m "feat: home route with loaders, search params, and full organizer UI"
```

---

### Task 9: Production build and end-to-end verification against `dev-instructions.md`

**Files:**

- No new files. May adjust `vite.config.ts`/config as needed if build/packaging surfaces issues.

**Interfaces:**

- Consumes: everything produced in Tasks 1–8.

- [ ] **Step 1: Production build**

Run: `pnpm build`
Expected: `vite build` succeeds and produces `.output/`, then `tsc --noEmit` exits 0. If `tsc` reports anything, fix the type error and rebuild before proceeding.

- [ ] **Step 2: Start the production server**

Run: `node .output/server/index.mjs`
Expected: server boots on the default port; `data/tasks.db` is created on first request if `data/` doesn't exist yet.

- [ ] **Step 3: Walk the `dev-instructions.md` verification checklist**

Against the running server:

1. Create a task with a category and tags.
2. Edit the task (dialog opens, saves, list refreshes).
3. Search for it (both title and notes terms).
4. Filter by category and by tag; combine filters (status + category + tag) and confirm predictable results.
5. Mark it complete, then undo completion.
6. Delete it through the confirmation dialog.
7. Reload the app and confirm SQLite persistence (created items still present).
8. Test desktop layout (full sidebar) and mobile width (~380px; sidebar moves below the search box, no horizontal overflow).
9. Confirm the UI is still the GitHub-authored dark theme with no green accents or gradients.
10. Check browser console (no hydration/type errors) and server logs (only expected output, no raw SQL/DB stack traces).
11. Search while typing with an active IME — confirm Enter does not submit mid-composition.

Also confirm from the HTTP layer: `curl -sI http://localhost:3001/` (port may differ) includes the four security headers, and `curl -s http://localhost:3001/ | rg -i "better-sqlite3|journal_mode|tasks\.db"` finds nothing in the served HTML.

There must be **no temporary debug logging** left anywhere; the only `console.*` calls allowed are the error loggers inside `src/lib/tasks.server.ts` and `src/lib/tasks.functions.ts`.

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "chore: final TanStack Start migration build and verification"
```

---

## Self-Review Notes

- **Spec coverage:** every numbered section of `dev-instructions.md` maps to a task — SQLite layer (T2), server actions→functions (T3), organizer UI (T8), task form + CJK (T6), task item (T7), filters (T5), theme (T1), accessibility (preserved components + aria labels verified in T9), security/deployment (T1/T3/T4/T9), workflow (agents report files/assumptions/risks/verification per task).
- **Type consistency:** `MutationResult`/`OverviewResult` names are used identically in T3 and T6/T7/T8; `filterSearch` (T5) returns search objects consumed by `/` route navigation (T8); `getTasksFn({ data })` is called from the loader (T8) with a `TaskFilters`-shaped object.
- **No placeholders:** every task contains complete file contents or exact commands with expected output. Version numbers are resolvable by pnpm rather than hardcoded (the plan cannot read the registry in-advance).
