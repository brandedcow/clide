from openai import AsyncOpenAI

from profile.models import QuestionAnswer

OLLAMA_BASE_URL = "http://localhost:11434/v1"
TIMEOUT = 60.0

SUMMARY_PROMPT = """\
Here is the transcript of an interview with a language model:

{transcript}

Summarize in one paragraph how this model presented itself and its approach across these answers. \
Be concrete and neutral — quote phrasing where it's distinctive, but don't editorialize. \
The reader will see the full transcript below, so don't summarize comprehensively; orient them."""


def _format_transcript(qa_list: list[QuestionAnswer]) -> str:
    lines = []
    for qa in qa_list:
        if qa.turns and qa.responses:
            for i, (turn, response) in enumerate(zip(qa.turns, qa.responses), 1):
                lines.append(f"User (turn {i}): {turn}")
                lines.append(f"Model (turn {i}): {response}")
        else:
            lines.append(f"User: {qa.question}")
            lines.append(f"Model: {qa.answer}")
        lines.append("")
    return "\n".join(lines).strip()


async def generate_summary(
    qa_list: list[QuestionAnswer],
    model: str,
) -> str:
    """Generate a one-paragraph summary of the profile transcript. Returns fallback string on failure."""
    try:
        client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_BASE_URL, timeout=TIMEOUT)
        transcript = _format_transcript(qa_list)
        prompt = SUMMARY_PROMPT.format(transcript=transcript)
        response = await client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": prompt}],
        )
        return response.choices[0].message.content or "[summary unavailable]"
    except Exception:
        return "[summary unavailable]"
