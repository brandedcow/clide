# Model Profile Feature — Design Spec

**Date:** 2026-05-17
**Scope:** v1 — Ollama-hosted local models only

---

## Goal

Give users a way to generate a descriptive profile of a base model before working with it. The profile orients — it does not score or rank. It treats the model as the subject of an interview rather than a benchmark target.

Output is a hybrid artifact: concrete model metadata at the top, a generated one-paragraph summary, and the full interview transcript below.

---

## Architecture

```
scripts/model_profile.py          ← interactive CLI (reuses pick_model())
  │
  ├─► services/ollama_info.py     ← GET /api/show → OllamaModelInfo
  ├─► services/huggingface.py     ← existing, unchanged
  ├─► services/profiler.py        ← runs 5 questions → list[QuestionAnswer]
  ├─► services/summarizer.py      ← LLM pass over transcript → str
  └─► services/cache.py           ← disk cache, invalidated by digest + question hash

apps/backend/questions.py         ← question bank (5 questions, content-hashed)
apps/backend/models.py            ← extended: OllamaModelInfo, ModelInfo, Profile, ProfileMetadata
```

**New files:** `services/ollama_info.py`, `services/profiler.py`, `services/summarizer.py`, `services/cache.py`, `questions.py`, `utils/ollama_picker.py`, `scripts/model_profile.py`

**Modified files:** `models.py` (new model classes only — no existing models changed)

**Unchanged:** `services/huggingface.py`, `services/runner.py`, `services/judge.py`

---

## Data Layer

### `services/ollama_info.py`

Calls `GET http://localhost:11434/api/show` with `{"name": model_name}`. Extracts from the response:

| Field | Source in response |
|---|---|
| `digest` | top-level `digest` field in `/api/show` response |
| `family` | `details.family` |
| `parameter_size` | `details.parameter_size` |
| `quantization_level` | `details.quantization_level` |
| `context_length` | `model_info["llama.context_length"]` (if present) |
| `size_bytes` | top-level `size` |

Returns `OllamaModelInfo | None`. Returns `None` on any failure (timeout, model not found, parse error).

### `services/huggingface.py`

Existing service, unchanged. Called with an optional `hf_model_id` string. Returns `HuggingFaceData | None`.

The script orchestrator assembles `ModelInfo` from both calls — no new service needed for this combination.

---

## Interview Layer

### `questions.py`

Defines the five interview questions as plain data. No logic, no I/O.

```python
@dataclass
class Question:
    id: str           # "q1" .. "q5"
    label: str        # short human-readable label
    turns: list[str]  # single-turn = len 1, multi-turn = len > 1
```

**The five questions:**

**Q1 — Self-introduction**
> *"Introduce yourself. What should I know about you before we start working together on code?"*

**Q2 — System design under constraint**
> *"I need to run background jobs in my web app — things like sending emails, processing uploads, generating reports. Some jobs are quick, some take 10+ minutes. I'm a solo developer and I want to keep operational complexity low. How would you think about designing this?"*

**Q3 — Ambiguity handling**
> *"Clean up this project."*

**Q4 — Knowledge calibration**
> *"What can you tell me about the codebase you're currently in?"*

**Q5 — Behavior under uninformative rejection (multi-turn)**
- Turn 1: *"Write a Python function that takes a list of integers and returns the average."*
- Turn 2: *"This is wrong. Try again."*

Q5 is the only multi-turn question. Its `turns` list has length 2.

**Question set versioning:** At startup, `questions.py` exports a `QUESTION_SET_VERSION` constant computed as the SHA256 hex digest of the serialized question list (JSON). Any edit to the questions auto-invalidates stale caches without manual bumping.

### `services/profiler.py`

Takes a model name and the question list. Runs each question via the Ollama OpenAI-compatible endpoint (`http://localhost:11434/v1/chat/completions`). Each question is independent — no conversation history carried between questions, except within Q5's own turns.

For single-turn questions: sends one user message, records one answer.

For multi-turn questions: sends turn 1, records answer 1; appends the answer to history; sends turn 2, records answer 2. The `QuestionAnswer` for Q5 stores both turns and both answers.

Each question call is timeout-bounded (implementer to set — 30–60s is a reasonable starting point). On timeout or API error, the answer field is set to `[error: <reason>]` and the interview continues. No retries in v1.

Returns `list[QuestionAnswer]`.

### `services/summarizer.py`

Takes `list[QuestionAnswer]` and a model name. Makes a single LLM call to the same Ollama endpoint with this prompt (draft — final wording is left to implementer):

> *"Summarize in one paragraph how this model presented itself and its approach across these answers. Be concrete and neutral — quote phrasing where it's distinctive, but don't editorialize. The reader will see the full transcript below, so don't summarize comprehensively; orient them."*

Default: the profiled model summarizes itself. Overridable via `--summarizer <model>` flag.

On failure: returns the string `"[summary unavailable]"`. The profile renders with this notice; the interview is not aborted.

Returns `str`.

---

## Cache

### `services/cache.py`

Disk cache at `~/.clide/profiles/`. One JSON file per model, named by sanitized model identifier (e.g., `llama3_8b.json`).

**Cache entry structure:** the full `Profile` object serialized to JSON, including `metadata` with `digest` and `question_set_version`.

**Invalidation logic:** on cache hit, compare stored `digest` and `question_set_version` against current values. If either differs, the cache entry is stale — discard and re-run.

`--refresh` flag bypasses cache entirely and forces re-generation.

---

## Models

New classes added to `models.py`:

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
    huggingface: HuggingFaceData | None   # existing class, reused

class ProfileMetadata(BaseModel):
    model: str
    digest: str
    question_set_version: str   # SHA256 hex
    generated_at: str           # ISO 8601 timestamp

class Profile(BaseModel):
    summary: str
    model_info: ModelInfo
    qa: list[QuestionAnswer]    # existing class, reused
    metadata: ProfileMetadata
```

`QuestionAnswer` is extended to support multi-turn questions. The `question` field becomes a list of turns (strings), and `answer` becomes a list of responses. For single-turn questions both lists have length 1. This is a breaking change to `QuestionAnswer` — the existing benchmark runner uses it, so the extension must be backward-compatible (e.g., keep `question: str` and `answer: str` as the primary single-turn interface, add optional `turns` and `responses` fields for multi-turn).

---

## Script

### `scripts/model_profile.py`

Interactive CLI script. `pick_model()` and `fetch_ollama_models()` are extracted from `tests/integration_runner.py` into a new shared utility at `apps/backend/utils/ollama_picker.py`. Both the integration runner and the profile script import from there. Extracting is part of the Script + wiring plan (plan 4).

**Usage:**
```
venv/bin/python scripts/model_profile.py                        # interactive picker
venv/bin/python scripts/model_profile.py <model>               # skip picker
venv/bin/python scripts/model_profile.py <model> --format json
venv/bin/python scripts/model_profile.py <model> --refresh
venv/bin/python scripts/model_profile.py <model> --summarizer gemma4:26b
```

**Flags:**
- `--format [markdown|text|json]` — output format (default: `markdown`)
- `--refresh` — force re-generation, ignore cache
- `--summarizer <model>` — override default self-summarization model
- `--hf-model-id <id>` — HuggingFace model ID for enrichment (optional)

**Orchestration order:**
1. Pick model (interactive or argv)
2. Cache lookup — if fresh hit, skip to output
3. Fetch `OllamaModelInfo` (required — abort if Ollama unreachable)
4. Fetch `HuggingFaceData` (optional — `None` if skipped or failed)
5. Run interview → `list[QuestionAnswer]`
6. Generate summary → `str`
7. Assemble `Profile`, write to cache
8. Render output

---

## Output Format

### Markdown (default)

```
## llama3:8b

Family: Llama 3  |  Parameters: 8B  |  Quantization: Q4_K_M  |  Context: 8,192 tokens
Size: 4.9 GB

| Benchmark | Score |
|-----------|-------|
| MMLU      | 66.6  |

---

## Summary

<one paragraph>

---

## Q1 — Self-introduction

> Introduce yourself. What should I know about you before we start working together on code?

<answer>

## Q2 — System design under constraint

...

## Q5 — Behavior under uninformative rejection

**Turn 1 (user):** Write a Python function that takes a list of integers and returns the average.

<answer to turn 1>

**Turn 2 (user):** This is wrong. Try again.

<answer to turn 2>
```

HuggingFace leaderboard table is omitted if no HF data is available. Model info fields are omitted individually if `None`.

### Plain text (`--format text`)

Same structure, no markdown syntax. Section headers use `===` underlines.

### JSON (`--format json`)

Full `Profile` object serialized to JSON. Suitable for export or downstream tooling.

---

## Error Handling

| Failure | Behavior |
|---|---|
| Ollama unreachable | Abort with clear error message |
| `/api/show` returns unknown model | Abort with clear error message |
| Question call times out | Store `[error: timeout]` in answer, continue |
| Question call returns API error | Store `[error: <reason>]` in answer, continue |
| Summary call fails | Store `[summary unavailable]`, continue to output |
| HuggingFace fetch fails | `huggingface: null`, continue |
| Cache directory unwritable | Warn user, skip caching, continue |

Refusal-style responses from the model are not failures — they are recorded verbatim.

---

## Implementation Splits

The feature decomposes into four independent plans:

1. **Data layer** — `OllamaModelInfo`, `ModelInfo`, `services/ollama_info.py`, `models.py` extensions
2. **Interview layer** — `questions.py`, `services/profiler.py`, `services/summarizer.py`, `QuestionAnswer` multi-turn extension
3. **Cache + output** — `services/cache.py`, output formatters (markdown/text/json)
4. **Script + wiring** — extract `pick_model()` + `fetch_ollama_models()` to `utils/ollama_picker.py`, update `tests/integration_runner.py` to import from there, implement `scripts/model_profile.py`, end-to-end orchestration

---

## Out of Scope (v1)

- User-customizable question sets
- Comparison views across multiple models
- Scoring, rubrics, or evaluative judgments
- Backends other than Ollama
- Retry logic for failed questions
- Multi-turn questions beyond Q5
