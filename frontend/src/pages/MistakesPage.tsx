import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Eraser,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '../api';
import { FigureEraserModal } from '../components/FigureEraserModal';
import {
  CropRect,
  ImageCropper,
  cropImageToBlob,
  rotateImageToBlob,
} from '../components/ImageCropper';
import { MathMarkdown } from '../components/MathMarkdown';
import { ERROR_REASONS, Mistake, PrintBasketItem, SUBJECTS, Stats, VariantQuestion } from '../types';

interface MistakesPageProps {
  refreshKey: number;
  initialSubject?: string;
  initialDueOnly?: boolean;
  basketKeys: Set<string>;
  onToggleBasket: (item: PrintBasketItem) => void;
  onStatsChange: (stats: Stats) => void;
}

const MASTERY_LABELS = ['未掌握', '初复习', '较熟练', '已掌握'];
const MASTERY_COLORS = [
  'bg-rose-50 text-rose-700 border-rose-200/70',
  'bg-amber-50 text-amber-700 border-amber-200/70',
  'bg-sky-50 text-sky-700 border-sky-200/70',
  'bg-emerald-50 text-emerald-700 border-emerald-200/70',
];

export const MistakesPage: React.FC<MistakesPageProps> = ({
  refreshKey,
  initialSubject = '全部',
  initialDueOnly = false,
  basketKeys,
  onToggleBasket,
  onStatsChange,
}) => {
  const [subject, setSubject] = useState<string>(initialSubject);
  const [dueOnly, setDueOnly] = useState<boolean>(initialDueOnly);
  const [query, setQuery] = useState<string>('');
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [selected, setSelected] = useState<Mistake | null>(null);
  const [editing, setEditing] = useState<boolean>(false);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [editForm, setEditForm] = useState({
    subject: '数学',
    grade: '',
    question_md: '',
    student_answer: '',
    correct_answer: '',
    analysis_md: '',
    error_reason: '思路卡壳',
    tagsText: '',
  });
  const [showFigureCropper, setShowFigureCropper] = useState<boolean>(false);
  const [cropSourceUrl, setCropSourceUrl] = useState<string>('');
  const [figureCropRect, setFigureCropRect] = useState<CropRect | null>(null);
  const [enhanceCrop, setEnhanceCrop] = useState<boolean>(true);
  const [savingFigure, setSavingFigure] = useState<boolean>(false);
  const [enhancingFp, setEnhancingFp] = useState<string | null>(null);
  const [erasingFp, setErasingFp] = useState<string | null>(null);
  const [draggedFigIdx, setDraggedFigIdx] = useState<number | null>(null);
  const [dragOverFigIdx, setDragOverFigIdx] = useState<number | null>(null);
  const [genDifficulty, setGenDifficulty] = useState<'easier' | 'same' | 'harder'>('same');
  const [genType, setGenType] = useState<'numbers' | 'context' | 'similar'>('numbers');
  const [genCount, setGenCount] = useState<number>(2);
  const [generating, setGenerating] = useState<boolean>(false);
  const [genError, setGenError] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [list, st] = await Promise.all([
        api.listMistakes({ subject, due_only: dueOnly, q: query }),
        api.getStats(),
      ]);
      setMistakes(list);
      setStats(st);
      onStatsChange(st);
      if (selected) {
        const fresh = list.find((m) => m.id === selected.id);
        if (fresh) setSelected(fresh);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, dueOnly, refreshKey]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const openDrawer = (m: Mistake) => {
    setSelected(m);
    setEditing(false);
    setShowFigureCropper(false);
    setFigureCropRect(null);
  };

  const startEdit = () => {
    if (!selected) return;
    setEditForm({
      subject: selected.subject,
      grade: selected.grade || '',
      question_md: selected.question_md,
      student_answer: selected.student_answer || '',
      correct_answer: selected.correct_answer || '',
      analysis_md: selected.analysis_md || '',
      error_reason: selected.error_reason || '思路卡壳',
      tagsText: (selected.knowledge_tags || []).join(', '),
    });
    setShowFigureCropper(false);
    setEditing(true);
  };

  const handleSaveEdit = async () => {
    if (!selected || !editForm.question_md.trim()) return;
    setSavingEdit(true);
    try {
      const knowledge_tags = editForm.tagsText
        .split(/[,，、]/)
        .map((t) => t.trim())
        .filter(Boolean);
      const updated = await api.updateMistake(selected.id, {
        subject: editForm.subject,
        grade: editForm.grade.trim(),
        question_md: editForm.question_md.trim(),
        student_answer: editForm.student_answer.trim(),
        correct_answer: editForm.correct_answer.trim(),
        analysis_md: editForm.analysis_md.trim(),
        error_reason: editForm.error_reason,
        knowledge_tags,
      });
      setSelected(updated);
      setMistakes((prev) => prev.map((m) => (m.id === selected.id ? updated : m)));
      setEditing(false);
      const st = await api.getStats();
      setStats(st);
      onStatsChange(st);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleMastery = async (mistakeId: number, level: number) => {
    const updated = await api.updateMistake(mistakeId, { mastery_level: level });
    setMistakes((prev) => prev.map((m) => (m.id === mistakeId ? updated : m)));
    if (selected?.id === mistakeId) setSelected(updated);
    const st = await api.getStats();
    setStats(st);
    onStatsChange(st);
  };

  const handleDeleteMistake = async (mistakeId: number) => {
    if (!window.confirm('确定删除这道错题及关联变式题吗？')) return;
    await api.deleteMistake(mistakeId);
    setMistakes((prev) => prev.filter((m) => m.id !== mistakeId));
    if (selected?.id === mistakeId) setSelected(null);
    const st = await api.getStats();
    setStats(st);
    onStatsChange(st);
  };

  const handleRotateCropSource = async (deltaDeg: 90 | -90) => {
    if (!cropSourceUrl) return;
    const blob = await rotateImageToBlob(cropSourceUrl, deltaDeg);
    setCropSourceUrl(URL.createObjectURL(blob));
    setFigureCropRect(null);
  };

  const handleSaveCroppedFigure = async () => {
    if (!selected || !cropSourceUrl || !figureCropRect) return;
    setSavingFigure(true);
    try {
      const blob = await cropImageToBlob(cropSourceUrl, figureCropRect);
      const up = await api.uploadImage(blob, {
        subject: selected.subject,
        kind: 'figure',
        enhance: enhanceCrop,
      });
      const nextPaths = [...selected.figure_paths, up.filename];
      const updated = await api.updateMistake(selected.id, { figure_paths: nextPaths });
      setSelected(updated);
      setMistakes((prev) => prev.map((m) => (m.id === selected.id ? updated : m)));
      setFigureCropRect(null);
      setShowFigureCropper(false);
    } finally {
      setSavingFigure(false);
    }
  };

  const handleEnhanceFigure = async (fp: string) => {
    if (!selected) return;
    setEnhancingFp(fp);
    try {
      const res = await api.enhanceFigure(fp, 'strong');
      const nextPaths = selected.figure_paths.map((item) => (item === fp ? res.filename : item));
      const updated = await api.updateMistake(selected.id, { figure_paths: nextPaths });
      setSelected(updated);
      setMistakes((prev) => prev.map((m) => (m.id === selected.id ? updated : m)));
    } finally {
      setEnhancingFp(null);
    }
  };

  const handleSaveErasedFigure = async (fp: string, blob: Blob) => {
    if (!selected) return;
    const up = await api.uploadImage(blob, {
      subject: selected.subject,
      kind: 'figure',
      enhance: false,
    });
    const nextPaths = selected.figure_paths.map((item) => (item === fp ? up.filename : item));
    const updated = await api.updateMistake(selected.id, { figure_paths: nextPaths });
    setSelected(updated);
    setMistakes((prev) => prev.map((m) => (m.id === selected.id ? updated : m)));
  };

  const handleRemoveFigure = async (fp: string) => {
    if (!selected) return;
    const nextPaths = selected.figure_paths.filter((item) => item !== fp);
    const updated = await api.updateMistake(selected.id, { figure_paths: nextPaths });
    setSelected(updated);
    setMistakes((prev) => prev.map((m) => (m.id === selected.id ? updated : m)));
  };

  const handleReorderFigures = async (fromIdx: number, toIdx: number) => {
    if (!selected || fromIdx === toIdx) return;
    if (toIdx < 0 || toIdx >= selected.figure_paths.length) return;
    const nextPaths = [...selected.figure_paths];
    const [moved] = nextPaths.splice(fromIdx, 1);
    nextPaths.splice(toIdx, 0, moved);
    // 先乐观更新界面，再持久化到后端
    const optimistic = { ...selected, figure_paths: nextPaths };
    setSelected(optimistic);
    setMistakes((prev) => prev.map((m) => (m.id === selected.id ? optimistic : m)));
    const updated = await api.updateMistake(selected.id, { figure_paths: nextPaths });
    setSelected(updated);
    setMistakes((prev) => prev.map((m) => (m.id === selected.id ? updated : m)));
  };

  const handleGenerateVariants = async () => {
    if (!selected) return;
    setGenerating(true);
    setGenError('');
    try {
      const res = await api.generateVariants({
        mistake_id: selected.id,
        count: genCount,
        difficulty: genDifficulty,
        variant_type: genType,
      });
      const updatedMistake: Mistake = {
        ...selected,
        variants: [...res.variants, ...selected.variants],
      };
      setSelected(updatedMistake);
      setMistakes((prev) => prev.map((m) => (m.id === selected.id ? updatedMistake : m)));
    } catch (err) {
      setGenError(err instanceof Error ? err.message : '生成变式题失败');
    } finally {
      setGenerating(false);
    }
  };

  const handleVariantStatus = async (v: VariantQuestion, status: 'pending' | 'correct' | 'wrong') => {
    const updatedV = await api.updateVariantStatus(v.id, status);
    if (!selected) return;
    const updatedMistake: Mistake = {
      ...selected,
      variants: selected.variants.map((item) => (item.id === v.id ? updatedV : item)),
    };
    setSelected(updatedMistake);
    setMistakes((prev) => prev.map((m) => (m.id === selected.id ? updatedMistake : m)));
  };

  const handleDeleteVariant = async (variantId: number) => {
    await api.deleteVariant(variantId);
    if (!selected) return;
    const updatedMistake: Mistake = {
      ...selected,
      variants: selected.variants.filter((item) => item.id !== variantId),
    };
    setSelected(updatedMistake);
    setMistakes((prev) => prev.map((m) => (m.id === selected.id ? updatedMistake : m)));
  };

  const toMistakeBasketItem = (m: Mistake): PrintBasketItem => ({
    key: `mistake-${m.id}`,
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

  const toVariantBasketItem = (v: VariantQuestion, m: Mistake): PrintBasketItem => ({
    key: `variant-${v.id}`,
    kind: 'variant',
    id: v.id,
    subject: v.subject,
    question_md: v.question_md,
    figure_svg: v.figure_svg,
    answer_md: v.answer_md,
    analysis_md: v.analysis_md,
    knowledge_tags: m.knowledge_tags,
    badge: '变式新题',
  });

  return (
    <div className="space-y-6">
      {/* 顶部标题与简洁统计条 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">错题本</h1>
          <p className="text-sm text-zinc-500 mt-1">
            点开任意错题即可一键生成同源变式新题，或加入打印篮组卷重做。
          </p>
        </div>

        {stats && (
          <div className="flex items-center gap-2 text-xs">
            <div className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200/80 text-zinc-600">
              共 <strong className="text-zinc-900">{stats.total}</strong> 题
            </div>
            <button
              type="button"
              onClick={() => setDueOnly((v) => !v)}
              className={`px-3 py-1.5 rounded-xl border transition inline-flex items-center gap-1 ${
                dueOnly
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white border-zinc-200/80 text-amber-700 hover:bg-amber-50'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              待复习 <strong>{stats.due}</strong>
            </button>
            <div className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200/80 text-emerald-700">
              已掌握 <strong>{stats.mastered}</strong>
            </div>
          </div>
        )}
      </div>

      {/* 学科筛选 + 搜索 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['全部', ...SUBJECTS].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSubject(s)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition ${
                subject === s
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-100'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索题干、知识点、错因..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </form>
      </div>

      {/* 错题卡片列表 */}
      {loading ? (
        <div className="py-16 flex items-center justify-center text-zinc-400 gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          加载错题中...
        </div>
      ) : mistakes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-12 text-center">
          <p className="text-sm text-zinc-500">
            {dueOnly ? '太棒了，当前没有到期待复习的错题！' : '还没有收录错题，去「拍题采集」拍第一张试卷吧。'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mistakes.map((m) => {
            const inBasket = basketKeys.has(`mistake-${m.id}`);
            return (
              <div
                key={m.id}
                onClick={() => openDrawer(m)}
                className="group bg-white rounded-2xl border border-zinc-200/80 hover:border-indigo-300 hover:shadow-md transition p-5 cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold">
                        {m.subject}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                          MASTERY_COLORS[m.mastery_level] || MASTERY_COLORS[0]
                        }`}
                      >
                        {MASTERY_LABELS[m.mastery_level] || '未掌握'}
                      </span>
                      <span className="text-[11px] text-zinc-400">{m.error_reason}</span>
                    </div>

                    {m.variants.length > 0 && (
                      <span className="text-[11px] font-medium text-indigo-600 bg-indigo-50/70 px-2 py-0.5 rounded-full">
                        {m.variants.length} 道变式
                      </span>
                    )}
                  </div>

                  <div className="line-clamp-4 text-sm text-zinc-800">
                    <MathMarkdown text={m.question_md} />
                  </div>

                  {m.figure_paths.length > 0 && (
                    <div className="flex gap-2">
                      {m.figure_paths.slice(0, 2).map((fp) => (
                        <img
                          key={fp}
                          src={`/uploads/${fp}`}
                          alt="配图"
                          className="h-16 rounded-lg border border-zinc-200 object-contain bg-zinc-50"
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {m.knowledge_tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 text-[11px]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleBasket(toMistakeBasketItem(m));
                    }}
                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                      inBasket
                        ? 'bg-indigo-600 text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-indigo-50 hover:text-indigo-700'
                    }`}
                  >
                    {inBasket ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    {inBasket ? '已入卷' : '加入打印'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 右侧详情与变式出题抽屉 */}
      {selected && (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/35 backdrop-blur-[1px] flex justify-end"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl border-l border-zinc-200 p-6 space-y-6"
          >
            {/* 抽屉头 */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-100">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
                  {selected.subject}
                </span>
                <span className="text-xs text-zinc-400">错题 #{selected.id}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {!editing && (
                  <button
                    type="button"
                    onClick={startEdit}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium text-zinc-600 hover:text-indigo-700 hover:bg-indigo-50 transition"
                    title="编辑错题内容"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    编辑
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteMistake(selected.id)}
                  className="p-2 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition"
                  title="删除错题"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(null);
                    setEditing(false);
                  }}
                  className="p-2 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {editing ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">学科</label>
                    <select
                      value={editForm.subject}
                      onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })}
                      className="w-full h-9 rounded-xl border border-zinc-200 bg-white px-2.5 text-xs text-zinc-800"
                    >
                      {SUBJECTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">年级</label>
                    <input
                      value={editForm.grade}
                      onChange={(e) => setEditForm({ ...editForm, grade: e.target.value })}
                      placeholder="如：初二"
                      className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-xs text-zinc-800"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">错因</label>
                    <select
                      value={editForm.error_reason}
                      onChange={(e) => setEditForm({ ...editForm, error_reason: e.target.value })}
                      className="w-full h-9 rounded-xl border border-zinc-200 bg-white px-2.5 text-xs text-zinc-800"
                    >
                      {ERROR_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                    知识点标签（逗号分隔）
                  </label>
                  <input
                    value={editForm.tagsText}
                    onChange={(e) => setEditForm({ ...editForm, tagsText: e.target.value })}
                    placeholder="例如：因式分解, 提公因式法"
                    className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-xs text-zinc-800"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                    题干内容（支持 Markdown 与 LaTeX 公式 $...$）
                  </label>
                  <textarea
                    rows={5}
                    value={editForm.question_md}
                    onChange={(e) => setEditForm({ ...editForm, question_md: e.target.value })}
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs font-mono text-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                  <div className="mt-2 rounded-xl bg-zinc-50 border border-zinc-200/70 p-3">
                    <div className="text-[10px] font-medium text-zinc-400 mb-1">实时公式预览</div>
                    <MathMarkdown text={editForm.question_md} className="text-sm" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                      标准答案（支持多行与 LaTeX 公式）
                    </label>
                    <textarea
                      rows={3}
                      value={editForm.correct_answer}
                      onChange={(e) => setEditForm({ ...editForm, correct_answer: e.target.value })}
                      className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs font-mono text-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                    {editForm.correct_answer.trim() && (
                      <div className="mt-1.5 rounded-lg bg-emerald-50/50 border border-emerald-100 px-2.5 py-1.5">
                        <MathMarkdown
                          text={editForm.correct_answer}
                          className="text-xs text-emerald-800"
                        />
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                      当时作答（支持多行与 LaTeX 公式）
                    </label>
                    <textarea
                      rows={3}
                      value={editForm.student_answer}
                      onChange={(e) => setEditForm({ ...editForm, student_answer: e.target.value })}
                      className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs font-mono text-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                    {editForm.student_answer.trim() && (
                      <div className="mt-1.5 rounded-lg bg-rose-50/50 border border-rose-100 px-2.5 py-1.5">
                        <MathMarkdown
                          text={editForm.student_answer}
                          className="text-xs text-rose-700"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                    解题思路与解析
                  </label>
                  <textarea
                    rows={4}
                    value={editForm.analysis_md}
                    onChange={(e) => setEditForm({ ...editForm, analysis_md: e.target.value })}
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs font-mono text-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                {/* 配图管理（仅编辑模式显示） */}
                <div className="pt-3 border-t border-zinc-100 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-600">
                      题目配图（{selected.figure_paths.length} 张）
                    </span>
                    {selected.source_image_path && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextOpen = !showFigureCropper;
                          setShowFigureCropper(nextOpen);
                          setFigureCropRect(null);
                          if (nextOpen && selected.source_image_path) {
                            setCropSourceUrl(`/uploads/${selected.source_image_path}`);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-100 text-zinc-700 hover:bg-indigo-50 hover:text-indigo-700 transition"
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        {showFigureCropper ? '收起原卷' : '从原卷补裁配图'}
                      </button>
                    )}
                  </div>

                  {showFigureCropper && cropSourceUrl && (
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/30 p-3.5 space-y-3">
                      <ImageCropper
                        imageUrl={cropSourceUrl}
                        rect={figureCropRect}
                        onChange={setFigureCropRect}
                        hint="可先旋转摆正，再在原试卷上拖框选中物理/几何插图区域"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRotateCropSource(-90)}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs text-zinc-700"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            左旋 90°
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRotateCropSource(90)}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs text-zinc-700"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            右旋 90°
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={enhanceCrop}
                              onChange={(e) => setEnhanceCrop(e.target.checked)}
                              className="rounded border-zinc-300 text-indigo-600"
                            />
                            自动去阴影与背面透印
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowFigureCropper(false)}
                            className="h-8 px-3 rounded-lg text-xs text-zinc-600 hover:bg-zinc-100"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            disabled={!figureCropRect || savingFigure}
                            onClick={handleSaveCroppedFigure}
                            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium"
                          >
                            {savingFigure && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            保存为本题配图
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {selected.figure_paths.length > 0 ? (
                    <div className="space-y-2">
                      {selected.figure_paths.length > 1 && (
                        <div className="text-[11px] text-zinc-400">
                          支持直接拖动图片调整顺序（手机端也可点左右箭头排序）
                        </div>
                      )}
                      <div className="flex flex-wrap gap-3">
                        {selected.figure_paths.map((fp, idx) => {
                          const isDragging = draggedFigIdx === idx;
                          const isDragOver = dragOverFigIdx === idx && draggedFigIdx !== idx;
                          return (
                            <div
                              key={fp}
                              draggable={selected.figure_paths.length > 1}
                              onDragStart={(e) => {
                                setDraggedFigIdx(idx);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                if (dragOverFigIdx !== idx) setDragOverFigIdx(idx);
                              }}
                              onDragLeave={() => {
                                if (dragOverFigIdx === idx) setDragOverFigIdx(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                if (draggedFigIdx !== null && draggedFigIdx !== idx) {
                                  handleReorderFigures(draggedFigIdx, idx);
                                }
                                setDraggedFigIdx(null);
                                setDragOverFigIdx(null);
                              }}
                              onDragEnd={() => {
                                setDraggedFigIdx(null);
                                setDragOverFigIdx(null);
                              }}
                              className={`space-y-1.5 rounded-xl p-1.5 transition ${
                                selected.figure_paths.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
                              } ${isDragging ? 'opacity-45 scale-[0.98]' : ''} ${
                                isDragOver
                                  ? 'ring-2 ring-indigo-500 bg-indigo-50/40'
                                  : 'bg-zinc-50/60 border border-zinc-100'
                              }`}
                            >
                              <div className="relative group">
                                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-zinc-900/75 text-white text-[10px] font-medium pointer-events-none">
                                  {selected.figure_paths.length > 1 && (
                                    <GripVertical className="w-3 h-3 opacity-80" />
                                  )}
                                  图 {idx + 1}
                                </span>
                                <img
                                  src={`/uploads/${fp}`}
                                  alt={`原题配图 ${idx + 1}`}
                                  draggable={false}
                                  className="max-h-40 rounded-lg border border-zinc-200 bg-white object-contain"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRemoveFigure(fp)}
                                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-zinc-900 text-white flex items-center justify-center shadow-sm hover:bg-rose-600 transition"
                                  title="移除此配图"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={enhancingFp === fp}
                                    onClick={() => handleEnhanceFigure(fp)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 text-[11px] font-medium text-zinc-600 transition"
                                    title="去除纸张发黄、阴影与背面透出的线段/字迹"
                                  >
                                    {enhancingFp === fp ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Wand2 className="w-3 h-3" />
                                    )}
                                    去背印
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setErasingFp(fp)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 text-[11px] font-medium text-zinc-600 transition"
                                    title="手动涂白擦除图上残留的答案、手写圈画或无关文字"
                                  >
                                    <Eraser className="w-3 h-3" />
                                    涂抹
                                  </button>
                                </div>

                                {selected.figure_paths.length > 1 && (
                                  <div className="inline-flex items-center gap-0.5">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleReorderFigures(idx, idx - 1)}
                                      className="p-1 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-35 text-zinc-600"
                                      title="前移"
                                    >
                                      <ArrowLeft className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === selected.figure_paths.length - 1}
                                      onClick={() => handleReorderFigures(idx, idx + 1)}
                                      className="p-1 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-35 text-zinc-600"
                                      title="后移"
                                    >
                                      <ArrowRight className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-400">暂无配图</div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="h-9 px-4 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-600"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={savingEdit || !editForm.question_md.trim()}
                    onClick={handleSaveEdit}
                    className="inline-flex items-center gap-1.5 h-9 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium shadow-sm"
                  >
                    {savingEdit ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    保存修改
                  </button>
                </div>
              </div>
            ) : (
              <>

            {/* 原题干 + 配图（纯净浏览模式） */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-500">原题题干</span>
                <button
                  type="button"
                  onClick={() => onToggleBasket(toMistakeBasketItem(selected))}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium transition ${
                    basketKeys.has(`mistake-${selected.id}`)
                      ? 'bg-indigo-600 text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-indigo-50 hover:text-indigo-700'
                  }`}
                >
                  {basketKeys.has(`mistake-${selected.id}`) ? '已加入打印卷' : '+ 原题加入打印'}
                </button>
              </div>

              <div className="rounded-2xl bg-zinc-50 border border-zinc-200/70 p-4 space-y-3">
                <MathMarkdown text={selected.question_md} className="text-[15px]" />
                {selected.figure_paths.length > 0 && (
                  <div className="flex flex-wrap gap-3 pt-1">
                    {selected.figure_paths.map((fp) => (
                      <img
                        key={fp}
                        src={`/uploads/${fp}`}
                        alt="原题配图"
                        className="max-h-48 rounded-xl border border-zinc-200 bg-white object-contain"
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* 掌握度切换（自动更新艾宾浩斯复习时间） */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs text-zinc-500">掌握程度（点击自动更新复习计划）</span>
                <div className="flex items-center gap-1.5">
                  {MASTERY_LABELS.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleMastery(selected.id, idx)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                        selected.mastery_level === idx
                          ? MASTERY_COLORS[idx]
                          : 'bg-white border-zinc-200 text-zinc-500 hover:bg-zinc-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 答案与解析 */}
            <div className="rounded-2xl border border-zinc-200/80 p-4 space-y-3.5 text-sm">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-400">标准答案</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600">
                    错因：{selected.error_reason}
                  </span>
                </div>
                <div className="rounded-xl bg-emerald-50/50 border border-emerald-100/80 px-3.5 py-2.5">
                  <MathMarkdown
                    text={selected.correct_answer || '未填写'}
                    className="text-sm text-emerald-900"
                  />
                </div>
              </div>

              {selected.student_answer && (
                <div className="space-y-1">
                  <div className="text-xs font-medium text-zinc-400">当时作答</div>
                  <div className="rounded-xl bg-rose-50/40 border border-rose-100/80 px-3.5 py-2.5">
                    <MathMarkdown
                      text={selected.student_answer}
                      className="text-sm text-rose-800"
                    />
                  </div>
                </div>
              )}

              {selected.analysis_md && (
                <div className="pt-2.5 border-t border-zinc-100">
                  <div className="text-xs font-medium text-zinc-400 mb-1.5">解题思路</div>
                  <MathMarkdown text={selected.analysis_md} className="text-sm" />
                </div>
              )}
            </div>

            {/* 举一反三：生成变式新题 */}
            <div className="rounded-2xl bg-indigo-50/50 border border-indigo-200/70 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <span className="text-sm font-semibold text-zinc-900">举一反三 · 生成新题重写</span>
                </div>
                <span className="text-[11px] text-indigo-700">理科自动双检验算</span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  value={genType}
                  onChange={(e) => setGenType(e.target.value as 'numbers' | 'context' | 'similar')}
                  className="h-9 rounded-xl border border-indigo-200 bg-white px-2.5 text-xs text-zinc-800"
                >
                  <option value="numbers">同题换数（最稳）</option>
                  <option value="context">换情境同考点</option>
                  <option value="similar">综合变式</option>
                </select>
                <select
                  value={genDifficulty}
                  onChange={(e) => setGenDifficulty(e.target.value as 'easier' | 'same' | 'harder')}
                  className="h-9 rounded-xl border border-indigo-200 bg-white px-2.5 text-xs text-zinc-800"
                >
                  <option value="easier">降维打基础</option>
                  <option value="same">同难度巩固</option>
                  <option value="harder">拔高拓展</option>
                </select>
                <select
                  value={genCount}
                  onChange={(e) => setGenCount(Number(e.target.value))}
                  className="h-9 rounded-xl border border-indigo-200 bg-white px-2.5 text-xs text-zinc-800"
                >
                  <option value={1}>生成 1 题</option>
                  <option value={2}>生成 2 题</option>
                  <option value={3}>生成 3 题</option>
                </select>
              </div>

              <button
                type="button"
                disabled={generating}
                onClick={handleGenerateVariants}
                className="w-full h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition shadow-sm"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    正在命制新题并复算验算...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    一键生成变式新题
                  </>
                )}
              </button>

              {genError && <div className="text-xs text-rose-600">{genError}</div>}
            </div>

            {/* 已生成的变式题列表 */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-zinc-500">
                已生成的变式新题（{selected.variants.length}）
              </div>
              {selected.variants.length === 0 ? (
                <div className="text-xs text-zinc-400 py-4 text-center border border-dashed border-zinc-200 rounded-xl">
                  暂无变式题，点击上方按钮即可基于这道错题出新题。
                </div>
              ) : (
                selected.variants.map((v, i) => {
                  const inBasket = basketKeys.has(`variant-${v.id}`);
                  return (
                    <div
                      key={v.id}
                      className="rounded-2xl border border-zinc-200/80 bg-white p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-800">变式 #{i + 1}</span>
                          {v.verified ? (
                            <span
                              title={v.verify_note}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium"
                            >
                              <ShieldCheck className="w-3 h-3" />
                              验算通过
                            </span>
                          ) : (
                            <span
                              title={v.verify_note}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-medium"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              建议人工核对
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleBasket(toVariantBasketItem(v, selected))}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                              inBasket
                                ? 'bg-indigo-600 text-white'
                                : 'bg-zinc-100 text-zinc-700 hover:bg-indigo-50 hover:text-indigo-700'
                            }`}
                          >
                            {inBasket ? '已入卷' : '+ 加入打印'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteVariant(v.id)}
                            className="p-1 text-zinc-400 hover:text-rose-600 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <MathMarkdown text={v.question_md} className="text-sm" />

                      {v.figure_svg && (
                        <div
                          className="max-w-xs border border-zinc-100 rounded-xl p-2 bg-zinc-50"
                          dangerouslySetInnerHTML={{ __html: v.figure_svg }}
                        />
                      )}

                      <details className="text-xs text-zinc-600">
                        <summary className="cursor-pointer text-indigo-600 font-medium select-none">
                          查看答案与解析
                        </summary>
                        <div className="mt-2 pt-2 border-t border-zinc-100 space-y-1.5">
                          <div>
                            <strong className="text-zinc-800">答案：</strong>
                            <MathMarkdown text={v.answer_md} className="inline text-xs" />
                          </div>
                          <div>
                            <strong className="text-zinc-800">解析：</strong>
                            <MathMarkdown text={v.analysis_md} className="text-xs mt-1" />
                          </div>
                          {v.verify_note && (
                            <div className="text-[11px] text-zinc-400">核验备注：{v.verify_note}</div>
                          )}
                        </div>
                      </details>

                      <div className="flex items-center gap-1.5 pt-1">
                        <span className="text-[11px] text-zinc-400 mr-1">重做结果：</span>
                        {(['pending', 'correct', 'wrong'] as const).map((st) => {
                          const labels = { pending: '待做', correct: '做对了', wrong: '又错了' };
                          const active = v.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleVariantStatus(v, st)}
                              className={`px-2 py-0.5 rounded-md text-[11px] border transition ${
                                active
                                  ? st === 'correct'
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                    : st === 'wrong'
                                    ? 'bg-rose-50 border-rose-300 text-rose-700'
                                    : 'bg-zinc-900 border-zinc-900 text-white'
                                  : 'bg-white border-zinc-200 text-zinc-500 hover:bg-zinc-50'
                              }`}
                            >
                              {labels[st]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
              </>
            )}
          </div>
        </div>
      )}
      {erasingFp && (
        <FigureEraserModal
          imageUrl={`/uploads/${erasingFp}`}
          onClose={() => setErasingFp(null)}
          onSave={(blob) => handleSaveErasedFigure(erasingFp, blob)}
        />
      )}
    </div>
  );
};
