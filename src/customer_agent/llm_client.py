"""Talks to the OpenRouter chat-completions API on behalf of the bank agent graph."""

from __future__ import annotations

import httpx

from customer_agent.bank_tools import TOOLS


def call_model(messages: list[dict], api_key: str, model: str) -> dict:
    response = httpx.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={"Authorization": f"Bearer {api_key}"},
        json={"model": model, "messages": messages, "tools": TOOLS, "temperature": 0},
        timeout=30,
    )
    response.raise_for_status()
    return response.json()["choices"][0]["message"]
