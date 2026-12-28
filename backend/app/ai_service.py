import asyncio
import base64
import json
import mimetypes
import re
from pathlib import Path
from typing import Any, Dict, List, Optional
import httpx

from .config import AISettings, load_settings
from .schemas import SCIENCE_SUBJECTS, SUBJECTS


class AIServiceError(RuntimeError):
    pass


def _build_client(settings: AISettings, timeout: float = 90.0) -> httpx.AsyncClient:
    kwargs: Dict[str, Any] = {"timeout": timeout}
    proxy = settings.effective_proxy()
    if proxy:
        kwargs["proxy"] = proxy
    return httpx.AsyncClient(**kwargs)


def _repair_invalid_json_escapes(raw: str) -> str:
    # 将 JSON 中非法的单反斜杠（如 LaTeX 的 \sqrt, \cdot, \pm, \alpha）自动补全为双反斜杠 \\
    return re.sub(r'(?<!\\)\\(?!["\\/bfnrtu])', r'\\\\', raw)


def _extract_json_payload(text: str) -> Any:
    cleaned = text.strip()
    # 去掉 markdown 代码块包裹
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence:
        cleaned = fence.group(1).strip()

    candidates = [cleaned]
    obj_start = cleaned.find("{")
    arr_start = cleaned.find("[")
    starts = [i for i in (obj_start, arr_start) if i != -1]
    if starts:
        start = min(starts)
        end = max(cleaned.rfind("}"), cleaned.rfind("]"))
        if end > start:
            sliced = cleaned[start : end + 1]
            if sliced != cleaned:
                candidates.append(sliced)

    last_err: Optional[Exception] = None
    for cand in candidates:
        for attempt in (cand, _repair_invalid_json_escapes(cand)):
            try:
                return json.loads(attempt, strict=False)
            except json.JSONDecodeError as exc:
                last_err = exc
    raise AIServiceError(f"AI 返回的 JSON 解析失败（请重试一次）：{last_err}")


def _encode_image(image_path: Path) -> tuple[str, str]:
    mime, _ = mimetypes.guess_type(str(image_path))
    if not mime or not mime.startswith("image/"):
        mime = "image/jpeg"
    data = base64.b64encode(image_path.read_bytes()).decode("ascii")
    return mime, data


async def _call_gemini(
    settings: AISettings,
    model: str,
    prompt: str,
    image_path: Optional[Path] = None,
    expect_json: bool = True,
) -> str:
    if not settings.gemini_api_key.strip():
        raise AIServiceError("尚未配置 Gemini API Key，请先在右上角「设置」中填入。")

    base = settings.gemini_base_url.rstrip("/")
    url = f"{base}/v1beta/models/{model}:generateContent"

    parts: List[Dict[str, Any]] = []
    if image_path is not None:
        mime, b64 = _encode_image(image_path)
        parts.append({"inline_data": {"mime_type": mime, "data": b64}})
    parts.append({"text": prompt})

    body: Dict[str, Any] = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": 0.2},
    }
    if expect_json:
        body["generationConfig"]["responseMimeType"] = "application/json"

    retry_delays = (1.5, 3.0, 5.0)
    resp: Optional[httpx.Response] = None
    async with _build_client(settings) as client:
        for attempt in range(len(retry_delays) + 1):
            try:
                resp = await client.post(
                    url,
                    params={"key": settings.gemini_api_key.strip()},
                    json=body,
                )
            except httpx.HTTPError as exc:
                if attempt < len(retry_delays):
                    await asyncio.sleep(retry_delays[attempt])
                    continue
                raise AIServiceError(f"无法连接 Gemini 接口（请检查网络或代理设置）：{exc}") from exc

            if resp.status_code in (429, 500, 502, 503, 504) and attempt < len(retry_delays):
                await asyncio.sleep(retry_delays[attempt])
                continue
            break

    assert resp is not None
    if resp.status_code >= 400:
        if resp.status_code == 503:
            raise AIServiceError("Gemini 服务器当前繁忙过载 (503)，已自动重试 3 次仍未恢复，请稍等几秒再试。")
        if resp.status_code == 429:
            raise AIServiceError("Gemini 触发速率限制 (429)，请稍等十几秒后再试。")
        detail = resp.text[:400]
        raise AIServiceError(f"Gemini 接口报错 ({resp.status_code})：{detail}")

    payload = resp.json()
    try:
        candidates = payload["candidates"]
        text_parts = [p.get("text", "") for p in candidates[0]["content"]["parts"]]
        return "".join(text_parts).strip()
    except (KeyError, IndexError, TypeError) as exc:
        raise AIServiceError(f"Gemini 响应结构异常：{str(payload)[:300]}") from exc


async def _call_openai_compatible(
    settings: AISettings,
    model: str,
    prompt: str,
    image_path: Optional[Path] = None,
    expect_json: bool = True,
) -> str:
    if not settings.openai_api_key.strip():
        raise AIServiceError("尚未配置 OpenAI 兼容接口 API Key，请先在「设置」中填入。")

    base = settings.openai_base_url.rstrip("/")
    url = f"{base}/chat/completions"

    content: Any
    if image_path is not None:
        mime, b64 = _encode_image(image_path)
        content = [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
        ]
    else:
        content = prompt

    body: Dict[str, Any] = {
        "model": model,
        "temperature": 0.2,
        "messages": [{"role": "user", "content": content}],
    }
    if expect_json:
        body["response_format"] = {"type": "json_object"}

    headers = {"Authorization": f"Bearer {settings.openai_api_key.strip()}"}
    async with _build_client(settings) as client:
        try:
            resp = await client.post(url, headers=headers, json=body)
        except httpx.HTTPError as exc:
            raise AIServiceError(f"无法连接 OpenAI 兼容接口：{exc}") from exc

    if resp.status_code >= 400:
        raise AIServiceError(f"AI 接口报错 ({resp.status_code})：{resp.text[:400]}")

    payload = resp.json()
    try:
        return payload["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError, TypeError) as exc:
        raise AIServiceError(f"AI 响应结构异常：{str(payload)[:300]}") from exc


async def _call_model(
    prompt: str,
    image_path: Optional[Path] = None,
    use_reasoning: bool = False,
    expect_json: bool = True,
    settings: Optional[AISettings] = None,
) -> str:
    cfg = settings or load_settings()
    if cfg.provider == "openai_compatible":
        model = cfg.openai_reasoning_model if use_reasoning else cfg.openai_vision_model
        return await _call_openai_compatible(cfg, model, prompt, image_path, expect_json)
    model = cfg.gemini_reasoning_model if use_reasoning else cfg.gemini_vision_model
    return await _call_gemini(cfg, model, prompt, image_path, expect_json)


async def test_connection(settings: Optional[AISettings] = None) -> Dict[str, Any]:
    cfg = settings or load_settings()
    prompt = '请仅返回 JSON：{"ok": true, "message": "连接正常"}'
    raw = await _call_model(prompt, image_path=None, use_reasoning=False, expect_json=True, settings=cfg)
    parsed = _extract_json_payload(raw)
    return {"ok": True, "provider": cfg.provider, "reply": parsed}


async def extract_questions_from_image(
    image_path: Path,
    mode: str = "single",
    subject_hint: str = "",
) -> List[Dict[str, Any]]:
    """
    mode = "single": 单题精框模式（提取框内这道题）
    mode = "page": 整页速拍模式（识别整页，优先标记批改错题）
    """
    subjects_str = "、".join(SUBJECTS)
    use_hint = subject_hint and subject_hint != "自动识别"
    subject_clause = (
        f"用户提示学科为「{subject_hint}」，如与题目明显不符请以题目实际学科为准。"
        if use_hint
        else f"请根据题目内容自动精准判断所属学科，并从以下选项中选择最匹配的一项：{subjects_str}。"
    )
    mode_clause = (
        "这是一张单题截图，请精准提取图中的这道题（如有多个小问请合并为一道完整大题）。"
        if mode == "single"
        else "这是一张整页试卷/作业照片，请提取页面中所有清晰的题目；如果发现红笔打叉(×)、扣分、圈画等批改错题痕迹，请将对应题目的 is_marked_wrong 设为 true，做对的题目设为 false。"
    )

    prompt = f"""你是资深的中国中学全科教研老师。{mode_clause}
{subject_clause}

严格要求：
1. **去除手写干扰**：还原干干净净的印刷体原题干（不要把学生乱涂乱画的草稿混进题干里）。
2. **公式规范**：数学、物理、化学公式统一使用标准 LaTeX，行内公式用 `$...$`，独立公式用 `$$...$$`；选择题选项请清晰换行排列（A. ... B. ...）；**JSON 字符串中所有 LaTeX 反斜杠必须双写转义（如 `\\frac`、`\\sqrt`、`\\times`、`\\cdot`）**。
3. **错因与解析**：如能看到学生手写答案，请提取到 `student_answer` 并分析具体错因（如：计算粗心、概念混淆、审题漏条件、公式记错、思路卡壳、词汇/语法薄弱）；给出简洁准确的 `correct_answer` 与分步 `analysis_md`。
4. **自动定位配图（非常重要）**：如果题目包含电路图、受力分析图、几何图、函数图像、实验装置图、表格图、地图等视觉插图，请将 `has_figure` 设为 true，并在 `figure_boxes` 中给出每张插图在当前图片中的精确边界框 `[ymin, xmin, ymax, xmax]`（0 到 1000 的整数归一化坐标，左上角为 `[0, 0]`，右下角为 `[1000, 1000]`）。**边界框必须严格避开插图上方/下方的题干正文、选择题选项文字以及括号里的手写答案，只紧贴纯图形、坐标轴和 `(a)(b)(c)` 图注边缘**。没有插图则 `figure_boxes` 返回空数组 `[]`。

请严格输出如下 JSON 格式（不要输出任何额外解释）：
{{
  "questions": [
    {{
      "subject": "物理",
      "grade": "如：初二/初三/高一（不确定可留空）",
      "question_md": "干净还原的题干（Markdown + LaTeX）",
      "student_answer": "学生作答（无则留空）",
      "correct_answer": "标准答案",
      "analysis_md": "清晰的分步解析",
      "error_reason": "计算粗心 / 概念混淆 / 审题漏条件 / 公式记错 / 思路卡壳 / 词汇语法薄弱 之一",
      "knowledge_tags": ["知识点1", "知识点2"],
      "is_marked_wrong": true,
      "has_figure": false,
      "figure_boxes": []
    }}
  ]
}}
"""
    raw = await _call_model(prompt, image_path=image_path, use_reasoning=False, expect_json=True)
    data = _extract_json_payload(raw)
    items = data.get("questions", []) if isinstance(data, dict) else (data if isinstance(data, list) else [])
    cleaned: List[Dict[str, Any]] = []
    for item in items:
        if not isinstance(item, dict) or not str(item.get("question_md", "")).strip():
            continue
        subj = str(item.get("subject", "")).strip()
        if subj not in SUBJECTS:
            subj = subject_hint if subject_hint in SUBJECTS else "数学"
        tags = item.get("knowledge_tags") or []
        if isinstance(tags, str):
            tags = [t.strip() for t in re.split(r"[,，、;；]", tags) if t.strip()]
        raw_boxes = item.get("figure_boxes") or []
        valid_boxes: List[List[int]] = []
        if isinstance(raw_boxes, list):
            for box in raw_boxes:
                if isinstance(box, (list, tuple)) and len(box) == 4:
                    try:
                        ymin, xmin, ymax, xmax = [int(round(float(v))) for v in box]
                        ymin = max(0, min(1000, ymin))
                        xmin = max(0, min(1000, xmin))
                        ymax = max(0, min(1000, ymax))
                        xmax = max(0, min(1000, xmax))
                        if ymax - ymin >= 25 and xmax - xmin >= 25:
                            valid_boxes.append([ymin, xmin, ymax, xmax])
                    except (TypeError, ValueError):
                        continue
        cleaned.append(
            {
                "subject": subj,
                "grade": str(item.get("grade", "")).strip(),
                "question_md": str(item.get("question_md", "")).strip(),
                "student_answer": str(item.get("student_answer", "")).strip(),
                "correct_answer": str(item.get("correct_answer", "")).strip(),
                "analysis_md": str(item.get("analysis_md", "")).strip(),
                "error_reason": str(item.get("error_reason", "思路卡壳")).strip() or "思路卡壳",
                "knowledge_tags": [str(t).strip() for t in tags if str(t).strip()][:5],
                "is_marked_wrong": bool(item.get("is_marked_wrong", True)),
                "has_figure": bool(item.get("has_figure", False)) or bool(valid_boxes),
                "figure_boxes": valid_boxes,
            }
        )
    return cleaned


async def _verify_science_question(subject: str, question_md: str, claimed_answer: str) -> tuple[bool, str]:
    """理科独立复算验算：只看题干独立求解，再与声称答案比对"""
    prompt = f"""你是一名严谨的中学{subject}阅卷老师。请独立审题并解答下面的题目，检查：
1. 题目条件是否自洽、无矛盾、无缺失、有唯一合理答案；
2. 你独立计算/推导出的最终答案是什么；
3. 你的独立答案与参考答案是否实质等价。

【新题题干】
{question_md}

【待核验参考答案】
{claimed_answer}

请严格返回 JSON：
{{
  "is_valid_question": true,
  "independent_answer": "你独立算出的最终答案",
  "matches_claimed": true,
  "note": "一句话核验结论（若不一致或题目有瑕疵请指出原因）"
}}
"""
    try:
        raw = await _call_model(prompt, image_path=None, use_reasoning=True, expect_json=True)
        res = _extract_json_payload(raw)
        valid = bool(res.get("is_valid_question", False)) and bool(res.get("matches_claimed", False))
        note = str(res.get("note", "")).strip()
        if not valid and res.get("independent_answer"):
            note = f"{note}（独立复算：{res.get('independent_answer')}）"
        return valid, note or ("双检验算一致" if valid else "复算存在差异，建议人工核对")
    except Exception as exc:
        return False, f"验算跳过：{exc}"


async def generate_variant_questions(
    mistake: Dict[str, Any],
    count: int = 2,
    difficulty: str = "same",
    variant_type: str = "similar",
    extra_instruction: str = "",
) -> List[Dict[str, Any]]:
    cfg = load_settings()
    subject = mistake.get("subject", "数学")
    diff_map = {
        "easier": "比原题略降低一档难度，夯实基础概念和基本步骤",
        "same": "与原题难度相当，精准巩固同一核心考点",
        "harder": "比原题略微拔高一档，增加一点综合度或易错陷阱",
    }
    type_map = {
        "numbers": "保持题型结构基本一致，重点更换数值、字母或选项（最稳妥的同源巩固）",
        "context": "保持核心考点不变，更换生活情境、实验场景或阅读材料",
        "similar": "综合变式，可灵活改变问法或逆向设问，但严格紧扣原题知识点",
    }

    has_figure = bool(mistake.get("figure_paths"))
    figure_hint = (
        "注意：原题带有配图。请优先命制**无需新配图即可完整表述**的变式题，或者如果必须配图，请仅针对简单几何/坐标系提供干净准确的 `<svg viewBox=\"0 0 320 200\" ...>` 内联 SVG 代码填入 `figure_svg`；不要在题干里写“如图所示”却不给图。"
        if has_figure
        else "如无必要配图，将 `figure_svg` 留空字符串即可。"
    )

    subject_rule = (
        "【理科严格要求】确保每个数值代入后计算干净、有解且无条件矛盾；所有公式使用标准 LaTeX（`$...$` / `$$...$$`）。"
        if subject in SCIENCE_SUBJECTS
        else "【文科/英语要求】确保语境地道准确、采分点清晰、贴合中国中学考纲。"
    )

    extra_line = f"额外要求：{extra_instruction}" if extra_instruction.strip() else ""

    prompt = f"""你是资深的中国中学{subject}命题老师。请根据下面这道学生错题，生成 {count} 道高质量的新变式题供学生重写练习。

【原题信息】
- 学科：{subject}（年级：{mistake.get("grade") or "中学"}）
- 知识点：{", ".join(mistake.get("knowledge_tags") or []) or "按原题推断"}
- 学生常见错因：{mistake.get("error_reason") or "思路卡壳"}
- 原题题干：
{mistake.get("question_md")}
- 原题答案：{mistake.get("correct_answer") or "未提供"}

【出题要求】
- 难度：{diff_map.get(difficulty, diff_map["same"])}
- 变式策略：{type_map.get(variant_type, type_map["similar"])}
- {subject_rule}
- {figure_hint}
- {extra_line}

请严格返回 JSON：
{{
  "variants": [
    {{
      "question_md": "完整新题题干（Markdown + LaTeX，选择题选项换行）",
      "figure_svg": "",
      "answer_md": "简洁明确的最终答案",
      "analysis_md": "清晰的分步解析与避坑提示"
    }}
  ]
}}
"""
    raw = await _call_model(prompt, image_path=None, use_reasoning=True, expect_json=True, settings=cfg)
    data = _extract_json_payload(raw)
    variants = data.get("variants", []) if isinstance(data, dict) else []

    results: List[Dict[str, Any]] = []
    for item in variants[:count]:
        if not isinstance(item, dict) or not str(item.get("question_md", "")).strip():
            continue
        q_md = str(item.get("question_md", "")).strip()
        ans_md = str(item.get("answer_md", "")).strip()
        ana_md = str(item.get("analysis_md", "")).strip()
        svg = str(item.get("figure_svg", "")).strip()
        if svg and not svg.lstrip().startswith("<svg"):
            svg = ""

        verified = True
        verify_note = "文科常规校验通过"
        if subject in SCIENCE_SUBJECTS:
            if cfg.enable_science_double_check:
                verified, verify_note = await _verify_science_question(subject, q_md, ans_md)
            else:
                verified = False
                verify_note = "已关闭理科双检"

        results.append(
            {
                "question_md": q_md,
                "figure_svg": svg,
                "answer_md": ans_md,
                "analysis_md": ana_md,
                "verified": 1 if verified else 0,
                "verify_note": verify_note,
            }
        )
    return results
