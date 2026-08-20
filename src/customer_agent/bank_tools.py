"""Tool schema the model can call, the executors that run them, and the
validation that turns a raw `propose_action` call into a safe, storable action."""

from __future__ import annotations

from customer_agent.banking_service import SupabaseBankingService

CASE_CATEGORIES = {"duplicate_payment", "wrong_transfer", "cash_withdrawal", "security", "fees", "card_replacement", "human", "general"}

TOOLS = [
    {"type": "function", "function": {"name": "get_balance", "description": "Get the customer's current account balance and status.", "parameters": {"type": "object", "properties": {}, "required": []}}},
    {"type": "function", "function": {"name": "list_transactions", "description": "List recent transactions, optionally filtered by a real status.", "parameters": {"type": "object", "properties": {"status": {"type": "string", "enum": ["pending", "failed", "cancelled", "successful"]}}, "required": []}}},
    {"type": "function", "function": {"name": "find_duplicate_transactions", "description": "Find likely repeated successful transfers made close together.", "parameters": {"type": "object", "properties": {}, "required": []}}},
    {"type": "function", "function": {"name": "get_cards", "description": "List the customer's cards and current status.", "parameters": {"type": "object", "properties": {}, "required": []}}},
    {"type": "function", "function": {"name": "list_cases", "description": "List the customer's existing support cases.", "parameters": {"type": "object", "properties": {}, "required": []}}},
    {"type": "function", "function": {"name": "propose_action", "description": "Prepare a customer-confirmed sensitive action. This does not execute it - freeze_card additionally requires a bank specialist's approval before it takes effect.", "parameters": {"type": "object", "properties": {"action_type": {"type": "string", "enum": ["freeze_card", "create_case"]}, "card_id": {"type": "string"}, "frozen": {"type": "boolean", "description": "true to freeze the card, false to unfreeze it. Defaults to true."}, "category": {"type": "string"}, "subject": {"type": "string"}, "description": {"type": "string"}, "transaction_id": {"type": "string"}, "priority": {"type": "string", "enum": ["normal", "high", "urgent"]}}, "required": ["action_type"]}}},
]


def execute_tool(service: SupabaseBankingService, token: str, name: str, args: dict) -> dict:
    if name == "get_balance":
        accounts = service.accounts(token)
        return {"account": accounts[0] if accounts else None}
    if name == "list_transactions":
        rows = service.transactions(token)
        status = args.get("status")
        return {"transactions": [row for row in rows if not status or row["status"] == status][:8]}
    if name == "find_duplicate_transactions":
        return {"duplicate_pairs": service.duplicate_pairs(token)[:3]}
    if name == "get_cards":
        return {"cards": service.cards(token)[:8]}
    if name == "list_cases":
        return {"cases": service.cases(token)[:8]}
    if name == "propose_action":
        return {"proposed": args}
    return {"error": "Unknown tool"}


def safe_action(proposed: dict, evidence: list[dict], message: str) -> dict | None:
    known_cards = {item["id"] for item in evidence if item["type"] == "card"}
    known_transactions = {item["id"] for item in evidence if item["type"] == "transaction"}
    action_type = proposed.get("action_type")
    if action_type == "freeze_card" and proposed.get("card_id") in known_cards:
        return {"type": "freeze_card", "card_id": proposed["card_id"], "frozen": proposed.get("frozen", True)}
    if action_type != "create_case":
        return None
    transaction_id = proposed.get("transaction_id")
    if transaction_id and transaction_id not in known_transactions:
        transaction_id = None
    category = proposed.get("category", "general")
    category = category if category in CASE_CATEGORIES else "general"
    subject = str(proposed.get("subject") or "Customer support request").strip()[:120]
    description = str(proposed.get("description") or message).strip()[:2000]
    return {"type": "create_case", "category": category, "subject": subject, "description": description, "transaction_id": transaction_id, "priority": proposed.get("priority") if proposed.get("priority") in {"normal", "high", "urgent"} else "normal"}
