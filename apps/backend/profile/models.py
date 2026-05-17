from pydantic import BaseModel


class QuestionAnswer(BaseModel):
    question: str
    answer: str
    turns: list[str] | None = None
    responses: list[str] | None = None


class OllamaModelInfo(BaseModel):
    digest: str
    family: str | None
    parameter_size: str | None
    quantization_level: str | None
    context_length: int | None
    size_bytes: int | None


class ModelCard(BaseModel):
    description: str
    tags: list[str]
    pipeline_tag: str | None
    context_length: int | None


class HuggingFaceData(BaseModel):
    model_card: ModelCard | None
    leaderboard: dict[str, float] | None


class ModelInfo(BaseModel):
    ollama: OllamaModelInfo
    huggingface: HuggingFaceData | None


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
