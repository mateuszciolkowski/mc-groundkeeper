# TypeScript + pnpm + Vite + React (SPA)

Tools: pnpm, Vite, oxlint (the current `create-vite` default; ESLint variants noted), Prettier, `tsc -b`, Vitest + Testing Library. Blueprint `tools`: `{"lint": "pnpm exec oxlint --deny-warnings", "format": "pnpm exec prettier --write .", "typecheck": "pnpm exec tsc -b", "test": "pnpm exec vitest run"}`.

## Detect

- `package.json` with `vite` + `react` and `@vitejs/plugin-react`; `pnpm-lock.yaml` (pnpm); `vite.config.ts`; `index.html`
- `tsconfig.json` with `references` to `tsconfig.app.json` / `tsconfig.node.json` (typecheck with `tsc -b`)
- `.oxlintrc.json` (oxlint) or `eslint.config.js` (ESLint); `.prettierrc*`; `vitest` in devDependencies
- Not pnpm: `package-lock.json` (npm), `yarn.lock` (Yarn) — swap the `pnpm` commands, keep the targets.

## Makefile targets

`<path>/Makefile`:

```make
.PHONY: setup dev lint typecheck test build check ci format fix
setup:
	pnpm install
dev:
	pnpm exec vite
lint:
	pnpm exec oxlint --deny-warnings
	pnpm exec prettier --check .
typecheck:
	pnpm exec tsc -b
test:
	pnpm exec vitest run
build:
	pnpm exec vite build
check: lint typecheck test build
ci:
	pnpm install --frozen-lockfile
	$(MAKE) lint typecheck test build
format:
	pnpm exec prettier --write .
fix:
	pnpm exec oxlint --fix
	pnpm exec prettier --write .
```

`check` here runs the stack gates; the root `check` adds `guard` and `ratchet` (see README). Component at `.`: `check: lint typecheck test build guard ratchet` and `setup` also runs `$(MAKE) hooks-install`. ESLint instead of oxlint: `pnpm exec eslint .` / `eslint --fix .`.

## Tool configs

Start from `pnpm create vite@latest <path> --template react-ts --no-interactive`, then:

```sh
pnpm add -D vitest jsdom @testing-library/react @testing-library/jest-dom prettier
```

`package.json`: pin pnpm with `"packageManager": "pnpm@<x.y.z>"` (the version `pnpm --version` prints); CI and the image read it. `.nvmrc`: the Node major (e.g. `24`). Node ≥ 25 no longer bundles corepack (used by the GitLab job and the image): run `npm i -g corepack` before `corepack enable`.

`vite.config.ts`:

```ts
/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'] },
})
```

`src/test-setup.ts`:

```ts
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)
```

`.prettierrc.json`: `{ "semi": false, "singleQuote": true }` (matches the template). `.prettierignore`: `dist`, `pnpm-lock.yaml`. Keep the template's `.oxlintrc.json` and tsconfigs; run `make format` once.

## Minimal slice

Replace the template demo (`src/App.tsx`, delete `src/App.css` and `src/assets/`):

```tsx
export default function App() {
  return (
    <main>
      <h1>Tiny Library</h1>
      <p>Borrow a book, bring it back.</p>
    </main>
  )
}
```

`src/App.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from './App'

test('shows the app name', () => {
  render(<App />)
  expect(
    screen.getByRole('heading', { name: 'Tiny Library' }),
  ).toBeInTheDocument()
})
```

## Ratchet commands

Blueprint `components[].ratchet` (run from the component directory):

```json
[
  { "name": "oxlint", "command": "pnpm exec oxlint -f unix" },
  { "name": "tsc", "command": "pnpm exec tsc -b --pretty false | sed -nE 's/^([^(]+)\\(([0-9]+),([0-9]+)\\): /\\1:\\2:\\3: /p'" }
]
```

- oxlint unix: `src/App.tsx:1:7: Variable 'x' is declared but never used. [Warning/eslint(no-unused-vars)]`.
- tsc prints `src/App.tsx(1,7): error TS2322: ...` plus a summary; the `sed` keeps only diagnostics, as `path:line:col:`.
- ESLint ≥ 9 has no built-in `unix` formatter: `pnpm add -D eslint-formatter-unix`, then `pnpm exec eslint -f unix . | sed "s|^$PWD/||"` (it prints absolute paths).

## Dependency patterns

Blueprint `components[].dependencyPatterns`:

```json
["^pnpm (.* )?(add|install|i|remove|rm|un|uninstall|update|up|upgrade)( |$)", "^(npm|yarn) (.* )?(add|install|i|remove|uninstall|update|upgrade)( |$)"]
```

## Security tools

Blueprint `components[].security` (known names, or any full command with a space):

- deps: `pnpm-audit`, or e.g. `"pnpm audit --prod --audit-level high"`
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

## Database docs sync test

Not applicable: a browser SPA has no database; the backend component's recipe owns the sync test.

## Container image

Static files behind an unprivileged nginx (build only, no push). `<path>/Dockerfile`:

```dockerfile
FROM node:24-trixie-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm exec vite build

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
```

`nginx.conf` (client-side routes fall back to `index.html`):

```nginx
server {
  listen 8080;
  root /usr/share/nginx/html;
  location / {
    try_files $uri /index.html;
  }
}
```

`.dockerignore`: `node_modules`, `dist`, `.git`, `.env*`. CI (`container-image`): `docker build -t <component>:ci <path>`.
