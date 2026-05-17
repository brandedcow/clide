import datetime
from dataclasses import dataclass
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from profile.models import ModelInfo, Profile, ProfileMetadata
from profile.questions import QUESTIONS, QUESTION_SET_VERSION
from profile.services.cache import get_profile, load_profile, save_profile
from profile.services.huggingface import fetch_hf_data
from profile.services.ollama_info import fetch_ollama_info
from profile.services.profiler import run_profile
from profile.services.summarizer import generate_summary

router = APIRouter(prefix="/profiles", tags=["profiles"])


class GenerateRequest(BaseModel):
    hf_model_id: str | None = None
    summarizer: str | None = None


@dataclass
class JobState:
    status: Literal["running", "done", "error"]
    current: int = 0
    total: int = 0
    label: str = ""
    error: str | None = None


_jobs: dict[str, JobState] = {}


async def _run_generation(
    model: str,
    hf_model_id: str | None,
    summarizer: str | None,
    ollama_info,
) -> None:
    job = _jobs[model]
    try:
        hf_data = None
        if hf_model_id:
            hf_data = await fetch_hf_data(hf_model_id)

        model_info = ModelInfo(ollama=ollama_info, huggingface=hf_data)

        def on_progress(current: int, total: int, label: str) -> None:
            job.current = current
            job.total = total
            job.label = label

        qa_list = await run_profile(model, QUESTIONS, on_progress=on_progress)

        summarizer_model = summarizer or model
        summary = await generate_summary(qa_list, summarizer_model)

        profile = Profile(
            summary=summary,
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
        job.status = "done"
    except Exception as e:
        job.status = "error"
        job.error = str(e)


@router.post("/{model:path}")
async def generate_profile(
    model: str,
    background_tasks: BackgroundTasks,
    body: GenerateRequest | None = None,
):
    if body is None:
        body = GenerateRequest()

    ollama_info = await fetch_ollama_info(model)
    if ollama_info is None:
        raise HTTPException(status_code=404, detail=f"Model '{model}' not found in Ollama")

    cached = load_profile(
        model=model,
        current_digest=ollama_info.digest,
        current_qsv=QUESTION_SET_VERSION,
    )
    if cached is not None:
        return cached

    if model in _jobs and _jobs[model].status == "running":
        return JSONResponse(status_code=202, content={"status": "already_running"})

    _jobs[model] = JobState(status="running", total=len(QUESTIONS))
    background_tasks.add_task(
        _run_generation, model, body.hf_model_id, body.summarizer, ollama_info
    )
    return JSONResponse(status_code=202, content={"status": "started"})


@router.get("/{model:path}/status")
async def get_profile_status(model: str) -> dict:
    job = _jobs.get(model)
    if job is None:
        return {"status": "idle", "progress": None}

    progress = None
    if job.status == "running":
        progress = {
            "current": job.current,
            "total": job.total,
            "label": job.label,
        }

    return {
        "status": job.status,
        "progress": progress,
        "error": job.error if job.status == "error" else None,
    }


@router.get("/{model:path}")
async def get_cached_profile(model: str):
    profile = get_profile(model)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile
