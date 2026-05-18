import pytest
from unittest.mock import AsyncMock, patch
from fastapi import FastAPI
from fastapi.testclient import TestClient

import api.models.router as router_module
from api.models.router import router
from core.models.integrations.ollama import OllamaModelInfo
from core.models.profile.schemas import (
    Observation,
    ModelInfo,
    Profile,
    ProfileMetadata,
    QuestionAnswer,
)

_app = FastAPI()
_app.include_router(router)
client = TestClient(_app)


def _make_ollama_info(digest: str = "sha256:abc") -> OllamaModelInfo:
    return OllamaModelInfo(
        name="llama3:8b",
        digest=digest,
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )


def _make_profile(model: str = "llama3:8b", digest: str = "sha256:abc") -> Profile:
    return Profile(
        headline="A capable model.",
        observations=[
            Observation(
                question_id="q1",
                question_label="Self-introduction",
                observation="The model introduced itself clearly.",
                tendency_tags=["direct"],
            )
        ],
        model_info=ModelInfo(ollama=_make_ollama_info(digest), huggingface=None),
        qa=[QuestionAnswer(question_id="q1", question="What are you?", answer="A model.")],
        metadata=ProfileMetadata(
            model=model,
            digest=digest,
            question_set_version="v1",
            generated_at="2026-05-17T00:00:00+00:00",
        ),
    )


@pytest.fixture(autouse=True)
def clear_jobs():
    router_module._jobs.clear()
    yield
    router_module._jobs.clear()


# --- GET /models/{model} ---

def test_get_model_specs_returns_ollama_info():
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()):
        response = client.get("/models/llama3:8b")

    assert response.status_code == 200
    data = response.json()
    assert data["name"] == "llama3:8b"
    assert data["family"] == "llama"
    assert data["parameter_size"] == "8B"
    assert data["quantization_level"] == "Q4_K_M"
    assert data["context_length"] == 8192
    assert data["size_bytes"] == 4661211136


def test_get_model_specs_returns_404_when_not_found():
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=None):
        response = client.get("/models/nonexistent:model")

    assert response.status_code == 404


# --- POST /models/{model}/profile ---

def test_post_profile_returns_cached_profile_immediately():
    cached = _make_profile()
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("api.models.router.load_profile", return_value=cached):
        response = client.post("/models/llama3:8b/profile")

    assert response.status_code == 200
    data = response.json()
    assert data["metadata"]["model"] == "llama3:8b"


def test_post_profile_returns_202_when_model_not_cached():
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("api.models.router.load_profile", return_value=None), \
         patch("api.models.router._run_generation", new_callable=AsyncMock):
        response = client.post("/models/llama3:8b/profile")

    assert response.status_code == 202
    assert response.json()["status"] == "started"


def test_post_profile_returns_404_when_ollama_model_not_found():
    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=None):
        response = client.post("/models/nonexistent:model/profile")

    assert response.status_code == 404


def test_post_profile_returns_202_when_already_running():
    from api.models.router import JobState
    router_module._jobs["llama3:8b"] = JobState(status="running", total=5)

    with patch("api.models.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("api.models.router.load_profile", return_value=None):
        response = client.post("/models/llama3:8b/profile")

    assert response.status_code == 202
    assert response.json()["status"] == "already_running"


# --- GET /models/{model}/profile/status ---

def test_status_returns_idle_when_no_job():
    response = client.get("/models/llama3:8b/profile/status")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "idle"
    assert data["progress"] is None


def test_status_returns_running_with_progress():
    from api.models.router import JobState
    router_module._jobs["llama3:8b"] = JobState(
        status="running", current=2, total=5, label="Ambiguity handling"
    )

    response = client.get("/models/llama3:8b/profile/status")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "running"
    assert data["progress"]["current"] == 2
    assert data["progress"]["total"] == 5
    assert data["progress"]["label"] == "Ambiguity handling"


def test_status_returns_done_with_no_progress():
    from api.models.router import JobState
    router_module._jobs["llama3:8b"] = JobState(status="done", current=5, total=5)

    response = client.get("/models/llama3:8b/profile/status")

    data = response.json()
    assert data["status"] == "done"
    assert data["progress"] is None


def test_status_returns_error_with_no_progress():
    from api.models.router import JobState
    router_module._jobs["llama3:8b"] = JobState(
        status="error", error="Could not connect"
    )

    response = client.get("/models/llama3:8b/profile/status")

    data = response.json()
    assert data["status"] == "error"
    assert data["progress"] is None
    assert data["error"] == "Could not connect"


# --- GET /models/{model}/profile ---

def test_get_profile_returns_cached_profile():
    cached = _make_profile()
    with patch("api.models.router.get_profile", return_value=cached):
        response = client.get("/models/llama3:8b/profile")

    assert response.status_code == 200
    assert response.json()["metadata"]["model"] == "llama3:8b"


def test_get_profile_returns_404_when_not_cached():
    with patch("api.models.router.get_profile", return_value=None):
        response = client.get("/models/llama3:8b/profile")

    assert response.status_code == 404
