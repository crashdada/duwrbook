import json
from datetime import datetime
from fastapi import APIRouter, HTTPException

from ..database import get_db
from ..schemas import WorksheetCreate

router = APIRouter(prefix="/api/worksheets", tags=["worksheets"])


@router.get("")
def list_worksheets():
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM worksheets ORDER BY id DESC LIMIT 30").fetchall()
    result = []
    for r in rows:
        item = dict(r)
        item["items"] = json.loads(item.pop("items_json") or "[]")
        item["include_answer"] = bool(item["include_answer"])
        result.append(item)
    return result


@router.post("")
def create_worksheet(payload: WorksheetCreate):
    now = datetime.now().isoformat(timespec="seconds")
    items_json = json.dumps([i.model_dump() for i in payload.items], ensure_ascii=False)
    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO worksheets (title, items_json, include_answer, created_at) VALUES (?, ?, ?, ?)",
            (payload.title.strip() or "错题重做练习卷", items_json, 1 if payload.include_answer else 0, now),
        )
        row = conn.execute("SELECT * FROM worksheets WHERE id = ?", (cur.lastrowid,)).fetchone()
    res = dict(row)
    res["items"] = json.loads(res.pop("items_json") or "[]")
    res["include_answer"] = bool(res["include_answer"])
    return res


@router.delete("/{worksheet_id}")
def delete_worksheet(worksheet_id: int):
    with get_db() as conn:
        cur = conn.execute("DELETE FROM worksheets WHERE id = ?", (worksheet_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="练习卷不存在")
    return {"ok": True}
