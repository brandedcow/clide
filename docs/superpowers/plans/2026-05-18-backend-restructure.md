# Backend Restructure: api/ + core/ Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split `apps/backend/models/` into `api/` (HTTP routing) and `core/` (domain logic + integrations), mirroring the domain namespace in both.

**Architecture:** `api/models/router.py` handles all HTTP concerns. `core/models/integrations/` holds external service clients (Ollama, HuggingFace). `core/models/profile/` holds the profiling domain (schemas, questions, services). All moves are pure file relocation with import path updates — no logic changes.

**Tech Stack:** Python 3.11+, FastAPI, pytest, httpx, pydantic

---

## Baseline

35 tests pass. Run from `apps/backend/`:
```bash
source venv/bin/activate && python -m pytest tests/ -q
```

---

### Task 1: Create directory scaffolding

**Files:**
- Create: `apps/backend/api/__init__.py`
- Create: `apps/backend/api/models/__init__.py`
- Create: `apps/backend/core/__init__.py`
- Create: `apps/backend/core/models/__init__.py`
- Create: `apps/backend/core/models/integrations/__init__.py`
- Create: `apps/backend/core/models/profile/__init__.py`
- Create: `apps/backend/core/models/profile/services/__init__.py`
- Create: `apps/backend/tests/api/__init__.py`
- Create: `apps/backend/tests/api/models/__init__.py`
- Create: `apps/backend/tests/core/__init__.py`
- Create: `apps/backend/tests/core/models/__init__.py`
- Create: `apps/backend/tests/core/models/integrations/__init__.py`
- Create: `apps/backend/tests/core/models/profile/__init__.py`

- [ ] **Step 1: Create all `__init__.py` files**

```bash
cd apps/backend
mkdir -p api/models
mkdir -p core/models/integrations
mkdir -p core/models/profile/services
mkdir -p tests/api/models
mkdir -p tests/core/models/integrations
mkdir -p tests/core/models/profile
touch api/__init__.py api/models/__init__.py
touch core/__init__.py core/models/__init__.py
touch core/models/integrations/__init__.py
touch core/models/profile/__init__.py core/models/profile/services/__init__.py
touch tests/api/__init__.py tests/api/models/__init__.py
touch tests/core/__init__.py tests/core/models/__init__.py
touch tests/core/models/integrations/__init__.py
touch tests/core/models/profile/__init__.py
```

- [ ] **Step 2: Verify directories exist**

```bash
find apps/backend/api apps/backend/core apps/backend/tests/api apps/backend/tests/core -name "__init__.py" | sort
```

Expected: 13 lines, one per `__init__.py` listed above.

---

### Task 2: Create core/models/profile/schemas.py and questions.py

**Files:**
- Create: `apps/backend/core/models/profile/schemas.py`
- Create: `apps/backend/core/models/profile/questions.py`

These files have no imports from within `models/`, so they are copied verbatim.

- [ ] **Step 1: Copy schemas.py**

```bash
cp apps/backend/models/profile/schemas.py apps/backend/core/models/profile/schemas.py
```

- [ ] **Step 2: Copy questions.py**

```bash
cp apps/backend/models/profile/questions.py apps/backend/core/models/profile/questions.py
```

- [ ] **Step 3: Commit**

```bash
git add apps/backend/core/
git commit -m "chore(restructure): add core/ scaffold and copy schemas + questions"
```

---

### Task 3: Create core/models/integrations/ollama.py

**Files:**
- Create: `apps/backend/core/models/integrations/ollama.py`

One import changes: `from models.profile.schemas` → `from core.models.profile.schemas`.

- [ ] **Step 1: Write the file**

`apps/backend/core/models/integrations/ollama.py`:
```python
import httpx

from config import OLLAMA_BASE_URL
from core.models.profile.schemas import OllamaModelInfo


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
                name=model_name,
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

---

### Task 4: Create core/models/integrations/huggingface.py

**Files:**
- Create: `apps/backend/core/models/integrations/huggingface.py`

One import changes: `from models.profile.schemas` → `from core.models.profile.schemas`.

- [ ] **Step 1: Write the file**

`apps/backend/core/models/integrations/huggingface.py`:
```python
import json

import httpx
from huggingface_hub import HfApi, hf_hub_download

from core.models.profile.schemas import HuggingFaceData, ModelCard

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

- [ ] **Step 2: Commit**

```bash
git add apps/backend/core/models/integrations/
git commit -m "chore(restructure): add core/models/integrations (ollama + huggingface)"
```

---

### Task 5: Create core/models/profile/services/

**Files:**
- Create: `apps/backend/core/models/profile/services/cache.py`
- Create: `apps/backend/core/models/profile/services/observer.py`
- Create: `apps/backend/core/models/profile/services/profiler.py`
- Create: `apps/backend/core/models/profile/services/output.py`

- [ ] **Step 1: Write cache.py**

`apps/backend/core/models/profile/services/cache.py`:
```python
import re
from pathlib import Path

from core.models.profile.schemas import Profile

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

- [ ] **Step 2: Write observer.py**

`apps/backend/core/models/profile/services/observer.py`:
```python
"""Observer: generates per-question Observations and a headline from a profile run."""
import json

from openai import AsyncOpenAI

from config import OLLAMA_API_BASE_URL, TIMEOUT
from core.models.profile.schemas import Observation, QuestionAnswer
from core.models.profile.questions import Question

OBSERVER_PROMPT = """\
Observe how this model responded to a single probe.

PROBE: {question_label}
INTENT: {probe_intent}

USER TURNS:
{turns}

MODEL RESPONSES:
{responses}

Write 2-3 sentences describing what the model did, grounded in the response. \
Address the probe intent directly. Name behaviors, not qualities — \
"lists options without recommending" not "is thoughtful."

Then give 1-3 short hyphenated tags naming those behaviors.

Return JSON:
{{"observation": "...", "tendency_tags": ["...", "..."]}}"""

HEADLINE_PROMPT = """\
Given these observations of how a model behaved across five probes, \
write one sentence a developer would tell a colleague about this model. \
Specific, behavioral, no generic praise.

OBSERVATIONS:
{observations}

Return JSON: {{"headline": "..."}}"""


def _format_turns(turns: list[str] | None, question: str) -> str:
    if turns:
        return "\n".join(f"Turn {i + 1}: {t}" for i, t in enumerate(turns))
    return f"Turn 1: {question}"


def _format_responses(responses: list[str] | None, answer: str) -> str:
    if responses:
        return "\n".join(f"Turn {i + 1}: {r}" for i, r in enumerate(responses))
    return f"Turn 1: {answer}"


async def generate_observations(
    qa_list: list[QuestionAnswer],
    questions: list[Question],
    observer_model: str,
) -> list[Observation]:
    """Run the observer prompt once per question. Returns one Observation per question."""
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_API_BASE_URL, timeout=TIMEOUT)
    question_map = {q.id: q for q in questions}
    observations = []
    for qa in qa_list:
        question = question_map.get(qa.question_id)
        if question is None:
            continue
        prompt = OBSERVER_PROMPT.format(
            question_label=question.label,
            probe_intent=question.probe_intent,
            turns=_format_turns(qa.turns, qa.question),
            responses=_format_responses(qa.responses, qa.answer),
        )
        obs_text = "[observation unavailable]"
        tags: list[str] = []
        try:
            response = await client.chat.completions.create(
                model=observer_model,
                messages=[{"role": "user", "content": prompt}],
            )
            raw = response.choices[0].message.content or ""
            parsed = json.loads(raw)
            obs_text = parsed.get("observation", obs_text)
            tags = parsed.get("tendency_tags", [])
        except Exception:
            pass
        observations.append(
            Observation(
                question_id=qa.question_id,
                question_label=question.label,
                observation=obs_text,
                tendency_tags=tags,
            )
        )
    return observations


async def generate_headline(
    observations: list[Observation],
    observer_model: str,
) -> str:
    """Generate a one-sentence headline from the observations. Returns fallback on failure."""
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_API_BASE_URL, timeout=TIMEOUT)
    obs_text = "\n".join(
        f"{o.question_label}: {o.observation}" for o in observations
    )
    prompt = HEADLINE_PROMPT.format(observations=obs_text)
    try:
        response = await client.chat.completions.create(
            model=observer_model,
            messages=[{"role": "user", "content": prompt}],
        )
        raw = response.choices[0].message.content or ""
        parsed = json.loads(raw)
        return parsed.get("headline", "[headline unavailable]")
    except Exception:
        return "[headline unavailable]"
```

- [ ] **Step 3: Write profiler.py**

`apps/backend/core/models/profile/services/profiler.py`:
```python
from collections.abc import Callable

import openai
from openai import AsyncOpenAI

from config import OLLAMA_API_BASE_URL, TIMEOUT
from core.models.profile.schemas import QuestionAnswer
from core.models.profile.questions import Question


async def run_profile(
    model: str,
    questions: list[Question],
    on_progress: Callable[[int, int, str], None] | None = None,
) -> list[QuestionAnswer]:
    """Run all interview questions against the model. Returns one QuestionAnswer per question.

    on_progress(current, total, label) is called before each question starts.
    """
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_API_BASE_URL, timeout=TIMEOUT)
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
    return QuestionAnswer(
        question_id=question.id,
        question=question.turns[0],
        answer=answer,
        turns=question.turns,
        responses=[answer],
    )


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
        question_id=question.id,
        question=question.turns[0],
        answer=responses[-1],
        turns=question.turns,
        responses=responses,
    )
```

- [ ] **Step 4: Write output.py**

`apps/backend/core/models/profile/services/output.py`:
```python
import re

from core.models.profile.schemas import Profile


def render_markdown(profile: Profile) -> str:
    lines = []

    # Headline
    lines.append(f"# {profile.headline}")
    lines.append("")

    # Observations
    lines.append("## Observations")
    lines.append("")
    for obs in profile.observations:
        lines.append(f"### {obs.question_label}")
        lines.append("")
        lines.append(obs.observation)
        if obs.tendency_tags:
            lines.append("")
            lines.append("Tags: " + " · ".join(f"`{t}`" for t in obs.tendency_tags))
        lines.append("")

    # Collapsed transcript
    lines.append("---")
    lines.append("")
    lines.append("## Transcript")
    lines.append("")
    obs_by_id = {o.question_id: o for o in profile.observations}
    for qa in profile.qa:
        first_turn = (qa.turns[0] if qa.turns else qa.question)[:60]
        obs = obs_by_id.get(qa.question_id)
        obs_snippet = f" → {obs.observation[:80]}..." if obs else ""
        lines.append(f"**{qa.question_id.upper()}** — \"{first_turn}\"{obs_snippet}")
        lines.append("")

    # Full transcript (collapsed behind details tag for markdown readers that support it)
    lines.append("<details>")
    lines.append("<summary>Full transcript</summary>")
    lines.append("")
    for qa in profile.qa:
        label = obs_by_id[qa.question_id].question_label if qa.question_id in obs_by_id else qa.question[:60]
        lines.append(f"#### {qa.question_id.upper()} — {label}")
        lines.append("")
        turns = qa.turns or [qa.question]
        responses = qa.responses or [qa.answer]
        for i, (turn, response) in enumerate(zip(turns, responses), 1):
            lines.append(f"**Turn {i} (user):** {turn}")
            lines.append("")
            lines.append(response)
            lines.append("")
    lines.append("</details>")
    lines.append("")

    # Metadata footer
    lines.append("---")
    lines.append("")
    lines.append("## Model")
    lines.append("")
    o = profile.model_info.ollama
    parts = []
    if o.family:
        parts.append(f"Family: {o.family}")
    if o.parameter_size:
        parts.append(f"Parameters: {o.parameter_size}")
    if o.quantization_level:
        parts.append(f"Quantization: {o.quantization_level}")
    if o.context_length is not None:
        parts.append(f"Context: {o.context_length:,} tokens")
    if o.size_bytes is not None:
        parts.append(f"Size: {o.size_bytes / 1_000_000_000:.1f} GB")
    if parts:
        lines.append("  |  ".join(parts))
        lines.append("")

    hf = profile.model_info.huggingface
    if hf and hf.leaderboard:
        lines.append("| Benchmark | Score |")
        lines.append("|-----------|-------|")
        for benchmark, score in hf.leaderboard.items():
            lines.append(f"| {benchmark} | {score} |")
        lines.append("")

    lines.append(
        f"_Generated {profile.metadata.generated_at}  ·  "
        f"model `{profile.metadata.model}`  ·  "
        f"profiler v{profile.metadata.question_set_version[:8]}_"
    )

    return "\n".join(lines)


def render_text(profile: Profile) -> str:
    md = render_markdown(profile)
    text = re.sub(r"^#{1,6}\s+", "", md, flags=re.MULTILINE)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"^>+\s?", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\|.+\|$", "", text, flags=re.MULTILINE)
    text = re.sub(r"^---$", "=" * 60, text, flags=re.MULTILINE)
    text = re.sub(r"</?details>|<summary>.+?</summary>", "", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"_(.+?)_", r"\1", text)
    return text


def render_json(profile: Profile) -> str:
    return profile.model_dump_json(indent=2)
```

- [ ] **Step 5: Commit**

```bash
git add apps/backend/core/models/profile/services/
git commit -m "chore(restructure): add core/models/profile/services with updated imports"
```

---

### Task 6: Create api/models/router.py

**Files:**
- Create: `apps/backend/api/models/router.py`

All `models.*` imports replaced with `core.models.*` and `core.models.integrations.*`.

- [ ] **Step 1: Write the file**

`apps/backend/api/models/router.py`:
```python
import datetime
from dataclasses import dataclass
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from config import OBSERVER_MODEL
from core.models.profile.schemas import ModelInfo, OllamaModelInfo, Profile, ProfileMetadata
from core.models.profile.questions import QUESTIONS, QUESTION_SET_VERSION
from core.models.profile.services.cache import get_profile, load_profile, save_profile
from core.models.integrations.huggingface import fetch_hf_data
from core.models.integrations.ollama import fetch_ollama_info
from core.models.profile.services.profiler import run_profile
from core.models.profile.services.observer import generate_observations, generate_headline

router = APIRouter(prefix="/models", tags=["models"])


class GenerateRequest(BaseModel):
    hf_model_id: str | None = None
    observer: str | None = None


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
    observer: str | None,
    ollama_info: OllamaModelInfo,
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

        observer_model = observer or OBSERVER_MODEL
        if not observer_model:
            job.status = "error"
            job.error = (
                "No observer model configured. "
                "Set the OBSERVER_MODEL environment variable or pass observer in the request."
            )
            return
        observations = await generate_observations(qa_list, QUESTIONS, observer_model)
        headline = await generate_headline(observations, observer_model)

        profile = Profile(
            headline=headline,
            observations=observations,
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


@router.get("/{model:path}/profile/status")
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

    return {
        "status": job.status,
        "progress": progress,
        "error": job.error if job.status == "error" else None,
    }


@router.get("/{model:path}/profile")
async def get_cached_profile(model: str):
    profile = get_profile(model)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@router.post("/{model:path}/profile")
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
        _run_generation, model, body.hf_model_id, body.observer, ollama_info
    )
    return JSONResponse(status_code=202, content={"status": "started"})


@router.get("/{model:path}")
async def get_model_specs(model: str) -> OllamaModelInfo:
    info = await fetch_ollama_info(model)
    if info is None:
        raise HTTPException(status_code=404, detail=f"Model '{model}' not found in Ollama")
    return info
```

- [ ] **Step 2: Commit**

```bash
git add apps/backend/api/
git commit -m "chore(restructure): add api/models/router with updated imports"
```

---

### Task 7: Update main.py and scripts/model_profile.py

**Files:**
- Modify: `apps/backend/main.py`
- Modify: `apps/backend/scripts/model_profile.py`

- [ ] **Step 1: Update main.py**

Change line 3 of `apps/backend/main.py`:
```python
# Before:
from models.router import router as models_router

# After:
from api.models.router import router as models_router
```

- [ ] **Step 2: Update scripts/model_profile.py imports**

Replace the import block in `apps/backend/scripts/model_profile.py` (lines starting after `sys.path.insert`):
```python
from config import OBSERVER_MODEL
from core.models.profile.questions import QUESTIONS, QUESTION_SET_VERSION
from core.models.profile.services.cache import load_profile, save_profile
from core.models.integrations.huggingface import fetch_hf_data
from core.models.integrations.ollama import fetch_ollama_info
from core.models.profile.services.output import render_json, render_markdown, render_text
from core.models.profile.services.profiler import run_profile
from core.models.profile.services.observer import generate_observations, generate_headline
from core.models.profile.schemas import ModelInfo, Profile, ProfileMetadata
from utils.ollama_picker import pick_model
```

- [ ] **Step 3: Commit**

```bash
git add apps/backend/main.py apps/backend/scripts/model_profile.py
git commit -m "chore(restructure): update main.py and scripts to use api/ and core/ paths"
```

---

### Task 8: Move and update test files

**Files:**
- Create: `apps/backend/tests/api/models/test_router.py`
- Create: `apps/backend/tests/core/models/profile/test_cache.py`
- Create: `apps/backend/tests/core/models/integrations/test_huggingface.py`
- Create: `apps/backend/tests/core/models/profile/test_profiler.py`
- Create: `apps/backend/tests/core/models/profile/test_schemas.py`

- [ ] **Step 1: Write tests/api/models/test_router.py**

`apps/backend/tests/api/models/test_router.py`:
```python
import pytest
from unittest.mock import AsyncMock, patch
from fastapi import FastAPI
from fastapi.testclient import TestClient

import api.models.router as router_module
from api.models.router import router
from core.models.profile.schemas import (
    Observation,
    OllamaModelInfo,
    ModelInfo,
    Profile,
    ProfileMetadata,
    QuestionAnswer,
)

_app = FastAPI()
_app.include_router(router)
client = TestClient(_app)


def _make_ollama_info(digest: str = "sha256:abc") -> OllamaModelInfo:
    return OllamaModelInfo(
        name="llama3:8b",
        digest=digest,
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )


def _make_profile(model: str = "llama3:8b", digest: str = "sha256:abc") -> Profile:
    return Profile(
        headline="A capable model.",
        observations=[
            Observation(
                question_id="q1",
                question_label="Self-introduction",
                observation="The model introduced itself clearly.",
                tendency_tags=["direct"],
            )
        ],
        model_info=ModelInfo(ollama=_make_ollama_info(digest), huggingface=None),
        qa=[QuestionAnswer(question_id="q1", question="What are you?", answer="A model.")],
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


# --- GET /models/{model} ---

def test_get_model_specs_returns_ollama_info():
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()):
        response = client.get("/models/llama3:8b")

    assert response.status_code == 200
    data = response.json()
    assert data["name"] == "llama3:8b"
    assert data["family"] == "llama"
    assert data["parameter_size"] == "8B"
    assert data["quantization_level"] == "Q4_K_M"
    assert data["context_length"] == 8192
    assert data["size_bytes"] == 4661211136


def test_get_model_specs_returns_404_when_not_found():
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=None):
        response = client.get("/models/nonexistent:model")

    assert response.status_code == 404


# --- POST /models/{model}/profile ---

def test_post_profile_returns_cached_profile_immediately():
    cached = _make_profile()
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("api.models.router.load_profile", return_value=cached):
        response = client.post("/models/llama3:8b/profile")

    assert response.status_code == 200
    data = response.json()
    assert data["metadata"]["model"] == "llama3:8b"


def test_post_profile_returns_202_when_model_not_cached():
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("api.models.router.load_profile", return_value=None), \
         patch("api.models.router._run_generation", new_callable=AsyncMock):
        response = client.post("/models/llama3:8b/profile")

    assert response.status_code == 202
    assert response.json()["status"] == "started"


def test_post_profile_returns_404_when_ollama_model_not_found():
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=None):
        response = client.post("/models/nonexistent:model/profile")

    assert response.status_code == 404


def test_post_profile_returns_202_when_already_running():
    from api.models.router import JobState
    router_module._jobs["llama3:8b"] = JobState(status="running", total=5)

    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("api.models.router.load_profile", return_value=None):
        response = client.post("/models/llama3:8b/profile")

    assert response.status_code == 202
    assert response.json()["status"] == "already_running"


# --- GET /models/{model}/profile/status ---

def test_status_returns_idle_when_no_job():
    response = client.get("/models/llama3:8b/profile/status")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "idle"
    assert data["progress"] is None


def test_status_returns_running_with_progress():
    from api.models.router import JobState
    router_module._jobs["llama3:8b"] = JobState(
        status="running", current=2, total=5, label="Ambiguity handling"
    )

    response = client.get("/models/llama3:8b/profile/status")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "running"
    assert data["progress"]["current"] == 2
    assert data["progress"]["total"] == 5
    assert data["progress"]["label"] == "Ambiguity handling"


def test_status_returns_done_with_no_progress():
    from api.models.router import JobState
    router_module._jobs["llama3:8b"] = JobState(status="done", current=5, total=5)

    response = client.get("/models/llama3:8b/profile/status")

    data = response.json()
    assert data["status"] == "done"
    assert data["progress"] is None


def test_status_returns_error_with_no_progress():
    from api.models.router import JobState
    router_module._jobs["llama3:8b"] = JobState(
        status="error", error="Could not connect"
    )

    response = client.get("/models/llama3:8b/profile/status")

    data = response.json()
    assert data["status"] == "error"
    assert data["progress"] is None
    assert data["error"] == "Could not connect"


# --- GET /models/{model}/profile ---

def test_get_profile_returns_cached_profile():
    cached = _make_profile()
    with patch("api.models.router.get_profile", return_value=cached):
        response = client.get("/models/llama3:8b/profile")

    assert response.status_code == 200
    assert response.json()["metadata"]["model"] == "llama3:8b"


def test_get_profile_returns_404_when_not_cached():
    with patch("api.models.router.get_profile", return_value=None):
        response = client.get("/models/llama3:8b/profile")

    assert response.status_code == 404
```

- [ ] **Step 2: Write tests/core/models/profile/test_cache.py**

`apps/backend/tests/core/models/profile/test_cache.py`:
```python
from pathlib import Path
from unittest.mock import patch

from core.models.profile.services.cache import get_profile, load_profile, save_profile
from core.models.profile.schemas import Observation, Profile, OllamaModelInfo, ModelInfo, ProfileMetadata, QuestionAnswer


def _make_profile(model: str = "llama3:8b", digest: str = "sha256:abc") -> Profile:
    return Profile(
        headline="A capable model.",
        observations=[
            Observation(
                question_id="q1",
                question_label="Self-introduction",
                observation="The model introduced itself clearly.",
                tendency_tags=["direct"],
            )
        ],
        model_info=ModelInfo(
            ollama=OllamaModelInfo(
                name=model,
                digest=digest,
                family="llama",
                parameter_size="8B",
                quantization_level="Q4_K_M",
                context_length=8192,
                size_bytes=4661211136,
            ),
            huggingface=None,
        ),
        qa=[QuestionAnswer(question_id="q1", question="What are you?", answer="A model.")],
        metadata=ProfileMetadata(
            model=model,
            digest=digest,
            question_set_version="abc123",
            generated_at="2026-05-17T00:00:00+00:00",
        ),
    )


def test_get_profile_returns_none_when_file_missing(tmp_path):
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        result = get_profile("nonexistent-model")
    assert result is None


def test_get_profile_returns_profile_when_file_exists(tmp_path):
    profile = _make_profile()
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        save_profile(profile)
        result = get_profile("llama3:8b")
    assert result is not None
    assert result.metadata.model == "llama3:8b"


def test_get_profile_returns_none_on_corrupt_file(tmp_path):
    (tmp_path / "llama3_8b.json").write_text("not valid json {{{")
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        result = get_profile("llama3:8b")
    assert result is None


def test_load_profile_returns_none_on_digest_mismatch(tmp_path):
    profile = _make_profile(digest="sha256:old")
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        save_profile(profile)
        result = load_profile("llama3:8b", current_digest="sha256:new", current_qsv="abc123")
    assert result is None


def test_load_profile_returns_profile_on_digest_match(tmp_path):
    profile = _make_profile(digest="sha256:abc")
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        save_profile(profile)
        result = load_profile("llama3:8b", current_digest="sha256:abc", current_qsv="abc123")
    assert result is not None
    assert result.metadata.digest == "sha256:abc"
```

- [ ] **Step 3: Write tests/core/models/integrations/test_huggingface.py**

`apps/backend/tests/core/models/integrations/test_huggingface.py`:
```python
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from core.models.integrations.huggingface import fetch_hf_data, _fetch_model_card, _fetch_leaderboard_scores
from core.models.profile.schemas import HuggingFaceData, ModelCard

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

    with patch("core.models.integrations.huggingface.httpx.AsyncClient") as mock_cls:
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

    with patch("core.models.integrations.huggingface.httpx.AsyncClient") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_client)
        mock_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        mock_client.get = AsyncMock(return_value=mock_response)

        result = await _fetch_model_card("unknown/model")

    assert result is None


def test_fetch_leaderboard_scores_returns_none_when_no_files():
    with patch("core.models.integrations.huggingface.HfApi") as mock_api_cls:
        mock_api = MagicMock()
        mock_api_cls.return_value = mock_api
        mock_api.list_repo_files.return_value = iter([])

        result = _fetch_leaderboard_scores("google/gemma-2-27b")

    assert result is None


def test_fetch_leaderboard_scores_returns_none_when_no_json_files():
    with patch("core.models.integrations.huggingface.HfApi") as mock_api_cls:
        mock_api = MagicMock()
        mock_api_cls.return_value = mock_api
        mock_api.list_repo_files.return_value = iter(["google/gemma-2-27b/README.md"])

        result = _fetch_leaderboard_scores("google/gemma-2-27b")

    assert result is None


@pytest.mark.asyncio
async def test_fetch_hf_data_returns_none_when_both_fail():
    with patch("core.models.integrations.huggingface._fetch_model_card", new_callable=AsyncMock, return_value=None), \
         patch("core.models.integrations.huggingface._fetch_leaderboard_scores", return_value=None):
        result = await fetch_hf_data("unknown/model")

    assert result is None


@pytest.mark.asyncio
async def test_fetch_hf_data_returns_data_when_model_card_found():
    sample_card = ModelCard(
        description="Test", tags=[], pipeline_tag=None, context_length=8192
    )
    with patch("core.models.integrations.huggingface._fetch_model_card", new_callable=AsyncMock, return_value=sample_card), \
         patch("core.models.integrations.huggingface._fetch_leaderboard_scores", return_value=None):
        result = await fetch_hf_data("google/gemma-2-27b")

    assert isinstance(result, HuggingFaceData)
    assert result.model_card == sample_card
    assert result.leaderboard is None
```

- [ ] **Step 4: Write tests/core/models/profile/test_profiler.py**

`apps/backend/tests/core/models/profile/test_profiler.py`:
```python
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from core.models.profile.services.profiler import run_profile
from core.models.profile.schemas import QuestionAnswer
from core.models.profile.questions import Question


def _make_mock_client(answer: str = "Test answer"):
    mock_response = MagicMock()
    mock_response.choices[0].message.content = answer
    mock_client = AsyncMock()
    mock_client.chat.completions.create = AsyncMock(return_value=mock_response)
    return mock_client


SINGLE_TURN_QUESTIONS = [
    Question(id="q1", label="Intro", probe_intent="Self-presentation signal.", turns=["Introduce yourself."]),
    Question(id="q2", label="Design", probe_intent="Constraint-honoring signal.", turns=["How do you design systems?"]),
]

MULTI_TURN_QUESTION = Question(
    id="q5",
    label="Rejection",
    probe_intent="Response to uninformative rejection.",
    turns=["Write a function.", "This is wrong. Try again."],
)


@pytest.mark.asyncio
async def test_run_profile_returns_one_qa_per_question():
    with patch("core.models.profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client()
        result = await run_profile("test-model", SINGLE_TURN_QUESTIONS)

    assert len(result) == 2
    assert all(isinstance(qa, QuestionAnswer) for qa in result)


@pytest.mark.asyncio
async def test_run_profile_single_turn_answer():
    with patch("core.models.profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client(answer="I am a model.")
        result = await run_profile("test-model", SINGLE_TURN_QUESTIONS)

    assert result[0].answer == "I am a model."
    assert result[0].turns == ["Introduce yourself."]
    assert result[0].responses == ["I am a model."]
    assert result[0].question_id == "q1"


@pytest.mark.asyncio
async def test_run_profile_multi_turn_captures_all_responses():
    mock_client = _make_mock_client(answer="Response to turn.")
    with patch("core.models.profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        result = await run_profile("test-model", [MULTI_TURN_QUESTION])

    assert len(result) == 1
    qa = result[0]
    assert qa.turns == ["Write a function.", "This is wrong. Try again."]
    assert len(qa.responses) == 2
    assert qa.answer == "Response to turn."


@pytest.mark.asyncio
async def test_run_profile_calls_on_progress_before_each_llm_call():
    call_order = []

    def on_progress(current, total, label):
        call_order.append(("progress", current, label))

    mock_response = MagicMock()
    mock_response.choices[0].message.content = "Test answer"
    mock_client = AsyncMock()

    async def tracked_create(*args, **kwargs):
        call_order.append(("llm_call",))
        return mock_response

    mock_client.chat.completions.create.side_effect = tracked_create

    with patch("core.models.profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        await run_profile("test-model", SINGLE_TURN_QUESTIONS, on_progress=on_progress)

    assert call_order[0] == ("progress", 1, "Intro")
    assert call_order[1] == ("llm_call",)
    assert call_order[2] == ("progress", 2, "Design")
    assert call_order[3] == ("llm_call",)


@pytest.mark.asyncio
async def test_run_profile_works_without_on_progress():
    with patch("core.models.profile.services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client()
        result = await run_profile("test-model", SINGLE_TURN_QUESTIONS)

    assert len(result) == 2
```

- [ ] **Step 5: Write tests/core/models/profile/test_schemas.py**

`apps/backend/tests/core/models/profile/test_schemas.py`:
```python
from core.models.profile.schemas import (
    Observation,
    QuestionAnswer,
    OllamaModelInfo,
    ModelCard,
    HuggingFaceData,
    ModelInfo,
    ProfileMetadata,
    Profile,
)


def test_question_answer_construction():
    qa = QuestionAnswer(question_id="q1", question="What are you?", answer="I am a model.")
    assert qa.question == "What are you?"
    assert qa.answer == "I am a model."
    assert qa.question_id == "q1"
    assert qa.turns is None
    assert qa.responses is None


def test_question_answer_with_turns():
    qa = QuestionAnswer(
        question_id="q5",
        question="Try again.",
        answer="Here is a revised answer.",
        turns=["Write a function.", "Try again."],
        responses=["def foo(): pass", "def foo(): return 42"],
    )
    assert len(qa.turns) == 2
    assert len(qa.responses) == 2


def test_ollama_model_info_fields():
    info = OllamaModelInfo(
        name="llama3:8b",
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    assert info.name == "llama3:8b"
    assert info.digest == "sha256:abc123"
    assert info.family == "llama"
    assert info.context_length == 8192


def test_ollama_model_info_nullable_fields():
    info = OllamaModelInfo(
        name="llama3:8b",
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
        name="llama3:8b",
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
        name="llama3:8b",
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    model_info = ModelInfo(ollama=ollama, huggingface=None)
    qa = QuestionAnswer(question_id="q1", question="What are you?", answer="A model.")
    obs = Observation(
        question_id="q1",
        question_label="Self-introduction",
        observation="The model introduced itself clearly.",
        tendency_tags=["direct"],
    )
    metadata = ProfileMetadata(
        model="llama3:8b",
        digest="sha256:abc123",
        question_set_version="v1",
        generated_at="2026-05-17T00:00:00+00:00",
    )
    profile = Profile(
        headline="A direct, no-nonsense model.",
        observations=[obs],
        model_info=model_info,
        qa=[qa],
        metadata=metadata,
    )
    assert profile.metadata.model == "llama3:8b"
    assert len(profile.qa) == 1
    assert profile.headline == "A direct, no-nonsense model."
    assert len(profile.observations) == 1


def test_questions_importable():
    from core.models.profile.questions import QUESTIONS, QUESTION_SET_VERSION
    assert len(QUESTIONS) == 5
    assert isinstance(QUESTION_SET_VERSION, str)
    assert len(QUESTION_SET_VERSION) == 64  # sha256 hex
```

- [ ] **Step 6: Commit new tests**

```bash
git add apps/backend/tests/api/ apps/backend/tests/core/
git commit -m "chore(restructure): add tests mirroring new api/ and core/ structure"
```

---

### Task 9: Run tests against new structure

- [ ] **Step 1: Run the new test suite**

```bash
cd apps/backend && source venv/bin/activate && python -m pytest tests/api/ tests/core/ -v
```

Expected: 35 tests pass (same count as baseline).

- [ ] **Step 2: Verify app imports correctly**

```bash
cd apps/backend && source venv/bin/activate && python -c "from main import app; print('OK')"
```

Expected: `OK`

---

### Task 10: Delete old models/ directory and old test files

Only run this after Task 9 passes fully.

- [ ] **Step 1: Delete old source files**

```bash
rm -rf apps/backend/models/
```

- [ ] **Step 2: Delete old test files**

```bash
rm -rf apps/backend/tests/models/
```

- [ ] **Step 3: Run full test suite to confirm nothing broke**

```bash
cd apps/backend && source venv/bin/activate && python -m pytest tests/ -q
```

Expected: 35 passed.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore(restructure): remove old models/ source and test directories"
```

---

### Task 11: Final verification

- [ ] **Step 1: Verify final directory structure**

```bash
find apps/backend/api apps/backend/core -type f | sort
```

Expected output (13 source files):
```
apps/backend/api/__init__.py
apps/backend/api/models/__init__.py
apps/backend/api/models/router.py
apps/backend/core/__init__.py
apps/backend/core/models/__init__.py
apps/backend/core/models/integrations/__init__.py
apps/backend/core/models/integrations/huggingface.py
apps/backend/core/models/integrations/ollama.py
apps/backend/core/models/profile/__init__.py
apps/backend/core/models/profile/questions.py
apps/backend/core/models/profile/schemas.py
apps/backend/core/models/profile/services/__init__.py
apps/backend/core/models/profile/services/cache.py
apps/backend/core/models/profile/services/observer.py
apps/backend/core/models/profile/services/output.py
apps/backend/core/models/profile/services/profiler.py
```

- [ ] **Step 2: Confirm old models/ is gone**

```bash
ls apps/backend/models/ 2>&1
```

Expected: `No such file or directory`

- [ ] **Step 3: Full test run**

```bash
cd apps/backend && source venv/bin/activate && python -m pytest tests/ -v
```

Expected: 35 passed, 0 failed.
