import instructor
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from pydantic import BaseModel

from core.llm.structured import call_structured


class _Sample(BaseModel):
    value: str
    count: int


def _make_patched_client(return_value):
    mock_patched = AsyncMock()
    mock_patched.chat.completions.create = AsyncMock(return_value=return_value)
    return mock_patched


@pytest.mark.asyncio
async def test_call_structured_returns_parsed_model():
    expected = _Sample(value="hello", count=3)
    with patch("core.llm.structured.instructor.from_openai") as mock_from_openai:
        mock_from_openai.return_value = _make_patched_client(expected)
        result = await call_structured(
            "test-model",
            [{"role": "user", "content": "hi"}],
            _Sample,
        )
    assert result.value == "hello"
    assert result.count == 3


@pytest.mark.asyncio
async def test_call_structured_creates_client_when_none_provided():
    expected = _Sample(value="x", count=1)
    with patch("core.llm.structured.AsyncOpenAI") as mock_cls, \
         patch("core.llm.structured.instructor.from_openai") as mock_from_openai:
        mock_from_openai.return_value = _make_patched_client(expected)
        await call_structured("test-model", [], _Sample)
        mock_cls.assert_called_once()


@pytest.mark.asyncio
async def test_call_structured_uses_provided_client():
    expected = _Sample(value="x", count=1)
    provided_client = MagicMock()
    with patch("core.llm.structured.AsyncOpenAI") as mock_cls, \
         patch("core.llm.structured.instructor.from_openai") as mock_from_openai:
        mock_from_openai.return_value = _make_patched_client(expected)
        await call_structured("test-model", [], _Sample, client=provided_client)
        mock_cls.assert_not_called()
        mock_from_openai.assert_called_once_with(provided_client, mode=instructor.Mode.JSON_SCHEMA)


@pytest.mark.asyncio
async def test_call_structured_passes_max_retries():
    expected = _Sample(value="x", count=1)
    mock_patched = _make_patched_client(expected)
    with patch("core.llm.structured.instructor.from_openai") as mock_from_openai:
        mock_from_openai.return_value = mock_patched
        await call_structured("test-model", [], _Sample)
        _, kwargs = mock_patched.chat.completions.create.call_args
        assert kwargs.get("max_retries") == 2
