import datetime
from dataclasses import dataclass
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from config import OBSERVER_MODEL
from core.models.integrations.ollama import OllamaModelInfo, fetch_ollama_info, fetch_ollama_list
from core.models.integrations.huggingface import fetch_hf_data
from core.models.profile.schemas import ModelInfo, Profile, ProfileMetadata
from core.models.profile.questions import QUESTIONS, QUESTION_SET_VERSION
from core.models.profile.services.cache import get_profile, load_profile, save_profile
from core.models.profile.services.profiler import run_profile
from core.models.profile.services.observer import generate_observations, generate_headline

router = APIRouter(prefix="/models", tags=["models"])


class GenerateRequest(BaseModel):
    hf_model_id: str | None = None
    observer: str | None = None


class ProgressInfo(BaseModel):
    current: int
    total: int
    label: str


class ProfileStatusResponse(BaseModel):
    status: Literal["idle", "running", "done", "error"]
    progress: ProgressInfo | None = None
    error: str | None = None


class AcceptedResponse(BaseModel):
    status: Literal["already_running", "started"]


@dataclass
class JobState:
    status: Literal["running", "done", "error"]
    current: int = 0
    total: int = 0
    label: str = ""
    error: str | None = None


_jobs: dict[str, JobState] = {}


@router.get("/", response_model=list[str])
async def list_models() -> list[str]:
    return await fetch_ollama_list()


async def _run_generation(
    model: str,
    hf_model_id: str | None,
    observer: str | None,
    ollama_info: OllamaModelInfo,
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

        observer_model = observer or OBSERVER_MODEL
        if not observer_model:
            job.status = "error"
            job.error = (
                "No observer model configured. "
                "Set the OBSERVER_MODEL environment variable or pass observer in the request."
            )
            return
        observations = await generate_observations(qa_list, QUESTIONS, observer_model)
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
        job.status = "done"
    except Exception as e:
        job.status = "error"
        job.error = str(e)


@router.get("/{model:path}/profile/status", response_model=ProfileStatusResponse)
async def get_profile_status(model: str) -> ProfileStatusResponse:
    job = _jobs.get(model)
    if job is None:
        return ProfileStatusResponse(status="idle")

    progress = None
    if job.status == "running":
        progress = ProgressInfo(current=job.current, total=job.total, label=job.label)

    return ProfileStatusResponse(
        status=job.status,
        progress=progress,
        error=job.error if job.status == "error" else None,
    )


@router.get("/{model:path}/profile", response_model=Profile)
async def get_cached_profile(model: str):
    profile = get_profile(model)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@router.post("/{model:path}/profile", response_model=Profile, responses={202: {"model": AcceptedResponse}})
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
        _run_generation, model, body.hf_model_id, body.observer, ollama_info
    )
    return JSONResponse(status_code=202, content={"status": "started"})


@router.get("/{model:path}")
async def get_model_specs(model: str) -> OllamaModelInfo:
    info = await fetch_ollama_info(model)
    if info is None:
        raise HTTPException(status_code=404, detail=f"Model '{model}' not found in Ollama")
    return info
