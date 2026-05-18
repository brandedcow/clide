from pydantic import BaseModel, Field

from core.models.integrations.ollama import OllamaModelInfo
from core.models.integrations.huggingface import HuggingFaceData, ModelCard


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
