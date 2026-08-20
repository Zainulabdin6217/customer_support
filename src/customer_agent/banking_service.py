from __future__ import annotations

from datetime import datetime
from typing import Any

import httpx


class SupabaseNotConfigured(RuntimeError):
    pass


class SupabaseBankingService:
    def __init__(self, url: str, anon_key: str):
        self.url = url.rstrip("/")
        self.anon_key = anon_key

    def _require_config(self) -> None:
        if not self.url or not self.anon_key:
            raise SupabaseNotConfigured("Supabase backend configuration is required")

    def _headers(self, token: str) -> dict[str, str]:
        return {
            "apikey": self.anon_key,
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }

    def authenticated_user(self, token: str) -> dict[str, Any]:
        self._require_config()
        response = httpx.get(
            f"{self.url}/auth/v1/user", headers=self._headers(token), timeout=10
        )
        if response.status_code != 200:
            raise PermissionError("Invalid or expired authentication session")
        return response.json()

    def select(
        self, token: str, table: str, columns: str = "*", params: dict | None = None
    ) -> list[dict]:
        self._require_config()
        query = {"select": columns, **(params or {})}
        response = httpx.get(
            f"{self.url}/rest/v1/{table}",
            headers=self._headers(token),
            params=query,
            timeout=10,
        )
        if response.status_code != 200:
            raise RuntimeError(response.json().get("message", "Unable to read banking records"))
        return response.json()

    def rpc(self, token: str, function: str, payload: dict) -> dict:
        self._require_config()
        response = httpx.post(
            f"{self.url}/rest/v1/rpc/{function}",
            headers=self._headers(token),
            json=payload,
            timeout=10,
        )
        if response.status_code not in (200, 201):
            problem = response.json()
            raise RuntimeError(problem.get("message") or problem.get("hint") or "Action failed")
        return response.json()

    def accounts(self, token: str) -> list[dict]:
        return self.select(token, "accounts", params={"order": "created_at.asc"})

    def transactions(self, token: str, limit: int = 50) -> list[dict]:
        return self.select(
            token,
            "transactions",
            params={"order": "created_at.desc", "limit": str(limit)},
        )

    def cards(self, token: str) -> list[dict]:
        return self.select(token, "cards", params={"order": "created_at.asc"})

    def cases(self, token: str) -> list[dict]:
        return self.select(
            token,
            "support_cases",
            params={"order": "created_at.desc", "limit": "20"},
        )

    def conversation(self, token: str, thread_key: str) -> dict:
        return self.rpc(token, "agent_open_conversation", {"p_thread_key": thread_key})

    def history(self, token: str, conversation_id: str, limit: int = 12) -> list[dict]:
        rows = self.select(
            token,
            "messages",
            params={
                "conversation_id": f"eq.{conversation_id}",
                "role": "in.(customer,agent)",
                "order": "created_at.desc",
                "limit": str(limit),
            },
        )
        return list(reversed(rows))

    def store_exchange(
        self,
        token: str,
        thread_key: str,
        customer_message: str,
        agent_message: str,
        pending_action: dict | None,
        case_id: str | None = None,
    ) -> dict:
        return self.rpc(
            token,
            "agent_store_exchange",
            {
                "p_thread_key": thread_key,
                "p_customer_message": customer_message,
                "p_agent_message": agent_message,
                "p_pending_action": pending_action,
                "p_case_id": case_id,
            },
        )

    def duplicate_pairs(self, token: str, within_minutes: int = 10) -> list[dict]:
        rows = self.transactions(token, 100)
        pairs: list[dict] = []
        for index, newer in enumerate(rows):
            if newer["status"] != "successful" or newer["kind"] != "transfer":
                continue
            for older in rows[index + 1 :]:
                matches = (
                    older["status"] == "successful"
                    and older["kind"] == "transfer"
                    and (older.get("recipient_name") or "").casefold()
                    == (newer.get("recipient_name") or "").casefold()
                    and older["amount_minor"] == newer["amount_minor"]
                    and older["currency"] == newer["currency"]
                )
                if not matches:
                    continue
                gap = abs(
                    (
                        datetime.fromisoformat(newer["created_at"])
                        - datetime.fromisoformat(older["created_at"])
                    ).total_seconds()
                ) / 60
                if gap <= within_minutes:
                    pairs.append(
                        {"first": older, "second": newer, "gap_minutes": round(gap, 1)}
                    )
        return pairs

    def create_case(
        self,
        token: str,
        category: str,
        subject: str,
        description: str,
        transaction_id: str | None = None,
        card_id: str | None = None,
        priority: str = "normal",
    ) -> dict:
        return self.rpc(
            token,
            "create_support_case",
            {
                "p_category": category,
                "p_subject": subject,
                "p_description": description,
                "p_transaction_id": transaction_id,
                "p_card_id": card_id,
                "p_priority": priority,
            },
        )

    def set_card_frozen(self, token: str, card_id: str, frozen: bool) -> dict:
        return self.rpc(
            token, "set_card_frozen", {"p_card_id": card_id, "p_frozen": frozen}
        )

    def request_approval(
        self, token: str, thread_key: str, action_type: str, payload: dict, message: str
    ) -> dict:
        return self.rpc(
            token,
            "agent_request_approval",
            {
                "p_thread_key": thread_key,
                "p_action_type": action_type,
                "p_payload": payload,
                "p_customer_message": message,
            },
        )
