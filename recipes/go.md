# Go (net/http service)

Tools: Go toolchain, golangci-lint v2 (linters + gofmt/goimports), `go vet`, `go test`. Blueprint `tools`: `{"lint": "golangci-lint run ./...", "format": "golangci-lint fmt", "typecheck": "go vet ./...", "test": "go test -race ./..."}`.

## Detect

- `go.mod` + `go.sum`; `go.work` (multi-module)
- `.golangci.yml` (`version: "2"` = golangci-lint v2), `cmd/<name>/main.go`, `internal/`
- DB: `gorm.io/gorm` in `go.mod` (GORM), `sqlc.yaml` (sqlc), `migrations/` (golang-migrate, goose)

## Makefile targets

`<path>/Makefile`:

```make
GOLANGCI_LINT_VERSION := v2.15.0
GOLANGCI_LINT := $(shell go env GOPATH)/bin/golangci-lint

.PHONY: setup tools dev lint typecheck test build check ci format fix migrate
setup: tools
	go mod download
tools:
	go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@$(GOLANGCI_LINT_VERSION)
dev:
	go run ./cmd/server
lint:
	$(GOLANGCI_LINT) run ./...
typecheck:
	go vet ./...
test:
	go test -race ./...
build:
	go build -o bin/ ./cmd/...
check: lint typecheck test build
ci: tools
	go mod verify
	$(MAKE) lint typecheck test build
format:
	$(GOLANGCI_LINT) fmt
fix:
	$(GOLANGCI_LINT) run --fix ./...
migrate:
	migrate -path migrations -database "$$DATABASE_URL" up
```

- `check` here runs the stack gates; the root `check` adds `guard` and `ratchet` (see README). Component at `.`: `check: lint typecheck test build guard ratchet` and `setup` also runs `$(MAKE) hooks-install`.
- `go vet` is the closest Go has to a separate typecheck (compiles every package, tests included).
- `migrate` shown for golang-migrate; goose: `goose -dir migrations postgres "$$DATABASE_URL" up`. Destructive targets (`migrate ... drop`) check `test "$(CONFIRM)" = yes` first.

## Tool configs

`go mod init example.com/tiny-library`; the `go` line in `go.mod` is the version source for CI and the image. `go.sum` appears with the first dependency; commit it (CI caches key on it).

`.golangci.yml`:

```yaml
version: "2"
linters:
  default: standard
  enable:
    - bodyclose
    - errorlint
    - misspell
formatters:
  enable:
    - gofmt
    - goimports
```

`.gitignore`: `bin/`.

## Minimal slice

`internal/httpapi/health.go`:

```go
package httpapi

import "net/http"

// NewMux returns the service routes.
func NewMux() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", health)
	return mux
}

func health(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write([]byte(`{"status":"ok"}`))
}
```

`internal/httpapi/health_test.go`:

```go
package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHealth(t *testing.T) {
	rec := httptest.NewRecorder()
	NewMux().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/health", nil))
	if rec.Code != http.StatusOK || rec.Body.String() != `{"status":"ok"}` {
		t.Fatalf("got %d %q", rec.Code, rec.Body.String())
	}
}
```

`cmd/server/main.go`:

```go
package main

import (
	"log"
	"net/http"
	"os"
	"time"

	"example.com/tiny-library/internal/httpapi"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	srv := &http.Server{Addr: ":" + port, Handler: httpapi.NewMux(), ReadHeaderTimeout: 5 * time.Second}
	log.Printf("Tiny Library listening on %s", srv.Addr)
	log.Fatal(srv.ListenAndServe())
}
```

## Ratchet commands

Blueprint `components[].ratchet` (run from the component directory):

```json
[
  { "name": "golangci-lint", "command": "\"$(go env GOPATH)/bin/golangci-lint\" run --output.text.print-issued-lines=false --output.text.colors=false --max-issues-per-linter=0 --max-same-issues=0 ./..." }
]
```

- Output: `internal/httpapi/health.go:12:2: Error return value of ... is not checked (errcheck)`; the stats lines are dropped by the ratchet.
- `--max-issues-per-linter=0 --max-same-issues=0` lift the default caps (50 / 3), so the baseline holds every finding.
- `go vet` runs inside golangci-lint (`govet` is in the standard set); no separate ratchet.

## Dependency patterns

Blueprint `components[].dependencyPatterns`:

```json
["^go get( |$)", "^go mod (tidy|edit)( |$)"]
```

## Security tools

Blueprint `components[].security` (known names, or any full command with a space):

- deps: `govulncheck` (install: `go install golang.org/x/vuln/cmd/govulncheck@latest`)
- secrets: `gitleaks` or `trufflehog`
- code: `semgrep`, or e.g. `"\"$(go env GOPATH)/bin/golangci-lint\" run --enable-only gosec ./..."`

Root `make setup` installs the chosen scanners (`go install golang.org/x/vuln/cmd/govulncheck@latest`; semgrep: `pipx install semgrep`; gitleaks from its release binary), because the agent-layer `ratchet` and `security-*` jobs run `make setup` first. Go itself is a runner requirement: name it in `README.md`. Never edit the generated agent-layer CI.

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
      - uses: actions/setup-go@d8cbb8045d7f43706b9177cceb36c1f91a6644d5 # v7.1.0
        with:
          go-version-file: <path>/go.mod
          cache-dependency-path: <path>/go.sum
      - run: make -C <path> ci
```

GitLab `.gitlab/ci/<component>.yml` (image tag = the `go` line in `go.mod`):

```yaml
<component>:
  image: golang:1.26-trixie
  variables:
    GOPATH: $CI_PROJECT_DIR/.go
    GOCACHE: $CI_PROJECT_DIR/.cache/go-build
  cache:
    key:
      files:
        - <path>/go.sum
    paths:
      - .go/pkg/mod
      - .cache/go-build
  script:
    - make -C <path> ci
```

## Database docs sync test

GORM (models listed once, e.g. `var Models = []any{&Book{}, &Loan{}}` in `internal/store`, also passed to `AutoMigrate`). `internal/store/docs_test.go`:

```go
package store

import (
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"gorm.io/gorm/schema"
)

func TestDatabaseDocs(t *testing.T) {
	dir, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	for ; ; dir = filepath.Dir(dir) {
		if st, err := os.Stat(filepath.Join(dir, "docs", "database")); err == nil && st.IsDir() {
			break
		}
		if dir == filepath.Dir(dir) {
			t.Fatal("docs/database not found")
		}
	}
	docs := filepath.Join(dir, "docs", "database")
	index, err := os.ReadFile(filepath.Join(docs, "README.md"))
	if err != nil {
		t.Fatal(err)
	}
	tables := map[string]bool{}
	for _, m := range Models {
		// Use the same NamingStrategy as your gorm.Config.
		s, err := schema.Parse(m, &sync.Map{}, schema.NamingStrategy{})
		if err != nil {
			t.Fatal(err)
		}
		tables[s.Table] = true
		doc, err := os.ReadFile(filepath.Join(docs, s.Table+".md"))
		if err != nil {
			t.Errorf("%s.md: missing", s.Table)
			continue
		}
		if !strings.Contains(string(index), s.Table+".md") {
			t.Errorf("README.md: no entry for %s.md", s.Table)
		}
		for _, f := range s.Fields {
			if f.DBName != "" && !strings.Contains(string(doc), "`"+f.DBName+"`") {
				t.Errorf("%s.md: column `%s` not documented", s.Table, f.DBName)
			}
		}
	}
	files, _ := filepath.Glob(filepath.Join(docs, "*.md"))
	for _, f := range files {
		if name := strings.TrimSuffix(filepath.Base(f), ".md"); name != "README" && !tables[name] {
			t.Errorf("%s.md: no such table", name)
		}
	}
}
```

- sqlc (no models at runtime): in the integration test, run the migrations against the test database, list tables and columns from `information_schema.columns` for the app schema, and apply the same checks.
- Guard: blueprint `guards.coChange` += `{"glob": "<path>/internal/store/**", "doc": "docs/database"}` and `{"glob": "<path>/migrations/**", "doc": "docs/database"}`; regenerate. `docs/database/README.md` names this test.

## Container image

`<path>/Dockerfile` (static binary on distroless, non-root; build only, no push):

```dockerfile
FROM golang:1.26-trixie AS build
WORKDIR /src
COPY go.* ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server

FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /out/server /server
EXPOSE 8080
ENTRYPOINT ["/server"]
```

`.dockerignore`: `bin`, `.git`, `.env*`. CI (`container-image`): `docker build -t <component>:ci <path>`.
