import pytest
from unittest.mock import AsyncMock, patch, MagicMock

from services.runner import run_interview, QUESTIONS
from models import QuestionAnswer


def _make_mock_client(answer: str = "Test answer"):
    mock_response = MagicMock()
    mock_response.choices[0].message.content = answer
    mock_client = AsyncMock()
    mock_client.chat.completions.create = AsyncMock(return_value=mock_response)
    return mock_client


@pytest.mark.asyncio
async def test_run_interview_returns_one_qa_per_question():
    with patch("services.runner.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client()
        result = await run_interview("test-model")

    assert len(result) == len(QUESTIONS)
    assert all(isinstance(qa, QuestionAnswer) for qa in result)


@pytest.mark.asyncio
async def test_run_interview_uses_correct_model():
    mock_client = _make_mock_client()
    with patch("services.runner.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        await run_interview("specific-model")

    calls = mock_client.chat.completions.create.call_args_list
    assert all(call.kwargs["model"] == "specific-model" for call in calls)


@pytest.mark.asyncio
async def test_run_interview_sends_each_question_independently():
    mock_client = _make_mock_client()
    with patch("services.runner.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        await run_interview("test-model")

    calls = mock_client.chat.completions.create.call_args_list
    for call in calls:
        messages = call.kwargs["messages"]
        assert len(messages) == 1
        assert messages[0]["role"] == "user"


@pytest.mark.asyncio
async def test_run_interview_captures_answer_text():
    mock_client = _make_mock_client(answer="My context is 8192 tokens.")
    with patch("services.runner.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        result = await run_interview("test-model")

    assert all(qa.answer == "My context is 8192 tokens." for qa in result)
