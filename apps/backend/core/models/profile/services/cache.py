import re
from pathlib import Path

from core.models.profile.schemas import Profile

CACHE_DIR = Path.home() / ".clide" / "profiles"


def _sanitize_model_name(model: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]", "_", model)


def _cache_path(model: str) -> Path:
    return CACHE_DIR / f"{_sanitize_model_name(model)}.json"


def load_profile(
    model: str,
    current_digest: str,
    current_qsv: str,
) -> Profile | None:
    """Load a cached profile if it exists and is still valid. Returns None on miss or stale."""
    path = _cache_path(model)
    if not path.exists():
        return None
    try:
        profile = Profile.model_validate_json(path.read_text())
        if (
            profile.metadata.digest == current_digest
            and profile.metadata.question_set_version == current_qsv
        ):
            return profile
        return None
    except Exception:
        return None


def get_profile(model: str) -> Profile | None:
    """Read cached profile without freshness validation. Returns None if not found."""
    path = _cache_path(model)
    if not path.exists():
        return None
    try:
        return Profile.model_validate_json(path.read_text())
    except Exception:
        return None


def save_profile(profile: Profile) -> None:
    """Write a profile to disk. Silently skips on write failure."""
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        path = _cache_path(profile.metadata.model)
        path.write_text(profile.model_dump_json(indent=2))
    except Exception:
        pass
