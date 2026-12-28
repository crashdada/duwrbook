export const SUBJECTS = [
  '数学',
  '物理',
  '化学',
  '英语',
  '语文',
  '生物',
  '历史',
  '地理',
  '道法/政治',
] as const;

export const ERROR_REASONS = [
  '计算粗心',
  '概念混淆',
  '审题漏条件',
  '公式记错',
  '思路卡壳',
  '词汇语法薄弱',
] as const;

export interface ExtractedQuestion {
  subject: string;
  grade: string;
  question_md: string;
  student_answer: string;
  correct_answer: string;
  analysis_md: string;
  error_reason: string;
  knowledge_tags: string[];
  is_marked_wrong: boolean;
  has_figure: boolean;
  // 前端临时编辑字段
  selected?: boolean;
  figure_paths?: string[];
  // 多小问筛选原始快照（用于无损勾选/取消勾选 (1)(2)(3)(4)）
  raw_question_md?: string;
  raw_student_answer?: string;
  raw_correct_answer?: string;
  raw_analysis_md?: string;
  selected_sub_keys?: string[];
}

export interface VariantQuestion {
  id: number;
  source_mistake_id: number;
  subject: string;
  difficulty: 'easier' | 'same' | 'harder' | string;
  variant_type: 'numbers' | 'context' | 'similar' | string;
  question_md: string;
  figure_svg: string;
  figure_path: string;
  answer_md: string;
  analysis_md: string;
  verified: number;
  verify_note: string;
  status: 'pending' | 'correct' | 'wrong' | string;
  created_at: string;
}

export interface Mistake {
  id: number;
  paper_id: number | null;
  subject: string;
  grade: string;
  question_md: string;
  figure_paths: string[];
  source_image_path: string;
  student_answer: string;
  correct_answer: string;
  analysis_md: string;
  error_reason: string;
  knowledge_tags: string[];
  mastery_level: number;
  review_count: number;
  next_review_at: string;
  created_at: string;
  updated_at: string;
  variants: VariantQuestion[];
}

export interface Stats {
  total: number;
  due: number;
  mastered: number;
  variants_total: number;
  worksheets_total?: number;
  by_subject: { subject: string; count: number }[];
  by_reason?: { reason: string; count: number }[];
  top_tags?: { tag: string; count: number }[];
  recent_mistakes?: Mistake[];
  due_mistakes?: Mistake[];
}

export interface PrintBasketItem {
  key: string; // "mistake-1" | "variant-5"
  kind: 'mistake' | 'variant';
  id: number;
  subject: string;
  question_md: string;
  figure_paths?: string[];
  figure_svg?: string;
  answer_md: string;
  analysis_md: string;
  error_reason?: string;
  knowledge_tags?: string[];
  badge?: string;
}

export interface PublicSettings {
  provider: 'gemini' | 'openai_compatible' | string;
  gemini_api_key_masked: string;
  has_gemini_key: boolean;
  gemini_base_url: string;
  gemini_vision_model: string;
  gemini_reasoning_model: string;
  openai_api_key_masked: string;
  has_openai_key: boolean;
  openai_base_url: string;
  openai_vision_model: string;
  openai_reasoning_model: string;
  proxy_enabled?: boolean;
  proxy_url: string;
  enable_science_double_check: boolean;
  update_check_url?: string;
  update_webhook_url?: string;
  has_update_webhook_token?: boolean;
  update_webhook_token_masked?: string;
}

export interface ProxyTestResult {
  mode: string;
  all_ok: boolean;
  results: {
    name: string;
    ok: boolean;
    status: number;
    ms: number;
    error: string;
  }[];
}

export interface SystemVersionInfo {
  version: string;
  in_docker: boolean;
  db_size_kb: number;
  update_check_url: string;
  changelog_md: string;
}

export interface UpdateCheckResult {
  current_version: string;
  latest_version: string;
  has_update: boolean;
  release_notes: string;
  release_url: string;
}
