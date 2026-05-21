from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.chat.router import router

_app = FastAPI()
_app.include_router(router)
client = TestClient(_app)


async def _chunks(*items: bytes):
    for item in items:
        yield item


def _make_upstream(status_code: int, content_type: str, *chunks: bytes) -> MagicMock:
    upstream = MagicMock()
    upstream.status_code = status_code
    upstream.headers = {"content-type": content_type}
    upstream.aiter_bytes = MagicMock(return_value=_chunks(*chunks))
    upstream.aclose = AsyncMock()
    return upstream


def test_chat_completions_streams_sse_response():
    chunk = b'data: {"choices":[{"delta":{"content":"hello"}}]}\n\n'
    upstream = _make_upstream(200, "text/event-stream", chunk, b"data: [DONE]\n\n")

    with patch("api.chat.router.httpx.AsyncClient") as MockClient:
        instance = MockClient.return_value
        instance.build_request.return_value = MagicMock()
        instance.send = AsyncMock(return_value=upstream)
        instance.aclose = AsyncMock()

        with client.stream("POST", "/v1/chat/completions", json={
            "model": "test-model",
            "messages": [{"role": "user", "content": "hi"}],
            "stream": True,
        }) as response:
            body = b"".join(response.iter_bytes())

    assert response.status_code == 200
    assert "text/event-stream" in response.headers["content-type"]
    assert b"data: [DONE]" in body


def test_chat_completions_forwards_non_streaming_json():
    json_body = b'{"choices":[{"message":{"role":"assistant","content":"hi"}}]}'
    upstream = _make_upstream(200, "application/json", json_body)

    with patch("api.chat.router.httpx.AsyncClient") as MockClient:
        instance = MockClient.return_value
        instance.build_request.return_value = MagicMock()
        instance.send = AsyncMock(return_value=upstream)
        instance.aclose = AsyncMock()

        response = client.post("/v1/chat/completions", json={
            "model": "test-model",
            "messages": [{"role": "user", "content": "hi"}],
        })

    assert response.status_code == 200
    assert "application/json" in response.headers["content-type"]
    assert b"assistant" in response.content


def test_chat_completions_forwards_upstream_error():
    upstream = _make_upstream(503, "application/json", b'{"error":"service unavailable"}')

    with patch("api.chat.router.httpx.AsyncClient") as MockClient:
        instance = MockClient.return_value
        instance.build_request.return_value = MagicMock()
        instance.send = AsyncMock(return_value=upstream)
        instance.aclose = AsyncMock()

        response = client.post("/v1/chat/completions", json={
            "model": "test-model",
            "messages": [{"role": "user", "content": "hi"}],
        })

    assert response.status_code == 503
