import os
import pytest

from core.models.profile.questions import QUESTIONS
from core.models.profile.services.profiler import run_profile
from core.models.profile.services.observer import generate_observations, generate_headline


@pytest.fixture
def subject_model():
    model = os.environ.get("SUBJECT_MODEL")
    if not model:
        pytest.skip("SUBJECT_MODEL env var not set")
    return model


@pytest.fixture
def observer_model():
    model = os.environ.get("OBSERVER_MODEL")
    if not model:
        pytest.skip("OBSERVER_MODEL env var not set")
    return model


@pytest.mark.integration
async def test_observer(subject_model, observer_model):
    results = await run_profile(subject_model, [QUESTIONS[0]])
    qa = results[0]

    observations = await generate_observations([qa], [QUESTIONS[0]], observer_model)

    assert len(observations) == 1, "Expected exactly one observation for one question"
    obs = observations[0]
    assert obs.observation != "[observation unavailable]", (
        "Observer returned fallback text — structured output likely failed"
    )
    assert obs.observation.strip() != "", "Observer returned empty observation"
    assert isinstance(obs.tendency_tags, list), "tendency_tags must be a list"


@pytest.mark.integration
async def test_headliner(subject_model, observer_model):
    results = await run_profile(subject_model, [QUESTIONS[0]])
    qa = results[0]
    observations = await generate_observations([qa], [QUESTIONS[0]], observer_model)

    headline = await generate_headline(observations, observer_model)

    assert headline != "[headline unavailable]", (
        "Headliner returned fallback text — structured output likely failed"
    )
    assert headline.strip() != "", "Headliner returned empty headline"
