from pydantic import BaseModel


class QuestionAnswer(BaseModel):
    question: str
    answer: str
    turns: list[str] | None = None
    responses: list[str] | None = None


class OllamaModelInfo(BaseModel):
    digest: str
    family: str | None = None
    parameter_size: str | None = None
    quantization_level: str | None = None
    context_length: int | None = None
    size_bytes: int | None = None


class ModelCard(BaseModel):
    description: str
    tags: list[str]
    pipeline_tag: str | None = None
    context_length: int | None = None


class HuggingFaceData(BaseModel):
    model_card: ModelCard | None = None
    leaderboard: dict[str, float] | None = None


class ModelInfo(BaseModel):
    ollama: OllamaModelInfo
    huggingface: HuggingFaceData | None = None


class ProfileMetadata(BaseModel):
    model: str
    digest: str
    question_set_version: str
    generated_at: str  # ISO 8601


class Profile(BaseModel):
    summary: str
    model_info: ModelInfo
    qa: list[QuestionAnswer]
    metadata: ProfileMetadata
