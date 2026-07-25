from .contracts import DescriptorPayload, FeedbackPayload, PlanRequest, RecoverySummary
from .llm import LLMProvider
from .prompts import COACH_SYSTEM, PLAN_SYSTEM

CONFIDENCE_THRESHOLD = 0.5

RE_RECORD_NOTE = ("I couldn't read this clearly — re-record side-on with your full body in frame, "
                  "good lighting, and one player only.")

_BAND_GUIDANCE = {
    "green": "well recovered — intensity and match-tempo work is fine",
    "amber": "moderately recovered — balance technique with moderate load",
    "red": "poorly recovered — favor technique and low-intensity work, avoid maximal effort",
}

def recovery_line(rec: RecoverySummary | None) -> str:
    """One-line prompt prefix from today's recovery, or '' when there's none."""
    if rec is None:
        return ""
    facts = []
    if rec.sleep_hours is not None: facts.append(f"sleep {rec.sleep_hours:g}h")
    if rec.resting_hr is not None: facts.append(f"resting HR {rec.resting_hr}")
    if rec.hrv_ms is not None: facts.append(f"HRV {rec.hrv_ms:g}ms")
    if rec.workout_min is not None: facts.append(f"{rec.workout_min}min trained recently")
    detail = f" ({', '.join(facts)})" if facts else ""
    return f"Athlete recovery today: {rec.band.upper()}{detail} — {_BAND_GUIDANCE[rec.band]}."

def generate_feedback(descriptor: DescriptorPayload, provider: LLMProvider) -> FeedbackPayload:
    if descriptor.confidence < CONFIDENCE_THRESHOLD:
        return FeedbackPayload(overall_score=0, headline="Couldn't read that clearly",
                               cues=[], confidence_note=RE_RECORD_NOTE)
    return provider.feedback(descriptor)

def generate_plan(provider: LLMProvider, req: PlanRequest) -> str:
    rec = recovery_line(req.recovery)
    msg = (f"Level: {req.level}. Focus: {req.focus}. Days per week: {req.days_per_week}. "
           f"{rec + ' ' if rec else ''}Produce the weekly plan.")
    return provider.chat(PLAN_SYSTEM, [{"role": "user", "content": msg}])

def answer_question(provider: LLMProvider, question: str, history: list[dict] | None = None,
                    recovery: RecoverySummary | None = None) -> str:
    rec = recovery_line(recovery)
    content = f"{rec}\n\n{question}" if rec else question
    messages = [*(history or []), {"role": "user", "content": content}]
    return provider.chat(COACH_SYSTEM, messages)
