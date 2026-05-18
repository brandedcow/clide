from pydantic import BaseModel, Field


class Observation(BaseModel):
    question_id: str
    question_label: str
    observation: str
    tendency_tags: list[str] = Field(default_factory=list)


class QuestionAnswer(BaseModel):
    question_id: str
    question: str
    answer: str
    turns: list[str] | None = None
    responses: list[str] | None = None


class OllamaModelInfo(BaseModel):
    name: str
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
    headline: str
    observations: list[Observation]
    model_info: ModelInfo
    qa: list[QuestionAnswer]
    metadata: ProfileMetadata
