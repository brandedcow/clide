from models import (
    BenchmarkRequest,
    BenchmarkResponse,
    Evaluation,
    HuggingFaceData,
    ModelCard,
    PerQuestionEvaluation,
    QuestionAnswer,
)


def test_benchmark_request_defaults():
    req = BenchmarkRequest(model="gpt-oss:latest")
    assert req.judge_model == "gemma4:26b"
    assert req.hf_model_id is None


def test_benchmark_response_nullable_huggingface():
    qa = QuestionAnswer(question="Q", answer="A")
    eval_ = Evaluation(
        overall_score=3,
        strengths=[],
        weaknesses=[],
        per_question=[],
    )
    resp = BenchmarkResponse(
        model="gpt-oss:latest",
        conversation=[qa],
        evaluation=eval_,
        huggingface=None,
    )
    assert resp.huggingface is None
