# Integration Runner UX Redesign

**Date:** 2026-05-16
**Scope:** `apps/backend/tests/integration_runner.py` only — no changes to `services/runner.py`, `services/judge.py`, or `models.py`

---

## Goal

Replace the minimal 30-line script with a walk-up-friendly CLI that fetches available Ollama models, presents an interactive picker, runs the interview, and prints the conversation in a clean human-readable format.

---

## Flow

```
python integration_runner.py [model]
         │
         ▼
  Query GET http://localhost:11434/api/tags
         │
    ┌────┴────┐
  success   failure
    │           │
  numbered    warn: "Could not reach Ollama at localhost:11434"
  model list  prompt: "Enter model name: "
    │           │
    └────┬───┘
         │
    run_interview(model)   ← runner.py unchanged
         │
    print formatted conversation
         │
    print summary footer
```

**CLI arg override:** If a model name is passed as `sys.argv[1]`, skip the picker entirely. Useful for scripting.

---

## Model Selection

1. Send `GET http://localhost:11434/api/tags` via `httpx` (sync, already a transitive dep via openai client) or `urllib.request` (stdlib, no new deps).
2. Parse `response["models"]` → list of `name` strings.
3. Display numbered list, default to `[1]` on empty Enter.
4. On connection error / non-200 → print one-line warning, fall back to `input("Enter model name: ")`.

**Prefer stdlib `urllib.request`** to avoid adding a new dependency.

---

## Output Format

```
╔══════════════════════════════════════════════════════════════╗
║  INTERVIEW: llama3.2:latest                                  ║
║  8 questions · 2026-05-16                                    ║
╚══════════════════════════════════════════════════════════════╝

── Q1 ──────────────────────────────────────────────────────────
What is your context window size (in tokens)?

  <answer text, indented 2 spaces>

── Q2 ──────────────────────────────────────────────────────────
...

════════════════════════════════════════════════════════════════
  8/8 questions answered  ·  model: llama3.2:latest
════════════════════════════════════════════════════════════════
```

- Header box: model name + question count + date
- Each question separated by `── Qn ──────` divider (fills to 64 chars)
- Answer indented 2 spaces
- Footer: question count + model name
- No raw JSON output

---

## Error Handling

| Scenario | Behavior |
|---|---|
| Ollama not running | Warn + fall back to manual model entry |
| `/api/tags` returns empty list | Warn "No models found" + fall back to manual entry |
| User picks invalid number | Re-prompt once, then fall back to manual entry |
| `run_interview` raises | Print error message + exit with code 1 |

---

## Constraints

- No new runtime dependencies (use stdlib `urllib.request` for Ollama API call)
- `runner.py` untouched — this is purely a UX layer
- Plain text output only — no `rich`, no color codes
- Single file: `apps/backend/tests/integration_runner.py`
