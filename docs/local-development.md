# Local development

## Prerequisites

- Node.js 22.12 or newer
- pnpm 9.15
- Python 3.12

No Docker is required. The core platform automatically uses PGlite when `DATABASE_URL` is not set.

## Install

```powershell
pnpm install --frozen-lockfile
pnpm --filter "./packages/*" build
pnpm codegen
```

## Database

```powershell
pnpm --filter @afyattude/core-platform db:migrate
pnpm --filter @afyattude/core-platform db:seed
```

PGlite data is stored in `apps/core-platform/.pglite-data/` unless `PGLITE_DATA_DIR` is set. Tests use memory mode.

## Run applications

```powershell
pnpm dev
```

- Web: `http://localhost:3000`
- Website: `http://localhost:3001`
- Core API: `http://localhost:4000`
- AI service:

```powershell
apps\ai-service\.venv\Scripts\python.exe -m uvicorn afyattude_ai.main:app --host 0.0.0.0 --port 8000 --reload
```

## AI service setup

```powershell
$py312 = "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
& $py312 -m venv apps\ai-service\.venv
& apps\ai-service\.venv\Scripts\python.exe -m pip install -e "apps/ai-service[dev]"
```

Provider credentials are optional. With no API key configured, the service returns deterministic offline/mock drafts and remains safe.
