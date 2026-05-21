"""Top-level backend configuration.

All values are read from environment variables so deployments can override
them without touching code.
"""
import os

# Base Ollama URL (no path). Used for /api/tags, /api/show, etc.
OLLAMA_BASE_URL: str = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")

# OpenAI-compatible Ollama endpoint. Used by AsyncOpenAI clients.
OLLAMA_API_BASE_URL: str = f"{OLLAMA_BASE_URL}/v1"

# Model used to generate observations and the headline.
# Must be set via environment variable; no hardcoded default.
OBSERVER_MODEL: str | None = os.environ.get("OBSERVER_MODEL")

# Request timeout (seconds) for all Ollama calls.
TIMEOUT: float = float(os.environ.get("OLLAMA_TIMEOUT", "60"))

# LLM provider base URL (OpenAI-compatible). Defaults to local Ollama.
LLM_BASE_URL: str = os.environ.get("LLM_BASE_URL", "http://localhost:11434/v1")

# API key for the LLM provider. Ollama ignores this value; set to real key for cloud providers.
LLM_API_KEY: str = os.environ.get("LLM_API_KEY", "ollama")
