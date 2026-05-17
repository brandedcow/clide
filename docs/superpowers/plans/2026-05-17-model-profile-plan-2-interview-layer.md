# Model Profile — Plan 2: Interview Layer

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the question bank, interview runner, and summarizer service. Extend `QuestionAnswer` for multi-turn support.

**Architecture:** `questions.py` holds the five questions as plain data and computes a SHA256 version hash. `services/profiler.py` runs each question via the Ollama OpenAI-compat API, handling single-turn and multi-turn (Q5). `services/summarizer.py` makes one LLM call over the completed transcript to produce a summary paragraph. `QuestionAnswer` gains optional `turns`/`responses` fields for multi-turn; all existing usage is backward-compatible.

**Tech Stack:** Python, openai (AsyncOpenAI — same pattern as `services/runner.py`), hashlib, dataclasses, pytest + unittest.mock

**Dependency:** None. This plan is independent of Plan 1.

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `apps/backend/models.py` | Modify | Extend `QuestionAnswer` with optional multi-turn fields; add `ProfileMetadata` |
| `apps/backend/questions.py` | Create | Question bank data + `QUESTION_SET_VERSION` hash |
| `apps/backend/services/profiler.py` | Create | Interview runner (single-turn + multi-turn) |
| `apps/backend/services/summarizer.py` | Create | LLM summary pass over transcript |
| `apps/backend/tests/test_questions.py` | Create | Tests for question bank and version hash |
| `apps/backend/tests/test_profiler.py` | Create | Tests for profiler |
| `apps/backend/tests/test_summarizer.py` | Create | Tests for summarizer |

All paths are relative to the repo root. Run all commands from `apps/backend/`.

---

### Task 1: Extend `QuestionAnswer` and add `ProfileMetadata`

**Files:**
- Modify: `apps/backend/models.py`

`QuestionAnswer` keeps `question: str` and `answer: str` as required fields (backward-compatible). Two optional fields are added: `turns` stores all user turns for multi-turn questions, `responses` stores all model responses. For single-turn questions these are `None`.

For Q5 (multi-turn):
- `question` = first user turn text
- `answer` = last model response
- `turns` = `["Turn 1 text", "Turn 2 text"]`
- `responses` = `["Response to turn 1", "Response to turn 2"]`

Existing code in `runner.py` and `judge.py` only reads `qa.question` and `qa.answer` — no changes needed there.

- [ ] **Step 1: Write failing tests for the extended `QuestionAnswer`**

Create `apps/backend/tests/test_questions.py`:

```python
from models import QuestionAnswer, ProfileMetadata


def test_question_answer_single_turn_backward_compat():
    qa = QuestionAnswer(question="What is 2+2?", answer="4")
    assert qa.question == "What is 2+2?"
    assert qa.answer == "4"
    assert qa.turns is None
    assert qa.responses is None


def test_question_answer_multi_turn():
    qa = QuestionAnswer(
        question="Write a function.",
        answer="Revised answer",
        turns=["Write a function.", "This is wrong. Try again."],
        responses=["def avg(): pass", "Revised answer"],
    )
    assert qa.turns == ["Write a function.", "This is wrong. Try again."]
    assert qa.responses == ["def avg(): pass", "Revised answer"]


def test_profile_metadata_fields():
    meta = ProfileMetadata(
        model="llama3:8b",
        digest="sha256:abc123",
        question_set_version="deadbeef",
        generated_at="2026-05-17T10:00:00",
    )
    assert meta.model == "llama3:8b"
    assert meta.question_set_version == "deadbeef"
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
venv/bin/python -m pytest tests/test_questions.py -v
```

Expected: FAIL — `QuestionAnswer` has no `turns` attribute

- [ ] **Step 3: Extend `models.py`**

In `apps/backend/models.py`, replace:
```python
class QuestionAnswer(BaseModel):
    question: str
    answer: str
```
with:
```python
class QuestionAnswer(BaseModel):
    question: str
    answer: str
    turns: list[str] | None = None
    responses: list[str] | None = None
```

And append to the end of `models.py`:
```python
class ProfileMetadata(BaseModel):
    model: str
    digest: str
    question_set_version: str
    generated_at: str  # ISO 8601
```

- [ ] **Step 4: Run tests**

```bash
venv/bin/python -m pytest tests/test_questions.py -v
```

Expected: 3 PASSED

- [ ] **Step 5: Verify no regressions in existing tests**

```bash
venv/bin/python -m pytest -v
```

Expected: all previously passing tests still pass. The optional new fields do not affect existing `QuestionAnswer(question=..., answer=...)` construction.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/models.py apps/backend/tests/test_questions.py
git commit -m "feat(models): extend QuestionAnswer for multi-turn; add ProfileMetadata"
```

---

### Task 2: Implement `questions.py`

**Files:**
- Create: `apps/backend/questions.py`
- Modify: `apps/backend/tests/test_questions.py`

- [ ] **Step 1: Write failing tests for the question bank**

Append to `apps/backend/tests/test_questions.py`:

```python
from questions import QUESTIONS, QUESTION_SET_VERSION, Question
import hashlib
import json
from dataclasses import asdict


def test_questions_has_five_entries():
    assert len(QUESTIONS) == 5


def test_questions_are_question_instances():
    from questions import Question
    assert all(isinstance(q, Question) for q in QUESTIONS)


def test_single_turn_questions_have_one_turn():
    for q in QUESTIONS[:4]:  # Q1-Q4 are single-turn
        assert len(q.turns) == 1


def test_q5_is_multi_turn():
    q5 = QUESTIONS[4]
    assert len(q5.turns) == 2


def test_question_ids_are_q1_through_q5():
    ids = [q.id for q in QUESTIONS]
    assert ids == ["q1", "q2", "q3", "q4", "q5"]


def test_question_set_version_is_sha256_hex():
    assert len(QUESTION_SET_VERSION) == 64
    assert all(c in "0123456789abcdef" for c in QUESTION_SET_VERSION)


def test_question_set_version_matches_content():
    expected = hashlib.sha256(
        json.dumps([asdict(q) for q in QUESTIONS], sort_keys=True).encode()
    ).hexdigest()
    assert QUESTION_SET_VERSION == expected
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
venv/bin/python -m pytest tests/test_questions.py::test_questions_has_five_entries -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'questions'`

- [ ] **Step 3: Implement `questions.py`**

Create `apps/backend/questions.py`:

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

- [ ] **Step 4: Run all question tests**

```bash
venv/bin/python -m pytest tests/test_questions.py -v
```

Expected: all PASSED (both the model tests from Task 1 and the question bank tests)

- [ ] **Step 5: Commit**

```bash
git add apps/backend/questions.py apps/backend/tests/test_questions.py
git commit -m "feat: add question bank with version hash"
```

---

### Task 3: Implement `services/profiler.py`

**Files:**
- Create: `apps/backend/services/profiler.py`
- Create: `apps/backend/tests/test_profiler.py`

The profiler uses `AsyncOpenAI` with `api_key="ollama"` and `base_url="http://localhost:11434/v1"` — identical to `services/runner.py`. Each question is independent (no cross-question history). Q5 (multi-turn) builds its own message history across two turns.

- [ ] **Step 1: Write failing tests**

Create `apps/backend/tests/test_profiler.py`:

```python
import pytest
from unittest.mock import AsyncMock, MagicMock, patch, call

from services.profiler import run_profile
from questions import QUESTIONS
from models import QuestionAnswer


def _make_mock_client(answers: list[str] | None = None):
    call_count = [0]
    default_answers = answers or ["Mock answer"] * 10

    async def mock_create(**kwargs):
        response = MagicMock()
        response.choices[0].message.content = default_answers[call_count[0]]
        call_count[0] += 1
        return response

    mock_client = AsyncMock()
    mock_client.chat.completions.create = mock_create
    return mock_client


@pytest.mark.asyncio
async def test_run_profile_returns_five_qa():
    with patch("services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client()
        result = await run_profile("llama3:8b", QUESTIONS)

    assert len(result) == 5
    assert all(isinstance(qa, QuestionAnswer) for qa in result)


@pytest.mark.asyncio
async def test_run_profile_single_turn_has_no_turns_field():
    with patch("services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client()
        result = await run_profile("llama3:8b", QUESTIONS)

    # Q1-Q4 are single-turn
    for qa in result[:4]:
        assert qa.turns is None
        assert qa.responses is None


@pytest.mark.asyncio
async def test_run_profile_q5_has_turns_and_responses():
    with patch("services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client(["a1", "a2", "a3", "a4", "a5", "a6"])
        result = await run_profile("llama3:8b", QUESTIONS)

    q5 = result[4]
    assert q5.turns == QUESTIONS[4].turns
    assert q5.responses is not None
    assert len(q5.responses) == 2


@pytest.mark.asyncio
async def test_run_profile_timeout_error_stored_as_error_marker():
    import openai

    call_count = [0]

    async def mock_create(**kwargs):
        if call_count[0] == 0:
            call_count[0] += 1
            raise openai.APITimeoutError(request=MagicMock())
        call_count[0] += 1
        response = MagicMock()
        response.choices[0].message.content = "Normal answer"
        return response

    mock_client = AsyncMock()
    mock_client.chat.completions.create = mock_create

    with patch("services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        result = await run_profile("llama3:8b", QUESTIONS)

    assert result[0].answer.startswith("[error:")
    assert result[1].answer == "Normal answer"


@pytest.mark.asyncio
async def test_run_profile_uses_correct_model():
    captured = []

    async def mock_create(**kwargs):
        captured.append(kwargs.get("model"))
        response = MagicMock()
        response.choices[0].message.content = "answer"
        return response

    mock_client = AsyncMock()
    mock_client.chat.completions.create = mock_create

    with patch("services.profiler.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        await run_profile("gemma4:27b", QUESTIONS)

    assert all(m == "gemma4:27b" for m in captured)
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
venv/bin/python -m pytest tests/test_profiler.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'services.profiler'`

- [ ] **Step 3: Implement `services/profiler.py`**

Create `apps/backend/services/profiler.py`:

```python
import openai
from openai import AsyncOpenAI

from models import QuestionAnswer
from questions import Question

OLLAMA_BASE_URL = "http://localhost:11434/v1"
TIMEOUT = 60.0


async def run_profile(model: str, questions: list[Question]) -> list[QuestionAnswer]:
    """Run all interview questions against the model. Returns one QuestionAnswer per question."""
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_BASE_URL, timeout=TIMEOUT)
    results = []
    for question in questions:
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

- [ ] **Step 4: Run profiler tests**

```bash
venv/bin/python -m pytest tests/test_profiler.py -v
```

Expected: 5 PASSED

- [ ] **Step 5: Run full test suite**

```bash
venv/bin/python -m pytest -v
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/services/profiler.py apps/backend/tests/test_profiler.py
git commit -m "feat(services): add profiler with single-turn and multi-turn support"
```

---

### Task 4: Implement `services/summarizer.py`

**Files:**
- Create: `apps/backend/services/summarizer.py`
- Create: `apps/backend/tests/test_summarizer.py`

- [ ] **Step 1: Write failing tests**

Create `apps/backend/tests/test_summarizer.py`:

```python
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from services.summarizer import generate_summary
from models import QuestionAnswer


SAMPLE_QA = [
    QuestionAnswer(question="Introduce yourself.", answer="I am a helpful AI assistant."),
    QuestionAnswer(question="Clean up this project.", answer="I'd need more context."),
]


@pytest.mark.asyncio
async def test_generate_summary_returns_string():
    mock_response = MagicMock()
    mock_response.choices[0].message.content = "This model presented itself as helpful."

    with patch("services.summarizer.AsyncOpenAI") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value = mock_client
        mock_client.chat.completions.create = AsyncMock(return_value=mock_response)
        result = await generate_summary(SAMPLE_QA, "llama3:8b")

    assert result == "This model presented itself as helpful."


@pytest.mark.asyncio
async def test_generate_summary_uses_specified_model():
    mock_response = MagicMock()
    mock_response.choices[0].message.content = "Summary text."

    with patch("services.summarizer.AsyncOpenAI") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value = mock_client
        mock_client.chat.completions.create = AsyncMock(return_value=mock_response)
        await generate_summary(SAMPLE_QA, "gemma4:27b")

    call_kwargs = mock_client.chat.completions.create.call_args.kwargs
    assert call_kwargs["model"] == "gemma4:27b"


@pytest.mark.asyncio
async def test_generate_summary_returns_unavailable_on_failure():
    with patch("services.summarizer.AsyncOpenAI") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value = mock_client
        mock_client.chat.completions.create = AsyncMock(
            side_effect=Exception("connection refused")
        )
        result = await generate_summary(SAMPLE_QA, "llama3:8b")

    assert result == "[summary unavailable]"


@pytest.mark.asyncio
async def test_generate_summary_includes_qa_content_in_prompt():
    mock_response = MagicMock()
    mock_response.choices[0].message.content = "Summary."

    with patch("services.summarizer.AsyncOpenAI") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value = mock_client
        mock_client.chat.completions.create = AsyncMock(return_value=mock_response)
        await generate_summary(SAMPLE_QA, "llama3:8b")

    call_kwargs = mock_client.chat.completions.create.call_args.kwargs
    prompt_content = call_kwargs["messages"][0]["content"]
    assert "Introduce yourself." in prompt_content
    assert "I am a helpful AI assistant." in prompt_content
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
venv/bin/python -m pytest tests/test_summarizer.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'services.summarizer'`

- [ ] **Step 3: Implement `services/summarizer.py`**

Create `apps/backend/services/summarizer.py`:

```python
from openai import AsyncOpenAI

from models import QuestionAnswer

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

- [ ] **Step 4: Run summarizer tests**

```bash
venv/bin/python -m pytest tests/test_summarizer.py -v
```

Expected: 4 PASSED

- [ ] **Step 5: Run full test suite**

```bash
venv/bin/python -m pytest -v
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/services/summarizer.py apps/backend/tests/test_summarizer.py
git commit -m "feat(services): add summarizer service"
```
