import json

import httpx
from huggingface_hub import HfApi, hf_hub_download
from pydantic import BaseModel


class ModelCard(BaseModel):
    description: str
    tags: list[str]
    pipeline_tag: str | None = None
    context_length: int | None = None


class HuggingFaceData(BaseModel):
    model_card: ModelCard | None = None
    leaderboard: dict[str, float] | None = None

HF_API_BASE = "https://huggingface.co/api"


async def fetch_hf_data(hf_model_id: str) -> HuggingFaceData | None:
    model_card = await _fetch_model_card(hf_model_id)
    leaderboard = _fetch_leaderboard_scores(hf_model_id)
    if model_card is None and leaderboard is None:
        return None
    return HuggingFaceData(model_card=model_card, leaderboard=leaderboard)


async def _fetch_model_card(hf_model_id: str) -> ModelCard | None:
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(f"{HF_API_BASE}/models/{hf_model_id}")
            if response.status_code != 200:
                return None
            data = response.json()
            card_data = data.get("cardData") or {}
            return ModelCard(
                description=card_data.get("description", ""),
                tags=data.get("tags", []),
                pipeline_tag=data.get("pipeline_tag"),
                context_length=card_data.get("context_length"),
            )
    except Exception:
        return None


def _fetch_leaderboard_scores(hf_model_id: str) -> dict[str, float] | None:
    try:
        api = HfApi()
        files = list(
            api.list_repo_files(
                repo_id="open-llm-leaderboard/results",
                repo_type="dataset",
                path_in_repo=hf_model_id,
            )
        )
        result_files = [f for f in files if f.endswith(".json")]
        if not result_files:
            return None
        latest = sorted(result_files)[-1]
        local_path = hf_hub_download(
            repo_id="open-llm-leaderboard/results",
            filename=latest,
            repo_type="dataset",
        )
        with open(local_path) as f:
            data = json.load(f)
        results = data.get("results", {})
        scores: dict[str, float] = {}
        for task, metrics in results.items():
            for metric, value in metrics.items():
                if isinstance(value, (int, float)):
                    scores[f"{task}/{metric}"] = float(value)
        return scores or None
    except Exception:
        return None
