import json
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException, Query

from ..database import get_db
from ..schemas import MistakeCreate, MistakeUpdate

router = APIRouter(prefix="/api/mistakes", tags=["mistakes"])

# 艾宾浩斯间隔天数（按 mastery_level 0..3）
REVIEW_INTERVAL_DAYS = {0: 1, 1: 3, 2: 7, 3: 30}


def _row_to_mistake(row: Any, variants: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    data = dict(row)
    data["figure_paths"] = json.loads(data.get("figure_paths") or "[]")
    data["knowledge_tags"] = json.loads(data.get("knowledge_tags") or "[]")
    if variants is not None:
        data["variants"] = variants
    return data


@router.get("")
def list_mistakes(
    subject: Optional[str] = Query(default=None),
    mastery: Optional[int] = Query(default=None),
    due_only: bool = Query(default=False),
    q: Optional[str] = Query(default=None),
):
    sql = "SELECT * FROM mistakes WHERE 1=1"
    params: List[Any] = []

    if subject and subject != "全部":
        sql += " AND subject = ?"
        params.append(subject)
    if mastery is not None:
        sql += " AND mastery_level = ?"
        params.append(mastery)
    if due_only:
        sql += " AND mastery_level < 3 AND next_review_at <= ?"
        params.append(datetime.now().isoformat(timespec="seconds"))
    if q and q.strip():
        like = f"%{q.strip()}%"
        sql += " AND (question_md LIKE ? OR knowledge_tags LIKE ? OR analysis_md LIKE ? OR error_reason LIKE ?)"
        params.extend([like, like, like, like])

    sql += " ORDER BY id DESC"

    with get_db() as conn:
        rows = conn.execute(sql, params).fetchall()
        variant_rows = conn.execute(
            "SELECT * FROM generated_questions ORDER BY id DESC"
        ).fetchall()

    variants_by_mistake: Dict[int, List[Dict[str, Any]]] = {}
    for vr in variant_rows:
        v = dict(vr)
        variants_by_mistake.setdefault(v["source_mistake_id"], []).append(v)

    return [_row_to_mistake(r, variants_by_mistake.get(r["id"], [])) for r in rows]


@router.get("/stats")
def get_stats():
    now = datetime.now().isoformat(timespec="seconds")
    with get_db() as conn:
        total = conn.execute("SELECT COUNT(*) FROM mistakes").fetchone()[0]
        due = conn.execute(
            "SELECT COUNT(*) FROM mistakes WHERE mastery_level < 3 AND next_review_at <= ?",
            (now,),
        ).fetchone()[0]
        mastered = conn.execute(
            "SELECT COUNT(*) FROM mistakes WHERE mastery_level >= 3"
        ).fetchone()[0]
        variants_total = conn.execute("SELECT COUNT(*) FROM generated_questions").fetchone()[0]
        worksheets_total = conn.execute("SELECT COUNT(*) FROM worksheets").fetchone()[0]
        by_subject = conn.execute(
            "SELECT subject, COUNT(*) as count FROM mistakes GROUP BY subject ORDER BY count DESC"
        ).fetchall()
        by_reason = conn.execute(
            "SELECT error_reason as reason, COUNT(*) as count FROM mistakes GROUP BY error_reason ORDER BY count DESC LIMIT 6"
        ).fetchall()
        all_tags_rows = conn.execute("SELECT knowledge_tags FROM mistakes").fetchall()
        recent_rows = conn.execute(
            "SELECT * FROM mistakes ORDER BY id DESC LIMIT 5"
        ).fetchall()
        due_rows = conn.execute(
            "SELECT * FROM mistakes WHERE mastery_level < 3 AND next_review_at <= ? ORDER BY next_review_at ASC LIMIT 5",
            (now,),
        ).fetchall()

    tag_counts: Dict[str, int] = {}
    for tr in all_tags_rows:
        for tag in json.loads(tr[0] or "[]"):
            t = str(tag).strip()
            if t:
                tag_counts[t] = tag_counts.get(t, 0) + 1
    top_tags = [
        {"tag": k, "count": v}
        for k, v in sorted(tag_counts.items(), key=lambda x: x[1], reverse=True)[:10]
    ]

    return {
        "total": total,
        "due": due,
        "mastered": mastered,
        "variants_total": variants_total,
        "worksheets_total": worksheets_total,
        "by_subject": [dict(r) for r in by_subject],
        "by_reason": [dict(r) for r in by_reason],
        "top_tags": top_tags,
        "recent_mistakes": [_row_to_mistake(r) for r in recent_rows],
        "due_mistakes": [_row_to_mistake(r) for r in due_rows],
    }


@router.post("")
def create_mistake(payload: MistakeCreate):
    now = datetime.now()
    now_str = now.isoformat(timespec="seconds")
    next_review = (now + timedelta(days=1)).isoformat(timespec="seconds")
    with get_db() as conn:
        cur = conn.execute(
            """
            INSERT INTO mistakes (
                paper_id, subject, grade, question_md, figure_paths, source_image_path,
                student_answer, correct_answer, analysis_md, error_reason,
                knowledge_tags, mastery_level, review_count, next_review_at,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
            """,
            (
                payload.paper_id,
                payload.subject,
                payload.grade,
                payload.question_md,
                json.dumps(payload.figure_paths, ensure_ascii=False),
                payload.source_image_path,
                payload.student_answer,
                payload.correct_answer,
                payload.analysis_md,
                payload.error_reason,
                json.dumps(payload.knowledge_tags, ensure_ascii=False),
                next_review,
                now_str,
                now_str,
            ),
        )
        row = conn.execute("SELECT * FROM mistakes WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _row_to_mistake(row, [])


@router.get("/{mistake_id}")
def get_mistake(mistake_id: int):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM mistakes WHERE id = ?", (mistake_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="错题不存在")
        variants = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM generated_questions WHERE source_mistake_id = ? ORDER BY id DESC",
                (mistake_id,),
            ).fetchall()
        ]
    return _row_to_mistake(row, variants)


@router.put("/{mistake_id}")
def update_mistake(mistake_id: int, payload: MistakeUpdate):
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM mistakes WHERE id = ?", (mistake_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="错题不存在")

        updates = payload.model_dump(exclude_none=True)
        now = datetime.now()
        fields: List[str] = []
        values: List[Any] = []

        for key, val in updates.items():
            if key in ("figure_paths", "knowledge_tags"):
                fields.append(f"{key} = ?")
                values.append(json.dumps(val, ensure_ascii=False))
            else:
                fields.append(f"{key} = ?")
                values.append(val)

        if "mastery_level" in updates:
            lvl = max(0, min(3, int(updates["mastery_level"])))
            days = REVIEW_INTERVAL_DAYS.get(lvl, 3)
            fields.append("review_count = review_count + 1")
            fields.append("next_review_at = ?")
            values.append((now + timedelta(days=days)).isoformat(timespec="seconds"))

        fields.append("updated_at = ?")
        values.append(now.isoformat(timespec="seconds"))
        values.append(mistake_id)

        conn.execute(f"UPDATE mistakes SET {', '.join(fields)} WHERE id = ?", values)
        row = conn.execute("SELECT * FROM mistakes WHERE id = ?", (mistake_id,)).fetchone()
        variants = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM generated_questions WHERE source_mistake_id = ? ORDER BY id DESC",
                (mistake_id,),
            ).fetchall()
        ]
    return _row_to_mistake(row, variants)


@router.delete("/{mistake_id}")
def delete_mistake(mistake_id: int):
    with get_db() as conn:
        cur = conn.execute("DELETE FROM mistakes WHERE id = ?", (mistake_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="错题不存在")
    return {"ok": True}
