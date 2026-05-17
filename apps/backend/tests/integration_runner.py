"""
Integration test runner for run_interview against a live Ollama instance.

Usage:
  venv/bin/python tests/integration_runner.py           # interactive model picker
  venv/bin/python tests/integration_runner.py <model>   # skip picker
"""
import asyncio
import datetime
import json
import sys
import urllib.request
import urllib.error

sys.path.insert(0, __file__.rsplit("/tests/", 1)[0])

from services.runner import run_interview

OLLAMA_BASE_URL = "http://localhost:11434"
WIDTH = 64


def fetch_ollama_models() -> list[str] | None:
    """Query Ollama /api/tags. Returns list of model name strings, or None on failure."""
    try:
        url = f"{OLLAMA_BASE_URL}/api/tags"
        with urllib.request.urlopen(url, timeout=3) as resp:
            data = json.loads(resp.read())
            return [m["name"] for m in data.get("models", [])]
    except Exception:
        return None
