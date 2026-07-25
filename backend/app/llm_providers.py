import os
import re
from .contracts import DescriptorPayload, FeedbackPayload
from .llm import LLMProvider
from .prompts import FEEDBACK_SYSTEM

def _extract_json(text: str) -> str:
    """Claude has no schema-constrained mode (Ollama does): it may wrap the JSON in
    prose or ```json fences. Take the outermost {...} span; validation still gates it."""
    match = re.search(r"\{.*\}", text, re.DOTALL)
    return match.group(0) if match else text

class OllamaProvider(LLMProvider):
    def __init__(self, model=None, host=None, client=None):
        self.model = model or os.environ.get("OLLAMA_MODEL", "qwen2.5:7b")
        if client is not None:
            self.client = client
        else:
            import ollama
            self.client = ollama.Client(host=host or os.environ.get("OLLAMA_HOST"))

    def feedback(self, descriptor: DescriptorPayload) -> FeedbackPayload:
        resp = self.client.chat(
            model=self.model,
            messages=[{"role": "system", "content": FEEDBACK_SYSTEM},
                      {"role": "user", "content": descriptor.model_dump_json()}],
            format=FeedbackPayload.model_json_schema(),
            options={"temperature": 0.4},
        )
        return FeedbackPayload.model_validate_json(resp["message"]["content"])

    def chat(self, system: str, messages: list[dict]) -> str:
        resp = self.client.chat(
            model=self.model,
            messages=[{"role": "system", "content": system}, *messages],
            options={"temperature": 0.6},
        )
        return resp["message"]["content"]

class ClaudeProvider(LLMProvider):
    def __init__(self, model="claude-sonnet-4-6", client=None):
        self.model = model
        if client is not None:
            self.client = client
        else:
            from anthropic import Anthropic
            self.client = Anthropic()

    def feedback(self, descriptor: DescriptorPayload) -> FeedbackPayload:
        resp = self.client.messages.create(
            model=self.model, max_tokens=1024, system=FEEDBACK_SYSTEM,
            messages=[{"role": "user", "content":
                       descriptor.model_dump_json() + "\n\nReturn ONLY valid JSON for the FeedbackPayload."}],
        )
        return FeedbackPayload.model_validate_json(_extract_json(resp.content[0].text))

    def chat(self, system: str, messages: list[dict]) -> str:
        resp = self.client.messages.create(
            model=self.model, max_tokens=1024, system=system, messages=messages)
        return resp.content[0].text
