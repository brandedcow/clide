# Backend Module Structure + Profile API Design

**Date:** 2026-05-17
**Branch:** feat/model-benchmarking
**Status:** Approved

## Context

The backend is being reorganized from a flat structure into feature modules. The benchmarking feature is being removed. The model profile feature is being promoted to a proper module and exposed via a REST API alongside the existing CLI script.

---

## Directory Structure

```
apps/backend/
├── main.py                        # FastAPI app, mounts profile router
├── profile/
│   ├── __init__.py
│   ├── models.py                  # Profile Pydantic models only
│   ├── questions.py               # Question definitions + version hash
│   ├── router.py                  # FastAPI router (new)
│   └── services/
│       ├── __init__.py
│       ├── cache.py
│       ├── huggingface.py
│       ├── ollama_info.py
│       ├── output.py
│       ├── profiler.py
│       └── summarizer.py
├── scripts/
│   └── model_profile.py           # CLI entry point, imports from profile.*
├── tests/
│   ├── profile/
│   │   ├── __init__.py
│   │   ├── test_models.py
│   │   ├── test_ollama_info.py
│   │   ├── test_huggingface.py
│   │   └── test_profiler.py
│   └── integration_runner.py
└── utils/
    └── ollama_picker.py
```

### Files removed

- `services/runner.py` — old benchmarking interview runner
- `services/judge.py` — LLM-based evaluation judge
- `models.py` (top-level) — replaced by `profile/models.py`
- `questions.py` (top-level) — replaced by `profile/questions.py`

### Models removed

`BenchmarkRequest`, `BenchmarkResponse`, `Evaluation`, `PerQuestionEvaluation` — all benchmarking-related.

### Shared infrastructure

`huggingface.py` and `ollama_info.py` live inside `profile/services/` for now. They will be extracted to a `core/` module when a second feature needs them.

---

## API Design

### Endpoints

#### `POST /profiles/{model}`

Trigger profile generation. Returns profile immediately if cached; returns 202 if generation was started or is already in progress.

**Request body (optional):**
```json
{
  "hf_model_id": "meta-llama/Llama-3-8B",
  "summarizer": "gemma4:26b"
}
```

**Responses:**
- `200 OK` — Profile JSON (cache hit, no generation needed)
- `202 Accepted` — Generation started or already running; client should poll `/status`

---

#### `GET /profiles/{model}/status`

Returns current generation status and per-question progress.

**Response:**
```json
{
  "status": "idle | running | done | error",
  "progress": {
    "current": 2,
    "total": 5,
    "label": "Ambiguity handling"
  }
}
```

- `idle` — never triggered or cache was cleared
- `running` — generation in progress
- `done` — complete; profile available via GET
- `error` — generation failed

`progress` is `null` when status is `idle` or `error`.

---

#### `GET /profiles/{model}`

Fetch cached profile.

**Responses:**
- `200 OK` — Profile JSON
- `404 Not Found` — Profile not cached or never generated

---

### Client flow

```
POST /profiles/{model}
  ├── 200 → done, use profile
  └── 202 → poll GET /profiles/{model}/status
                ├── running → show progress, keep polling
                ├── done    → GET /profiles/{model}
                └── error   → surface error to user
```

---

## In-memory job state

A module-level dict in `router.py` tracks per-model job state:

```python
@dataclass
class JobState:
    status: Literal["running", "done", "error"]
    current: int
    total: int
    label: str
    error: str | None = None
```

FastAPI `BackgroundTasks` runs generation. The profiler updates job state after each question completes. State is lost on server restart (acceptable for now — the cache on disk persists profiles).

---

## CLI compatibility

`scripts/model_profile.py` imports directly from `profile.*`:

```python
from profile.questions import QUESTIONS, QUESTION_SET_VERSION
from profile.services.cache import load_profile, save_profile
from profile.services.profiler import run_profile
# etc.
```

The existing `sys.path` insertion is updated to point at the backend root. CLI behavior is unchanged.

---

## Out of scope

- Persistent job storage (database, Redis)
- `DELETE /profiles/{model}` cache invalidation endpoint
- `core/` extraction of shared infra
- Authentication / rate limiting
