import io
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from PIL import Image, ImageOps

from ..ai_service import AIServiceError, extract_questions_from_image
from ..config import UPLOADS_DIR
from ..database import get_db
from ..image_enhance import enhance_paper_figure

router = APIRouter(prefix="/api/capture", tags=["capture"])


def _save_normalized_image(
    raw_bytes: bytes,
    prefix: str = "paper",
    max_edge: int = 2200,
    enhance_figure: bool = False,
) -> str:
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img = ImageOps.exif_transpose(img)
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        elif img.mode == "L":
            img = img.convert("RGB")
        w, h = img.size
        if max(w, h) > max_edge:
            scale = max_edge / float(max(w, h))
            img = img.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)
        if enhance_figure:
            img = enhance_paper_figure(img, strength="normal")
        filename = f"{prefix}_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}.jpg"
        out_path = UPLOADS_DIR / filename
        img.save(out_path, format="JPEG", quality=92, optimize=True)
        return filename
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"无法读取图片，请确认文件格式正确：{exc}")


@router.post("/upload")
async def upload_image(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    subject: str = Form(default="数学"),
    kind: str = Form(default="paper"),  # paper | figure
    enhance: bool = Form(default=True),
):
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="上传文件为空")
    filename = _save_normalized_image(
        raw,
        prefix=kind,
        enhance_figure=(kind == "figure" and enhance),
    )
    paper_id: Optional[int] = None
    if kind == "paper":
        now = datetime.now().isoformat(timespec="seconds")
        paper_title = title.strip() or f"{subject}试卷_{datetime.now().strftime('%m-%d %H:%M')}"
        with get_db() as conn:
            cur = conn.execute(
                "INSERT INTO papers (title, subject, image_path, created_at) VALUES (?, ?, ?, ?)",
                (paper_title, subject, filename, now),
            )
            paper_id = cur.lastrowid
    return {
        "paper_id": paper_id,
        "filename": filename,
        "url": f"/uploads/{filename}",
    }


def _crop_figure_boxes(img_path: Path, boxes: list[list[int]]) -> list[str]:
    if not boxes:
        return []
    saved: list[str] = []
    try:
        with Image.open(img_path) as img:
            w, h = img.size
            for box in boxes[:3]:
                ymin, xmin, ymax, xmax = box
                # 上下收紧边距避免带入相邻题干文字与括号答案，左右保留 1% 防切字母
                pad_y = int(h * 0.004)
                pad_x = int(w * 0.01)
                left = max(0, int(w * xmin / 1000.0) - pad_x)
                top = max(0, int(h * ymin / 1000.0) - pad_y)
                right = min(w, int(w * xmax / 1000.0) + pad_x)
                bottom = min(h, int(h * ymax / 1000.0) + pad_y)
                if right - left < 30 or bottom - top < 30:
                    continue
                cropped = img.crop((left, top, right, bottom))
                cropped = enhance_paper_figure(cropped, strength="normal")
                fname = f"figure_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}.jpg"
                cropped.save(UPLOADS_DIR / fname, format="JPEG", quality=92, optimize=True)
                saved.append(fname)
    except Exception:
        return saved
    return saved


@router.post("/enhance-figure/{filename}")
def enhance_existing_figure(filename: str, strength: str = "strong"):
    # 安全校验，防止路径穿越
    if "/" in filename or "\\" in filename or ".." in filename:
        raise HTTPException(status_code=400, detail="非法文件名")
    src = UPLOADS_DIR / filename
    if not src.is_file():
        raise HTTPException(status_code=404, detail="配图文件不存在")
    if strength not in ("normal", "strong"):
        strength = "strong"
    try:
        with Image.open(src) as img:
            enhanced = enhance_paper_figure(img, strength=strength)
        new_name = f"figure_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}.jpg"
        enhanced.save(UPLOADS_DIR / new_name, format="JPEG", quality=92, optimize=True)
        return {"filename": new_name, "url": f"/uploads/{new_name}"}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"增强配图失败：{exc}")


@router.post("/analyze")
async def analyze_image(
    file: UploadFile = File(...),
    mode: str = Form(default="single"),  # single | page
    subject: str = Form(default=""),
):
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="待识别图片为空")
    filename = _save_normalized_image(raw, prefix="crop" if mode == "single" else "page")
    img_path = Path(UPLOADS_DIR) / filename
    try:
        questions = await extract_questions_from_image(
            image_path=img_path,
            mode=mode,
            subject_hint=subject.strip(),
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    # 自动裁剪 AI 检测到的插图区域
    for q in questions:
        boxes = q.pop("figure_boxes", []) or []
        q["figure_paths"] = _crop_figure_boxes(img_path, boxes)

    return {
        "image_filename": filename,
        "image_url": f"/uploads/{filename}",
        "questions": questions,
    }
