import httpx
from pydantic import BaseModel

from config import OLLAMA_BASE_URL


class OllamaModelInfo(BaseModel):
    name: str
    digest: str
    family: str | None = None
    parameter_size: str | None = None
    quantization_level: str | None = None
    context_length: int | None = None
    size_bytes: int | None = None


async def fetch_ollama_info(model_name: str) -> OllamaModelInfo | None:
    """Fetch model metadata from Ollama /api/show. Returns None on any failure."""
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                f"{OLLAMA_BASE_URL}/api/show",
                json={"name": model_name},
            )
            if response.status_code != 200:
                return None
            data = response.json()
            details = data.get("details") or {}
            model_info = data.get("model_info") or {}
            return OllamaModelInfo(
                name=model_name,
                digest=data.get("digest", ""),
                family=details.get("family"),
                parameter_size=details.get("parameter_size"),
                quantization_level=details.get("quantization_level"),
                context_length=model_info.get("llama.context_length"),
                size_bytes=data.get("size"),
            )
    except Exception:
        return None


async def fetch_ollama_list() -> list[str]:
    """Fetch available model names from Ollama /api/tags. Returns [] on any failure."""
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
            if response.status_code != 200:
                return []
            data = response.json()
            return [model["name"] for model in data.get("models", [])]
    except Exception:
        return []
