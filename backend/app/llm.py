import os
from abc import ABC, abstractmethod
from .contracts import DescriptorPayload, FeedbackPayload

class LLMProvider(ABC):
    @abstractmethod
    def feedback(self, descriptor: DescriptorPayload) -> FeedbackPayload: ...

    @abstractmethod
    def chat(self, system: str, messages: list[dict]) -> str: ...

def get_provider(name: str | None = None) -> LLMProvider:
    name = name or os.environ.get("LLM_PROVIDER", "ollama")
    if name == "ollama":
        from .llm_providers import OllamaProvider
        return OllamaProvider()
    if name == "claude":
        from .llm_providers import ClaudeProvider
        return ClaudeProvider()
    raise ValueError(f"unknown LLM_PROVIDER: {name}")
