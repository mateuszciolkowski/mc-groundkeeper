# Node backend (TypeScript + pnpm + Fastify)

Tools: pnpm, Node ≥ 22.18 (runs `.ts` directly), `tsc` (typecheck + build), oxlint, Prettier, Vitest. Blueprint `tools`: `{"lint": "pnpm exec oxlint --deny-warnings", "format": "pnpm exec prettier --write .", "typecheck": "pnpm exec tsc --noEmit", "test": "pnpm exec vitest run"}`. Another framework (Express, Hono, NestJS) keeps the same targets.

## Detect

- `package.json` with a server framework (`fastify`, `express`, `hono`, `@nestjs/core`) and no `vite`/`react`; `pnpm-lock.yaml` (pnpm)
- `tsconfig.json` with `module: nodenext`; `src/server.ts` / `src/index.ts`
- `.oxlintrc.json` or `eslint.config.js`; `vitest` or `jest` in devDependencies
- DB: `drizzle.config.ts` + `drizzle-orm` (Drizzle), `prisma/schema.prisma` (Prisma)
- Not pnpm: `package-lock.json` (npm), `yarn.lock` (Yarn) — swap the `pnpm` commands, keep the targets.

## Makefile targets

`<path>/Makefile`:

```make
.PHONY: setup dev lint typecheck test build check ci format fix migrate
setup:
	pnpm install
dev:
	node --watch src/server.ts
lint:
	pnpm exec oxlint --deny-warnings
	pnpm exec prettier --check .
typecheck:
	pnpm exec tsc --noEmit
test:
	pnpm exec vitest run
build:
	pnpm exec tsc -p tsconfig.build.json
check: lint typecheck test build
ci:
	pnpm install --frozen-lockfile
	$(MAKE) lint typecheck test build
format:
	pnpm exec prettier --write .
fix:
	pnpm exec oxlint --fix
	pnpm exec prettier --write .
migrate:
	pnpm exec drizzle-kit migrate
```

- `check` here runs the stack gates; the root `check` adds `guard` and `ratchet` (see README). Component at `.`: `check: lint typecheck test build guard ratchet` and `setup` also runs `$(MAKE) hooks-install`.
- Prisma: `migrate: pnpm exec prisma migrate deploy`. Destructive targets (`prisma migrate reset`, dropping tables) check `test "$(CONFIRM)" = yes` first.

## Tool configs

```sh
pnpm add fastify
pnpm add -D typescript @types/node vitest oxlint prettier
pnpm exec oxlint --init
pnpm exec prettier --write .
```

`package.json`: `"type": "module"`, `"packageManager": "pnpm@<x.y.z>"` (the version `pnpm --version` prints). `.nvmrc`: `24`. Node ≥ 25 no longer bundles corepack (used by the GitLab job and the image): run `npm i -g corepack` before `corepack enable`. `.gitignore`: `node_modules/`, `dist/` (oxlint skips gitignored files).

`tsconfig.json` (imports keep their `.ts` extension; `tsc` rewrites them to `.js` on build):

```json
{
  "compilerOptions": {
    "target": "es2023",
    "module": "nodenext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true,
    "rewriteRelativeImportExtensions": true,
    "skipLibCheck": true,
    "types": ["node"],
    "noEmit": true
  },
  "include": ["src", "test"]
}
```

`tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "noEmit": false, "rootDir": "src", "outDir": "dist" },
  "include": ["src"]
}
```

`.prettierrc.json`: `{ "semi": false, "singleQuote": true }`. `.prettierignore`: `dist`, `pnpm-lock.yaml`.

## Minimal slice

`src/app.ts`:

```ts
import Fastify from 'fastify'

export function buildApp() {
  const app = Fastify()
  app.get('/health', async () => ({ status: 'ok' }))
  return app
}
```

`src/server.ts`:

```ts
import { buildApp } from './app.ts'

const app = buildApp()
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) })
```

`test/health.test.ts`:

```ts
import { expect, test } from 'vitest'
import { buildApp } from '../src/app.ts'

test('GET /health returns ok', async () => {
  const res = await buildApp().inject({ method: 'GET', url: '/health' })
  expect(res.statusCode).toBe(200)
  expect(res.json()).toEqual({ status: 'ok' })
})
```

## Ratchet commands

Blueprint `components[].ratchet` (run from the component directory):

```json
[
  { "name": "oxlint", "command": "pnpm exec oxlint -f unix" },
  { "name": "tsc", "command": "pnpm exec tsc --noEmit --pretty false | sed -nE 's/^([^(]+)\\(([0-9]+),([0-9]+)\\): /\\1:\\2:\\3: /p'" }
]
```

- oxlint unix: `src/app.ts:3:7: Variable 'x' is declared but never used. [Warning/eslint(no-unused-vars)]`.
- tsc prints `src/app.ts(3,7): error TS2322: ...` plus a summary; the `sed` keeps only diagnostics, as `path:line:col:`.
- ESLint ≥ 9 has no built-in `unix` formatter: `pnpm add -D eslint-formatter-unix`, then `pnpm exec eslint -f unix . | sed "s|^$PWD/||"` (it prints absolute paths).

## Dependency patterns

Blueprint `components[].dependencyPatterns`:

```json
["^pnpm (.* )?(add|install|i|remove|rm|un|uninstall|update|up|upgrade)( |$)", "^(npm|yarn) (.* )?(add|install|i|remove|uninstall|update|upgrade)( |$)"]
```

## Security tools

Blueprint `components[].security` (known names, or any full command with a space):

- deps: `pnpm-audit` (`npm-audit` for npm), or e.g. `"pnpm audit --prod --audit-level high"`
- secrets: `gitleaks` or `trufflehog`
- code: `semgrep`

Root `make setup` installs the chosen scanners (semgrep: `pipx install semgrep`; gitleaks from its release binary) and enables pnpm via `corepack enable`, because the agent-layer `ratchet` and `security-*` jobs run `make setup` first. Node is a runner requirement: name it in `README.md`. Never edit the generated agent-layer CI.

## CI component job

GitHub `.github/workflows/<component>.yml`:

```yaml
name: <component>
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
        with:
          package_json_file: <path>/package.json
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version-file: <path>/.nvmrc
          cache: pnpm
          cache-dependency-path: <path>/pnpm-lock.yaml
      - run: make -C <path> ci
```

GitLab `.gitlab/ci/<component>.yml`:

```yaml
<component>:
  image: node:24-trixie
  cache:
    key:
      files:
        - <path>/pnpm-lock.yaml
    paths:
      - .pnpm-store
  before_script:
    - corepack enable
    - pnpm config set store-dir "$CI_PROJECT_DIR/.pnpm-store"
  script:
    - make -C <path> ci
```

Tests that need a database: add `services: [postgres:17]` (GitLab) / `services:` (GitHub) with test-only credentials in `variables`/`env`, never real secrets.

## Database docs sync test

Drizzle (schema in `src/db/schema.ts`; no database needed). `test/database-docs.test.ts`:

```ts
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { is } from 'drizzle-orm'
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import { expect, test } from 'vitest'
import * as schema from '../src/db/schema.ts'

function docsDir(): string {
  for (let d = import.meta.dirname; d !== dirname(d); d = dirname(d)) {
    if (existsSync(join(d, 'docs/database'))) return join(d, 'docs/database')
  }
  throw new Error('docs/database not found')
}

test('every table and column is documented in docs/database', () => {
  const docs = docsDir()
  const index = readFileSync(join(docs, 'README.md'), 'utf8')
  const tables = Object.values(schema)
    .filter((v) => is(v, PgTable))
    .map((t) => getTableConfig(t))
  const problems: string[] = []
  for (const { name, columns } of tables) {
    const file = join(docs, `${name}.md`)
    if (!existsSync(file)) {
      problems.push(`${name}.md: missing`)
      continue
    }
    if (!index.includes(`${name}.md`))
      problems.push(`README.md: no entry for ${name}.md`)
    const text = readFileSync(file, 'utf8')
    for (const c of columns) {
      if (!text.includes(`\`${c.name}\``))
        problems.push(`${name}.md: column \`${c.name}\` not documented`)
    }
  }
  const names = new Set(tables.map((t) => t.name))
  for (const f of readdirSync(docs)) {
    if (f.endsWith('.md') && f !== 'README.md' && !names.has(f.slice(0, -3)))
      problems.push(`${f}: no such table`)
  }
  expect(problems).toEqual([])
})
```

- SQLite/MySQL: `SQLiteTable`/`MySqlTable` and `getTableConfig` from `drizzle-orm/sqlite-core` / `mysql-core`.
- Prisma: no public API lists tables offline (`Prisma.dmmf` is internal). Run the migrations against the test database, list tables and columns from `information_schema.columns` for the app schema (skip `_prisma_migrations`), and apply the same checks.
- Guard: blueprint `guards.coChange` += `{"glob": "<path>/src/db/**", "doc": "docs/database"}` and `{"glob": "<path>/drizzle/**", "doc": "docs/database"}` (Prisma: `<path>/prisma/**`); regenerate. `docs/database/README.md` names this test.

## Container image

`<path>/Dockerfile` (build only, no push):

```dockerfile
FROM node:24-trixie-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm exec tsc -p tsconfig.build.json && pnpm prune --prod

FROM node:24-trixie-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

`.dockerignore`: `node_modules`, `dist`, `.git`, `.env*`. CI (`container-image`): `docker build -t <component>:ci <path>`.
