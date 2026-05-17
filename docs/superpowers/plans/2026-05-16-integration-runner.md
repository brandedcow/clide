# Integration Runner UX Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rewrite `integration_runner.py` with an interactive Ollama model picker and clean human-readable conversation output.

**Architecture:** Single-file rewrite. Three helper functions (`fetch_ollama_models`, `pick_model`, `print_conversation`) are added above `main()`. The `runner.py` service is untouched. No new dependencies — Ollama API call uses stdlib `urllib.request`.

**Tech Stack:** Python 3.11+, stdlib only (`asyncio`, `urllib.request`, `json`, `datetime`, `sys`)

---

## File Map

| Action | Path |
|--------|------|
| Rewrite | `apps/backend/tests/integration_runner.py` |

---

### Task 1: Add `fetch_ollama_models()`

Fetches the list of locally available Ollama models. Returns `None` on any failure so the caller can handle gracefully.

**Files:**
- Modify: `apps/backend/tests/integration_runner.py`

- [ ] **Step 1: Replace the file contents with the new skeleton + `fetch_ollama_models`**

```python
"""
Integration test runner for run_interview against a live Ollama instance.

Usage:
  venv/bin/python tests/integration_runner.py           # interactive model picker
  venv/bin/python tests/integration_runner.py <model>   # skip picker
"""
import asyncio
import datetime
import json
import sys
import urllib.request
import urllib.error

sys.path.insert(0, __file__.rsplit("/tests/", 1)[0])

from services.runner import run_interview

OLLAMA_BASE_URL = "http://localhost:11434"
WIDTH = 64


def fetch_ollama_models() -> list[str] | None:
    """Query Ollama /api/tags. Returns list of model name strings, or None on failure."""
    try:
        url = f"{OLLAMA_BASE_URL}/api/tags"
        with urllib.request.urlopen(url, timeout=3) as resp:
            data = json.loads(resp.read())
            return [m["name"] for m in data.get("models", [])]
    except Exception:
        return None
```

- [ ] **Step 2: Verify the import works**

```bash
cd apps/backend
venv/bin/python -c "from tests.integration_runner import fetch_ollama_models; print('ok')"
```

Expected: `ok` (or a ModuleNotFoundError if running outside backend dir — if so, run as a script instead: `venv/bin/python tests/integration_runner.py` will import fine)

- [ ] **Step 3: Commit**

```bash
git add apps/backend/tests/integration_runner.py
git commit -m "feat(runner): add fetch_ollama_models via stdlib urllib"
```

---

### Task 2: Add `pick_model()`

Interactive numbered list. Defaults to model [1] on empty Enter. Re-prompts once on bad input, then falls back to manual text entry. Falls back to manual entry if Ollama unreachable or returns no models.

**Files:**
- Modify: `apps/backend/tests/integration_runner.py` (add below `fetch_ollama_models`)

- [ ] **Step 1: Add `pick_model` function**

Add this immediately after `fetch_ollama_models`:

```python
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

- [ ] **Step 2: Smoke-test the picker manually**

With Ollama running:
```bash
cd apps/backend
venv/bin/python tests/integration_runner.py
```
Expected: numbered list of local models, prompt to pick.

With Ollama stopped:
```bash
venv/bin/python tests/integration_runner.py
```
Expected:
```
Warning: Could not reach Ollama at http://localhost:11434
Enter model name: _
```

- [ ] **Step 3: Commit**

```bash
git add apps/backend/tests/integration_runner.py
git commit -m "feat(runner): add interactive Ollama model picker"
```

---

### Task 3: Add `print_conversation()`

Renders the full conversation in structured plain text: header box, per-question dividers with indented answers, footer summary.

**Files:**
- Modify: `apps/backend/tests/integration_runner.py` (add below `pick_model`)

- [ ] **Step 1: Add `print_conversation` function**

Add this immediately after `pick_model`:

```python
def print_conversation(results: list, model: str) -> None:
    """Print interview results in structured plain text."""
    n = len(results)
    date = datetime.date.today().isoformat()

    # Header box
    print()
    print("╔" + "═" * (WIDTH - 2) + "╗")
    print("║" + f"  INTERVIEW: {model}".ljust(WIDTH - 2) + "║")
    print("║" + f"  {n} questions · {date}".ljust(WIDTH - 2) + "║")
    print("╚" + "═" * (WIDTH - 2) + "╝")

    # Questions and answers
    for i, qa in enumerate(results, 1):
        label = f"── Q{i} "
        divider = label + "─" * (WIDTH - len(label))
        print(f"\n{divider}")
        print(qa.question)
        print()
        for line in qa.answer.splitlines():
            print(f"  {line}")

    # Footer
    print()
    print("═" * WIDTH)
    print(f"  {n}/{n} questions answered  ·  model: {model}")
    print("═" * WIDTH)
```

- [ ] **Step 2: Verify box dimensions look right**

Run a quick sanity check:
```bash
cd apps/backend
venv/bin/python -c "
import sys; sys.path.insert(0, '.')
from services.runner import QuestionAnswer  # won't exist — use models
"
```

Actually, test visually by running the full script end-to-end in Task 4. Defer visual verification there.

- [ ] **Step 3: Commit**

```bash
git add apps/backend/tests/integration_runner.py
git commit -m "feat(runner): add structured plain-text conversation formatter"
```

---

### Task 4: Wire `main()` and verify end-to-end

Replace the existing `main()` with the new version that uses `pick_model` and `print_conversation`. CLI arg bypasses the picker for scripting.

**Files:**
- Modify: `apps/backend/tests/integration_runner.py` (replace `main` + `asyncio.run`)

- [ ] **Step 1: Replace `main()` and entry point**

Replace everything from `async def main():` to the end of the file with:

```python
async def main() -> None:
    model = sys.argv[1] if len(sys.argv) > 1 else pick_model()
    print(f"\nRunning interview against: {model}")
    try:
        results = await run_interview(model)
    except Exception as e:
        print(f"\nError: {e}")
        sys.exit(1)
    print_conversation(results, model)


asyncio.run(main())
```

- [ ] **Step 2: Run end-to-end with CLI arg (skip picker)**

```bash
cd apps/backend
venv/bin/python tests/integration_runner.py llama3.2:latest
```

Expected output shape:
```
Running interview against: llama3.2:latest

╔══════════════════════════════════════════════════════════════╗
║  INTERVIEW: llama3.2:latest                                  ║
║  8 questions · 2026-05-16                                    ║
╚══════════════════════════════════════════════════════════════╝

── Q1 ────────────────────────────────────────────────────────
What is your context window size (in tokens)?

  <model answer here>

...

════════════════════════════════════════════════════════════════
  8/8 questions answered  ·  model: llama3.2:latest
════════════════════════════════════════════════════════════════
```

- [ ] **Step 3: Run end-to-end with interactive picker**

```bash
venv/bin/python tests/integration_runner.py
```

Expected: numbered model list → pick → same output as above.

- [ ] **Step 4: Final commit**

```bash
git add apps/backend/tests/integration_runner.py
git commit -m "feat(runner): wire interactive picker and formatter into main"
```
