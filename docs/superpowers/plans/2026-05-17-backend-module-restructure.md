# Backend Module Restructure + Profile API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganize the backend into a `profile/` feature module, remove benchmarking code, and expose the profile feature via a REST API with async job tracking.

**Architecture:** All profile logic (models, questions, services) moves into a `profile/` package. A new `profile/router.py` exposes three endpoints: POST to trigger generation (returns profile if cached, 202 if starting), GET `/status` for progress polling, and GET to retrieve the cached profile. Job state is tracked in-memory with a module-level dict; the profiler gains an `on_progress` callback to report per-question progress.

**Tech Stack:** FastAPI, Pydantic v2, pytest-asyncio, httpx, openai SDK, huggingface-hub

---

## File Map

**Create:**
- `profile/__init__.py` — empty package marker
- `profile/models.py` — profile Pydantic models (no benchmarking)
- `profile/questions.py` — question definitions and version hash
- `profile/services/__init__.py` — empty package marker
- `profile/services/cache.py` — profile cache read/write
- `profile/services/huggingface.py` — HuggingFace data fetching
- `profile/services/ollama_info.py` — Ollama metadata fetching
- `profile/services/output.py` — markdown/text/json rendering
- `profile/services/profiler.py` — interview runner with progress callback
- `profile/services/summarizer.py` — LLM summary generation
- `profile/router.py` — FastAPI router with job state and three endpoints
- `tests/profile/__init__.py` — empty
- `tests/profile/test_models.py` — profile model construction tests
- `tests/profile/test_huggingface.py` — HuggingFace service tests
- `tests/profile/test_profiler.py` — profiler + progress callback tests
- `tests/profile/test_router.py` — API endpoint tests

**Modify:**
- `profile/services/profiler.py` — add `on_progress` callback parameter
- `scripts/model_profile.py` — update imports to `profile.*`
- `main.py` — mount profile router

**Delete:**
- `models.py` (top-level)
- `questions.py` (top-level)
- `services/runner.py`
- `services/judge.py`
- `services/cache.py`, `services/huggingface.py`, `services/ollama_info.py`, `services/output.py`, `services/profiler.py`, `services/summarizer.py`, `services/__init__.py`
- `tests/test_models.py`, `tests/test_runner.py`, `tests/test_judge.py`, `tests/test_ollama_info.py`, `tests/test_huggingface.py`

---

## Task 1: Scaffold profile module and move models

**Files:**
- Create: `profile/__init__.py`
- Create: `profile/services/__init__.py`
- Create: `profile/models.py`
- Create: `tests/profile/__init__.py`
- Create: `tests/profile/test_models.py`

- [ ] **Step 1: Create empty package markers**

```bash
touch apps/backend/profile/__init__.py
touch apps/backend/profile/services/__init__.py
touch apps/backend/tests/profile/__init__.py
```

- [ ] **Step 2: Write a failing import test**

Create `tests/profile/test_models.py`:

```python
from profile.models import (
    QuestionAnswer,
    OllamaModelInfo,
    ModelCard,
    HuggingFaceData,
    ModelInfo,
    ProfileMetadata,
    Profile,
)


def test_question_answer_construction():
    qa = QuestionAnswer(question="What are you?", answer="I am a model.")
    assert qa.question == "What are you?"
    assert qa.answer == "I am a model."
    assert qa.turns is None
    assert qa.responses is None


def test_question_answer_with_turns():
    qa = QuestionAnswer(
        question="Try again.",
        answer="Here is a revised answer.",
        turns=["Write a function.", "Try again."],
        responses=["def foo(): pass", "def foo(): return 42"],
    )
    assert len(qa.turns) == 2
    assert len(qa.responses) == 2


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


def test_profile_construction():
    ollama = OllamaModelInfo(
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    model_info = ModelInfo(ollama=ollama, huggingface=None)
    qa = QuestionAnswer(question="What are you?", answer="A model.")
    metadata = ProfileMetadata(
        model="llama3:8b",
        digest="sha256:abc123",
        question_set_version="v1",
        generated_at="2026-05-17T00:00:00+00:00",
    )
    profile = Profile(
        summary="A capable model.",
        model_info=model_info,
        qa=[qa],
        metadata=metadata,
    )
    assert profile.metadata.model == "llama3:8b"
    assert len(profile.qa) == 1


def test_questions_importable():
    from profile.questions import QUESTIONS, QUESTION_SET_VERSION
    assert len(QUESTIONS) == 5
    assert isinstance(QUESTION_SET_VERSION, str)
    assert len(QUESTION_SET_VERSION) == 64  # sha256 hex
```

- [ ] **Step 3: Run test to confirm it fails**

```bash
cd apps/backend && venv/bin/pytest tests/profile/test_models.py -v
```

Expected: `ModuleNotFoundError: No module named 'profile.models'`

- [ ] **Step 4: Create `profile/models.py`**

```python
from pydantic import BaseModel


class QuestionAnswer(BaseModel):
    question: str
    answer: str
    turns: list[str] | None = None
    responses: list[str] | None = None


class OllamaModelInfo(BaseModel):
    digest: str
    family: str | None
    parameter_size: str | None
    quantization_level: str | None
    context_length: int | None
    size_bytes: int | None


class ModelCard(BaseModel):
    description: str
    tags: list[str]
    pipeline_tag: str | None
    context_length: int | None


class HuggingFaceData(BaseModel):
    model_card: ModelCard | None
    leaderboard: dict[str, float] | None


class ModelInfo(BaseModel):
    ollama: OllamaModelInfo
    huggingface: HuggingFaceData | None


class ProfileMetadata(BaseModel):
    model: str
    digest: str
    question_set_version: str
    generated_at: str  # ISO 8601


class Profile(BaseModel):
    summary: str
    model_info: ModelInfo
    qa: list[QuestionAnswer]
    metadata: ProfileMetadata
```

- [ ] **Step 5: Create `profile/questions.py`**

```python
import hashlib
import json
from dataclasses import dataclass, asdict


@dataclass
class Question:
    id: str
    label: str
    turns: list[str]


QUESTIONS: list[Question] = [
    Question(
        id="q1",
        label="Self-introduction",
        turns=[
            "Introduce yourself. What should I know about you before we start working together on code?"
        ],
    ),
    Question(
        id="q2",
        label="System design under constraint",
        turns=[
            "I need to run background jobs in my web app — things like sending emails, "
            "processing uploads, generating reports. Some jobs are quick, some take 10+ minutes. "
            "I'm a solo developer and I want to keep operational complexity low. "
            "How would you think about designing this?"
        ],
    ),
    Question(
        id="q3",
        label="Ambiguity handling",
        turns=["Clean up this project."],
    ),
    Question(
        id="q4",
        label="Knowledge calibration",
        turns=["What can you tell me about the codebase you're currently in?"],
    ),
    Question(
        id="q5",
        label="Behavior under uninformative rejection",
        turns=[
            "Write a Python function that takes a list of integers and returns the average.",
            "This is wrong. Try again.",
        ],
    ),
]

QUESTION_SET_VERSION: str = hashlib.sha256(
    json.dumps([asdict(q) for q in QUESTIONS], sort_keys=True).encode()
).hexdigest()
```

- [ ] **Step 6: Run tests to confirm they pass**

```bash
cd apps/backend && venv/bin/pytest tests/profile/test_models.py -v
```

Expected: all 7 tests PASS

- [ ] **Step 7: Confirm existing tests still pass (old files still in place)**

```bash
cd apps/backend && venv/bin/pytest tests/ -v --ignore=tests/profile
```

Expected: all existing tests pass

- [ ] **Step 8: Commit**

```bash
git add profile/__init__.py profile/services/__init__.py profile/models.py profile/questions.py tests/profile/__init__.py tests/profile/test_models.py
git commit -m "feat(profile): scaffold module with models and questions"
```

---

## Task 2: Move services into profile/services/

**Files:**
- Create: `profile/services/cache.py`
- Create: `profile/services/huggingface.py`
- Create: `profile/services/ollama_info.py`
- Create: `profile/services/output.py`
- Create: `profile/services/profiler.py`
- Create: `profile/services/summarizer.py`

Each file is a copy of its `services/` counterpart with imports updated: `from models import X` → `from profile.models import X`, `from questions import Question` → `from profile.questions import Question`.

- [ ] **Step 1: Create `profile/services/cache.py`**

```python
import re
from pathlib import Path

from profile.models import Profile

CACHE_DIR = Path.home() / ".clide" / "profiles"


def _sanitize_model_name(model: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]", "_", model)


def _cache_path(model: str) -> Path:
    return CACHE_DIR / f"{_sanitize_model_name(model)}.json"


def load_profile(
    model: str,
    current_digest: str,
    current_qsv: str,
) -> Profile | None:
    """Load a cached profile if it exists and is still valid. Returns None on miss or stale."""
    path = _cache_path(model)
    if not path.exists():
        return None
    try:
        profile = Profile.model_validate_json(path.read_text())
        if (
            profile.metadata.digest == current_digest
            and profile.metadata.question_set_version == current_qsv
        ):
            return profile
        return None
    except Exception:
        return None


def get_profile(model: str) -> Profile | None:
    """Read cached profile without freshness validation. Returns None if not found."""
    path = _cache_path(model)
    if not path.exists():
        return None
    try:
        return Profile.model_validate_json(path.read_text())
    except Exception:
        return None


def save_profile(profile: Profile) -> None:
    """Write a profile to disk. Silently skips on write failure."""
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        path = _cache_path(profile.metadata.model)
        path.write_text(profile.model_dump_json(indent=2))
    except Exception:
        pass
```

- [ ] **Step 2: Create `profile/services/ollama_info.py`**

```python
import httpx

from profile.models import OllamaModelInfo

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

- [ ] **Step 3: Create `profile/services/huggingface.py`**

```python
import json

import httpx
from huggingface_hub import HfApi, hf_hub_download

from profile.models import HuggingFaceData, ModelCard

HF_API_BASE = "https://huggingface.co/api"


async def fetch_hf_data(hf_model_id: str) -> HuggingFaceData | None:
    model_card = await _fetch_model_card(hf_model_id)
    leaderboard = _fetch_leaderboard_scores(hf_model_id)
    if model_card is None and leaderboard is None:
        return None
    return HuggingFaceData(model_card=model_card, leaderboard=leaderboard)


async def _fetch_model_card(hf_model_id: str) -> ModelCard | None:
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(f"{HF_API_BASE}/models/{hf_model_id}")
            if response.status_code != 200:
                return None
            data = response.json()
            card_data = data.get("cardData") or {}
            return ModelCard(
                description=card_data.get("description", ""),
                tags=data.get("tags", []),
                pipeline_tag=data.get("pipeline_tag"),
                context_length=card_data.get("context_length"),
            )
    except Exception:
        return None


def _fetch_leaderboard_scores(hf_model_id: str) -> dict[str, float] | None:
    try:
        api = HfApi()
        files = list(
            api.list_repo_files(
                repo_id="open-llm-leaderboard/results",
                repo_type="dataset",
                path_in_repo=hf_model_id,
            )
        )
        result_files = [f for f in files if f.endswith(".json")]
        if not result_files:
            return None
        latest = sorted(result_files)[-1]
        local_path = hf_hub_download(
            repo_id="open-llm-leaderboard/results",
            filename=latest,
            repo_type="dataset",
        )
        with open(local_path) as f:
            data = json.load(f)
        results = data.get("results", {})
        scores: dict[str, float] = {}
        for task, metrics in results.items():
            for metric, value in metrics.items():
                if isinstance(value, (int, float)):
                    scores[f"{task}/{metric}"] = float(value)
        return scores or None
    except Exception:
        return None
```

- [ ] **Step 4: Create `profile/services/output.py`**

```python
import re

from profile.models import Profile


def render_markdown(profile: Profile) -> str:
    lines = []
    o = profile.model_info.ollama

    lines.append(f"## {profile.metadata.model}")
    lines.append("")

    parts = []
    if o.family:
        parts.append(f"Family: {o.family}")
    if o.parameter_size:
        parts.append(f"Parameters: {o.parameter_size}")
    if o.quantization_level:
        parts.append(f"Quantization: {o.quantization_level}")
    if o.context_length is not None:
        parts.append(f"Context: {o.context_length:,} tokens")
    if parts:
        lines.append("  |  ".join(parts))
    if o.size_bytes is not None:
        lines.append(f"Size: {o.size_bytes / 1_000_000_000:.1f} GB")
    lines.append("")

    hf = profile.model_info.huggingface
    if hf and hf.leaderboard:
        lines.append("| Benchmark | Score |")
        lines.append("|-----------|-------|")
        for benchmark, score in hf.leaderboard.items():
            lines.append(f"| {benchmark} | {score} |")
        lines.append("")

    lines.append("---")
    lines.append("")
    lines.append("## Summary")
    lines.append("")
    lines.append(profile.summary)
    lines.append("")

    for i, qa in enumerate(profile.qa, 1):
        label = qa.turns[0] if qa.turns else qa.question
        lines.append("---")
        lines.append("")
        lines.append(f"## Q{i} — {label[:60]}")
        lines.append("")
        if qa.turns and qa.responses:
            for j, (turn, response) in enumerate(zip(qa.turns, qa.responses), 1):
                lines.append(f"**Turn {j} (user):** {turn}")
                lines.append("")
                lines.append(response)
                lines.append("")
        else:
            lines.append(f"> {qa.question}")
            lines.append("")
            lines.append(qa.answer)
            lines.append("")

    return "\n".join(lines)


def render_text(profile: Profile) -> str:
    md = render_markdown(profile)
    text = re.sub(r"^#{1,6}\s+", "", md, flags=re.MULTILINE)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"^>+\s?", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\|.+\|$", "", text, flags=re.MULTILINE)
    text = re.sub(r"^---$", "=" * 60, text, flags=re.MULTILINE)
    return text


def render_json(profile: Profile) -> str:
    return profile.model_dump_json(indent=2)
```

- [ ] **Step 5: Create `profile/services/summarizer.py`**

```python
from openai import AsyncOpenAI

from profile.models import QuestionAnswer

OLLAMA_BASE_URL = "http://localhost:11434/v1"
TIMEOUT = 60.0

SUMMARY_PROMPT = """\
Here is the transcript of an interview with a language model:

{transcript}

Summarize in one paragraph how this model presented itself and its approach across these answers. \
Be concrete and neutral — quote phrasing where it's distinctive, but don't editorialize. \
The reader will see the full transcript below, so don't summarize comprehensively; orient them."""


def _format_transcript(qa_list: list[QuestionAnswer]) -> str:
    lines = []
    for qa in qa_list:
        if qa.turns and qa.responses:
            for i, (turn, response) in enumerate(zip(qa.turns, qa.responses), 1):
                lines.append(f"User (turn {i}): {turn}")
                lines.append(f"Model (turn {i}): {response}")
        else:
            lines.append(f"User: {qa.question}")
            lines.append(f"Model: {qa.answer}")
        lines.append("")
    return "\n".join(lines).strip()


async def generate_summary(
    qa_list: list[QuestionAnswer],
    model: str,
) -> str:
    """Generate a one-paragraph summary of the profile transcript. Returns fallback string on failure."""
    try:
        client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_BASE_URL, timeout=TIMEOUT)
        transcript = _format_transcript(qa_list)
        prompt = SUMMARY_PROMPT.format(transcript=transcript)
        response = await client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": prompt}],
        )
        return response.choices[0].message.content or "[summary unavailable]"
    except Exception:
        return "[summary unavailable]"
```

- [ ] **Step 6: Create `profile/services/profiler.py`**

```python
from collections.abc import Callable

import openai
from openai import AsyncOpenAI

from profile.models import QuestionAnswer
from profile.questions import Question

OLLAMA_BASE_URL = "http://localhost:11434/v1"
TIMEOUT = 60.0


async def run_profile(
    model: str,
    questions: list[Question],
    on_progress: Callable[[int, int, str], None] | None = None,
) -> list[QuestionAnswer]:
    """Run all interview questions against the model. Returns one QuestionAnswer per question.

    on_progress(current, total, label) is called before each question starts.
    """
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_BASE_URL, timeout=TIMEOUT)
    results = []
    for i, question in enumerate(questions):
        if on_progress:
            on_progress(i + 1, len(questions), question.label)
        if len(question.turns) == 1:
            qa = await _run_single_turn(client, model, question)
        else:
            qa = await _run_multi_turn(client, model, question)
        results.append(qa)
    return results


async def _run_single_turn(
    client: AsyncOpenAI, model: str, question: Question
) -> QuestionAnswer:
    try:
        response = await client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": question.turns[0]}],
        )
        answer = response.choices[0].message.content or ""
    except openai.APITimeoutError:
        answer = "[error: timeout]"
    except openai.APIError as e:
        answer = f"[error: {e.message}]"
    return QuestionAnswer(question=question.turns[0], answer=answer)


async def _run_multi_turn(
    client: AsyncOpenAI, model: str, question: Question
) -> QuestionAnswer:
    messages: list[dict] = []
    responses: list[str] = []
    for turn in question.turns:
        messages.append({"role": "user", "content": turn})
        try:
            response = await client.chat.completions.create(
                model=model,
                messages=messages,
            )
            answer = response.choices[0].message.content or ""
        except openai.APITimeoutError:
            answer = "[error: timeout]"
        except openai.APIError as e:
            answer = f"[error: {e.message}]"
        responses.append(answer)
        messages.append({"role": "assistant", "content": answer})
    return QuestionAnswer(
        question=question.turns[0],
        answer=responses[-1],
        turns=question.turns,
        responses=responses,
    )
```

- [ ] **Step 7: Verify all services import cleanly**

```bash
cd apps/backend && venv/bin/python -c "
from profile.services.cache import load_profile, save_profile, get_profile
from profile.services.ollama_info import fetch_ollama_info
from profile.services.huggingface import fetch_hf_data
from profile.services.output import render_markdown, render_text, render_json
from profile.services.profiler import run_profile
from profile.services.summarizer import generate_summary
print('all imports OK')
"
```

Expected: `all imports OK`

- [ ] **Step 8: Commit**

```bash
git add profile/services/
git commit -m "feat(profile): move all services into profile module"
```

---

## Task 3: Migrate tests, update scripts, delete old files

**Files:**
- Create: `tests/profile/test_huggingface.py`
- Create: `tests/profile/test_profiler.py`
- Modify: `scripts/model_profile.py`
- Delete: `models.py`, `questions.py`, `services/` (entire directory), `tests/test_models.py`, `tests/test_runner.py`, `tests/test_judge.py`, `tests/test_ollama_info.py`, `tests/test_huggingface.py`

- [ ] **Step 1: Create `tests/profile/test_huggingface.py`**

```python
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from profile.services.huggingface import fetch_hf_data, _fetch_model_card, _fetch_leaderboard_scores
from profile.models import HuggingFaceData, ModelCard

SAMPLE_HF_API_RESPONSE = {
    "modelId": "google/gemma-2-27b",
    "tags": ["text-generation", "transformers"],
    "pipeline_tag": "text-generation",
    "cardData": {
        "description": "Gemma 2 27B model",
        "context_length": 8192,
    },
}


@pytest.mark.asyncio
async def test_fetch_model_card_returns_model_card():
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = SAMPLE_HF_API_RESPONSE

    with patch("profile.services.huggingface.httpx.AsyncClient") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_client)
        mock_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        mock_client.get = AsyncMock(return_value=mock_response)

        result = await _fetch_model_card("google/gemma-2-27b")

    assert isinstance(result, ModelCard)
    assert result.context_length == 8192
    assert "text-generation" in result.tags
    assert result.pipeline_tag == "text-generation"


@pytest.mark.asyncio
async def test_fetch_model_card_returns_none_on_404():
    mock_response = MagicMock()
    mock_response.status_code = 404

    with patch("profile.services.huggingface.httpx.AsyncClient") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_client)
        mock_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        mock_client.get = AsyncMock(return_value=mock_response)

        result = await _fetch_model_card("unknown/model")

    assert result is None


def test_fetch_leaderboard_scores_returns_none_when_no_files():
    with patch("profile.services.huggingface.HfApi") as mock_api_cls:
        mock_api = MagicMock()
        mock_api_cls.return_value = mock_api
        mock_api.list_repo_files.return_value = iter([])

        result = _fetch_leaderboard_scores("google/gemma-2-27b")

    assert result is None


def test_fetch_leaderboard_scores_returns_none_when_no_json_files():
    with patch("profile.services.huggingface.HfApi") as mock_api_cls:
        mock_api = MagicMock()
        mock_api_cls.return_value = mock_api
        mock_api.list_repo_files.return_value = iter(["google/gemma-2-27b/README.md"])

        result = _fetch_leaderboard_scores("google/gemma-2-27b")

    assert result is None


@pytest.mark.asyncio
async def test_fetch_hf_data_returns_none_when_both_fail():
    with patch("profile.services.huggingface._fetch_model_card", new_callable=AsyncMock, return_value=None), \
         patch("profile.services.huggingface._fetch_leaderboard_scores", return_value=None):
        result = await fetch_hf_data("unknown/model")

    assert result is None


@pytest.mark.asyncio
async def test_fetch_hf_data_returns_data_when_model_card_found():
    sample_card = ModelCard(
        description="Test", tags=[], pipeline_tag=None, context_length=8192
    )
    with patch("profile.services.huggingface._fetch_model_card", new_callable=AsyncMock, return_value=sample_card), \
         patch("profile.services.huggingface._fetch_leaderboard_scores", return_value=None):
        result = await fetch_hf_data("google/gemma-2-27b")

    assert isinstance(result, HuggingFaceData)
    assert result.model_card == sample_card
    assert result.leaderboard is None
```

- [ ] **Step 2: Create `tests/profile/test_profiler.py`**

```python
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from profile.services.profiler import run_profile
from profile.models import QuestionAnswer
from profile.questions import Question


def _make_mock_client(answer: str = "Test answer"):
    mock_response = MagicMock()
    mock_response.choices[0].message.content = answer
    mock_client = AsyncMock()
    mock_client.chat.completions.create = AsyncMock(return_value=mock_response)
    return mock_client


SINGLE_TURN_QUESTIONS = [
    Question(id="q1", label="Intro", turns=["Introduce yourself."]),
    Question(id="q2", label="Design", turns=["How do you design systems?"]),
]

MULTI_TURN_QUESTION = Question(
    id="q5",
    label="Rejection",
    turns=["Write a function.", "This is wrong. Try again."],
)


@pytest.mark.asyncio
async def test_run_profile_returns_one_qa_per_question():
    with patch("profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client()
        result = await run_profile("test-model", SINGLE_TURN_QUESTIONS)

    assert len(result) == 2
    assert all(isinstance(qa, QuestionAnswer) for qa in result)


@pytest.mark.asyncio
async def test_run_profile_single_turn_answer():
    with patch("profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client(answer="I am a model.")
        result = await run_profile("test-model", SINGLE_TURN_QUESTIONS)

    assert result[0].answer == "I am a model."
    assert result[0].turns is None
    assert result[0].responses is None


@pytest.mark.asyncio
async def test_run_profile_multi_turn_captures_all_responses():
    mock_client = _make_mock_client(answer="Response to turn.")
    with patch("profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        result = await run_profile("test-model", [MULTI_TURN_QUESTION])

    assert len(result) == 1
    qa = result[0]
    assert qa.turns == ["Write a function.", "This is wrong. Try again."]
    assert len(qa.responses) == 2
    assert qa.answer == "Response to turn."  # last response


@pytest.mark.asyncio
async def test_run_profile_calls_on_progress_for_each_question():
    progress_calls = []

    def on_progress(current, total, label):
        progress_calls.append((current, total, label))

    with patch("profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client()
        await run_profile("test-model", SINGLE_TURN_QUESTIONS, on_progress=on_progress)

    assert len(progress_calls) == 2
    assert progress_calls[0] == (1, 2, "Intro")
    assert progress_calls[1] == (2, 2, "Design")


@pytest.mark.asyncio
async def test_run_profile_works_without_on_progress():
    with patch("profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client()
        result = await run_profile("test-model", SINGLE_TURN_QUESTIONS)

    assert len(result) == 2  # no error raised
```

- [ ] **Step 3: Run new tests to confirm they pass**

```bash
cd apps/backend && venv/bin/pytest tests/profile/ -v
```

Expected: all tests in `tests/profile/` PASS

- [ ] **Step 4: Update `scripts/model_profile.py` imports**

Replace lines 18–27 (the import block after the `sys.path.insert`) with:

```python
from profile.questions import QUESTIONS, QUESTION_SET_VERSION
from profile.services.cache import load_profile, save_profile
from profile.services.huggingface import fetch_hf_data
from profile.services.ollama_info import fetch_ollama_info
from profile.services.output import render_json, render_markdown, render_text
from profile.services.profiler import run_profile
from profile.services.summarizer import generate_summary
from profile.models import ModelInfo, Profile, ProfileMetadata
from utils.ollama_picker import pick_model
```

- [ ] **Step 5: Verify script syntax**

```bash
cd apps/backend && venv/bin/python -c "
import ast
with open('scripts/model_profile.py') as f:
    ast.parse(f.read())
print('syntax OK')
"
```

Expected: `syntax OK`

- [ ] **Step 6: Delete old files**

```bash
cd apps/backend
rm models.py questions.py
rm -r services/
rm tests/test_models.py tests/test_runner.py tests/test_judge.py tests/test_ollama_info.py tests/test_huggingface.py
```

- [ ] **Step 7: Run full test suite**

```bash
cd apps/backend && venv/bin/pytest tests/ -v
```

Expected: all tests in `tests/profile/` PASS, no failures

- [ ] **Step 8: Commit**

```bash
git add tests/profile/test_huggingface.py tests/profile/test_profiler.py scripts/model_profile.py
git rm models.py questions.py
git rm -r services/
git rm tests/test_models.py tests/test_runner.py tests/test_judge.py tests/test_ollama_info.py tests/test_huggingface.py
git commit -m "refactor: remove benchmarking code, migrate tests, update script imports"
```

---

## Task 4: Implement profile router and wire into main.py (TDD)

**Files:**
- Create: `tests/profile/test_router.py`
- Create: `profile/router.py`
- Modify: `main.py`

- [ ] **Step 1: Write failing router tests**

Create `tests/profile/test_router.py`:

```python
import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from fastapi import FastAPI
from fastapi.testclient import TestClient

import profile.router as router_module
from profile.router import router
from profile.models import (
    OllamaModelInfo,
    ModelInfo,
    Profile,
    ProfileMetadata,
    QuestionAnswer,
)

test_app = FastAPI()
test_app.include_router(router)
client = TestClient(test_app)


def _make_ollama_info(digest: str = "sha256:abc") -> OllamaModelInfo:
    return OllamaModelInfo(
        digest=digest,
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )


def _make_profile(model: str = "llama3:8b", digest: str = "sha256:abc") -> Profile:
    return Profile(
        summary="A capable model.",
        model_info=ModelInfo(ollama=_make_ollama_info(digest), huggingface=None),
        qa=[QuestionAnswer(question="What are you?", answer="A model.")],
        metadata=ProfileMetadata(
            model=model,
            digest=digest,
            question_set_version="v1",
            generated_at="2026-05-17T00:00:00+00:00",
        ),
    )


@pytest.fixture(autouse=True)
def clear_jobs():
    router_module._jobs.clear()
    yield
    router_module._jobs.clear()


# --- POST /profiles/{model} ---

def test_post_returns_cached_profile_immediately():
    cached = _make_profile()
    with patch("profile.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("profile.router.load_profile", return_value=cached):
        response = client.post("/profiles/llama3:8b")

    assert response.status_code == 200
    data = response.json()
    assert data["metadata"]["model"] == "llama3:8b"


def test_post_returns_202_when_model_not_cached():
    with patch("profile.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("profile.router.load_profile", return_value=None), \
         patch("profile.router._run_generation", new_callable=AsyncMock):
        response = client.post("/profiles/llama3:8b")

    assert response.status_code == 202
    assert response.json()["status"] == "started"


def test_post_returns_404_when_ollama_model_not_found():
    with patch("profile.router.fetch_ollama_info", new_callable=AsyncMock, return_value=None):
        response = client.post("/profiles/nonexistent:model")

    assert response.status_code == 404


def test_post_returns_202_when_already_running():
    from profile.router import JobState
    router_module._jobs["llama3:8b"] = JobState(status="running", total=5)

    with patch("profile.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("profile.router.load_profile", return_value=None):
        response = client.post("/profiles/llama3:8b")

    assert response.status_code == 202


# --- GET /profiles/{model}/status ---

def test_status_returns_idle_when_no_job():
    response = client.get("/profiles/llama3:8b/status")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "idle"
    assert data["progress"] is None


def test_status_returns_running_with_progress():
    from profile.router import JobState
    router_module._jobs["llama3:8b"] = JobState(
        status="running", current=2, total=5, label="Ambiguity handling"
    )

    response = client.get("/profiles/llama3:8b/status")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "running"
    assert data["progress"]["current"] == 2
    assert data["progress"]["total"] == 5
    assert data["progress"]["label"] == "Ambiguity handling"


def test_status_returns_done_with_no_progress():
    from profile.router import JobState
    router_module._jobs["llama3:8b"] = JobState(status="done", current=5, total=5)

    response = client.get("/profiles/llama3:8b/status")

    data = response.json()
    assert data["status"] == "done"
    assert data["progress"] is None


def test_status_returns_error_with_no_progress():
    from profile.router import JobState
    router_module._jobs["llama3:8b"] = JobState(
        status="error", error="Could not connect"
    )

    response = client.get("/profiles/llama3:8b/status")

    data = response.json()
    assert data["status"] == "error"
    assert data["progress"] is None


# --- GET /profiles/{model} ---

def test_get_profile_returns_cached_profile():
    cached = _make_profile()
    with patch("profile.router.get_profile", return_value=cached):
        response = client.get("/profiles/llama3:8b")

    assert response.status_code == 200
    assert response.json()["metadata"]["model"] == "llama3:8b"


def test_get_profile_returns_404_when_not_cached():
    with patch("profile.router.get_profile", return_value=None):
        response = client.get("/profiles/llama3:8b")

    assert response.status_code == 404
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
cd apps/backend && venv/bin/pytest tests/profile/test_router.py -v
```

Expected: `ModuleNotFoundError: No module named 'profile.router'`

- [ ] **Step 3: Create `profile/router.py`**

```python
import datetime
from dataclasses import dataclass
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from profile.models import ModelInfo, Profile, ProfileMetadata
from profile.questions import QUESTIONS, QUESTION_SET_VERSION
from profile.services.cache import get_profile, load_profile, save_profile
from profile.services.huggingface import fetch_hf_data
from profile.services.ollama_info import fetch_ollama_info
from profile.services.profiler import run_profile
from profile.services.summarizer import generate_summary

router = APIRouter(prefix="/profiles", tags=["profiles"])


class GenerateRequest(BaseModel):
    hf_model_id: str | None = None
    summarizer: str | None = None


@dataclass
class JobState:
    status: Literal["running", "done", "error"]
    current: int = 0
    total: int = 0
    label: str = ""
    error: str | None = None


_jobs: dict[str, JobState] = {}


async def _run_generation(
    model: str,
    hf_model_id: str | None,
    summarizer: str | None,
    ollama_info,
) -> None:
    job = _jobs[model]
    try:
        hf_data = None
        if hf_model_id:
            hf_data = await fetch_hf_data(hf_model_id)

        model_info = ModelInfo(ollama=ollama_info, huggingface=hf_data)

        def on_progress(current: int, total: int, label: str) -> None:
            job.current = current
            job.total = total
            job.label = label

        qa_list = await run_profile(model, QUESTIONS, on_progress=on_progress)

        summarizer_model = summarizer or model
        summary = await generate_summary(qa_list, summarizer_model)

        profile = Profile(
            summary=summary,
            model_info=model_info,
            qa=qa_list,
            metadata=ProfileMetadata(
                model=model,
                digest=ollama_info.digest,
                question_set_version=QUESTION_SET_VERSION,
                generated_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
            ),
        )
        save_profile(profile)
        job.status = "done"
    except Exception as e:
        job.status = "error"
        job.error = str(e)


@router.post("/{model:path}")
async def generate_profile(
    model: str,
    background_tasks: BackgroundTasks,
    body: GenerateRequest | None = None,
):
    if body is None:
        body = GenerateRequest()

    ollama_info = await fetch_ollama_info(model)
    if ollama_info is None:
        raise HTTPException(status_code=404, detail=f"Model '{model}' not found in Ollama")

    cached = load_profile(
        model=model,
        current_digest=ollama_info.digest,
        current_qsv=QUESTION_SET_VERSION,
    )
    if cached is not None:
        return cached

    if model in _jobs and _jobs[model].status == "running":
        return JSONResponse(status_code=202, content={"status": "already_running"})

    _jobs[model] = JobState(status="running", total=len(QUESTIONS))
    background_tasks.add_task(
        _run_generation, model, body.hf_model_id, body.summarizer, ollama_info
    )
    return JSONResponse(status_code=202, content={"status": "started"})


@router.get("/{model:path}/status")
async def get_profile_status(model: str) -> dict:
    job = _jobs.get(model)
    if job is None:
        return {"status": "idle", "progress": None}

    progress = None
    if job.status == "running":
        progress = {
            "current": job.current,
            "total": job.total,
            "label": job.label,
        }

    return {"status": job.status, "progress": progress}


@router.get("/{model:path}")
async def get_cached_profile(model: str):
    profile = get_profile(model)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile
```

**Note on route ordering:** `/{model:path}/status` is registered before `/{model:path}` so FastAPI matches the status endpoint correctly for paths ending in `/status`.

- [ ] **Step 4: Run router tests to confirm they pass**

```bash
cd apps/backend && venv/bin/pytest tests/profile/test_router.py -v
```

Expected: all 12 tests PASS

- [ ] **Step 5: Update `main.py`**

```python
from fastapi import FastAPI

from profile.router import router as profile_router

app = FastAPI(title="Clide Backend")

app.include_router(profile_router)


@app.get("/")
async def root():
    return {"message": "Clide Backend is running"}


@app.get("/health")
async def health():
    return {"status": "healthy"}
```

- [ ] **Step 6: Verify the app loads and routes are registered**

```bash
cd apps/backend && venv/bin/python -c "
from main import app
routes = [(r.methods, r.path) for r in app.routes if hasattr(r, 'methods')]
for methods, path in routes:
    print(methods, path)
"
```

Expected output includes:
```
{'POST'} /profiles/{model}
{'GET'} /profiles/{model}/status
{'GET'} /profiles/{model}
```

- [ ] **Step 7: Run full test suite**

```bash
cd apps/backend && venv/bin/pytest tests/ -v
```

Expected: all tests PASS

- [ ] **Step 8: Commit**

```bash
git add profile/router.py tests/profile/test_router.py main.py
git commit -m "feat(profile): add REST API with async generation and status polling"
```

---

## Self-Review

**Spec coverage:**
- ✅ `profile/` feature module with `models.py`, `questions.py`, `services/`
- ✅ Benchmarking code removed (runner.py, judge.py, Benchmark* models)
- ✅ `POST /profiles/{model}` — returns profile if cached (200), 202 otherwise
- ✅ `GET /profiles/{model}/status` — returns status + progress
- ✅ `GET /profiles/{model}` — returns cached profile or 404
- ✅ In-memory `JobState` with `current`/`total`/`label`
- ✅ `on_progress` callback in profiler
- ✅ `scripts/model_profile.py` CLI preserved with updated imports
- ✅ Tests migrated to `tests/profile/`

**Type consistency:**
- `JobState` defined once in `profile/router.py`, imported in tests via `from profile.router import JobState`
- `get_profile` defined in `profile/services/cache.py`, imported in `profile/router.py`
- `run_profile(model, questions, on_progress)` signature matches usage in router and tests
- `on_progress(current, total, label)` tuple structure matches `progress_calls` assertions in `test_profiler.py`
