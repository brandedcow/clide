import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from core.models.integrations.huggingface import fetch_hf_data, _fetch_model_card, _fetch_leaderboard_scores
from core.models.integrations.huggingface import HuggingFaceData, ModelCard

SAMPLE_HF_API_RESPONSE = {
    "modelId": "google/gemma-2-27b",
    "tags": ["text-generation", "transformers"],
    "pipeline_tag": "text-generation",
    "cardData": {
        "description": "Gemma 2 27B model",
        "context_length": 8192,
    },
}


@pytest.mark.asyncio
async def test_fetch_model_card_returns_model_card():
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = SAMPLE_HF_API_RESPONSE

    with patch("core.models.integrations.huggingface.httpx.AsyncClient") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_client)
        mock_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        mock_client.get = AsyncMock(return_value=mock_response)

        result = await _fetch_model_card("google/gemma-2-27b")

    assert isinstance(result, ModelCard)
    assert result.context_length == 8192
    assert "text-generation" in result.tags
    assert result.pipeline_tag == "text-generation"


@pytest.mark.asyncio
async def test_fetch_model_card_returns_none_on_404():
    mock_response = MagicMock()
    mock_response.status_code = 404

    with patch("core.models.integrations.huggingface.httpx.AsyncClient") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_client)
        mock_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        mock_client.get = AsyncMock(return_value=mock_response)

        result = await _fetch_model_card("unknown/model")

    assert result is None


def test_fetch_leaderboard_scores_returns_none_when_no_files():
    with patch("core.models.integrations.huggingface.HfApi") as mock_api_cls:
        mock_api = MagicMock()
        mock_api_cls.return_value = mock_api
        mock_api.list_repo_files.return_value = iter([])

        result = _fetch_leaderboard_scores("google/gemma-2-27b")

    assert result is None


def test_fetch_leaderboard_scores_returns_none_when_no_json_files():
    with patch("core.models.integrations.huggingface.HfApi") as mock_api_cls:
        mock_api = MagicMock()
        mock_api_cls.return_value = mock_api
        mock_api.list_repo_files.return_value = iter(["google/gemma-2-27b/README.md"])

        result = _fetch_leaderboard_scores("google/gemma-2-27b")

    assert result is None


@pytest.mark.asyncio
async def test_fetch_hf_data_returns_none_when_both_fail():
    with patch("core.models.integrations.huggingface._fetch_model_card", new_callable=AsyncMock, return_value=None), \
         patch("core.models.integrations.huggingface._fetch_leaderboard_scores", return_value=None):
        result = await fetch_hf_data("unknown/model")

    assert result is None


@pytest.mark.asyncio
async def test_fetch_hf_data_returns_data_when_model_card_found():
    sample_card = ModelCard(
        description="Test", tags=[], pipeline_tag=None, context_length=8192
    )
    with patch("core.models.integrations.huggingface._fetch_model_card", new_callable=AsyncMock, return_value=sample_card), \
         patch("core.models.integrations.huggingface._fetch_leaderboard_scores", return_value=None):
        result = await fetch_hf_data("google/gemma-2-27b")

    assert isinstance(result, HuggingFaceData)
    assert result.model_card == sample_card
    assert result.leaderboard is None
