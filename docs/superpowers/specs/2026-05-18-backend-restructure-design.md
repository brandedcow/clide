# Backend Restructure: api/ + core/ Split

## Problem

`apps/backend/models/` mixes HTTP routing (`router.py`) with domain logic (`profile/`). This makes it harder to reason about boundaries, test layers independently, and grow the codebase without entangling concerns.

## Goal

Separate the backend into a clean two-layer structure:
- `api/` — HTTP routing only
- `core/` — domain logic, external integrations

## Target Structure

```
apps/backend/
├── api/
│   └── models/
│       ├── __init__.py
│       └── router.py
├── core/
│   └── models/
│       ├── __init__.py
│       ├── integrations/
│       │   ├── __init__.py
│       │   ├── ollama.py          # from profile/services/ollama_info.py
│       │   └── huggingface.py     # from profile/services/huggingface.py
│       └── profile/
│           ├── __init__.py
│           ├── questions.py
│           ├── schemas.py
│           └── services/
│               ├── __init__.py
│               ├── cache.py
│               ├── observer.py
│               ├── output.py
│               └── profiler.py
├── tests/
│   ├── api/
│   │   └── models/
│   │       └── test_router.py
│   └── core/
│       └── models/
│           ├── integrations/
│           │   ├── test_ollama.py
│           │   └── test_huggingface.py
│           └── profile/
│               ├── test_cache.py
│               ├── test_profiler.py
│               └── test_schemas.py
├── utils/
├── scripts/
├── config.py
├── main.py
└── ...
```

## Layer Responsibilities

### `api/`
HTTP boundary only. Routers, request/response handling, background task dispatch, HTTP status codes. No business logic.

### `core/models/integrations/`
External service clients. `ollama.py` fetches model info from the local Ollama instance. `huggingface.py` fetches metadata from the HuggingFace API. These are reusable by any future domain (e.g. benchmarking) — not tied to profiling.

### `core/models/profile/`
Profiling domain logic. Questions, schemas, and services (cache, observer, output, profiler). Imports from `core.models.integrations` for external data — does not know about HTTP.

## Import Changes

| File | Old import | New import |
|------|-----------|-----------|
| `main.py` | `from models.router import router` | `from api.models.router import router` |
| `api/models/router.py` | `from models.profile.schemas import ...` | `from core.models.profile.schemas import ...` |
| `api/models/router.py` | `from models.profile.services.cache import ...` | `from core.models.profile.services.cache import ...` |
| `api/models/router.py` | `from models.profile.services.ollama_info import ...` | `from core.models.integrations.ollama import ...` |
| `api/models/router.py` | `from models.profile.services.huggingface import ...` | `from core.models.integrations.huggingface import ...` |
| `core/.../profiler.py` | `from ...services.ollama_info import ...` | `from core.models.integrations.ollama import ...` |

## What Does NOT Change

- No logic, schemas, or service contracts change
- `utils/`, `scripts/`, `config.py`, `main.py` location unchanged
- `pytest.ini` testpaths updated from `tests` (unchanged path, content stays the same)

## Growth Pattern

Adding a new domain (e.g. `benchmarks`):
- `api/benchmarks/router.py` — HTTP layer
- `core/benchmarks/...` — domain logic
- `core/models/integrations/` — shared, reused as-is
