from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from customer_agent.agentic_bank_graph import build_bank_graph
from customer_agent.banking_service import SupabaseBankingService, SupabaseNotConfigured
from customer_agent.config import get_settings
from customer_agent.schemas import BankChatRequest, BankChatResponse

settings = get_settings()
banking_service = SupabaseBankingService(settings.supabase_url, settings.supabase_anon_key)
bank_graph = build_bank_graph(
    banking_service, settings.openrouter_api_key, settings.openrouter_model
)


app = FastAPI(
    title="Northstar AI Banking Support API",
    version="0.4.0",
    description="Authenticated simulated banking support with LangGraph and human escalation.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root() -> dict:
    return {"service": "customer-transaction-agent", "docs": "/docs", "health": "/health"}


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "supabase_configured": bool(settings.supabase_url and settings.supabase_anon_key),
        "openrouter_configured": bool(settings.openrouter_api_key),
    }


def bearer_token(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    return authorization.removeprefix("Bearer ").strip()


@app.post("/v1/agent/chat", response_model=BankChatResponse)
def bank_chat(
    payload: BankChatRequest,
    authorization: str | None = Header(default=None),
) -> BankChatResponse:
    token = bearer_token(authorization)
    try:
        user = banking_service.authenticated_user(token)
        user_id = user["id"]
        conversation = banking_service.conversation(token, payload.thread_id)
        history = banking_service.history(token, conversation["id"])
        result = bank_graph.invoke(
            {
                "user_id": user_id,
                "access_token": token,
                "thread_id": payload.thread_id,
                "message": payload.message,
                "proposed_action": conversation.get("pending_action"),
                "history": history,
            }
        )
        case_evidence = next(
            (item["id"] for item in result.get("evidence", []) if item["type"] == "case"),
            None,
        )
        banking_service.store_exchange(
            token,
            payload.thread_id,
            payload.message,
            result["reply"],
            result.get("proposed_action"),
            case_evidence,
        )
        return BankChatResponse(
            thread_id=payload.thread_id,
            intent=result["intent"],
            reply=result["reply"],
            evidence=result.get("evidence", []),
            proposed_action=result.get("proposed_action"),
            escalated=result.get("escalated", False),
        )
    except SupabaseNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
