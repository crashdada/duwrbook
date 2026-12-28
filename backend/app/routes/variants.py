import json
from datetime import datetime
from fastapi import APIRouter, HTTPException

from ..ai_service import AIServiceError, generate_variant_questions
from ..database import get_db
from ..schemas import VariantGenerateRequest, VariantStatusUpdate

router = APIRouter(prefix="/api/variants", tags=["variants"])


@router.post("/generate")
async def generate_variants(payload: VariantGenerateRequest):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM mistakes WHERE id = ?", (payload.mistake_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="原错题不存在")
        mistake = dict(row)
        mistake["figure_paths"] = json.loads(mistake.get("figure_paths") or "[]")
        mistake["knowledge_tags"] = json.loads(mistake.get("knowledge_tags") or "[]")

    try:
        generated = await generate_variant_questions(
            mistake=mistake,
            count=payload.count,
            difficulty=payload.difficulty,
            variant_type=payload.variant_type,
            extra_instruction=payload.extra_instruction,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    now = datetime.now().isoformat(timespec="seconds")
    saved = []
    with get_db() as conn:
        for g in generated:
            cur = conn.execute(
                """
                INSERT INTO generated_questions (
                    source_mistake_id, subject, difficulty, variant_type,
                    question_md, figure_svg, figure_path, answer_md, analysis_md,
                    verified, verify_note, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, 'pending', ?)
                """,
                (
                    payload.mistake_id,
                    mistake["subject"],
                    payload.difficulty,
                    payload.variant_type,
                    g["question_md"],
                    g["figure_svg"],
                    g["answer_md"],
                    g["analysis_md"],
                    g["verified"],
                    g["verify_note"],
                    now,
                ),
            )
            saved.append(
                dict(conn.execute("SELECT * FROM generated_questions WHERE id = ?", (cur.lastrowid,)).fetchone())
            )
    return {"variants": saved}


@router.put("/{variant_id}/status")
def update_variant_status(variant_id: int, payload: VariantStatusUpdate):
    if payload.status not in ("pending", "correct", "wrong"):
        raise HTTPException(status_code=400, detail="无效状态")
    with get_db() as conn:
        cur = conn.execute(
            "UPDATE generated_questions SET status = ? WHERE id = ?",
            (payload.status, variant_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="变式题不存在")
        row = conn.execute("SELECT * FROM generated_questions WHERE id = ?", (variant_id,)).fetchone()
    return dict(row)


@router.delete("/{variant_id}")
def delete_variant(variant_id: int):
    with get_db() as conn:
        cur = conn.execute("DELETE FROM generated_questions WHERE id = ?", (variant_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="变式题不存在")
    return {"ok": True}
