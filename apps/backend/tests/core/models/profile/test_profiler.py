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
