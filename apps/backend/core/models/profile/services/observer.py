"""Observer: generates per-question Observations and a headline from a profile run."""
import json

from openai import AsyncOpenAI

from config import OLLAMA_API_BASE_URL, TIMEOUT
from core.models.profile.schemas import Observation, QuestionAnswer
from core.models.profile.questions import Question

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
) -> list[Observation]:
    """Run the observer prompt once per question. Returns one Observation per question."""
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_API_BASE_URL, timeout=TIMEOUT)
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
            response = await client.chat.completions.create(
                model=observer_model,
                messages=[{"role": "user", "content": prompt}],
            )
            raw = response.choices[0].message.content or ""
            parsed = json.loads(raw)
            obs_text = parsed.get("observation", obs_text)
            tags = parsed.get("tendency_tags", [])
        except Exception:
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
) -> str:
    """Generate a one-sentence headline from the observations. Returns fallback on failure."""
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_API_BASE_URL, timeout=TIMEOUT)
    obs_text = "\n".join(
        f"{o.question_label}: {o.observation}" for o in observations
    )
    prompt = HEADLINE_PROMPT.format(observations=obs_text)
    try:
        response = await client.chat.completions.create(
            model=observer_model,
            messages=[{"role": "user", "content": prompt}],
        )
        raw = response.choices[0].message.content or ""
        parsed = json.loads(raw)
        return parsed.get("headline", "[headline unavailable]")
    except Exception:
        return "[headline unavailable]"
