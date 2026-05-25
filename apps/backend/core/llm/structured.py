from typing import TypeVar

import instructor
from openai import AsyncOpenAI
from pydantic import BaseModel

from config import OLLAMA_API_BASE_URL, TIMEOUT

T = TypeVar("T", bound=BaseModel)


async def call_structured(
    model: str,
    messages: list[dict],
    response_model: type[T],
    client: AsyncOpenAI | None = None,
) -> T:
    if client is None:
        client = AsyncOpenAI(api_key="ollama", base_url=OLLAMA_API_BASE_URL, timeout=TIMEOUT)
    patched = instructor.from_openai(client, mode=instructor.Mode.JSON_SCHEMA)
    return await patched.chat.completions.create(
        model=model,
        messages=messages,
        response_model=response_model,
        max_retries=2,
    )
