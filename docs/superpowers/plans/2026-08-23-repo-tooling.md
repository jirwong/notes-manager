# Repo Tooling Implementation Plan (GitHub Actions, Oxlint, Prettier)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port tooling from `jirwong/basic-typescript-template` into this repo: GitHub Actions (CI + gitleaks secret scanning + dependabot), oxlint linting, and Prettier formatting, plus lefthook git hooks and `.editorconfig`.

**Architecture:** New config files at the repo root (`.editorconfig`, `prettier.config.mjs`, `.prettierignore`, `.oxlintrc.json`, `lefthook.yml`) and under `.github/` (workflows + dependabot). `package.json` gains devDependencies (`oxlint`, `prettier`, `lefthook`, `lint-staged`), scripts (`lint`, `lint:fix`, `format`, `format:check`, `check`), a `lint-staged` config, a `prepare` hook that auto-installs lefthook, and a `packageManager` field so CI uses the same pnpm as local dev. CI runs `typecheck → lint → format:check → build` on push to `main` and on PRs — no test step (the repo has none).

**Tech Stack:** oxlint, Prettier 3, lefthook 2, lint-staged, GitHub Actions, pnpm 10.33.0, Node 24.12.0.

## Global Constraints

- Faithful port from `basic-typescript-template`; only adapt where the repo provably differs (no tests, React/TSX app, pnpm 10).
- Dev dependencies use template versions: `oxlint ^1.79.0`, `prettier ^3.9.6`, `lefthook ^2.1.10`, `lint-staged ^17.3.0`.
- Prettier config: `semi: true`, `singleQuote: true`, `tabWidth: 2`, `useTabs: false`, `printWidth: 120`, `trailingComma: 'all'`, `arrowParens: 'always'`, `bracketSpacing: true`, `endOfLine: 'lf'`.
- `.prettierignore` must cover: `node_modules/`, `dist/`, `build/`, `coverage/`, `.next/`, `public/`, `.vscode/`, `.output/`, `.vite/`, `.tanstack/`, `.superpowers/`, `.snowflake/`, `data/`, `src/routeTree.gen.ts`, lockfiles, debug logs, `.DS_Store`.
- oxlint config: plugins `["react", "typescript"]`, `correctness: error`, `suspicious: warn`, `no-unused-vars` warn with `^_` ignore patterns, `no-underscore-dangle: off`.
- Default branch is `main`. CI Node version `24.12.0` (matches local `node --version`).
- The existing `.gitattributes` line `src/routeTree.gen.ts text eol=lf` must be preserved; add `* text=auto eol=lf` above it.
- `packageManager` field must be `pnpm@10.33.0` (matches local `pnpm --version`), so `pnpm/action-setup@v5` and `actions/setup-node@v7` (cache: pnpm) resolve correctly in CI.
- Commit after every task with a conventional message (`chore:` for tooling).
- Final acceptance: `pnpm install`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm build` all pass with no errors.

---

### Task 1: Editor + Prettier configs

**Files:**
- Create: `.editorconfig`
- Create: `prettier.config.mjs`
- Create: `.prettierignore`
- Modify: `.gitattributes`

**Interfaces:**
- Produces: `prettier.config.mjs` (default export, consumed by `prettier` CLI in Tasks 2 and 4), `.prettierignore` (consumed by `prettier --write .` in Task 4 and `prettier --check .` in Task 5).

- [ ] **Step 1: Create `.editorconfig`**

```
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true
indent_style = space
indent_size = 2

[*.md]
trim_trailing_whitespace = false

[*.{yml,yaml}]
indent_size = 2
```

- [ ] **Step 2: Create `prettier.config.mjs`**

```js
/** @type {import("prettier").Config} */
export default {
  semi: true,
  singleQuote: true,
  tabWidth: 2,
  useTabs: false,
  printWidth: 120,
  trailingComma: 'all',
  arrowParens: 'always',
  bracketSpacing: true,
  endOfLine: 'lf',
};
```

- [ ] **Step 3: Create `.prettierignore`**

```
# Prettier ignore file (gitignore-style patterns)
# Place this at the project root so Prettier skips these paths

node_modules/
dist/
build/
coverage/
.next/
public/
.vscode/

# Vite / Nitro / tooling working dirs
.output/
.vite/
.tanstack/
.superpowers/
.snowflake/

# Local SQLite data
data/

# Generated code
src/routeTree.gen.ts

# Generated or vendor files
*.min.js
*.bundle.js
src/generated/**

# Logs, lockfiles
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*
package-lock.json
pnpm-lock.yaml

# MacOS files
.DS_Store

# Allow explicitly keeping this ignore file if needed
!.prettierignore
```

- [ ] **Step 4: Modify `.gitattributes`**

Replace the file content with:

```
* text=auto eol=lf
src/routeTree.gen.ts text eol=lf
```

- [ ] **Step 5: Commit**

```bash
git add .editorconfig prettier.config.mjs .prettierignore .gitattributes
git commit -m "chore: add editorconfig and prettier config"
```

---

### Task 2: Oxlint, scripts, devDeps, lefthook

**Files:**
- Create: `.oxlintrc.json`
- Create: `lefthook.yml`
- Modify: `package.json`

**Interfaces:**
- Consumes: `prettier.config.mjs` and `.prettierignore` from Task 1 (referenced by the new `format`/`format:check` scripts).
- Produces: package.json scripts `lint`, `lint:fix`, `format`, `format:check`, `check` and devDeps — consumed by `lefthook.yml` here and by Task 4 (`pnpm install`), the CI workflow in Task 3, and Task 5 verification.

- [ ] **Step 1: Create `.oxlintrc.json`**

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript"],
  "categories": {
    "correctness": "error",
    "suspicious": "warn"
  },
  "rules": {
    "no-unused-vars": [
      "warn",
      {
        "varsIgnorePattern": "^_",
        "argsIgnorePattern": "^_"
      }
    ],
    "no-underscore-dangle": "off"
  }
}
```

- [ ] **Step 2: Create `lefthook.yml`**

```yaml
# Lefthook configuration
# https://github.com/evilmartians/lefthook

pre-commit:
  parallel: true
  commands:
    lint-staged:
      run: npx lint-staged

pre-push:
  parallel: true
  commands:
    type-check:
      run: pnpm typecheck

    lint:
      run: pnpm lint
```

- [ ] **Step 3: Modify `package.json`**

Add the `packageManager` field, a `prepare` script, the five tooling scripts, the four devDependencies, and the `lint-staged` block. The final `package.json` should be:

```json
{
  "name": "my-project",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.33.0",
  "scripts": {
    "prepare": "lefthook install",
    "dev": "vite dev",
    "build": "vite build && tsc --noEmit",
    "start": "node .output/server/index.mjs",
    "typecheck": "tsr generate && tsc --noEmit",
    "routes:generate": "tsr generate",
    "lint": "oxlint src scripts plugins server.ts vite.config.ts",
    "lint:fix": "oxlint --fix src scripts plugins server.ts vite.config.ts",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "check": "pnpm typecheck && pnpm lint && pnpm format:check"
  },
  "dependencies": {
    "@base-ui/react": "^1.5.0",
    "@fontsource-variable/geist": "^5.3.0",
    "@fontsource-variable/geist-mono": "^5.3.0",
    "@tanstack/react-router": "^1.170.32",
    "@tanstack/react-start": "^1.168.49",
    "better-sqlite3": "^13.0.3",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "lucide-react": "^1.16.0",
    "react": "^19",
    "react-dom": "^19",
    "shadcn": "^4.8.0",
    "tailwind-merge": "^3.3.1",
    "tw-animate-css": "^1.4.0",
    "zod": "^4.4.3"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.3.3",
    "@tanstack/router-cli": "^1.167.33",
    "@types/better-sqlite3": "^9.6.0",
    "@types/node": "^24",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "@vitejs/plugin-react": "^6.1.0",
    "lefthook": "^2.1.10",
    "lint-staged": "^17.3.0",
    "nitro": "3.0.260610-beta",
    "oxlint": "^1.79.0",
    "prettier": "^3.9.6",
    "tailwindcss": "^4.3.3",
    "typescript": "5.7.3",
    "vite": "^8.2.2"
  },
  "pnpm": {
    "overrides": {
      "hono": "4.12.25"
    }
  },
  "lint-staged": {
    "*.{ts,tsx}": [
      "oxlint --fix",
      "prettier --write"
    ],
    "*.{json,md,yml,yaml}": [
      "prettier --write"
    ]
  }
}
```

- [ ] **Step 4: Commit**

```bash
git add .oxlintrc.json lefthook.yml package.json pnpm-lock.yaml
git commit -m "chore: add oxlint, prettier scripts, and lefthook hooks"
```

Note: if `pnpm-lock.yaml` did not change yet (deps not installed), stage only what exists. It will be regenerated in Task 4.

---

### Task 3: GitHub Actions workflows and dependabot

**Files:**
- Create: `.github/workflows/ci.yml`
- Create: `.github/workflows/gitleaks.yml`
- Create: `.github/dependabot.yml`

**Interfaces:**
- Consumes: the scripts and `packageManager` defined in Task 2 (`pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build`; `pnpm@10.33.0`).
- Produces: CI gates that must pass in Task 5's final verification (locally, not via GitHub).

- [ ] **Step 1: Create `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7

      - uses: pnpm/action-setup@v5

      - uses: actions/setup-node@v7
        with:
          node-version: 24.12.0
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile
        env:
          CI: true

      - name: Typecheck
        run: pnpm typecheck

      - name: Lint
        run: pnpm lint

      - name: Format check
        run: pnpm format:check

      - name: Build
        run: pnpm build
```

- [ ] **Step 2: Create `.github/workflows/gitleaks.yml`**

```yaml
name: Secret scanning

on:
  push:
    branches: [main]
  pull_request:

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0

      - uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

- [ ] **Step 3: Create `.github/dependabot.yml`**

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: '/'
    schedule:
      interval: weekly
    groups:
      dev-dependencies:
        patterns:
          - '*'
        update-types:
          - 'minor'
          - 'patch'
  - package-ecosystem: github-actions
    directory: '/'
    schedule:
      interval: monthly
```

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/ci.yml .github/workflows/gitleaks.yml .github/dependabot.yml
git commit -m "chore: add CI, secret scanning, and dependabot workflows"
```

---

### Task 4: Install dependencies and run the format pass

**Files:**
- Modify: `pnpm-lock.yaml` (regenerated by install)
- Modify: many existing source files (reformatted by Prettier — this is the expected large diff)

**Interfaces:**
- Consumes: the new devDeps and scripts from Task 2 (`pnpm install`, `pnpm format`).
- Produces: a fully formatted working tree that `pnpm format:check` passes on (verified in Task 5).

- [ ] **Step 1: Install dependencies**

Run: `pnpm install`
Expected: installs `oxlint`, `prettier`, `lefthook`, `lint-staged`; prints the lefthook install notice (from the `prepare` script). `pnpm-lock.yaml` gains the new devDeps.

- [ ] **Step 2: Verify lefthook hooks are installed**

Run: `npx lefthook list`
Expected: lists `pre-commit` with `lint-staged` and `pre-push` with `type-check` + `lint`.

- [ ] **Step 3: Run the format pass**

Run: `pnpm format`
Expected: Prettier rewrites all tracked source, config, markdown, and JSON files. `.output/`, `.vite/`, `.tanstack/`, `.superpowers/`, `data/`, `public/`, `src/routeTree.gen.ts`, and lockfiles are skipped per `.prettierignore`.

- [ ] **Step 4: Review the diff scope**

Run: `git status --short`
Expected: modified `pnpm-lock.yaml` plus the reformatted files. Confirm no `.superpowers/`, `.output/`, `.tanstack/`, `data/`, or unignored generated files appear.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: apply prettier formatting to the codebase"
```

---

### Task 5: Final verification

**Files:** none (verification only).

**Interfaces:**
- Consumes: everything from Tasks 1-4.

- [ ] **Step 1: Run the full check suite**

Run: `pnpm check`
Expected: `tsr generate && tsc --noEmit` passes, `oxlint` reports no errors, `prettier --check .` passes. Exit code 0.

- [ ] **Step 2: Run the build**

Run: `pnpm build`
Expected: `vite build` succeeds and `tsc --noEmit` passes. Exit code 0.

- [ ] **Step 3: Confirm lefthook pre-push hook won't block future pushes**

Run: `npx lefthook list`
Expected: the pre-push hook runs `pnpm typecheck` and `pnpm lint`, both of which just passed. No further action needed.

- [ ] **Step 4: Final commit if any stray diff remains**

If `git status --short` shows uncommitted changes (e.g., lockfile drift), commit them:

```bash
git add -A
git commit -m "chore: sync lockfile and generated files"
```

Otherwise, report the task complete with: `pnpm install`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm build` all passing.