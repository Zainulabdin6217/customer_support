from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    api_host: str = "127.0.0.1"
    api_port: int = 8010
    frontend_origin: str = "http://127.0.0.1:5173"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    openrouter_api_key: str = ""
    openrouter_model: str = "openai/gpt-4o-mini"
    model_config = SettingsConfigDict(env_file=str(_ENV_FILE), extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
