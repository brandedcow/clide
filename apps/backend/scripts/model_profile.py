"""
Model profile script — generates a descriptive profile of an Ollama-hosted model.

Usage:
  venv/bin/python scripts/model_profile.py                          # interactive picker
  venv/bin/python scripts/model_profile.py <model>                 # skip picker
  venv/bin/python scripts/model_profile.py <model> --format json
  venv/bin/python scripts/model_profile.py <model> --refresh
  venv/bin/python scripts/model_profile.py <model> --observer gemma4:26b
  venv/bin/python scripts/model_profile.py <model> --hf-model-id meta-llama/Llama-3-8B
"""
import argparse
import asyncio
import datetime
import sys

sys.path.insert(0, __file__.rsplit("/scripts/", 1)[0])

from config import OBSERVER_MODEL
from core.models.profile.questions import QUESTIONS, QUESTION_SET_VERSION
from core.models.profile.services.cache import load_profile, save_profile
from core.models.integrations.huggingface import fetch_hf_data
from core.models.integrations.ollama import fetch_ollama_info
from core.models.profile.services.output import render_json, render_markdown, render_text
from core.models.profile.services.profiler import run_profile
from core.models.profile.services.observer import generate_observations, generate_headline
from core.models.profile.schemas import ModelInfo, Profile, ProfileMetadata
from utils.ollama_picker import pick_model


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Generate a descriptive profile of an Ollama-hosted model."
    )
    parser.add_argument(
        "model",
        nargs="?",
        default=None,
        help="Model name (e.g. llama3:8b). Omit for interactive picker.",
    )
    parser.add_argument(
        "--format",
        choices=["markdown", "text", "json"],
        default="markdown",
        help="Output format (default: markdown)",
    )
    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Force regeneration, ignoring cached profile.",
    )
    parser.add_argument(
        "--observer",
        default=None,
        metavar="MODEL",
        help="Model to use for observation generation (default: $OBSERVER_MODEL env var).",
    )
    parser.add_argument(
        "--hf-model-id",
        default=None,
        metavar="HF_ID",
        help="HuggingFace model ID for enrichment (e.g. meta-llama/Llama-3-8B).",
    )
    return parser


async def main() -> None:
    parser = build_parser()
    args = parser.parse_args()

    model = args.model or pick_model()
    if not model:
        print("Error: no model selected.", file=sys.stderr)
        sys.exit(1)

    ollama_info = await fetch_ollama_info(model)
    if ollama_info is None:
        print(
            f"Error: could not fetch model info for '{model}'. "
            "Is Ollama running and is the model pulled?",
            file=sys.stderr,
        )
        sys.exit(1)

    if not args.refresh:
        cached = load_profile(
            model=model,
            current_digest=ollama_info.digest,
            current_qsv=QUESTION_SET_VERSION,
        )
        if cached is not None:
            print(_render(cached, args.format))
            return

    hf_data = None
    if args.hf_model_id:
        hf_data = await fetch_hf_data(args.hf_model_id)

    model_info = ModelInfo(ollama=ollama_info, huggingface=hf_data)

    print(f"Profiling {model}...", file=sys.stderr)

    def _print_progress(current: int, total: int, label: str) -> None:
        print(f"  [{current}/{total}] {label}...", file=sys.stderr)

    qa_list = await run_profile(model, QUESTIONS, on_progress=_print_progress)

    observer_model = args.observer or OBSERVER_MODEL
    if not observer_model:
        print(
            "Error: no observer model set. "
            "Pass --observer <model> or set the OBSERVER_MODEL environment variable.",
            file=sys.stderr,
        )
        sys.exit(1)
    print("  Generating observations...", file=sys.stderr)
    observations = await generate_observations(qa_list, QUESTIONS, observer_model)
    print("  Generating headline...", file=sys.stderr)
    headline = await generate_headline(observations, observer_model)

    profile = Profile(
        headline=headline,
        observations=observations,
        model_info=model_info,
        qa=qa_list,
        metadata=ProfileMetadata(
            model=model,
            digest=ollama_info.digest,
            question_set_version=QUESTION_SET_VERSION,
            generated_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
        ),
    )
    save_profile(profile)

    print(_render(profile, args.format))


def _render(profile: Profile, fmt: str) -> str:
    if fmt == "json":
        return render_json(profile)
    if fmt == "text":
        return render_text(profile)
    return render_markdown(profile)


if __name__ == "__main__":
    asyncio.run(main())
