import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from fastapi import FastAPI
from fastapi.testclient import TestClient

import profile.router as router_module
from profile.router import router
from profile.models import (
    Observation,
    OllamaModelInfo,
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


# --- POST /profiles/{model} ---

def test_post_returns_cached_profile_immediately():
    cached = _make_profile()
    with patch("profile.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("profile.router.load_profile", return_value=cached):
        response = client.post("/profiles/llama3:8b")

    assert response.status_code == 200
    data = response.json()
    assert data["metadata"]["model"] == "llama3:8b"


def test_post_returns_202_when_model_not_cached():
    with patch("profile.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("profile.router.load_profile", return_value=None), \
         patch("profile.router._run_generation", new_callable=AsyncMock):
        response = client.post("/profiles/llama3:8b")

    assert response.status_code == 202
    assert response.json()["status"] == "started"


def test_post_returns_404_when_ollama_model_not_found():
    with patch("profile.router.fetch_ollama_info", new_callable=AsyncMock, return_value=None):
        response = client.post("/profiles/nonexistent:model")

    assert response.status_code == 404


def test_post_returns_202_when_already_running():
    from profile.router import JobState
    router_module._jobs["llama3:8b"] = JobState(status="running", total=5)

    with patch("profile.router.fetch_ollama_info", new_callable=AsyncMock, return_value=_make_ollama_info()), \
         patch("profile.router.load_profile", return_value=None):
        response = client.post("/profiles/llama3:8b")

    assert response.status_code == 202
    assert response.json()["status"] == "already_running"


# --- GET /profiles/{model}/status ---

def test_status_returns_idle_when_no_job():
    response = client.get("/profiles/llama3:8b/status")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "idle"
    assert data["progress"] is None


def test_status_returns_running_with_progress():
    from profile.router import JobState
    router_module._jobs["llama3:8b"] = JobState(
        status="running", current=2, total=5, label="Ambiguity handling"
    )

    response = client.get("/profiles/llama3:8b/status")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "running"
    assert data["progress"]["current"] == 2
    assert data["progress"]["total"] == 5
    assert data["progress"]["label"] == "Ambiguity handling"


def test_status_returns_done_with_no_progress():
    from profile.router import JobState
    router_module._jobs["llama3:8b"] = JobState(status="done", current=5, total=5)

    response = client.get("/profiles/llama3:8b/status")

    data = response.json()
    assert data["status"] == "done"
    assert data["progress"] is None


def test_status_returns_error_with_no_progress():
    from profile.router import JobState
    router_module._jobs["llama3:8b"] = JobState(
        status="error", error="Could not connect"
    )

    response = client.get("/profiles/llama3:8b/status")

    data = response.json()
    assert data["status"] == "error"
    assert data["progress"] is None
    assert data["error"] == "Could not connect"


# --- GET /profiles/{model} ---

def test_get_profile_returns_cached_profile():
    cached = _make_profile()
    with patch("profile.router.get_profile", return_value=cached):
        response = client.get("/profiles/llama3:8b")

    assert response.status_code == 200
    assert response.json()["metadata"]["model"] == "llama3:8b"


def test_get_profile_returns_404_when_not_cached():
    with patch("profile.router.get_profile", return_value=None):
        response = client.get("/profiles/llama3:8b")

    assert response.status_code == 404
