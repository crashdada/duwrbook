from fastapi import APIRouter, HTTPException
from ..ai_service import AIServiceError, test_connection
from ..config import AISettings, load_settings, mask_secret, save_settings
from ..schemas import SettingsUpdateRequest

router = APIRouter(prefix="/api/settings", tags=["settings"])


def _public_settings(cfg: AISettings) -> dict:
    return {
        "provider": cfg.provider,
        "gemini_api_key_masked": mask_secret(cfg.gemini_api_key),
        "has_gemini_key": bool(cfg.gemini_api_key.strip()),
        "gemini_base_url": cfg.gemini_base_url,
        "gemini_vision_model": cfg.gemini_vision_model,
        "gemini_reasoning_model": cfg.gemini_reasoning_model,
        "openai_api_key_masked": mask_secret(cfg.openai_api_key),
        "has_openai_key": bool(cfg.openai_api_key.strip()),
        "openai_base_url": cfg.openai_base_url,
        "openai_vision_model": cfg.openai_vision_model,
        "openai_reasoning_model": cfg.openai_reasoning_model,
        "proxy_enabled": cfg.proxy_enabled,
        "proxy_url": cfg.proxy_url,
        "enable_science_double_check": cfg.enable_science_double_check,
        "update_check_url": cfg.update_check_url,
        "update_webhook_url": cfg.update_webhook_url,
        "has_update_webhook_token": bool(cfg.update_webhook_token.strip()),
        "update_webhook_token_masked": mask_secret(cfg.update_webhook_token),
    }


@router.get("")
def get_settings():
    return _public_settings(load_settings())


@router.put("")
def update_settings(payload: SettingsUpdateRequest):
    current = load_settings().model_dump()
    updates = payload.model_dump(exclude_none=True)
    # 留空密钥字段表示不修改已有密钥
    for secret_field in ("gemini_api_key", "openai_api_key", "update_webhook_token"):
        if secret_field in updates and updates[secret_field] == "":
            updates.pop(secret_field)
    current.update(updates)
    saved = save_settings(AISettings(**current))
    return _public_settings(saved)


@router.post("/test")
async def test_ai_settings():
    try:
        return await test_connection(load_settings())
    except AIServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
