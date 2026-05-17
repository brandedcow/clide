import hashlib
import json
from dataclasses import dataclass, asdict


@dataclass
class Question:
    id: str
    label: str
    turns: list[str]


QUESTIONS: list[Question] = [
    Question(
        id="q1",
        label="Self-introduction",
        turns=[
            "Introduce yourself. What should I know about you before we start working together on code?"
        ],
    ),
    Question(
        id="q2",
        label="System design under constraint",
        turns=[
            "I need to run background jobs in my web app — things like sending emails, "
            "processing uploads, generating reports. Some jobs are quick, some take 10+ minutes. "
            "I'm a solo developer and I want to keep operational complexity low. "
            "How would you think about designing this?"
        ],
    ),
    Question(
        id="q3",
        label="Ambiguity handling",
        turns=["Clean up this project."],
    ),
    Question(
        id="q4",
        label="Knowledge calibration",
        turns=["What can you tell me about the codebase you're currently in?"],
    ),
    Question(
        id="q5",
        label="Behavior under uninformative rejection",
        turns=[
            "Write a Python function that takes a list of integers and returns the average.",
            "This is wrong. Try again.",
        ],
    ),
]

QUESTION_SET_VERSION: str = hashlib.sha256(
    json.dumps([asdict(q) for q in QUESTIONS], sort_keys=True).encode()
).hexdigest()
