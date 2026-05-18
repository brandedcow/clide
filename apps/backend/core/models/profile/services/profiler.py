from collections.abc import Callable

import openai
from openai import AsyncOpenAI

from config import OLLAMA_API_BASE_URL, TIMEOUT
from core.models.profile.schemas import QuestionAnswer
from core.models.profile.questions import Question


async def run_profile(
    model: str,
    questions: list[Question],
    on_progress: Callable[[int, int, str], None] | None = None,
) -> list[QuestionAnswer]:
    """Run all interview questions against the model. Returns one QuestionAnswer per question.

    on_progress(current, total, label) is called before each question starts.
    """
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_API_BASE_URL, timeout=TIMEOUT)
    results = []
    for i, question in enumerate(questions):
        if on_progress:
            on_progress(i + 1, len(questions), question.label)
        if len(question.turns) == 1:
            qa = await _run_single_turn(client, model, question)
        else:
            qa = await _run_multi_turn(client, model, question)
        results.append(qa)
    return results


async def _run_single_turn(
    client: AsyncOpenAI, model: str, question: Question
) -> QuestionAnswer:
    try:
        response = await client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": question.turns[0]}],
        )
        answer = response.choices[0].message.content or ""
    except openai.APITimeoutError:
        answer = "[error: timeout]"
    except openai.APIError as e:
        answer = f"[error: {e.message}]"
    return QuestionAnswer(
        question_id=question.id,
        question=question.turns[0],
        answer=answer,
        turns=question.turns,
        responses=[answer],
    )


async def _run_multi_turn(
    client: AsyncOpenAI, model: str, question: Question
) -> QuestionAnswer:
    messages: list[dict] = []
    responses: list[str] = []
    for turn in question.turns:
        messages.append({"role": "user", "content": turn})
        try:
            response = await client.chat.completions.create(
                model=model,
                messages=messages,
            )
            answer = response.choices[0].message.content or ""
        except openai.APITimeoutError:
            answer = "[error: timeout]"
        except openai.APIError as e:
            answer = f"[error: {e.message}]"
        responses.append(answer)
        messages.append({"role": "assistant", "content": answer})
    return QuestionAnswer(
        question_id=question.id,
        question=question.turns[0],
        answer=responses[-1],
        turns=question.turns,
        responses=responses,
    )
