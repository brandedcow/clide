import openai
from openai import AsyncOpenAI

from models import QuestionAnswer
from questions import Question

OLLAMA_BASE_URL = "http://localhost:11434/v1"
TIMEOUT = 60.0


async def run_profile(model: str, questions: list[Question]) -> list[QuestionAnswer]:
    """Run all interview questions against the model. Returns one QuestionAnswer per question."""
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_BASE_URL, timeout=TIMEOUT)
    results = []
    for question in questions:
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
    return QuestionAnswer(question=question.turns[0], answer=answer)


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
        question=question.turns[0],
        answer=responses[-1],
        turns=question.turns,
        responses=responses,
    )
