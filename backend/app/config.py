import json
import os
from pathlib import Path
from typing import Optional
from pydantic import BaseModel


# 统一数据目录：Docker 中挂载到 /app/data，本地开发默认在项目根目录 ./data
BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = Path(os.getenv("WRONGBOOK_DATA_DIR", str(BASE_DIR / "data"))).resolve()
UPLOADS_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "wrongbook.db"
SETTINGS_FILE = DATA_DIR / "settings.json"

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


class AISettings(BaseModel):
    provider: str = "gemini"  # "gemini" | "openai_compatible"
    gemini_api_key: str = ""
    gemini_base_url: str = "https://generativelanguage.googleapis.com"
    gemini_vision_model: str = "gemini-3.5-flash-lite"
    gemini_reasoning_model: str = "gemini-3.5-flash-lite"
    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    openai_vision_model: str = "gpt-4o-mini"
    openai_reasoning_model: str = "gpt-4o-mini"
    proxy_enabled: bool = True
    proxy_url: str = ""
    enable_science_double_check: bool = True
    update_check_url: str = "https://raw.githubusercontent.com/crashdada/duwrbook/main/VERSION"
    update_webhook_url: str = ""
    update_webhook_token: str = ""

    def effective_proxy(self) -> str:
        if not self.proxy_enabled:
            return ""
        return self.proxy_url.strip()


def _env_defaults() -> AISettings:
    return AISettings(
        provider=os.getenv("AI_PROVIDER", "gemini"),
        gemini_api_key=os.getenv("GEMINI_API_KEY", ""),
        gemini_base_url=os.getenv("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com"),
        gemini_vision_model=os.getenv("GEMINI_VISION_MODEL", "gemini-3.5-flash-lite"),
        gemini_reasoning_model=os.getenv("GEMINI_REASONING_MODEL", "gemini-3.5-flash-lite"),
        openai_api_key=os.getenv("OPENAI_API_KEY", ""),
        openai_base_url=os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1"),
        openai_vision_model=os.getenv("OPENAI_VISION_MODEL", "gpt-4o-mini"),
        openai_reasoning_model=os.getenv("OPENAI_REASONING_MODEL", "gpt-4o-mini"),
        proxy_enabled=os.getenv("PROXY_ENABLED", "true").lower() == "true",
        proxy_url=os.getenv("HTTPS_PROXY", os.getenv("HTTP_PROXY", "")),
        enable_science_double_check=os.getenv("ENABLE_SCIENCE_DOUBLE_CHECK", "true").lower() == "true",
        update_check_url=os.getenv(
            "UPDATE_CHECK_URL",
            "https://raw.githubusercontent.com/crashdada/duwrbook/main/VERSION",
        ),
        update_webhook_url=os.getenv("UPDATE_WEBHOOK_URL", ""),
        update_webhook_token=os.getenv("UPDATE_WEBHOOK_TOKEN", ""),
    )


def load_settings() -> AISettings:
    defaults = _env_defaults()
    if not SETTINGS_FILE.exists():
        return defaults
    try:
        raw = json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
        merged = defaults.model_dump()
        for k, v in raw.items():
            if k in merged and v is not None:
                merged[k] = v
        return AISettings(**merged)
    except Exception:
        return defaults


def save_settings(new_settings: AISettings) -> AISettings:
    SETTINGS_FILE.write_text(
        json.dumps(new_settings.model_dump(), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return new_settings


def mask_secret(secret: Optional[str]) -> str:
    if not secret:
        return ""
    if len(secret) <= 8:
        return "****"
    return f"{secret[:4]}****{secret[-4:]}"
