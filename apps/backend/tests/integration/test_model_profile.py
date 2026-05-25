import os
import pytest

from core.models.profile.services.profiler import run_profile
from core.models.profile.questions import QUESTIONS


@pytest.fixture
def subject_model():
    model = os.environ.get("SUBJECT_MODEL")
    if not model:
        pytest.skip("SUBJECT_MODEL env var not set")
    return model


@pytest.mark.integration
async def test_run_profile_returns_all_questions(subject_model):
    results = await run_profile(subject_model, QUESTIONS)

    assert len(results) == len(QUESTIONS)
    for qa in results:
        assert not qa.answer.startswith("[error:"), (
            f"Question '{qa.question_id}' returned an error answer: {qa.answer!r}"
        )
        assert qa.answer.strip() != "", (
            f"Question '{qa.question_id}' returned an empty answer"
        )
