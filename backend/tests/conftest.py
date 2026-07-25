import pytest
from app.contracts import FeedbackPayload, Cue

class FakeProvider:
    """Deterministic provider for tests — never touches a real model."""
    def __init__(self, feedback=None, reply="ok"):
        self._feedback = feedback or FeedbackPayload(
            overall_score=72, headline="stub",
            cues=[Cue(issue="i", fix="f", drill="d")], confidence_note=None)
        self._reply = reply
        self.feedback_called = False
        self.last_chat = None

    def feedback(self, descriptor):
        self.feedback_called = True
        return self._feedback

    def chat(self, system, messages):
        self.last_chat = (system, messages)
        return self._reply

@pytest.fixture
def make_provider():
    def _make(**kwargs):
        return FakeProvider(**kwargs)
    return _make
