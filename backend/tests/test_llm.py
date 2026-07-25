import json
from app.contracts import DescriptorPayload, Metric, FeedbackPayload
from app.llm_providers import OllamaProvider, ClaudeProvider

def _descriptor():
    return DescriptorPayload(drill="shooting_form", contact_frame=10, confidence=0.9,
                             metrics={"knee_flexion_at_contact": Metric(value=18, ideal="25-35", status="low")})

class _FakeOllamaClient:
    def __init__(self, payload): self.payload = payload; self.calls = []
    def chat(self, **kwargs):
        self.calls.append(kwargs)
        return {"message": {"content": json.dumps(self.payload)}}

def test_ollama_feedback_parses_schema_constrained_json():
    payload = {"overall_score": 60, "headline": "h",
               "cues": [{"issue": "i", "fix": "f", "drill": "d"}], "confidence_note": None}
    client = _FakeOllamaClient(payload)
    provider = OllamaProvider(model="qwen2.5:7b", client=client)
    fb = provider.feedback(_descriptor())
    assert isinstance(fb, FeedbackPayload)
    assert fb.overall_score == 60
    # schema was passed so the model is constrained
    assert client.calls[0]["format"]["type"] == "object"

def test_ollama_chat_returns_text():
    client = _FakeOllamaClient({})
    client.chat = lambda **k: {"message": {"content": "do 10 reps"}}
    provider = OllamaProvider(client=client)
    assert provider.chat("sys", [{"role": "user", "content": "hi"}]) == "do 10 reps"

class _FakeClaudeMessages:
    def __init__(self, text): self._text = text
    def create(self, **kwargs):
        class _Block: text = self._text
        class _Resp: content = [_Block()]
        return _Resp()

class _FakeClaudeClient:
    def __init__(self, text='{"overall_score": 55, "headline": "h", "cues": [], "confidence_note": null}'):
        self.messages = _FakeClaudeMessages(text)

def test_claude_feedback_parses_json():
    provider = ClaudeProvider(client=_FakeClaudeClient())
    fb = provider.feedback(_descriptor())
    assert fb.overall_score == 55

def test_claude_feedback_survives_fences_and_prose():
    # No schema-constrained mode on the Anthropic API: prose/fence wrapping must not 500.
    wrapped = ('Here is the feedback:\n```json\n'
               '{"overall_score": 55, "headline": "h", "cues": [], "confidence_note": null}'
               "\n```\nLet me know if you need anything else!")
    fb = ClaudeProvider(client=_FakeClaudeClient(wrapped)).feedback(_descriptor())
    assert fb.overall_score == 55
