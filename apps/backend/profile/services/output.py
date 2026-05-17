import re

from profile.models import Profile


def render_markdown(profile: Profile) -> str:
    lines = []
    o = profile.model_info.ollama

    lines.append(f"## {profile.metadata.model}")
    lines.append("")

    parts = []
    if o.family:
        parts.append(f"Family: {o.family}")
    if o.parameter_size:
        parts.append(f"Parameters: {o.parameter_size}")
    if o.quantization_level:
        parts.append(f"Quantization: {o.quantization_level}")
    if o.context_length is not None:
        parts.append(f"Context: {o.context_length:,} tokens")
    if parts:
        lines.append("  |  ".join(parts))
    if o.size_bytes is not None:
        lines.append(f"Size: {o.size_bytes / 1_000_000_000:.1f} GB")
    lines.append("")

    hf = profile.model_info.huggingface
    if hf and hf.leaderboard:
        lines.append("| Benchmark | Score |")
        lines.append("|-----------|-------|")
        for benchmark, score in hf.leaderboard.items():
            lines.append(f"| {benchmark} | {score} |")
        lines.append("")

    lines.append("---")
    lines.append("")
    lines.append("## Summary")
    lines.append("")
    lines.append(profile.summary)
    lines.append("")

    for i, qa in enumerate(profile.qa, 1):
        label = qa.turns[0] if qa.turns else qa.question
        lines.append("---")
        lines.append("")
        lines.append(f"## Q{i} — {label[:60]}")
        lines.append("")
        if qa.turns and qa.responses:
            for j, (turn, response) in enumerate(zip(qa.turns, qa.responses), 1):
                lines.append(f"**Turn {j} (user):** {turn}")
                lines.append("")
                lines.append(response)
                lines.append("")
        else:
            lines.append(f"> {qa.question}")
            lines.append("")
            lines.append(qa.answer)
            lines.append("")

    return "\n".join(lines)


def render_text(profile: Profile) -> str:
    md = render_markdown(profile)
    text = re.sub(r"^#{1,6}\s+", "", md, flags=re.MULTILINE)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"^>+\s?", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\|.+\|$", "", text, flags=re.MULTILINE)
    text = re.sub(r"^---$", "=" * 60, text, flags=re.MULTILINE)
    return text


def render_json(profile: Profile) -> str:
    return profile.model_dump_json(indent=2)
