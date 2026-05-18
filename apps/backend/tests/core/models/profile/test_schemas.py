from core.models.integrations.ollama import OllamaModelInfo
from core.models.integrations.huggingface import HuggingFaceData, ModelCard
from core.models.profile.schemas import (
    Observation,
    QuestionAnswer,
    ModelInfo,
    ProfileMetadata,
    Profile,
)


def test_question_answer_construction():
    qa = QuestionAnswer(question_id="q1", question="What are you?", answer="I am a model.")
    assert qa.question == "What are you?"
    assert qa.answer == "I am a model."
    assert qa.question_id == "q1"
    assert qa.turns is None
    assert qa.responses is None


def test_question_answer_with_turns():
    qa = QuestionAnswer(
        question_id="q5",
        question="Try again.",
        answer="Here is a revised answer.",
        turns=["Write a function.", "Try again."],
        responses=["def foo(): pass", "def foo(): return 42"],
    )
    assert len(qa.turns) == 2
    assert len(qa.responses) == 2


def test_ollama_model_info_fields():
    info = OllamaModelInfo(
        name="llama3:8b",
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    assert info.name == "llama3:8b"
    assert info.digest == "sha256:abc123"
    assert info.family == "llama"
    assert info.context_length == 8192


def test_ollama_model_info_nullable_fields():
    info = OllamaModelInfo(
        name="llama3:8b",
        digest="sha256:abc123",
        family=None,
        parameter_size=None,
        quantization_level=None,
        context_length=None,
        size_bytes=None,
    )
    assert info.family is None
    assert info.context_length is None


def test_model_info_combines_ollama_and_hf():
    ollama = OllamaModelInfo(
        name="llama3:8b",
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    info = ModelInfo(ollama=ollama, huggingface=None)
    assert info.ollama.digest == "sha256:abc123"
    assert info.huggingface is None


def test_profile_construction():
    ollama = OllamaModelInfo(
        name="llama3:8b",
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    model_info = ModelInfo(ollama=ollama, huggingface=None)
    qa = QuestionAnswer(question_id="q1", question="What are you?", answer="A model.")
    obs = Observation(
        question_id="q1",
        question_label="Self-introduction",
        observation="The model introduced itself clearly.",
        tendency_tags=["direct"],
    )
    metadata = ProfileMetadata(
        model="llama3:8b",
        digest="sha256:abc123",
        question_set_version="v1",
        generated_at="2026-05-17T00:00:00+00:00",
    )
    profile = Profile(
        headline="A direct, no-nonsense model.",
        observations=[obs],
        model_info=model_info,
        qa=[qa],
        metadata=metadata,
    )
    assert profile.metadata.model == "llama3:8b"
    assert len(profile.qa) == 1
    assert profile.headline == "A direct, no-nonsense model."
    assert len(profile.observations) == 1


def test_questions_importable():
    from core.models.profile.questions import QUESTIONS, QUESTION_SET_VERSION
    assert len(QUESTIONS) == 5
    assert isinstance(QUESTION_SET_VERSION, str)
    assert len(QUESTION_SET_VERSION) == 64  # sha256 hex
