import os
import re
import sqlite3
import tempfile
import time
from datetime import datetime
from pathlib import Path
from typing import Tuple

import httpx
from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from ..config import BASE_DIR, DB_PATH, load_settings

router = APIRouter(prefix="/api/system", tags=["system"])


def get_app_version() -> str:
    vf = BASE_DIR / "VERSION"
    if vf.exists():
        return vf.read_text(encoding="utf-8").strip() or "0.3.0"
    return "0.3.0"


def _parse_semver(v: str) -> Tuple[int, ...]:
    cleaned = v.strip().lstrip("vV")
    nums = re.findall(r"\d+", cleaned)
    return tuple(int(x) for x in nums) if nums else (0,)


def _remove_file_silently(path: str) -> None:
    try:
        Path(path).unlink(missing_ok=True)
    except Exception:
        pass


@router.get("/version")
def get_version_info():
    cfg = load_settings()
    changelog_path = BASE_DIR / "CHANGELOG.md"
    changelog = changelog_path.read_text(encoding="utf-8") if changelog_path.exists() else ""
    db_size_kb = round(DB_PATH.stat().st_size / 1024, 1) if DB_PATH.exists() else 0.0
    in_docker = os.getenv("RUNNING_IN_DOCKER", "").lower() in ("1", "true", "yes") or Path("/.dockerenv").exists()

    return {
        "version": get_app_version(),
        "in_docker": in_docker,
        "db_size_kb": db_size_kb,
        "update_check_url": cfg.update_check_url,
        "changelog_md": changelog,
    }


class CheckUpdateRequest(BaseModel):
    url: str = ""


@router.post("/check-update")
async def check_update(payload: CheckUpdateRequest):
    cfg = load_settings()
    target_url = (payload.url or cfg.update_check_url or "").strip()
    current = get_app_version()

    if not target_url:
        raise HTTPException(
            status_code=400,
            detail="请先填写远程版本检查地址（例如 GitHub 仓库的 VERSION 文件原始链接或 Releases API）。",
        )

    client_kwargs = {"timeout": 15.0, "follow_redirects": True}
    proxy = cfg.effective_proxy()
    if proxy:
        client_kwargs["proxy"] = proxy

    try:
        async with httpx.AsyncClient(**client_kwargs) as client:
            resp = await client.get(target_url, headers={"Accept": "application/vnd.github+json, text/plain, */*"})
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=400, detail=f"连接更新源失败：{exc}") from exc

    if resp.status_code >= 400:
        raise HTTPException(status_code=400, detail=f"更新源返回错误 ({resp.status_code})")

    latest = ""
    release_notes = ""
    release_url = ""

    # 兼容 GitHub Releases API JSON 与纯文本 VERSION 文件
    content_type = resp.headers.get("content-type", "")
    if "application/json" in content_type or resp.text.lstrip().startswith("{"):
        try:
            data = resp.json()
            latest = str(data.get("tag_name") or data.get("version") or "").strip().lstrip("vV")
            release_notes = str(data.get("body") or data.get("notes") or "").strip()
            release_url = str(data.get("html_url") or data.get("url") or "").strip()
        except Exception:
            latest = resp.text.strip().splitlines()[0].strip().lstrip("vV")
    else:
        lines = [ln.strip() for ln in resp.text.splitlines() if ln.strip()]
        latest = lines[0].lstrip("vV") if lines else ""

    if not latest:
        raise HTTPException(status_code=400, detail="未能从更新源解析出有效版本号")

    has_update = _parse_semver(latest) > _parse_semver(current)
    return {
        "current_version": current,
        "latest_version": latest,
        "has_update": has_update,
        "release_notes": release_notes,
        "release_url": release_url,
    }


@router.get("/backup")
def download_db_backup(background_tasks: BackgroundTasks):
    if not DB_PATH.exists():
        raise HTTPException(status_code=404, detail="数据库文件尚未初始化")

    ver = get_app_version()
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    download_name = f"duwrbook_v{ver}_{ts}.db"

    # 使用 SQLite 在线安全热备，确保并发读写时不损坏文件
    fd, tmp_path = tempfile.mkstemp(prefix="duwrbook_backup_", suffix=".db")
    os.close(fd)
    try:
        src = sqlite3.connect(str(DB_PATH))
        dst = sqlite3.connect(tmp_path)
        with dst:
            src.backup(dst)
        dst.close()
        src.close()
    except Exception as exc:
        _remove_file_silently(tmp_path)
        raise HTTPException(status_code=500, detail=f"生成数据库备份失败：{exc}") from exc

    background_tasks.add_task(_remove_file_silently, tmp_path)
    return FileResponse(
        path=tmp_path,
        filename=download_name,
        media_type="application/octet-stream",
    )


class ProxyTestRequest(BaseModel):
    proxy_enabled: bool = True
    proxy_url: str = ""


@router.post("/test-proxy")
async def test_proxy(payload: ProxyTestRequest):
    proxy = payload.proxy_url.strip() if payload.proxy_enabled else ""
    client_kwargs = {"timeout": 10.0, "follow_redirects": True}
    if proxy:
        client_kwargs["proxy"] = proxy

    targets = [
        ("Google Gemini API", "https://generativelanguage.googleapis.com"),
        ("GitHub 更新源", "https://raw.githubusercontent.com/crashdada/duwrbook/main/VERSION"),
    ]
    results = []
    async with httpx.AsyncClient(**client_kwargs) as client:
        for name, url in targets:
            t0 = time.perf_counter()
            try:
                resp = await client.get(url)
                ms = int((time.perf_counter() - t0) * 1000)
                # Gemini 根路径返回 404/200 都代表网络与 TLS 正常连通
                ok = resp.status_code < 500
                results.append({"name": name, "ok": ok, "status": resp.status_code, "ms": ms, "error": ""})
            except Exception as exc:
                ms = int((time.perf_counter() - t0) * 1000)
                results.append({"name": name, "ok": False, "status": 0, "ms": ms, "error": str(exc)})

    return {
        "mode": f"代理 ({proxy})" if proxy else "直连（未启用代理）",
        "all_ok": all(r["ok"] for r in results),
        "results": results,
    }


@router.post("/trigger-update")
async def trigger_remote_update():
    cfg = load_settings()
    url = cfg.update_webhook_url.strip()
    if not url:
        raise HTTPException(
            status_code=400,
            detail="尚未配置远程更新 Webhook 地址（例如 NAS 上的 Watchtower HTTP API 地址）。",
        )

    headers = {}
    if cfg.update_webhook_token.strip():
        headers["Authorization"] = f"Bearer {cfg.update_webhook_token.strip()}"

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, headers=headers)
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=400, detail=f"触发远程更新失败：{exc}") from exc

    if resp.status_code >= 400:
        raise HTTPException(
            status_code=400,
            detail=f"更新服务返回错误 ({resp.status_code})：{resp.text[:200]}",
        )

    return {"ok": True, "message": "已向更新服务发送升级指令，容器将在约 10~30 秒内自动拉取最新镜像并重启，稍后刷新页面即可。"}
