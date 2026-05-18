import re

from profile.models import Profile


def render_markdown(profile: Profile) -> str:
    lines = []

    # Headline
    lines.append(f"# {profile.headline}")
    lines.append("")

    # Observations
    lines.append("## Observations")
    lines.append("")
    for obs in profile.observations:
        lines.append(f"### {obs.question_label}")
        lines.append("")
        lines.append(obs.observation)
        if obs.tendency_tags:
            lines.append("")
            lines.append("Tags: " + " · ".join(f"`{t}`" for t in obs.tendency_tags))
        lines.append("")

    # Collapsed transcript
    lines.append("---")
    lines.append("")
    lines.append("## Transcript")
    lines.append("")
    obs_by_id = {o.question_id: o for o in profile.observations}
    for qa in profile.qa:
        first_turn = (qa.turns[0] if qa.turns else qa.question)[:60]
        obs = obs_by_id.get(qa.question_id)
        obs_snippet = f" → {obs.observation[:80]}..." if obs else ""
        lines.append(f"**{qa.question_id.upper()}** — \"{first_turn}\"{obs_snippet}")
        lines.append("")

    # Full transcript (collapsed behind details tag for markdown readers that support it)
    lines.append("<details>")
    lines.append("<summary>Full transcript</summary>")
    lines.append("")
    for qa in profile.qa:
        label = obs_by_id[qa.question_id].question_label if qa.question_id in obs_by_id else qa.question[:60]
        lines.append(f"#### {qa.question_id.upper()} — {label}")
        lines.append("")
        turns = qa.turns or [qa.question]
        responses = qa.responses or [qa.answer]
        for i, (turn, response) in enumerate(zip(turns, responses), 1):
            lines.append(f"**Turn {i} (user):** {turn}")
            lines.append("")
            lines.append(response)
            lines.append("")
    lines.append("</details>")
    lines.append("")

    # Metadata footer
    lines.append("---")
    lines.append("")
    lines.append("## Model")
    lines.append("")
    o = profile.model_info.ollama
    parts = []
    if o.family:
        parts.append(f"Family: {o.family}")
    if o.parameter_size:
        parts.append(f"Parameters: {o.parameter_size}")
    if o.quantization_level:
        parts.append(f"Quantization: {o.quantization_level}")
    if o.context_length is not None:
        parts.append(f"Context: {o.context_length:,} tokens")
    if o.size_bytes is not None:
        parts.append(f"Size: {o.size_bytes / 1_000_000_000:.1f} GB")
    if parts:
        lines.append("  |  ".join(parts))
        lines.append("")

    hf = profile.model_info.huggingface
    if hf and hf.leaderboard:
        lines.append("| Benchmark | Score |")
        lines.append("|-----------|-------|")
        for benchmark, score in hf.leaderboard.items():
            lines.append(f"| {benchmark} | {score} |")
        lines.append("")

    lines.append(
        f"_Generated {profile.metadata.generated_at}  ·  "
        f"model `{profile.metadata.model}`  ·  "
        f"profiler v{profile.metadata.question_set_version[:8]}_"
    )

    return "\n".join(lines)


def render_text(profile: Profile) -> str:
    md = render_markdown(profile)
    text = re.sub(r"^#{1,6}\s+", "", md, flags=re.MULTILINE)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"^>+\s?", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\|.+\|$", "", text, flags=re.MULTILINE)
    text = re.sub(r"^---$", "=" * 60, text, flags=re.MULTILINE)
    text = re.sub(r"</?details>|<summary>.+?</summary>", "", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"_(.+?)_", r"\1", text)
    return text


def render_json(profile: Profile) -> str:
    return profile.model_dump_json(indent=2)
