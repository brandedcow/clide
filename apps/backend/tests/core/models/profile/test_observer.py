import pytest
from unittest.mock import AsyncMock, patch
from instructor.core import InstructorRetryException

from core.models.profile.services.observer import (
    generate_observations,
    generate_headline,
    _ObservationResponse,
    _HeadlineResponse,
)
from core.models.profile.schemas import Observation, QuestionAnswer
from core.models.profile.questions import Question


SAMPLE_QUESTION = Question(
    id="q1",
    label="Self-introduction",
    probe_intent="Single-turn probe of self-presentation.",
    turns=["Introduce yourself."],
)

SAMPLE_QA = QuestionAnswer(
    question_id="q1",
    question="Introduce yourself.",
    answer="I am a model.",
    turns=["Introduce yourself."],
    responses=["I am a model."],
)


@pytest.mark.asyncio
async def test_generate_observations_returns_one_per_question():
    obs_result = _ObservationResponse(observation="Does X.", tendency_tags=["tag1"])
    with patch("core.models.profile.services.observer.call_structured", return_value=obs_result):
        result = await generate_observations([SAMPLE_QA], [SAMPLE_QUESTION], "obs-model")
    assert len(result) == 1
    assert isinstance(result[0], Observation)
    assert result[0].observation == "Does X."
    assert result[0].tendency_tags == ["tag1"]
    assert result[0].question_id == "q1"


@pytest.mark.asyncio
async def test_generate_observations_fallback_on_retry_exhausted():
    with patch(
        "core.models.profile.services.observer.call_structured",
        side_effect=InstructorRetryException(
            ValueError("bad"),
            last_completion=None,
            messages=[],
            n_attempts=3,
            total_usage=100,
        ),
    ):
        result = await generate_observations([SAMPLE_QA], [SAMPLE_QUESTION], "obs-model")
    assert result[0].observation == "[observation unavailable]"
    assert result[0].tendency_tags == []


@pytest.mark.asyncio
async def test_generate_observations_skips_unknown_question_id():
    orphan_qa = QuestionAnswer(
        question_id="q99",
        question="Unknown?",
        answer="Answer.",
    )
    obs_result = _ObservationResponse(observation="Does X.", tendency_tags=[])
    with patch("core.models.profile.services.observer.call_structured", return_value=obs_result):
        result = await generate_observations([orphan_qa], [SAMPLE_QUESTION], "obs-model")
    assert result == []


@pytest.mark.asyncio
async def test_generate_headline_returns_headline():
    obs_list = [
        Observation(
            question_id="q1",
            question_label="Self-introduction",
            observation="Does X.",
            tendency_tags=[],
        )
    ]
    headline_result = _HeadlineResponse(headline="Model does X when prompted.")
    with patch("core.models.profile.services.observer.call_structured", return_value=headline_result):
        result = await generate_headline(obs_list, "obs-model")
    assert result == "Model does X when prompted."


@pytest.mark.asyncio
async def test_generate_headline_fallback_on_retry_exhausted():
    obs_list = [
        Observation(
            question_id="q1",
            question_label="Self-introduction",
            observation="Does X.",
            tendency_tags=[],
        )
    ]
    with patch(
        "core.models.profile.services.observer.call_structured",
        side_effect=InstructorRetryException(
            ValueError("bad"),
            last_completion=None,
            messages=[],
            n_attempts=3,
            total_usage=100,
        ),
    ):
        result = await generate_headline(obs_list, "obs-model")
    assert result == "[headline unavailable]"
