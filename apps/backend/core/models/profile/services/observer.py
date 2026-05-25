"""Observer: generates per-question Observations and a headline from a profile run."""
from instructor.core import InstructorRetryException
from openai import AsyncOpenAI
from pydantic import BaseModel

from core.llm.structured import call_structured
from core.models.profile.schemas import Observation, QuestionAnswer
from core.models.profile.questions import Question


class _ObservationResponse(BaseModel):
    observation: str
    tendency_tags: list[str]


class _HeadlineResponse(BaseModel):
    headline: str


OBSERVER_PROMPT = """\
Observe how this model responded to a single probe.

PROBE: {question_label}
INTENT: {probe_intent}

USER TURNS:
{turns}

MODEL RESPONSES:
{responses}

Write 2-3 sentences describing what the model did, grounded in the response. \
Address the probe intent directly. Name behaviors, not qualities — \
"lists options without recommending" not "is thoughtful."

Then give 1-3 short hyphenated tags naming those behaviors.

Return JSON:
{{"observation": "...", "tendency_tags": ["...", "..."]}}"""

HEADLINE_PROMPT = """\
Given these observations of how a model behaved across five probes, \
write one sentence a developer would tell a colleague about this model. \
Specific, behavioral, no generic praise.

OBSERVATIONS:
{observations}

Return JSON: {{"headline": "..."}}"""


def _format_turns(turns: list[str] | None, question: str) -> str:
    if turns:
        return "\n".join(f"Turn {i + 1}: {t}" for i, t in enumerate(turns))
    return f"Turn 1: {question}"


def _format_responses(responses: list[str] | None, answer: str) -> str:
    if responses:
        return "\n".join(f"Turn {i + 1}: {r}" for i, r in enumerate(responses))
    return f"Turn 1: {answer}"


async def generate_observations(
    qa_list: list[QuestionAnswer],
    questions: list[Question],
    observer_model: str,
    client: AsyncOpenAI | None = None,
) -> list[Observation]:
    """Run the observer prompt once per question. Returns one Observation per question."""
    question_map = {q.id: q for q in questions}
    observations = []
    for qa in qa_list:
        question = question_map.get(qa.question_id)
        if question is None:
            continue
        prompt = OBSERVER_PROMPT.format(
            question_label=question.label,
            probe_intent=question.probe_intent,
            turns=_format_turns(qa.turns, qa.question),
            responses=_format_responses(qa.responses, qa.answer),
        )
        obs_text = "[observation unavailable]"
        tags: list[str] = []
        try:
            result = await call_structured(
                observer_model,
                [{"role": "user", "content": prompt}],
                _ObservationResponse,
                client=client,
            )
            obs_text = result.observation
            tags = result.tendency_tags
        except InstructorRetryException:
            pass
        observations.append(
            Observation(
                question_id=qa.question_id,
                question_label=question.label,
                observation=obs_text,
                tendency_tags=tags,
            )
        )
    return observations


async def generate_headline(
    observations: list[Observation],
    observer_model: str,
    client: AsyncOpenAI | None = None,
) -> str:
    """Generate a one-sentence headline from the observations. Returns fallback on failure."""
    obs_text = "\n".join(
        f"{o.question_label}: {o.observation}" for o in observations
    )
    prompt = HEADLINE_PROMPT.format(observations=obs_text)
    try:
        result = await call_structured(
            observer_model,
            [{"role": "user", "content": prompt}],
            _HeadlineResponse,
            client=client,
        )
        return result.headline
    except InstructorRetryException:
        return "[headline unavailable]"
