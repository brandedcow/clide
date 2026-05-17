"""
Integration test runner for run_interview against a live Ollama instance.

Usage:
  venv/bin/python tests/integration_runner.py           # interactive model picker
  venv/bin/python tests/integration_runner.py <model>   # skip picker
"""
import asyncio
import datetime
import sys

sys.path.insert(0, __file__.rsplit("/tests/", 1)[0])

from services.runner import run_interview
from utils.ollama_picker import pick_model

WIDTH = 64


def print_conversation(results: list, model: str) -> None:
    """Print interview results in structured plain text."""
    n = len(results)
    date = datetime.date.today().isoformat()

    # Header box
    print()
    print("╔" + "═" * (WIDTH - 2) + "╗")
    print("║" + f"  INTERVIEW: {model}".ljust(WIDTH - 2) + "║")
    print("║" + f"  {n} questions · {date}".ljust(WIDTH - 2) + "║")
    print("╚" + "═" * (WIDTH - 2) + "╝")

    # Questions and answers
    for i, qa in enumerate(results, 1):
        label = f"── Q{i} "
        divider = label + "─" * (WIDTH - len(label))
        print(f"\n{divider}")
        print(qa.question)
        print()
        for line in qa.answer.splitlines():
            print(f"  {line}")

    # Footer
    print()
    print("═" * WIDTH)
    print(f"  {n}/{n} questions answered  ·  model: {model}")
    print("═" * WIDTH)


async def main() -> None:
    model = sys.argv[1] if len(sys.argv) > 1 else pick_model()
    print(f"\nRunning interview against: {model}")
    try:
        results = await run_interview(model)
    except Exception as e:
        print(f"\nError: {e}")
        sys.exit(1)
    print_conversation(results, model)


asyncio.run(main())
