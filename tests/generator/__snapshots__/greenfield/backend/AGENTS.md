# backend

The python / fastapi component of tiny-library, rooted at `backend/`.

## Commands

- `make -C backend lint`
- `make -C backend typecheck`
- `make -C backend test`
- `make -C backend build`

## Conventions

- Packages: uv
- Database: postgres via sqlalchemy
- lint: `uv run ruff check .`
- format: `uv run ruff format .`
- typecheck: `uv run mypy .`
- test: `uv run pytest`

## Knowledge

- `bash .ai/hooks/knowledge-lookup.sh backend/<file>` lists the ADRs, lessons and area notes for a file here.
