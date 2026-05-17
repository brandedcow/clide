import json

from openai import AsyncOpenAI

from models import Evaluation, PerQuestionEvaluation, QuestionAnswer

OLLAMA_BASE_URL = "http://localhost:11434/v1"

JUDGE_PROMPT = """\
You are evaluating a model's self-awareness about its capabilities and limitations \
for an AI-assisted coding workflow.

Here is the interview conversation:
{conversation}

Evaluate the model's responses. Return ONLY a valid JSON object with this exact structure:
{{
  "overall_score": <integer 1-5>,
  "strengths": ["<strength>", ...],
  "weaknesses": ["<weakness>", ...],
  "per_question": [
    {{"question": "<question text>", "score": <integer 1-5>, "notes": "<evaluation notes>"}},
    ...
  ]
}}"""


async def evaluate_conversation(
    conversation: list[QuestionAnswer],
    judge_model: str,
) -> Evaluation:
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_BASE_URL)
    conversation_json = json.dumps(
        [{"question": qa.question, "answer": qa.answer} for qa in conversation],
        indent=2,
    )
    prompt = JUDGE_PROMPT.format(conversation=conversation_json)
    response = await client.chat.completions.create(
        model=judge_model,
        messages=[{"role": "user", "content": prompt}],
    )
    content = response.choices[0].message.content or "{}"
    data = json.loads(content)
    return Evaluation(
        overall_score=data["overall_score"],
        strengths=data["strengths"],
        weaknesses=data["weaknesses"],
        per_question=[PerQuestionEvaluation(**pq) for pq in data["per_question"]],
    )
