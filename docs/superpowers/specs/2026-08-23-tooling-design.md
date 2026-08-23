# Tooling Design: GitHub Actions, Oxlint, Prettier

**Date:** 2026-08-23

**Goal:** Incorporate tooling from `jirwong/basic-typescript-template` into this repo: GitHub Actions (CI + secret scanning + dependabot), oxlint, and Prettier (format + format:check), plus lefthook git hooks and `.editorconfig`.

**Approach:** Faithful port, adapted minimally. Copy the template's configs as-is where applicable, drop what doesn't apply (this repo has no tests), add the missing scripts and dev dependencies, and run a one-time Prettier format pass over the whole repo.

## Scope

In scope:

- `.editorconfig`
- `prettier.config.mjs`, `.prettierignore`
- `.oxlintrc.json` (template config + `react` plugin since this is a React/TSX app)
- `package.json` scripts: `lint`, `lint:fix`, `format`, `format:check`, `check`
  - `check` = `pnpm typecheck && pnpm lint && pnpm format:check` (no test; none exist)
- devDependencies: `oxlint`, `prettier`, `lefthook`, `lint-staged`
- lint-staged config (TS/TSX: `oxlint --fix` + `prettier --write`; JSON/MD/YML: `prettier --write`)
- `prepare: lefthook install`
- `lefthook.yml` (pre-commit: lint-staged; pre-push: typecheck + lint)
- `.gitattributes` — add template's `* text=auto eol=lf`, keep existing `src/routeTree.gen.ts text eol=lf`
- `.github/workflows/ci.yml` — push to `main` + PRs; steps: checkout → pnpm setup → Node 24.12.0 (pnpm cache) → `install --frozen-lockfile` → `typecheck` → `lint` → `format:check` → `build`. No test step.
- `.github/workflows/gitleaks.yml` — secret scanning, copied as-is
- `.github/dependabot.yml` — npm (weekly) + GitHub Actions (monthly), copied as-is
- One-time `prettier --write .` over existing files

### Scripts

| Script         | Command                                                     |
| -------------- | ----------------------------------------------------------- |
| `lint`         | `oxlint src scripts plugins server.ts vite.config.ts`       |
| `lint:fix`     | `oxlint --fix src scripts plugins server.ts vite.config.ts` |
| `format`       | `prettier --write .`                                        |
| `format:check` | `prettier --check .`                                        |
| `check`        | `pnpm typecheck && pnpm lint && pnpm format:check`          |

### Prettier config (from template)

`semi: true`, `singleQuote: true`, `tabWidth: 2`, `useTabs: false`, `printWidth: 120`, `trailingComma: 'all'`, `arrowParens: 'always'`, `bracketSpacing: true`, `endOfLine: 'lf'`.

### Oxlint config

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript"],
  "categories": {
    "correctness": "error",
    "suspicious": "warn"
  },
  "rules": {
    "no-unused-vars": ["warn", { "varsIgnorePattern": "^_", "argsIgnorePattern": "^_" }],
    "no-underscore-dangle": "off"
  }
}
```

### Prettier ignore (adapted)

Template patterns plus: `.output/`, `.vite/`, `.tanstack/`, `data/`, `src/routeTree.gen.ts`, `pnpm-lock.yaml`.

## Out of scope

- Tests / Vitest (this repo has none; CI does not include a test step).
- PR/issue templates from the template repo (YAGNI).
- `.node-version` / `.nvmrc` (CI pins the Node version explicitly).

## Verification

After changes:

1. `pnpm install` (installs new devDeps + installs lefthook hooks)
2. `pnpm lint` — passes with no errors
3. `pnpm format:check` — passes
4. `pnpm typecheck` — passes
5. `pnpm build` — passes
