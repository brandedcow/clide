import httpx
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from config import LLM_API_KEY, LLM_BASE_URL

router = APIRouter(prefix="/v1", tags=["chat"])


@router.post("/chat/completions")
async def chat_completions(request: Request) -> StreamingResponse:
    body = await request.body()
    forward_headers = {
        "Content-Type": request.headers.get("content-type", "application/json"),
        "Authorization": f"Bearer {LLM_API_KEY}",
    }

    client = httpx.AsyncClient(timeout=None)
    try:
        upstream_request = client.build_request(
            "POST",
            f"{LLM_BASE_URL}/chat/completions",
            content=body,
            headers=forward_headers,
        )
        upstream = await client.send(upstream_request, stream=True)
    except Exception:
        await client.aclose()
        raise

    async def stream():
        try:
            async for chunk in upstream.aiter_bytes():
                yield chunk
        finally:
            await upstream.aclose()
            await client.aclose()

    return StreamingResponse(
        stream(),
        status_code=upstream.status_code,
        media_type=upstream.headers.get("content-type", "application/json"),
    )
