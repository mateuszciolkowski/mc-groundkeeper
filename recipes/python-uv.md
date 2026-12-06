# Python + uv (FastAPI service)

Tools: uv, ruff (lint + format), mypy, pytest. Blueprint `tools`: `{"lint": "uv run ruff check .", "format": "uv run ruff format .", "typecheck": "uv run mypy", "test": "uv run pytest"}`.

## Detect

- `pyproject.toml` + `uv.lock` (uv); `.python-version`
- `[tool.ruff]`, `[tool.mypy]`, `[tool.pytest.ini_options]` in `pyproject.toml`, or `ruff.toml`, `mypy.ini`, `pytest.ini`
- `alembic.ini` + `migrations/` or `alembic/` (Alembic); `sqlalchemy` in dependencies
- Not uv: `poetry.lock` (Poetry), `requirements*.txt` (pip) — adapt the commands, keep the targets.

## Makefile targets

`<path>/Makefile`:

```make
.PHONY: setup dev lint typecheck test build check ci format fix migrate
setup:
	uv sync
dev:
	uv run uvicorn app.main:app --reload
lint:
	uv run ruff check .
	uv run ruff format --check .
typecheck:
	uv run mypy
test:
	uv run pytest
build:
	uv run python -m compileall -q app
check: lint typecheck test build
ci:
	uv sync --locked
	$(MAKE) lint typecheck test build
format:
	uv run ruff format .
fix:
	uv run ruff check --fix .
	uv run ruff format .
migrate:
	uv run alembic upgrade head
```

- `check` here runs the stack gates; the root `check` adds `guard` and `ratchet` (see README). Component at `.`: `check: lint typecheck test build guard ratchet` and `setup` also runs `$(MAKE) hooks-install`.
- `build`: a service byte-compiles (the image is the artifact); a library uses `uv build`.
- With Alembic, add one migration head to `lint`: `test "$$(uv run alembic heads | wc -l)" -eq 1`.
- Destructive: `db-reset: ; @test "$(CONFIRM)" = yes || { echo "make db-reset CONFIRM=yes" >&2; exit 1; }` before the drop.

## Tool configs

`pyproject.toml`:

```toml
[project]
name = "tiny-library-api"
version = "0.1.0"
requires-python = ">=3.13"
dependencies = ["fastapi", "uvicorn"]

[dependency-groups]
dev = ["pytest", "httpx2", "ruff", "mypy"]

[tool.uv]
package = false

[tool.ruff]
line-length = 100

[tool.ruff.lint]
select = ["E", "F", "W", "I", "B", "UP"]

[tool.mypy]
strict = true
files = ["app", "tests"]

[tool.pytest.ini_options]
testpaths = ["tests"]
pythonpath = ["."]
```

`.python-version`: `3.13`. Add `uv add fastapi uvicorn` / `uv add --dev pytest httpx2 ruff mypy` so `uv.lock` pins versions; commit `uv.lock`. `.gitignore`: `.venv/`, `__pycache__/`, `.mypy_cache/`, `.ruff_cache/`, `.pytest_cache/`.

## Minimal slice

`app/__init__.py` (empty), `app/main.py`:

```python
from fastapi import FastAPI

app = FastAPI(title="Tiny Library")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
```

`tests/test_health.py`:

```python
from fastapi.testclient import TestClient

from app.main import app


def test_health() -> None:
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
```

## Ratchet commands

Blueprint `components[].ratchet` (run from the component directory):

```json
[
  { "name": "ruff", "command": "uv run ruff check --output-format concise --no-fix ." },
  { "name": "mypy", "command": "uv run mypy --no-error-summary" }
]
```

- ruff concise: `app/main.py:1:8: F401 [*] \`os\` imported but unused`.
- mypy: `app/main.py:12: error: ... [arg-type]`; `--no-error-summary` drops the `Success:`/`Found N errors` line.

## Dependency patterns

Blueprint `components[].dependencyPatterns`:

```json
["^uv (add|remove|lock)( |$)", "^uv pip (install|uninstall)( |$)", "^(python3? -m )?pip3? (install|uninstall)( |$)"]
```

## Security tools

Blueprint `components[].security` (known names, or any full command with a space):

- deps: `pip-audit` (exports `uv.lock` and runs `uvx pip-audit`)
- secrets: `gitleaks` or `trufflehog`
- code: `semgrep`, or e.g. `"uvx bandit -q -r app"`

Root `make setup` installs the chosen scanners (`pipx install semgrep`; gitleaks from its release binary), because the agent-layer `ratchet` and `security-*` jobs run `make setup` first. uv is a runner requirement for `pip-audit` and the ratchet: either `setup` installs it (`pipx install uv`) or `README.md` names it. Never edit the generated agent-layer CI.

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
      - uses: astral-sh/setup-uv@36300bab3f61b84e19f32b6bd26b7897f3c7e951 # v10.4.2
        with:
          enable-cache: true
          cache-dependency-glob: <path>/uv.lock
      - run: make -C <path> ci
```

GitLab `.gitlab/ci/<component>.yml`:

```yaml
<component>:
  image: ghcr.io/astral-sh/uv:0.13.13-python3.13-trixie
  variables:
    UV_CACHE_DIR: $CI_PROJECT_DIR/.uv-cache
    UV_LINK_MODE: copy
  cache:
    key:
      files:
        - <path>/uv.lock
    paths:
      - .uv-cache
  script:
    - make -C <path> ci
  after_script:
    - uv cache prune --ci
```

## Database docs sync test

SQLAlchemy (Alembic migrations generated from the same metadata). `tests/test_database_docs.py`:

```python
from pathlib import Path

from app.models import Base  # the module that defines or imports every model

DOCS = next(p for p in Path(__file__).resolve().parents if (p / "docs/database").is_dir())
DOCS = DOCS / "docs/database"


def test_every_table_and_column_is_documented() -> None:
    index = (DOCS / "README.md").read_text()
    tables = {t.name: t for t in Base.metadata.sorted_tables}
    problems: list[str] = []
    for name, table in tables.items():
        doc = DOCS / f"{name}.md"
        if not doc.is_file():
            problems.append(f"{doc.name}: missing")
            continue
        if f"{name}.md" not in index:
            problems.append(f"README.md: no entry for {name}.md")
        text = doc.read_text()
        for column in table.columns:
            if f"`{column.name}`" not in text:
                problems.append(f"{doc.name}: column `{column.name}` not documented")
    for doc in DOCS.glob("*.md"):
        if doc.name != "README.md" and doc.stem not in tables:
            problems.append(f"{doc.name}: no such table")
    assert problems == []
```

Guard: blueprint `guards.coChange` += `{"glob": "<path>/app/models/**", "doc": "docs/database"}` and `{"glob": "<path>/migrations/**", "doc": "docs/database"}`; regenerate. `docs/database/README.md` names this test.

## Container image

`<path>/Dockerfile` (uv's multi-stage pattern; build only, no push):

```dockerfile
FROM ghcr.io/astral-sh/uv:0.13.13-python3.13-trixie-slim AS build
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY app ./app
RUN uv sync --locked --no-dev

FROM python:3.13-slim-trixie
RUN useradd --system --uid 10001 app
WORKDIR /app
COPY --from=build --chown=app:app /app /app
ENV PATH="/app/.venv/bin:$PATH"
USER app
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

`.dockerignore`: `.venv`, `.git`, `.env*`, `**/__pycache__`, `.*_cache`. CI (`container-image`): `docker build -t <component>:ci <path>`.
