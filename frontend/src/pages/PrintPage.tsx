import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, Printer, Trash2 } from 'lucide-react';
import { api } from '../api';
import { MathMarkdown } from '../components/MathMarkdown';
import { PrintBasketItem, SUBJECTS } from '../types';

interface PrintPageProps {
  basket: PrintBasketItem[];
  onUpdateBasket: (next: PrintBasketItem[]) => void;
}

export const PrintPage: React.FC<PrintPageProps> = ({ basket, onUpdateBasket }) => {
  const today = new Date().toLocaleDateString('zh-CN');
  const [selectedSubject, setSelectedSubject] = useState<string>('全部');
  const [titleEdited, setTitleEdited] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [showHeaderMeta, setShowHeaderMeta] = useState<boolean>(true);
  const [includeAnswerPage, setIncludeAnswerPage] = useState<boolean>(true);
  const [showErrorHint, setShowErrorHint] = useState<boolean>(false);
  const [blankHeight, setBlankHeight] = useState<'none' | 'sm' | 'md' | 'lg'>('md');

  // 按科目一键添题
  const [importSubject, setImportSubject] = useState<string>('数学');
  const [importing, setImporting] = useState<boolean>(false);
  const [importHint, setImportHint] = useState<string>('');

  // 统计打印篮中各科题数
  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of basket) {
      map.set(item.subject, (map.get(item.subject) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [basket]);

  // 如果当前选中的科目被清空了，自动回退到「全部」
  const activeSubject =
    selectedSubject === '全部' || subjectCounts.some(([s]) => s === selectedSubject)
      ? selectedSubject
      : '全部';

  const visibleItems = useMemo(
    () =>
      activeSubject === '全部'
        ? basket
        : basket.filter((item) => item.subject === activeSubject),
    [basket, activeSubject]
  );

  const defaultTitle =
    activeSubject === '全部'
      ? `错题重做巩固卷（${today}）`
      : `${activeSubject}错题重做巩固卷（${today}）`;
  const title = titleEdited ? customTitle : defaultTitle;

  const moveVisibleItem = (visibleIdx: number, dir: -1 | 1) => {
    const targetVisibleIdx = visibleIdx + dir;
    if (targetVisibleIdx < 0 || targetVisibleIdx >= visibleItems.length) return;
    const keyA = visibleItems[visibleIdx].key;
    const keyB = visibleItems[targetVisibleIdx].key;
    const realIdxA = basket.findIndex((i) => i.key === keyA);
    const realIdxB = basket.findIndex((i) => i.key === keyB);
    if (realIdxA === -1 || realIdxB === -1) return;
    const copy = [...basket];
    [copy[realIdxA], copy[realIdxB]] = [copy[realIdxB], copy[realIdxA]];
    onUpdateBasket(copy);
  };

  const removeItem = (key: string) => {
    onUpdateBasket(basket.filter((i) => i.key !== key));
  };

  const clearCurrentSubject = () => {
    if (activeSubject === '全部') {
      onUpdateBasket([]);
    } else {
      onUpdateBasket(basket.filter((i) => i.subject !== activeSubject));
      setSelectedSubject('全部');
    }
  };

  const handleQuickImportSubject = async () => {
    setImporting(true);
    setImportHint('');
    try {
      const list = await api.listMistakes({ subject: importSubject });
      const existingKeys = new Set(basket.map((i) => i.key));
      const additions: PrintBasketItem[] = [];
      for (const m of list) {
        if (m.mastery_level >= 3) continue; // 跳过已彻底掌握的题
        const key = `mistake-${m.id}`;
        if (existingKeys.has(key)) continue;
        additions.push({
          key,
          kind: 'mistake',
          id: m.id,
          subject: m.subject,
          question_md: m.question_md,
          figure_paths: m.figure_paths,
          answer_md: m.correct_answer,
          analysis_md: m.analysis_md,
          error_reason: m.error_reason,
          knowledge_tags: m.knowledge_tags,
          badge: '原错题',
        });
      }
      if (additions.length === 0) {
        setImportHint(`「${importSubject}」暂无新的未掌握错题可加入。`);
      } else {
        onUpdateBasket([...basket, ...additions]);
        setSelectedSubject(importSubject);
        setImportHint(`已将「${importSubject}」的 ${additions.length} 道未掌握错题加入打印卷。`);
      }
    } finally {
      setImporting(false);
    }
  };

  const handlePrint = async () => {
    if (visibleItems.length > 0) {
      try {
        await api.createWorksheet({
          title,
          items: visibleItems.map((i) => ({ kind: i.kind, id: i.id })),
          include_answer: includeAnswerPage,
        });
      } catch {
        // 即使保存记录失败也不阻碍用户打印
      }
    }
    window.print();
  };

  const blankClass = {
    none: 'h-3',
    sm: 'h-16',
    md: 'h-28',
    lg: 'h-44',
  }[blankHeight];

  return (
    <div className="space-y-5">
      {/* 顶部控制条（打印时隐藏） */}
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">组卷与 A4 打印</h1>
          <p className="text-sm text-zinc-500 mt-1">
            支持按科目筛选出卷，或一键导入某科未掌握错题；下方即为真实 A4 排版预览。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {visibleItems.length > 0 && (
            <button
              type="button"
              onClick={clearCurrentSubject}
              className="h-10 px-4 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-600 transition"
            >
              {activeSubject === '全部' ? '清空打印篮' : `移除${activeSubject}题目`}
            </button>
          )}
          <button
            type="button"
            disabled={visibleItems.length === 0}
            onClick={handlePrint}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium shadow-sm transition"
          >
            <Printer className="w-4 h-4" />
            打印 / 导出 PDF（{visibleItems.length} 题）
          </button>
        </div>
      </div>

      {/* 科目筛选 + 按科目一键添题 */}
      <div className="no-print bg-white rounded-2xl border border-zinc-200/80 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-medium text-zinc-500 mr-1">出卷科目：</span>
            <button
              type="button"
              onClick={() => setSelectedSubject('全部')}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                activeSubject === '全部'
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70'
              }`}
            >
              全部 ({basket.length})
            </button>
            {subjectCounts.map(([subj, count]) => (
              <button
                key={subj}
                type="button"
                onClick={() => setSelectedSubject(subj)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                  activeSubject === subj
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                {subj} ({count})
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={importSubject}
              onChange={(e) => setImportSubject(e.target.value)}
              className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={importing}
              onClick={handleQuickImportSubject}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-medium transition disabled:opacity-50"
            >
              {importing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              一键导入该科未掌握题
            </button>
          </div>
        </div>

        {importHint && <div className="text-xs text-indigo-700">{importHint}</div>}
      </div>

      {/* 排版参数设置条 */}
      <div className="no-print bg-white rounded-2xl border border-zinc-200/80 p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-5">
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">试卷标题</label>
          <input
            value={title}
            onChange={(e) => {
              setTitleEdited(true);
              setCustomTitle(e.target.value);
            }}
            className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-sm text-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">每题答题留白</label>
          <select
            value={blankHeight}
            onChange={(e) => setBlankHeight(e.target.value as 'none' | 'sm' | 'md' | 'lg')}
            className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-sm text-zinc-800 bg-white"
          >
            <option value="none">紧凑（几乎不留白）</option>
            <option value="sm">适中（选填题）</option>
            <option value="md">标准（常规解答题）</option>
            <option value="lg">宽敞（大题推导）</option>
          </select>
        </div>

        <div className="md:col-span-4 flex flex-wrap items-center gap-4 pt-3 md:pt-4 text-xs text-zinc-700">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAnswerPage}
              onChange={(e) => setIncludeAnswerPage(e.target.checked)}
              className="rounded border-zinc-300 text-indigo-600"
            />
            答案解析单独放末页
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showHeaderMeta}
              onChange={(e) => setShowHeaderMeta(e.target.checked)}
              className="rounded border-zinc-300 text-indigo-600"
            />
            姓名/日期栏
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showErrorHint}
              onChange={(e) => setShowErrorHint(e.target.checked)}
              className="rounded border-zinc-300 text-indigo-600"
            />
            附原错因提示
          </label>
        </div>
      </div>

      {/* A4 纸张实时预览区 */}
      {visibleItems.length === 0 ? (
        <div className="no-print bg-white rounded-2xl border border-dashed border-zinc-300 p-14 text-center text-sm text-zinc-500">
          当前打印篮还是空的。可以在上方选择科目点「一键导入该科未掌握题」，或到「错题本」逐题勾选加入。
        </div>
      ) : (
        <div className="print-sheet mx-auto max-w-[210mm] bg-white rounded-2xl border border-zinc-200/90 shadow-sm p-8 sm:p-12 text-zinc-900">
          {/* 试卷抬头 */}
          <div className="text-center pb-5 mb-6 border-b-2 border-zinc-900">
            <h2 className="text-xl font-bold tracking-wide text-zinc-950">{title}</h2>
            {showHeaderMeta && (
              <div className="mt-3 flex flex-wrap justify-center gap-x-8 gap-y-1 text-xs text-zinc-600">
                <span>姓名：____________</span>
                <span>日期：{today}</span>
                {activeSubject !== '全部' && <span>学科：{activeSubject}</span>}
                <span>题数：共 {visibleItems.length} 题</span>
                <span>得分：________</span>
              </div>
            )}
          </div>

          {/* 题目正文 */}
          <div className="space-y-6">
            {visibleItems.map((item, idx) => (
              <div key={item.key} className="print-question group relative">
                {/* 排序与移除（仅屏幕可见） */}
                <div className="no-print absolute -right-2 -top-2 hidden group-hover:flex items-center gap-1 bg-white border border-zinc-200 rounded-lg shadow-sm p-0.5">
                  <button
                    type="button"
                    onClick={() => moveVisibleItem(idx, -1)}
                    className="p-1 text-zinc-500 hover:text-zinc-900"
                    title="上移"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveVisibleItem(idx, 1)}
                    className="p-1 text-zinc-500 hover:text-zinc-900"
                    title="下移"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.key)}
                    className="p-1 text-zinc-500 hover:text-rose-600"
                    title="移除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-start gap-2">
                  <span className="font-bold text-sm text-zinc-900 shrink-0 mt-0.5">{idx + 1}.</span>
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                      <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 font-medium">
                        {item.subject} · {item.badge || (item.kind === 'variant' ? '变式新题' : '原错题')}
                      </span>
                      {showErrorHint && item.error_reason && (
                        <span>易错点：{item.error_reason}</span>
                      )}
                    </div>

                    <MathMarkdown text={item.question_md} className="text-[14.5px] leading-7" />

                    {item.figure_paths && item.figure_paths.length > 0 && (
                      <div className="flex flex-wrap gap-3 pt-1">
                        {item.figure_paths.map((fp) => (
                          <img
                            key={fp}
                            src={`/uploads/${fp}`}
                            alt="配图"
                            className="max-h-44 object-contain border border-zinc-200 rounded"
                          />
                        ))}
                      </div>
                    )}

                    {item.figure_svg && (
                      <div
                        className="max-w-xs"
                        dangerouslySetInnerHTML={{ __html: item.figure_svg }}
                      />
                    )}
                  </div>
                </div>

                {/* 答题留白 */}
                <div className={blankClass} />
              </div>
            ))}
          </div>

          {/* 独立分页的参考答案与解析 */}
          {includeAnswerPage && (
            <div className="print-page-break mt-10 pt-6 border-t-2 border-dashed border-zinc-300">
              <h3 className="text-center text-base font-bold text-zinc-900 mb-5">
                参考答案与解析
              </h3>
              <div className="space-y-4 text-xs">
                {visibleItems.map((item, idx) => (
                  <div key={`ans-${item.key}`} className="print-question space-y-1">
                    <div className="font-semibold text-zinc-900">
                      {idx + 1}. 【答案】
                      <MathMarkdown text={item.answer_md || '略'} className="inline text-xs font-normal" />
                    </div>
                    {item.analysis_md && (
                      <div className="text-zinc-700 pl-4">
                        <span className="font-medium text-zinc-500">解析：</span>
                        <MathMarkdown text={item.analysis_md} className="inline text-xs" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
