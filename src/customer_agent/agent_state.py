"""Conversation state shape and small helpers shared across the bank agent graph."""

from __future__ import annotations

from typing import TypedDict


class AgentState(TypedDict, total=False):
    user_id: str
    access_token: str
    thread_id: str
    message: str
    history: list[dict]
    messages: list[dict]
    reply: str
    intent: str
    evidence: list[dict]
    proposed_action: dict | None
    escalated: bool
    tool_rounds: int


YES = {"yes", "confirm", "confirmed", "proceed", "do it", "ok", "okay", "confirm it", "yes please", "go ahead", "please proceed", "open the case", "create the case"}
NO = {"no", "cancel", "stop", "dismiss", "cancel it", "do not proceed", "dont proceed", "do not do it"}
MAX_TOOL_ROUNDS = 4


def normalise(text: str) -> str:
    return " ".join("".join(char if char.isalnum() or char.isspace() else " " for char in text.casefold()).split())
