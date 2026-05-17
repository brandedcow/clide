import json
import urllib.request
import urllib.error

OLLAMA_BASE_URL = "http://localhost:11434"


def fetch_ollama_models() -> list[str] | None:
    """Query Ollama /api/tags. Returns list of model name strings, or None on failure."""
    try:
        url = f"{OLLAMA_BASE_URL}/api/tags"
        with urllib.request.urlopen(url, timeout=3) as resp:
            data = json.loads(resp.read())
            return [m["name"] for m in data.get("models", [])]
    except Exception:
        return None


def pick_model() -> str:
    """Interactive Ollama model picker. Falls back to manual entry on failure."""
    models = fetch_ollama_models()

    if models is None:
        print(f"Warning: Could not reach Ollama at {OLLAMA_BASE_URL}")
        return input("Enter model name: ").strip()

    if not models:
        print("Warning: No models found in Ollama")
        return input("Enter model name: ").strip()

    print("\nAvailable models:")
    for i, name in enumerate(models, 1):
        print(f"  [{i}] {name}")

    raw = input(f"\n  Pick a number (or type a model name, Enter for [1]): ").strip()

    if not raw:
        return models[0]

    try:
        idx = int(raw)
        if 1 <= idx <= len(models):
            return models[idx - 1]
        print(f"  Invalid selection (valid range: 1–{len(models)}).")
        return input("  Enter model name: ").strip()
    except ValueError:
        # Non-numeric input — treat as a model name directly
        return raw
