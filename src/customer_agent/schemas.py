from pydantic import BaseModel, Field


class BankChatRequest(BaseModel):
    thread_id: str = Field(min_length=1, max_length=100)
    message: str = Field(min_length=1, max_length=2000)


class BankChatResponse(BaseModel):
    thread_id: str
    intent: str
    reply: str
    evidence: list[dict] = Field(default_factory=list)
    proposed_action: dict | None = None
    escalated: bool = False
