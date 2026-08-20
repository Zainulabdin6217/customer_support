from customer_agent import agentic_bank_graph


class FakeService:
    def accounts(self, _token):
        return [{"id": "account_1", "available_balance_minor": 25000000, "currency": "PKR", "status": "active"}]

    def transactions(self, _token):
        return []

    def duplicate_pairs(self, _token):
        return []

    def cards(self, _token):
        return [{"id": "card_1", "last_four": "1234", "status": "active"}]

    def cases(self, _token):
        return []

    def set_card_frozen(self, _token, card_id, _frozen):
        return {"id": card_id, "last_four": "1234"}

    def create_case(self, *_args):
        return {"id": "case_1", "status": "open"}

    def request_approval(self, _token, thread_id, action_type, payload, message):
        self.last_approval_request = {
            "thread_id": thread_id,
            "action_type": action_type,
            "payload": payload,
            "message": message,
        }
        return {"id": "approval_1", "status": "pending", **payload}


def test_agent_uses_balance_tool_then_answers(monkeypatch):
    replies = iter([
        {"role": "assistant", "content": None, "tool_calls": [{"id": "call_1", "function": {"name": "get_balance", "arguments": "{}"}}]},
        {"role": "assistant", "content": "Your available balance is 250,000 PKR."},
    ])
    monkeypatch.setattr(agentic_bank_graph, "_call_model", lambda *_args: next(replies))
    graph = agentic_bank_graph.build_bank_graph(FakeService(), "test-key")
    result = graph.invoke({"user_id": "user_1", "access_token": "token", "message": "What is my balance?"})
    assert "250,000" in result["reply"]
    assert result["evidence"] == [{"type": "account", "id": "account_1"}]


def test_sensitive_action_needs_confirmation(monkeypatch):
    replies = iter([
        {"role": "assistant", "content": None, "tool_calls": [{"id": "call_1", "function": {"name": "get_cards", "arguments": "{}"}}]},
        {"role": "assistant", "content": None, "tool_calls": [{"id": "call_2", "function": {"name": "propose_action", "arguments": '{"action_type":"freeze_card","card_id":"card_1"}'}}]},
        {"role": "assistant", "content": "I found your card. Confirm if you want me to freeze it."},
    ])
    monkeypatch.setattr(agentic_bank_graph, "_call_model", lambda *_args: next(replies))
    service = FakeService()
    graph = agentic_bank_graph.build_bank_graph(service, "test-key")
    proposed = graph.invoke({"user_id": "user_1", "access_token": "token", "thread_id": "thread_1", "message": "I lost my card"})
    assert proposed["proposed_action"] == {"type": "freeze_card", "card_id": "card_1", "frozen": True}
    confirmed = graph.invoke({"user_id": "user_1", "access_token": "token", "thread_id": "thread_1", "message": "confirm it", "proposed_action": proposed["proposed_action"]})
    assert "specialist for approval" in confirmed["reply"]
    assert confirmed["proposed_action"] is None
    assert service.last_approval_request == {
        "thread_id": "thread_1",
        "action_type": "freeze_card",
        "payload": {"card_id": "card_1", "frozen": True},
        "message": "confirm it",
    }
