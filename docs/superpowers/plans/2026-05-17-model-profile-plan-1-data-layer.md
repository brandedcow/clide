# Model Profile — Plan 1: Data Layer

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `OllamaModelInfo` and `ModelInfo` model classes and a service that fetches concrete model metadata from the Ollama `/api/show` endpoint.

**Architecture:** `services/ollama_info.py` makes a POST to Ollama's `/api/show` and maps the response to `OllamaModelInfo`. `ModelInfo` combines `OllamaModelInfo` with the existing `HuggingFaceData`. Both new classes are added to `models.py` without modifying any existing class.

**Tech Stack:** Python, httpx (already in requirements), pydantic (already in use), pytest + unittest.mock

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `apps/backend/models.py` | Modify | Add `OllamaModelInfo`, `ModelInfo` |
| `apps/backend/services/ollama_info.py` | Create | Fetch `/api/show`, return `OllamaModelInfo | None` |
| `apps/backend/tests/test_ollama_info.py` | Create | Unit tests for `ollama_info` |

All paths are relative to the repo root. Run all commands from `apps/backend/`.

---

### Task 1: Add `OllamaModelInfo` and `ModelInfo` to `models.py`

**Files:**
- Modify: `apps/backend/models.py`

- [ ] **Step 1: Read the current `models.py`**

Confirm existing classes before editing: `BenchmarkRequest`, `QuestionAnswer`, `PerQuestionEvaluation`, `Evaluation`, `ModelCard`, `HuggingFaceData`, `BenchmarkResponse`.

- [ ] **Step 2: Append new classes to `models.py`**

Add at the end of `apps/backend/models.py`:

```python
class OllamaModelInfo(BaseModel):
    digest: str
    family: str | None
    parameter_size: str | None
    quantization_level: str | None
    context_length: int | None
    size_bytes: int | None


class ModelInfo(BaseModel):
    ollama: OllamaModelInfo
    huggingface: HuggingFaceData | None
```

- [ ] **Step 3: Write the failing test**

Create `apps/backend/tests/test_ollama_info.py`:

```python
from models import OllamaModelInfo, ModelInfo, HuggingFaceData


def test_ollama_model_info_fields():
    info = OllamaModelInfo(
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    assert info.digest == "sha256:abc123"
    assert info.family == "llama"
    assert info.context_length == 8192


def test_ollama_model_info_nullable_fields():
    info = OllamaModelInfo(
        digest="sha256:abc123",
        family=None,
        parameter_size=None,
        quantization_level=None,
        context_length=None,
        size_bytes=None,
    )
    assert info.family is None
    assert info.context_length is None


def test_model_info_combines_ollama_and_hf():
    ollama = OllamaModelInfo(
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    info = ModelInfo(ollama=ollama, huggingface=None)
    assert info.ollama.digest == "sha256:abc123"
    assert info.huggingface is None
```

- [ ] **Step 4: Run test to verify it fails**

```bash
venv/bin/python -m pytest tests/test_ollama_info.py -v
```

Expected: FAIL — `ImportError: cannot import name 'OllamaModelInfo'`

- [ ] **Step 5: Run test after adding models**

```bash
venv/bin/python -m pytest tests/test_ollama_info.py -v
```

Expected: 3 PASSED

- [ ] **Step 6: Commit**

```bash
git add apps/backend/models.py apps/backend/tests/test_ollama_info.py
git commit -m "feat(models): add OllamaModelInfo and ModelInfo"
```

---

### Task 2: Implement `services/ollama_info.py`

**Files:**
- Create: `apps/backend/services/ollama_info.py`
- Modify: `apps/backend/tests/test_ollama_info.py`

The Ollama `/api/show` endpoint accepts:
```
POST http://localhost:11434/api/show
Content-Type: application/json
{"name": "llama3:8b"}
```

A typical response:
```json
{
  "digest": "sha256:365c0bd3c000a25d28ddbf732fe1533d7bde3da89d63a4b6f7b3acde9ad0c3f0",
  "size": 4661211136,
  "details": {
    "family": "llama",
    "families": ["llama"],
    "format": "gguf",
    "parameter_size": "8B",
    "quantization_level": "Q4_K_M"
  },
  "model_info": {
    "llama.context_length": 8192,
    "llama.embedding_length": 4096
  }
}
```

- [ ] **Step 1: Write failing tests for `fetch_ollama_info`**

Append to `apps/backend/tests/test_ollama_info.py`:

```python
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from services.ollama_info import fetch_ollama_info

SAMPLE_SHOW_RESPONSE = {
    "digest": "sha256:365c0bd3",
    "size": 4661211136,
    "details": {
        "family": "llama",
        "parameter_size": "8B",
        "quantization_level": "Q4_K_M",
    },
    "model_info": {
        "llama.context_length": 8192,
    },
}


@pytest.mark.asyncio
async def test_fetch_ollama_info_returns_model_info():
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = SAMPLE_SHOW_RESPONSE

    with patch("services.ollama_info.httpx.AsyncClient") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_client)
        mock_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        mock_client.post = AsyncMock(return_value=mock_response)

        result = await fetch_ollama_info("llama3:8b")

    assert result is not None
    assert result.digest == "sha256:365c0bd3"
    assert result.family == "llama"
    assert result.parameter_size == "8B"
    assert result.quantization_level == "Q4_K_M"
    assert result.context_length == 8192
    assert result.size_bytes == 4661211136


@pytest.mark.asyncio
async def test_fetch_ollama_info_returns_none_on_404():
    mock_response = MagicMock()
    mock_response.status_code = 404

    with patch("services.ollama_info.httpx.AsyncClient") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_client)
        mock_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        mock_client.post = AsyncMock(return_value=mock_response)

        result = await fetch_ollama_info("unknown:model")

    assert result is None


@pytest.mark.asyncio
async def test_fetch_ollama_info_returns_none_on_exception():
    with patch("services.ollama_info.httpx.AsyncClient") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_client)
        mock_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        mock_client.post = AsyncMock(side_effect=Exception("connection refused"))

        result = await fetch_ollama_info("llama3:8b")

    assert result is None


@pytest.mark.asyncio
async def test_fetch_ollama_info_handles_missing_model_info_key():
    response_no_model_info = {
        "digest": "sha256:abc",
        "size": 1000,
        "details": {
            "family": "gemma",
            "parameter_size": "2B",
            "quantization_level": "Q4_0",
        },
    }
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = response_no_model_info

    with patch("services.ollama_info.httpx.AsyncClient") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_client)
        mock_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        mock_client.post = AsyncMock(return_value=mock_response)

        result = await fetch_ollama_info("gemma:2b")

    assert result is not None
    assert result.context_length is None
    assert result.family == "gemma"
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
venv/bin/python -m pytest tests/test_ollama_info.py -v
```

Expected: FAIL — `ImportError: cannot import name 'fetch_ollama_info'`

- [ ] **Step 3: Implement `services/ollama_info.py`**

Create `apps/backend/services/ollama_info.py`:

```python
import httpx

from models import OllamaModelInfo

OLLAMA_BASE_URL = "http://localhost:11434"


async def fetch_ollama_info(model_name: str) -> OllamaModelInfo | None:
    """Fetch model metadata from Ollama /api/show. Returns None on any failure."""
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                f"{OLLAMA_BASE_URL}/api/show",
                json={"name": model_name},
            )
            if response.status_code != 200:
                return None
            data = response.json()
            details = data.get("details") or {}
            model_info = data.get("model_info") or {}
            return OllamaModelInfo(
                digest=data.get("digest", ""),
                family=details.get("family"),
                parameter_size=details.get("parameter_size"),
                quantization_level=details.get("quantization_level"),
                context_length=model_info.get("llama.context_length"),
                size_bytes=data.get("size"),
            )
    except Exception:
        return None
```

- [ ] **Step 4: Run all tests**

```bash
venv/bin/python -m pytest tests/test_ollama_info.py -v
```

Expected: 7 PASSED

- [ ] **Step 5: Run full test suite to check for regressions**

```bash
venv/bin/python -m pytest -v
```

Expected: all previously passing tests still pass.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/services/ollama_info.py apps/backend/tests/test_ollama_info.py
git commit -m "feat(services): add ollama_info service"
```
