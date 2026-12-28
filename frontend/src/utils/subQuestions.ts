export interface SubQuestionItem {
  key: string; // 标准化序号，如 "1", "2", "3"
  label: string; // 原始展示标签，如 "(1)", "（2）", "①"
  text: string;
}

export interface ParsedSubQuestions {
  stem: string; // 公共大题干（如 "8 把下列各式因式分解："）
  items: SubQuestionItem[];
}

const CIRCLED_MAP: Record<string, string> = {
  '①': '1',
  '②': '2',
  '③': '3',
  '④': '4',
  '⑤': '5',
  '⑥': '6',
  '⑦': '7',
  '⑧': '8',
  '⑨': '9',
  '⑩': '10',
};

// 匹配行首的小问编号：(1) / （1） / ① / 1)
const LINE_MARKER_RE = /^\s*(?:[（(](\d{1,2})[)）]|(\d{1,2})[)）]|([①②③④⑤⑥⑦⑧⑨⑩]))\s*/;

function parseMarker(line: string): { key: string; label: string } | null {
  const m = line.match(LINE_MARKER_RE);
  if (!m) return null;
  if (m[1]) return { key: m[1], label: `(${m[1]})` };
  if (m[2]) return { key: m[2], label: `(${m[2]})` };
  if (m[3]) return { key: CIRCLED_MAP[m[3]] || m[3], label: m[3] };
  return null;
}

export function parseSubQuestions(text: string): ParsedSubQuestions | null {
  if (!text) return null;
  const lines = text.split('\n');
  const stemLines: string[] = [];
  const items: SubQuestionItem[] = [];
  let current: SubQuestionItem | null = null;

  for (const line of lines) {
    const marker = parseMarker(line);
    if (marker) {
      if (current) items.push(current);
      current = { key: marker.key, label: marker.label, text: line };
    } else if (current) {
      current.text += `\n${line}`;
    } else {
      stemLines.push(line);
    }
  }
  if (current) items.push(current);

  // 至少包含 2 个不重复的小问编号才启用小问勾选
  const uniqueKeys = new Set(items.map((i) => i.key));
  if (items.length < 2 || uniqueKeys.size < 2) return null;

  return {
    stem: stemLines.join('\n').trimEnd(),
    items,
  };
}

/**
 * 按选中的小问 key 集合，同步过滤题干、答案或解析（保留公共头，未匹配小问结构则原样返回）
 */
export function filterTextBySubQuestions(text: string, selectedKeys: Set<string>): string {
  const parsed = parseSubQuestions(text);
  if (!parsed) return text;
  const kept = parsed.items.filter((item) => selectedKeys.has(item.key));
  if (kept.length === 0) return parsed.stem || text;
  const body = kept.map((item) => item.text).join('\n');
  return parsed.stem ? `${parsed.stem}\n${body}` : body;
}
