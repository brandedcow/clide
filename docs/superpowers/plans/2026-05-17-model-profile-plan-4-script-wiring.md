# Model Profile — Plan 4: Script + Wiring

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract the shared Ollama model picker into a utility module, update the integration runner to use it, and implement the interactive `model_profile.py` CLI script that wires all services into the complete end-to-end feature.

**Architecture:** `utils/ollama_picker.py` holds `fetch_ollama_models()` and `pick_model()` extracted verbatim from `tests/integration_runner.py`. `tests/integration_runner.py` is updated to import from there. `scripts/model_profile.py` uses `argparse` and `asyncio`, calls all four services in order, checks/writes cache, and renders output via `services/output.py`.

**Tech Stack:** Python stdlib (argparse, asyncio, datetime), all services from Plans 1–3

**Dependencies:** Requires Plans 1, 2, and 3 to be complete. All service imports (`ollama_info`, `huggingface`, `profiler`, `summarizer`, `cache`, `output`) must exist before the script can run.

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `apps/backend/utils/__init__.py` | Create | Package marker (empty) |
| `apps/backend/utils/ollama_picker.py` | Create | Shared `fetch_ollama_models`, `pick_model` |
| `apps/backend/tests/integration_runner.py` | Modify | Import picker from `utils.ollama_picker` |
| `apps/backend/scripts/__init__.py` | Create | Package marker (empty) |
| `apps/backend/scripts/model_profile.py` | Create | CLI entrypoint + orchestration |
| `apps/backend/tests/test_ollama_picker.py` | Create | Tests for picker utility |

All paths are relative to the repo root. Run all commands from `apps/backend/`.

---

### Task 1: Extract picker into `utils/ollama_picker.py`

**Files:**
- Create: `apps/backend/utils/__init__.py`
- Create: `apps/backend/utils/ollama_picker.py`
- Create: `apps/backend/tests/test_ollama_picker.py`

The current `tests/integration_runner.py` contains `fetch_ollama_models()` and `pick_model()`. These are extracted verbatim — no behavior changes.

- [ ] **Step 1: Write failing tests for the picker utility**

Create `apps/backend/tests/test_ollama_picker.py`:

```python
import json
from unittest.mock import patch, MagicMock
from io import StringIO

from utils.ollama_picker import fetch_ollama_models, pick_model


def _make_mock_urlopen(models: list[str]):
    body = json.dumps({"models": [{"name": m} for m in models]}).encode()
    mock_resp = MagicMock()
    mock_resp.__enter__ = lambda s: s
    mock_resp.__exit__ = MagicMock(return_value=False)
    mock_resp.read.return_value = body
    return mock_resp


def test_fetch_ollama_models_returns_list():
    mock_resp = _make_mock_urlopen(["llama3:8b", "gemma4:27b"])
    with patch("utils.ollama_picker.urllib.request.urlopen", return_value=mock_resp):
        result = fetch_ollama_models()
    assert result == ["llama3:8b", "gemma4:27b"]


def test_fetch_ollama_models_returns_none_on_failure():
    with patch("utils.ollama_picker.urllib.request.urlopen", side_effect=Exception("refused")):
        result = fetch_ollama_models()
    assert result is None


def test_pick_model_returns_first_on_empty_input(monkeypatch):
    mock_resp = _make_mock_urlopen(["llama3:8b", "gemma4:27b"])
    with patch("utils.ollama_picker.urllib.request.urlopen", return_value=mock_resp):
        monkeypatch.setattr("builtins.input", lambda _: "")
        result = pick_model()
    assert result == "llama3:8b"


def test_pick_model_returns_selected_by_index(monkeypatch):
    mock_resp = _make_mock_urlopen(["llama3:8b", "gemma4:27b"])
    with patch("utils.ollama_picker.urllib.request.urlopen", return_value=mock_resp):
        monkeypatch.setattr("builtins.input", lambda _: "2")
        result = pick_model()
    assert result == "gemma4:27b"


def test_pick_model_falls_back_to_manual_entry_when_no_models(monkeypatch):
    mock_resp = _make_mock_urlopen([])
    with patch("utils.ollama_picker.urllib.request.urlopen", return_value=mock_resp):
        monkeypatch.setattr("builtins.input", lambda _: "my-custom-model")
        result = pick_model()
    assert result == "my-custom-model"
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
venv/bin/python -m pytest tests/test_ollama_picker.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'utils'`

- [ ] **Step 3: Create package markers**

```bash
touch apps/backend/utils/__init__.py
touch apps/backend/scripts/__init__.py
```

- [ ] **Step 4: Implement `utils/ollama_picker.py`**

Create `apps/backend/utils/ollama_picker.py` with the exact logic from `tests/integration_runner.py`:

```python
import json
import urllib.request
import urllib.error

OLLAMA_BASE_URL = "http://localhost:11434"


def fetch_ollama_models() -> list[str] | None:
    """Query Ollama /api/tags. Returns list of model name strings, or None on failure."""
    try:
        url = f"{OLLAMA_BASE_URL}/api/tags"
        with urllib.request.urlopen(url, timeout=3) as resp:
            data = json.loads(resp.read())
            return [m["name"] for m in data.get("models", [])]
    except Exception:
        return None


def pick_model() -> str:
    """Interactive Ollama model picker. Falls back to manual entry on failure."""
    models = fetch_ollama_models()

    if models is None:
        print(f"Warning: Could not reach Ollama at {OLLAMA_BASE_URL}")
        return input("Enter model name: ").strip()

    if not models:
        print("Warning: No models found in Ollama")
        return input("Enter model name: ").strip()

    print("\nAvailable models:")
    for i, name in enumerate(models, 1):
        print(f"  [{i}] {name}")

    raw = input(f"\n  Pick a model (or press Enter for [1]): ").strip()

    if not raw:
        return models[0]

    try:
        idx = int(raw)
        if 1 <= idx <= len(models):
            return models[idx - 1]
    except ValueError:
        pass

    # Invalid input — re-prompt once
    print("  Invalid selection.")
    return input("  Enter model name: ").strip()
```

- [ ] **Step 5: Run picker tests**

```bash
venv/bin/python -m pytest tests/test_ollama_picker.py -v
```

Expected: all PASSED

- [ ] **Step 6: Commit**

```bash
git add apps/backend/utils/__init__.py apps/backend/utils/ollama_picker.py apps/backend/scripts/__init__.py apps/backend/tests/test_ollama_picker.py
git commit -m "feat(utils): extract ollama model picker into shared utility"
```

---

### Task 2: Update `tests/integration_runner.py` to use the utility

**Files:**
- Modify: `apps/backend/tests/integration_runner.py`

Replace the two inline functions with imports from `utils.ollama_picker`. The script behavior is unchanged — this is a pure refactor.

- [ ] **Step 1: Verify current integration runner still works (manually)**

```bash
venv/bin/python tests/integration_runner.py --help 2>/dev/null || echo "(no --help flag, expected)"
```

Note: `integration_runner.py` is a script, not a test. This step just confirms the file is syntactically valid before we edit it.

```bash
venv/bin/python -c "import ast; ast.parse(open('tests/integration_runner.py').read()); print('syntax OK')"
```

Expected: `syntax OK`

- [ ] **Step 2: Edit `tests/integration_runner.py`**

Remove the `fetch_ollama_models` and `pick_model` function definitions and replace the import block at the top with:

```python
"""
Integration test runner for run_interview against a live Ollama instance.

Usage:
  venv/bin/python tests/integration_runner.py           # interactive model picker
  venv/bin/python tests/integration_runner.py <model>   # skip picker
"""
import asyncio
import datetime
import sys

sys.path.insert(0, __file__.rsplit("/tests/", 1)[0])

from services.runner import run_interview
from utils.ollama_picker import pick_model
```

And remove the `fetch_ollama_models` and `pick_model` function bodies (lines 23–64 in the original file — they are replaced by the single import above).

The `print_conversation` function and `main` function remain unchanged.

- [ ] **Step 3: Verify syntax after edit**

```bash
venv/bin/python -c "import ast; ast.parse(open('tests/integration_runner.py').read()); print('syntax OK')"
```

Expected: `syntax OK`

- [ ] **Step 4: Run full test suite**

```bash
venv/bin/python -m pytest -v
```

Expected: all tests pass (integration_runner.py is not a test file, so pytest ignores it).

- [ ] **Step 5: Commit**

```bash
git add apps/backend/tests/integration_runner.py
git commit -m "refactor(tests): import pick_model from utils.ollama_picker"
```

---

### Task 3: Implement `scripts/model_profile.py`

**Files:**
- Create: `apps/backend/scripts/model_profile.py`

This script is the CLI entrypoint. It orchestrates all services in the order defined in the spec. It is async (uses `asyncio.run(main())`). Flags are parsed with `argparse`.

**Orchestration order:**
1. Parse args, pick model
2. Fetch `OllamaModelInfo` — abort with message if `None` (Ollama unreachable or model not found)
3. Cache lookup using model digest + `QUESTION_SET_VERSION` — if hit, skip to render
4. Fetch `HuggingFaceData` (optional, skip if `--hf-model-id` not provided)
5. Run interview via `profiler.run_profile`
6. Generate summary via `summarizer.generate_summary` (uses `--summarizer` model or profiled model)
7. Assemble `Profile` with `ProfileMetadata`, write to cache
8. Render and print output

- [ ] **Step 1: Write a smoke-test for the script's argument parser**

Create `apps/backend/tests/test_model_profile_script.py`:

```python
import sys
from unittest.mock import patch
import pytest


def test_script_imports_cleanly():
    """The script module should import without side effects."""
    # We patch sys.argv to prevent argparse from reading test runner args
    with patch("sys.argv", ["model_profile.py", "llama3:8b"]):
        import importlib
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            "model_profile",
            "scripts/model_profile.py",
        )
        mod = importlib.util.module_from_spec(spec)
        # Do not exec — just verify spec loads without error
        assert spec is not None


def test_build_parser_accepts_format_flag():
    with patch("sys.argv", ["model_profile.py"]):
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            "model_profile",
            "scripts/model_profile.py",
        )
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

    parser = mod.build_parser()
    args = parser.parse_args(["llama3:8b", "--format", "json"])
    assert args.format == "json"
    assert args.model == "llama3:8b"


def test_build_parser_accepts_refresh_flag():
    import importlib.util
    spec = importlib.util.spec_from_file_location(
        "model_profile",
        "scripts/model_profile.py",
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    parser = mod.build_parser()
    args = parser.parse_args(["llama3:8b", "--refresh"])
    assert args.refresh is True


def test_build_parser_defaults():
    import importlib.util
    spec = importlib.util.spec_from_file_location(
        "model_profile",
        "scripts/model_profile.py",
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    parser = mod.build_parser()
    args = parser.parse_args(["llama3:8b"])
    assert args.format == "markdown"
    assert args.refresh is False
    assert args.summarizer is None
    assert args.hf_model_id is None
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
venv/bin/python -m pytest tests/test_model_profile_script.py::test_build_parser_accepts_format_flag -v
```

Expected: FAIL — `FileNotFoundError` or `ModuleNotFoundError` for `scripts/model_profile.py`

- [ ] **Step 3: Implement `scripts/model_profile.py`**

Create `apps/backend/scripts/model_profile.py`:

```python
"""
Model profile script — generates a descriptive profile of an Ollama-hosted model.

Usage:
  venv/bin/python scripts/model_profile.py                          # interactive picker
  venv/bin/python scripts/model_profile.py <model>                 # skip picker
  venv/bin/python scripts/model_profile.py <model> --format json
  venv/bin/python scripts/model_profile.py <model> --refresh
  venv/bin/python scripts/model_profile.py <model> --summarizer gemma4:26b
  venv/bin/python scripts/model_profile.py <model> --hf-model-id meta-llama/Llama-3-8B
"""
import argparse
import asyncio
import datetime
import sys

sys.path.insert(0, __file__.rsplit("/scripts/", 1)[0])

from questions import QUESTIONS, QUESTION_SET_VERSION
from services.cache import load_profile, save_profile
from services.huggingface import fetch_hf_data
from services.ollama_info import fetch_ollama_info
from services.output import render_json, render_markdown, render_text
from services.profiler import run_profile
from services.summarizer import generate_summary
from models import ModelInfo, Profile, ProfileMetadata
from utils.ollama_picker import pick_model


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Generate a descriptive profile of an Ollama-hosted model."
    )
    parser.add_argument(
        "model",
        nargs="?",
        default=None,
        help="Model name (e.g. llama3:8b). Omit for interactive picker.",
    )
    parser.add_argument(
        "--format",
        choices=["markdown", "text", "json"],
        default="markdown",
        help="Output format (default: markdown)",
    )
    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Force regeneration, ignoring cached profile.",
    )
    parser.add_argument(
        "--summarizer",
        default=None,
        metavar="MODEL",
        help="Model to use for summary generation (default: same as profiled model).",
    )
    parser.add_argument(
        "--hf-model-id",
        default=None,
        metavar="HF_ID",
        help="HuggingFace model ID for enrichment (e.g. meta-llama/Llama-3-8B).",
    )
    return parser


async def main() -> None:
    parser = build_parser()
    args = parser.parse_args()

    model = args.model or pick_model()
    if not model:
        print("Error: no model selected.", file=sys.stderr)
        sys.exit(1)

    # Fetch Ollama model info — required
    ollama_info = await fetch_ollama_info(model)
    if ollama_info is None:
        print(
            f"Error: could not fetch model info for '{model}'. "
            "Is Ollama running and is the model pulled?",
            file=sys.stderr,
        )
        sys.exit(1)

    # Cache check
    if not args.refresh:
        cached = load_profile(
            model=model,
            current_digest=ollama_info.digest,
            current_qsv=QUESTION_SET_VERSION,
        )
        if cached is not None:
            print(_render(cached, args.format))
            return

    # HuggingFace enrichment (optional)
    hf_data = None
    if args.hf_model_id:
        hf_data = await fetch_hf_data(args.hf_model_id)

    model_info = ModelInfo(ollama=ollama_info, huggingface=hf_data)

    # Run interview
    print(f"Profiling {model}...", file=sys.stderr)
    qa_list = await run_profile(model, QUESTIONS)

    # Generate summary
    summarizer_model = args.summarizer or model
    summary = await generate_summary(qa_list, summarizer_model)

    # Assemble and cache profile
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

    print(_render(profile, args.format))


def _render(profile: Profile, fmt: str) -> str:
    if fmt == "json":
        return render_json(profile)
    if fmt == "text":
        return render_text(profile)
    return render_markdown(profile)


if __name__ == "__main__":
    asyncio.run(main())
```

- [ ] **Step 4: Run parser tests**

```bash
venv/bin/python -m pytest tests/test_model_profile_script.py -v
```

Expected: all PASSED

- [ ] **Step 5: Run full test suite**

```bash
venv/bin/python -m pytest -v
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/scripts/model_profile.py apps/backend/tests/test_model_profile_script.py
git commit -m "feat(scripts): add model_profile interactive CLI"
```

---

### Task 4: End-to-end smoke test (manual)

This task requires a live Ollama instance. It verifies the full pipeline works against a real model.

- [ ] **Step 1: Confirm Ollama is running**

```bash
curl -s http://localhost:11434/api/tags | python3 -m json.tool | head -20
```

Expected: JSON response listing available models.

- [ ] **Step 2: Run profile in JSON mode for easy inspection**

```bash
venv/bin/python scripts/model_profile.py llama3:8b --format json 2>/dev/null
```

Expected: valid JSON printed to stdout with keys `summary`, `model_info`, `qa`, `metadata`.

Verify:
- `model_info.ollama.digest` is a non-empty string
- `model_info.ollama.family` is set
- `qa` has 5 entries
- `qa[4].turns` has length 2 (the multi-turn question)
- `summary` is a non-empty paragraph

- [ ] **Step 3: Run profile in markdown mode**

```bash
venv/bin/python scripts/model_profile.py llama3:8b --format markdown 2>/dev/null
```

Expected: markdown output with model header, summary section, and 5 Q sections.

- [ ] **Step 4: Verify cache hit on second run**

```bash
# Second run should complete without "Profiling..." message on stderr
venv/bin/python scripts/model_profile.py llama3:8b --format markdown 2>&1 | grep "Profiling"
```

Expected: no "Profiling" line — output came from cache.

- [ ] **Step 5: Verify --refresh bypasses cache**

```bash
venv/bin/python scripts/model_profile.py llama3:8b --refresh --format json 2>&1 | grep "Profiling"
```

Expected: `Profiling llama3:8b...` — cache was bypassed.

- [ ] **Step 6: Final commit**

```bash
git add .
git commit -m "chore: verified model_profile end-to-end against live Ollama"
```
