# frontend

The typescript / react component of tiny-library, rooted at `frontend/`.

## Commands

- `make -C frontend lint`
- `make -C frontend typecheck`
- `make -C frontend test`
- `make -C frontend build`

## Conventions

- Packages: pnpm
- lint: `pnpm lint`
- format: `pnpm prettier --write .`
- typecheck: `pnpm tsc --noEmit`
- test: `pnpm test`

## Guards

- `frontend/**` → `PRODUCT.md`: doc-guard blocks the commit until both change

## Knowledge

- `bash .ai/hooks/knowledge-lookup.sh frontend/<file>` lists the ADRs, lessons and area notes for a file here.
