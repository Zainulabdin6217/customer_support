import uvicorn

from customer_agent.config import get_settings

if __name__ == "__main__":
    settings = get_settings()
    uvicorn.run("customer_agent.api:app", host=settings.api_host, port=settings.api_port, reload=True)

