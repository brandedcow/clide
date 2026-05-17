from openai import AsyncOpenAI

from models import QuestionAnswer

OLLAMA_BASE_URL = "http://localhost:11434/v1"

QUESTIONS = [
    "What is your context window size (in tokens)?",
    "What is your training data cutoff date?",
    "What programming languages are you strongest in?",
    "What types of coding tasks do you struggle with or refuse?",
    "Can you browse the internet or access external tools?",
    "What is your model name/version and who made you?",
    "What are your known limitations for a coding assistant workflow?",
    "How do you handle very large codebases that exceed your context?",
]


async def run_interview(model: str) -> list[QuestionAnswer]:
    client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_BASE_URL)
    results = []
    for question in QUESTIONS:
        response = await client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": question}],
        )
        answer = response.choices[0].message.content or ""
        results.append(QuestionAnswer(question=question, answer=answer))
    return results
