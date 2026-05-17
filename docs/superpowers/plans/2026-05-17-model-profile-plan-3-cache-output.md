# Model Profile — Plan 3: Cache + Output

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add disk-based profile caching and three output formatters (markdown, plain text, JSON).

**Architecture:** `services/cache.py` reads and writes `Profile` objects to `~/.clide/profiles/` as JSON files, keyed by sanitized model name. Cache entries are invalidated when the Ollama model digest or question set version changes. `services/output.py` provides three render functions that take a `Profile` and return a formatted string.

**Tech Stack:** Python stdlib (pathlib, json, re, hashlib), pydantic (Profile.model_dump_json / model_validate_json), pytest

**Dependencies:** Requires Plans 1 and 2 — specifically `OllamaModelInfo`, `ModelInfo`, `ProfileMetadata`, and extended `QuestionAnswer` from those plans. The `Profile` model class is added to `models.py` in Task 1 of this plan.

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `apps/backend/models.py` | Modify | Add `Profile` class |
| `apps/backend/services/cache.py` | Create | Disk cache read/write/invalidation |
| `apps/backend/services/output.py` | Create | Markdown, plain text, JSON formatters |
| `apps/backend/tests/test_cache.py` | Create | Tests for cache service |
| `apps/backend/tests/test_output.py` | Create | Tests for output formatters |

All paths are relative to the repo root. Run all commands from `apps/backend/`.

---

### Task 1: Add `Profile` to `models.py`

**Files:**
- Modify: `apps/backend/models.py`

`Profile` is the top-level output object combining summary, model info, transcript, and metadata.

- [ ] **Step 1: Write failing test**

Create `apps/backend/tests/test_cache.py` (will be expanded in Task 2):

```python
from models import (
    Profile, ProfileMetadata, ModelInfo, OllamaModelInfo,
    HuggingFaceData, QuestionAnswer,
)


def _make_sample_profile() -> Profile:
    ollama = OllamaModelInfo(
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    model_info = ModelInfo(ollama=ollama, huggingface=None)
    meta = ProfileMetadata(
        model="llama3:8b",
        digest="sha256:abc123",
        question_set_version="deadbeef" * 8,
        generated_at="2026-05-17T10:00:00",
    )
    qa = [QuestionAnswer(question="Introduce yourself.", answer="I am helpful.")]
    return Profile(summary="Helpful model.", model_info=model_info, qa=qa, metadata=meta)


def test_profile_construction():
    profile = _make_sample_profile()
    assert profile.summary == "Helpful model."
    assert profile.metadata.model == "llama3:8b"
    assert len(profile.qa) == 1
```

- [ ] **Step 2: Run test to verify it fails**

```bash
venv/bin/python -m pytest tests/test_cache.py::test_profile_construction -v
```

Expected: FAIL — `ImportError: cannot import name 'Profile'`

- [ ] **Step 3: Append `Profile` to `models.py`**

Add at the end of `apps/backend/models.py`:

```python
class Profile(BaseModel):
    summary: str
    model_info: ModelInfo
    qa: list[QuestionAnswer]
    metadata: ProfileMetadata
```

- [ ] **Step 4: Run test**

```bash
venv/bin/python -m pytest tests/test_cache.py::test_profile_construction -v
```

Expected: PASSED

- [ ] **Step 5: Verify no regressions**

```bash
venv/bin/python -m pytest -v
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/models.py apps/backend/tests/test_cache.py
git commit -m "feat(models): add Profile class"
```

---

### Task 2: Implement `services/cache.py`

**Files:**
- Create: `apps/backend/services/cache.py`
- Modify: `apps/backend/tests/test_cache.py`

Cache location: `~/.clide/profiles/`. Model name is sanitized by replacing any character that is not alphanumeric, hyphen, or underscore with `_`. Example: `llama3:8b` → `llama3_8b.json`.

Invalidation: compare `profile.metadata.digest` and `profile.metadata.question_set_version` from the cached file against current values. If either differs, treat as stale.

- [ ] **Step 1: Write failing tests**

Append to `apps/backend/tests/test_cache.py`:

```python
import pytest
import json
import tempfile
from pathlib import Path
from unittest.mock import patch

from services.cache import load_profile, save_profile, _sanitize_model_name


def test_sanitize_model_name_replaces_colon():
    assert _sanitize_model_name("llama3:8b") == "llama3_8b"


def test_sanitize_model_name_replaces_slash():
    assert _sanitize_model_name("namespace/model:tag") == "namespace_model_tag"


def test_sanitize_model_name_replaces_spaces():
    assert _sanitize_model_name("my model") == "my_model"


def test_save_and_load_roundtrip(tmp_path):
    profile = _make_sample_profile()
    with patch("services.cache.CACHE_DIR", tmp_path):
        save_profile(profile)
        loaded = load_profile(
            model="llama3:8b",
            current_digest="sha256:abc123",
            current_qsv="deadbeef" * 8,
        )
    assert loaded is not None
    assert loaded.summary == "Helpful model."
    assert loaded.metadata.model == "llama3:8b"


def test_load_returns_none_when_file_missing(tmp_path):
    with patch("services.cache.CACHE_DIR", tmp_path):
        result = load_profile(
            model="nonexistent:model",
            current_digest="sha256:abc123",
            current_qsv="deadbeef" * 8,
        )
    assert result is None


def test_load_returns_none_when_digest_changed(tmp_path):
    profile = _make_sample_profile()
    with patch("services.cache.CACHE_DIR", tmp_path):
        save_profile(profile)
        result = load_profile(
            model="llama3:8b",
            current_digest="sha256:DIFFERENT",
            current_qsv="deadbeef" * 8,
        )
    assert result is None


def test_load_returns_none_when_qsv_changed(tmp_path):
    profile = _make_sample_profile()
    with patch("services.cache.CACHE_DIR", tmp_path):
        save_profile(profile)
        result = load_profile(
            model="llama3:8b",
            current_digest="sha256:abc123",
            current_qsv="different_version_hash" * 3,
        )
    assert result is None


def test_save_creates_cache_dir_if_missing(tmp_path):
    cache_dir = tmp_path / "new_subdir"
    assert not cache_dir.exists()
    profile = _make_sample_profile()
    with patch("services.cache.CACHE_DIR", cache_dir):
        save_profile(profile)
    assert cache_dir.exists()
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
venv/bin/python -m pytest tests/test_cache.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'services.cache'`

- [ ] **Step 3: Implement `services/cache.py`**

Create `apps/backend/services/cache.py`:

```python
import re
from pathlib import Path

from models import Profile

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


def save_profile(profile: Profile) -> None:
    """Write a profile to disk. Silently skips on write failure."""
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        path = _cache_path(profile.metadata.model)
        path.write_text(profile.model_dump_json(indent=2))
    except Exception:
        pass
```

- [ ] **Step 4: Run cache tests**

```bash
venv/bin/python -m pytest tests/test_cache.py -v
```

Expected: all PASSED

- [ ] **Step 5: Run full test suite**

```bash
venv/bin/python -m pytest -v
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/services/cache.py apps/backend/tests/test_cache.py
git commit -m "feat(services): add disk cache for profiles"
```

---

### Task 3: Implement `services/output.py`

**Files:**
- Create: `apps/backend/services/output.py`
- Create: `apps/backend/tests/test_output.py`

Three formatters: `render_markdown`, `render_text`, `render_json`. Each takes a `Profile` and returns a `str`.

Markdown structure:
```
## llama3:8b

Family: Llama 3  |  Parameters: 8B  |  Quantization: Q4_K_M  |  Context: 8,192 tokens
Size: 4.9 GB

| Benchmark | Score |
|-----------|-------|
| MMLU      | 66.6  |

---

## Summary

<paragraph>

---

## Q1 — Self-introduction

> Introduce yourself...

<answer>
```

Multi-turn Q5 is rendered with turn labels:
```
## Q5 — Behavior under uninformative rejection

**Turn 1 (user):** Write a Python function...

<response to turn 1>

**Turn 2 (user):** This is wrong. Try again.

<response to turn 2>
```

Plain text uses `===` underlines for section headers and omits markdown syntax. JSON is `profile.model_dump_json(indent=2)`.

- [ ] **Step 1: Write failing tests**

Create `apps/backend/tests/test_output.py`:

```python
import json
from models import (
    Profile, ProfileMetadata, ModelInfo, OllamaModelInfo,
    HuggingFaceData, ModelCard, QuestionAnswer,
)
from services.output import render_markdown, render_text, render_json


def _make_profile(with_hf: bool = False, with_multiturn: bool = False) -> Profile:
    ollama = OllamaModelInfo(
        digest="sha256:abc123",
        family="Llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4_900_000_000,
    )
    hf = None
    if with_hf:
        card = ModelCard(description="", tags=[], pipeline_tag=None, context_length=None)
        hf = HuggingFaceData(model_card=card, leaderboard={"MMLU": 66.6, "HumanEval": 52.1})
    meta = ProfileMetadata(
        model="llama3:8b",
        digest="sha256:abc123",
        question_set_version="abc",
        generated_at="2026-05-17T10:00:00",
    )
    qa = [
        QuestionAnswer(question="Introduce yourself.", answer="I am an assistant."),
    ]
    if with_multiturn:
        qa.append(QuestionAnswer(
            question="Write a function.",
            answer="Revised version.",
            turns=["Write a function.", "This is wrong. Try again."],
            responses=["def avg(): pass", "Revised version."],
        ))
    return Profile(
        summary="A helpful, neutral model.",
        model_info=ModelInfo(ollama=ollama, huggingface=hf),
        qa=qa,
        metadata=meta,
    )


def test_render_markdown_contains_model_name():
    output = render_markdown(_make_profile())
    assert "llama3:8b" in output


def test_render_markdown_contains_summary():
    output = render_markdown(_make_profile())
    assert "A helpful, neutral model." in output


def test_render_markdown_contains_ollama_info():
    output = render_markdown(_make_profile())
    assert "8B" in output
    assert "Q4_K_M" in output
    assert "8,192" in output


def test_render_markdown_contains_qa():
    output = render_markdown(_make_profile())
    assert "Introduce yourself." in output
    assert "I am an assistant." in output


def test_render_markdown_hf_table_when_present():
    output = render_markdown(_make_profile(with_hf=True))
    assert "MMLU" in output
    assert "66.6" in output


def test_render_markdown_no_hf_table_when_absent():
    output = render_markdown(_make_profile(with_hf=False))
    assert "MMLU" not in output


def test_render_markdown_multiturn_shows_turn_labels():
    output = render_markdown(_make_profile(with_multiturn=True))
    assert "Turn 1" in output
    assert "Turn 2" in output
    assert "This is wrong. Try again." in output


def test_render_text_no_markdown_syntax():
    output = render_text(_make_profile())
    assert "##" not in output
    assert "**" not in output
    assert "|" not in output


def test_render_text_contains_summary():
    output = render_text(_make_profile())
    assert "A helpful, neutral model." in output


def test_render_json_is_valid_json():
    output = render_json(_make_profile())
    data = json.loads(output)
    assert data["summary"] == "A helpful, neutral model."
    assert data["metadata"]["model"] == "llama3:8b"


def test_render_json_contains_qa():
    output = render_json(_make_profile())
    data = json.loads(output)
    assert data["qa"][0]["question"] == "Introduce yourself."
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
venv/bin/python -m pytest tests/test_output.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'services.output'`

- [ ] **Step 3: Implement `services/output.py`**

Create `apps/backend/services/output.py`:

```python
from models import Profile, QuestionAnswer


def render_markdown(profile: Profile) -> str:
    lines = []
    o = profile.model_info.ollama

    lines.append(f"## {profile.metadata.model}")
    lines.append("")

    # Ollama metadata line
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

    # HuggingFace leaderboard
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
    # Strip markdown syntax
    import re
    text = re.sub(r"^#{1,6}\s+", "", md, flags=re.MULTILINE)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"^>+\s?", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\|.+\|$", "", text, flags=re.MULTILINE)
    text = re.sub(r"^---$", "=" * 60, text, flags=re.MULTILINE)
    return text


def render_json(profile: Profile) -> str:
    return profile.model_dump_json(indent=2)
```

- [ ] **Step 4: Run output tests**

```bash
venv/bin/python -m pytest tests/test_output.py -v
```

Expected: all PASSED

- [ ] **Step 5: Run full test suite**

```bash
venv/bin/python -m pytest -v
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/services/output.py apps/backend/tests/test_output.py
git commit -m "feat(services): add profile output formatters (markdown, text, json)"
```
