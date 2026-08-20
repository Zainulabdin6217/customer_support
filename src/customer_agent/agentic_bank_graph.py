"""Builds the LangGraph state graph for the bank support agent.

The graph wires together five pieces that live in their own files:
  - agent_state.py  - state shape + confirm/cancel keyword sets
  - prompts.py      - the system prompt
  - bank_tools.py    - tool schema, executors, and action validation
  - llm_client.py   - the OpenRouter call
  - this file        - the graph nodes and edges themselves
"""

from __future__ import annotations

import json

import httpx
from langgraph.graph import END, START, StateGraph

from customer_agent.agent_state import MAX_TOOL_ROUNDS, NO, YES, AgentState, normalise
from customer_agent.banking_service import SupabaseBankingService
from customer_agent.bank_tools import execute_tool, safe_action
from customer_agent.llm_client import call_model as _call_model
from customer_agent.prompts import SYSTEM_PROMPT


def build_bank_graph(service: SupabaseBankingService, openrouter_api_key: str = "", openrouter_model: str = "openai/gpt-4o-mini", checkpointer=None):
    def ingest(state: AgentState) -> AgentState:
        role_map = {"customer": "user", "agent": "assistant"}
        prior = [
            {"role": role_map[row["role"]], "content": row["content"]}
            for row in state.get("history") or []
            if row["role"] in role_map
        ]
        messages = [{"role": "system", "content": SYSTEM_PROMPT}, *prior, {"role": "user", "content": state["message"]}]
        return {"messages": messages, "evidence": [], "tool_rounds": 0}

    def pre_route(state: AgentState) -> str:
        if not state.get("proposed_action"):
            return "agent"
        answer = normalise(state["message"])
        words = set(answer.split())
        if answer in YES or words & YES:
            return "confirm"
        if answer in NO or words & NO:
            return "cancel"
        return "agent"

    def agent(state: AgentState) -> AgentState:
        if not openrouter_api_key:
            return {"intent": "agent_unavailable", "reply": "The AI reasoning service is unavailable. Please try again later or request human support."}
        if state.get("tool_rounds", 0) >= MAX_TOOL_ROUNDS:
            return {"intent": "tool_limit", "reply": "I completed the available account checks. For anything further, I can open a support case after your confirmation."}
        try:
            response = _call_model(state["messages"], openrouter_api_key, openrouter_model)
        except httpx.HTTPError:
            return {"intent": "agent_unavailable", "reply": "I could not reach the reasoning service. Please try again shortly."}
        return {"messages": [*state["messages"], response], "intent": "agent", "reply": response.get("content") or ""}

    def after_agent(state: AgentState) -> str:
        return "tools" if state["messages"][-1].get("tool_calls") else "end"

    def tools(state: AgentState) -> AgentState:
        messages, evidence = list(state["messages"]), list(state.get("evidence") or [])
        action = state.get("proposed_action")
        for call in messages[-1]["tool_calls"]:
            name = call.get("function", {}).get("name", "")
            try:
                args = json.loads(call.get("function", {}).get("arguments") or "{}")
            except (TypeError, ValueError):
                args = {}
            result = execute_tool(service, state["access_token"], name, args)
            for row in result.get("transactions", []) or []:
                evidence.append({"type": "transaction", "id": row["id"]})
            for row in result.get("cards", []) or []:
                evidence.append({"type": "card", "id": row["id"]})
            for row in result.get("cases", []) or []:
                evidence.append({"type": "case", "id": row["id"]})
            account = result.get("account")
            if account:
                evidence.append({"type": "account", "id": account["id"]})
            for pair in result.get("duplicate_pairs", []) or []:
                evidence.extend(({"type": "transaction", "id": pair["first"]["id"]}, {"type": "transaction", "id": pair["second"]["id"]}))
            if name == "propose_action":
                action = safe_action(result.get("proposed", {}), evidence, state["message"])
            messages.append({"role": "tool", "tool_call_id": call["id"], "name": name, "content": json.dumps(result)})
        return {"messages": messages, "evidence": evidence, "proposed_action": action, "tool_rounds": state.get("tool_rounds", 0) + 1}

    def confirm(state: AgentState) -> AgentState:
        action = state.get("proposed_action")
        if not action:
            return {"intent": "confirm", "reply": "There is no pending action to confirm."}
        if action["type"] == "freeze_card":
            payload = {"card_id": action["card_id"], "frozen": action.get("frozen", True)}
            service.request_approval(state["access_token"], state["thread_id"], "freeze_card", payload, state["message"])
            verb = "freeze" if payload["frozen"] else "unfreeze"
            return {"intent": "pending_approval", "reply": f"Your request to {verb} this card has been sent to a Northstar specialist for approval. You'll be notified here once it's reviewed.", "proposed_action": None}
        case = service.create_case(state["access_token"], action["category"], action["subject"], action["description"], action.get("transaction_id"), None, action["priority"])
        return {"intent": "confirm", "reply": f"I created case {case['id']}. Status: {case['status']}. Human support can now review it.", "evidence": [{"type": "case", "id": case["id"]}], "proposed_action": None, "escalated": True}

    def cancel(_: AgentState) -> AgentState:
        return {"intent": "cancel", "reply": "The proposed action was cancelled.", "proposed_action": None}

    builder = StateGraph(AgentState)
    builder.add_node("ingest", ingest)
    builder.add_node("agent", agent)
    builder.add_node("tools", tools)
    builder.add_node("confirm", confirm)
    builder.add_node("cancel", cancel)
    builder.add_edge(START, "ingest")
    builder.add_conditional_edges("ingest", pre_route, {"agent": "agent", "confirm": "confirm", "cancel": "cancel"})
    builder.add_conditional_edges("agent", after_agent, {"tools": "tools", "end": END})
    builder.add_edge("tools", "agent")
    builder.add_edge("confirm", END)
    builder.add_edge("cancel", END)
    return builder.compile(checkpointer=checkpointer)
