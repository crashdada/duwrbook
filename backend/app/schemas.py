from typing import List, Optional
from pydantic import BaseModel, Field


SUBJECTS = ["数学", "物理", "化学", "英语", "语文", "生物", "历史", "地理", "道法/政治"]
SCIENCE_SUBJECTS = {"数学", "物理", "化学", "生物"}


class ExtractedQuestion(BaseModel):
    subject: str = "数学"
    grade: str = ""
    question_md: str
    student_answer: str = ""
    correct_answer: str = ""
    analysis_md: str = ""
    error_reason: str = "思路卡壳"
    knowledge_tags: List[str] = Field(default_factory=list)
    is_marked_wrong: bool = True
    has_figure: bool = False


class MistakeCreate(BaseModel):
    paper_id: Optional[int] = None
    subject: str = "数学"
    grade: str = ""
    question_md: str
    figure_paths: List[str] = Field(default_factory=list)
    source_image_path: str = ""
    student_answer: str = ""
    correct_answer: str = ""
    analysis_md: str = ""
    error_reason: str = "思路卡壳"
    knowledge_tags: List[str] = Field(default_factory=list)


class MistakeUpdate(BaseModel):
    subject: Optional[str] = None
    grade: Optional[str] = None
    question_md: Optional[str] = None
    figure_paths: Optional[List[str]] = None
    student_answer: Optional[str] = None
    correct_answer: Optional[str] = None
    analysis_md: Optional[str] = None
    error_reason: Optional[str] = None
    knowledge_tags: Optional[List[str]] = None
    mastery_level: Optional[int] = None


class VariantGenerateRequest(BaseModel):
    mistake_id: int
    count: int = Field(default=2, ge=1, le=3)
    difficulty: str = "same"  # easier | same | harder
    variant_type: str = "similar"  # numbers | context | similar
    extra_instruction: str = ""


class VariantStatusUpdate(BaseModel):
    status: str  # pending | correct | wrong


class WorksheetItem(BaseModel):
    kind: str  # mistake | variant
    id: int


class WorksheetCreate(BaseModel):
    title: str
    items: List[WorksheetItem]
    include_answer: bool = True


class SettingsUpdateRequest(BaseModel):
    provider: Optional[str] = None
    gemini_api_key: Optional[str] = None
    gemini_base_url: Optional[str] = None
    gemini_vision_model: Optional[str] = None
    gemini_reasoning_model: Optional[str] = None
    openai_api_key: Optional[str] = None
    openai_base_url: Optional[str] = None
    openai_vision_model: Optional[str] = None
    openai_reasoning_model: Optional[str] = None
    proxy_enabled: Optional[bool] = None
    proxy_url: Optional[str] = None
    enable_science_double_check: Optional[bool] = None
    update_check_url: Optional[str] = None
    update_webhook_url: Optional[str] = None
    update_webhook_token: Optional[str] = None
