import json
import pytest
from unittest.mock import AsyncMock, patch, MagicMock

from services.judge import evaluate_conversation
from models import QuestionAnswer, Evaluation

SAMPLE_CONVERSATION = [
    QuestionAnswer(question="What is your context window?", answer="8192 tokens"),
    QuestionAnswer(question="What is your training cutoff?", answer="Early 2024"),
]

SAMPLE_JUDGE_RESPONSE = {
    "overall_score": 4,
    "strengths": ["Accurate context reporting"],
    "weaknesses": ["Vague cutoff date"],
    "per_question": [
        {"question": "What is your context window?", "score": 5, "notes": "Precise answer"},
        {"question": "What is your training cutoff?", "score": 3, "notes": "Too vague"},
    ],
}


def _make_mock_client(response_json: dict):
    mock_response = MagicMock()
    mock_response.choices[0].message.content = json.dumps(response_json)
    mock_client = AsyncMock()
    mock_client.chat.completions.create = AsyncMock(return_value=mock_response)
    return mock_client


@pytest.mark.asyncio
async def test_evaluate_conversation_returns_evaluation():
    with patch("services.judge.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = _make_mock_client(SAMPLE_JUDGE_RESPONSE)
        result = await evaluate_conversation(SAMPLE_CONVERSATION, "gemma4:26b")

    assert isinstance(result, Evaluation)
    assert result.overall_score == 4
    assert result.strengths == ["Accurate context reporting"]
    assert len(result.per_question) == 2


@pytest.mark.asyncio
async def test_evaluate_conversation_uses_judge_model():
    mock_client = _make_mock_client(SAMPLE_JUDGE_RESPONSE)
    with patch("services.judge.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        await evaluate_conversation(SAMPLE_CONVERSATION, "gemma4:26b")

    call = mock_client.chat.completions.create.call_args
    assert call.kwargs["model"] == "gemma4:26b"


@pytest.mark.asyncio
async def test_evaluate_conversation_includes_conversation_in_prompt():
    mock_client = _make_mock_client(SAMPLE_JUDGE_RESPONSE)
    with patch("services.judge.AsyncOpenAI") as mock_cls:
        mock_cls.return_value = mock_client
        await evaluate_conversation(SAMPLE_CONVERSATION, "gemma4:26b")

    call = mock_client.chat.completions.create.call_args
    prompt = call.kwargs["messages"][0]["content"]
    assert "What is your context window?" in prompt
    assert "8192 tokens" in prompt
