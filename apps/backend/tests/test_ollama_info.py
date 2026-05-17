from models import OllamaModelInfo, ModelInfo, HuggingFaceData


def test_ollama_model_info_fields():
    info = OllamaModelInfo(
        digest="sha256:abc123",
        family="llama",
        parameter_size="8B",
        quantization_level="Q4_K_M",
        context_length=8192,
        size_bytes=4661211136,
    )
    assert info.digest == "sha256:abc123"
    assert info.family == "llama"
    assert info.context_length == 8192


def test_ollama_model_info_nullable_fields():
    info = OllamaModelInfo(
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
