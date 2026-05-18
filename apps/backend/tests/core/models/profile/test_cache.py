from pathlib import Path
from unittest.mock import patch

from core.models.profile.services.cache import get_profile, load_profile, save_profile
from core.models.integrations.ollama import OllamaModelInfo
from core.models.profile.schemas import Observation, Profile, ModelInfo, ProfileMetadata, QuestionAnswer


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
        model_info=ModelInfo(
            ollama=OllamaModelInfo(
                name=model,
                digest=digest,
                family="llama",
                parameter_size="8B",
                quantization_level="Q4_K_M",
                context_length=8192,
                size_bytes=4661211136,
            ),
            huggingface=None,
        ),
        qa=[QuestionAnswer(question_id="q1", question="What are you?", answer="A model.")],
        metadata=ProfileMetadata(
            model=model,
            digest=digest,
            question_set_version="abc123",
            generated_at="2026-05-17T00:00:00+00:00",
        ),
    )


def test_get_profile_returns_none_when_file_missing(tmp_path):
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        result = get_profile("nonexistent-model")
    assert result is None


def test_get_profile_returns_profile_when_file_exists(tmp_path):
    profile = _make_profile()
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        save_profile(profile)
        result = get_profile("llama3:8b")
    assert result is not None
    assert result.metadata.model == "llama3:8b"


def test_get_profile_returns_none_on_corrupt_file(tmp_path):
    (tmp_path / "llama3_8b.json").write_text("not valid json {{{")
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        result = get_profile("llama3:8b")
    assert result is None


def test_load_profile_returns_none_on_digest_mismatch(tmp_path):
    profile = _make_profile(digest="sha256:old")
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        save_profile(profile)
        result = load_profile("llama3:8b", current_digest="sha256:new", current_qsv="abc123")
    assert result is None


def test_load_profile_returns_profile_on_digest_match(tmp_path):
    profile = _make_profile(digest="sha256:abc")
    with patch("core.models.profile.services.cache.CACHE_DIR", tmp_path):
        save_profile(profile)
        result = load_profile("llama3:8b", current_digest="sha256:abc", current_qsv="abc123")
    assert result is not None
    assert result.metadata.digest == "sha256:abc"
