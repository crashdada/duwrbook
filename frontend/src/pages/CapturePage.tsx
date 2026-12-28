import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import {
  CropRect,
  ImageCropper,
  cropImageToBlob,
  rotateImageToBlob,
} from '../components/ImageCropper';
import { MathMarkdown } from '../components/MathMarkdown';
import { ERROR_REASONS, ExtractedQuestion, SUBJECTS } from '../types';
import { filterTextBySubQuestions, parseSubQuestions } from '../utils/subQuestions';

interface CapturePageProps {
  onSaved: () => void;
  onGoSettings: () => void;
}

export const CapturePage: React.FC<CapturePageProps> = ({ onSaved, onGoSettings }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [subjectHint, setSubjectHint] = useState<string>('自动识别');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [sourceImageFile, setSourceImageFile] = useState<File | null>(null);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  const [candidates, setCandidates] = useState<ExtractedQuestion[]>([]);
  const [sourceFilename, setSourceFilename] = useState<string>('');
  const [paperId, setPaperId] = useState<number | null>(null);
  const [attachingFigureIndex, setAttachingFigureIndex] = useState<number | null>(null);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setSuccessMsg('');
    setCandidates([]);
    setCropRect(null);
    setSourceFilename('');
    setPaperId(null);
    setSourceImageFile(file);
    const localUrl = URL.createObjectURL(file);
    setImageUrl(localUrl);
  };

  const handleRotate = async (deltaDeg: 90 | -90) => {
    if (!imageUrl || rotating) return;
    setRotating(true);
    setError('');
    try {
      const blob = await rotateImageToBlob(imageUrl, deltaDeg);
      const rotatedFile = new File([blob], 'rotated.jpg', { type: 'image/jpeg' });
      const nextUrl = URL.createObjectURL(blob);
      setImageUrl(nextUrl);
      setSourceImageFile(rotatedFile);
      setCropRect(null);
      setSourceFilename('');
      setPaperId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '旋转图片失败');
    } finally {
      setRotating(false);
    }
  };

  const handleAnalyze = async (mode: 'auto' | 'single' | 'page') => {
    if (!imageUrl || !sourceImageFile) return;
    setError('');
    setSuccessMsg('');
    setAnalyzing(true);
    try {
      // 先保存整张原卷（如果还没存）
      let currentPaperId = paperId;
      let uploadedName = sourceFilename;
      if (!uploadedName) {
        const up = await api.uploadImage(sourceImageFile, {
          subject: subjectHint === '自动识别' ? '自动识别' : subjectHint,
          kind: 'paper',
        });
        currentPaperId = up.paper_id;
        uploadedName = up.filename;
        setPaperId(up.paper_id);
        setSourceFilename(up.filename);
      }

      const useSingle = mode === 'single' || (mode === 'auto' && cropRect !== null);
      const blobToSend = useSingle && cropRect ? await cropImageToBlob(imageUrl, cropRect) : sourceImageFile;

      const res = await api.analyzeImage(blobToSend, {
        mode: useSingle ? 'single' : 'page',
        subject: subjectHint === '自动识别' ? '' : subjectHint,
      });

      if (!res.questions.length) {
        setError('未识别到清晰的题目，建议拉近重拍或用鼠标/手指框选单道题再试。');
        return;
      }

      const mapped = res.questions.map((q) => {
        const parsed = parseSubQuestions(q.question_md);
        return {
          ...q,
          selected: useSingle ? true : q.is_marked_wrong,
          figure_paths: q.figure_paths || [],
          raw_question_md: q.question_md,
          raw_student_answer: q.student_answer,
          raw_correct_answer: q.correct_answer,
          raw_analysis_md: q.analysis_md,
          selected_sub_keys: parsed ? parsed.items.map((it) => it.key) : undefined,
        };
      });
      // 如果整页模式全没标错，则默认勾选第一题方便确认
      if (!mapped.some((m) => m.selected) && mapped.length > 0) {
        mapped[0].selected = true;
      }
      setCandidates(mapped);
    } catch (err) {
      setError(err instanceof Error ? err.message : '识别失败');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAttachFigureCrop = async (idx: number) => {
    if (!imageUrl || !cropRect) {
      setError('请先在上方原图中框选出几何图/实验配图区域，再点击「保存配图」。');
      return;
    }
    setError('');
    setAttachingFigureIndex(idx);
    try {
      const blob = await cropImageToBlob(imageUrl, cropRect);
      const up = await api.uploadImage(blob, { subject: subjectHint, kind: 'figure' });
      setCandidates((prev) =>
        prev.map((item, i) =>
          i === idx
            ? { ...item, figure_paths: [...(item.figure_paths || []), up.filename] }
            : item
        )
      );
      setCropRect(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '裁剪配图失败');
    } finally {
      setAttachingFigureIndex(null);
    }
  };

  const handleSaveSelected = async () => {
    const selectedList = candidates.filter((c) => c.selected && c.question_md.trim());
    if (!selectedList.length) {
      setError('请至少勾选一道要入库的错题。');
      return;
    }
    setSaving(true);
    setError('');
    try {
      for (const item of selectedList) {
        await api.createMistake({
          paper_id: paperId,
          subject: item.subject,
          grade: item.grade,
          question_md: item.question_md,
          figure_paths: item.figure_paths || [],
          source_image_path: sourceFilename,
          student_answer: item.student_answer,
          correct_answer: item.correct_answer,
          analysis_md: item.analysis_md,
          error_reason: item.error_reason,
          knowledge_tags: item.knowledge_tags,
        });
      }
      setSuccessMsg(`已成功收录 ${selectedList.length} 道错题到错题本！`);
      setCandidates([]);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const updateCandidate = (idx: number, patch: Partial<ExtractedQuestion>) => {
    setCandidates((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const toggleSubQuestion = (idx: number, subKey: string) => {
    setCandidates((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const parsed = parseSubQuestions(item.raw_question_md || item.question_md);
        if (!parsed) return item;
        const allKeys = parsed.items.map((it) => it.key);
        const current = new Set(item.selected_sub_keys || allKeys);
        if (current.has(subKey)) {
          // 至少保留 1 个小问
          if (current.size <= 1) return item;
          current.delete(subKey);
        } else {
          current.add(subKey);
        }
        const orderedNext = allKeys.filter((k) => current.has(k));
        const nextSet = new Set(orderedNext);
        return {
          ...item,
          selected_sub_keys: orderedNext,
          question_md: filterTextBySubQuestions(item.raw_question_md || item.question_md, nextSet),
          student_answer: filterTextBySubQuestions(
            item.raw_student_answer ?? item.student_answer,
            nextSet
          ),
          correct_answer: filterTextBySubQuestions(
            item.raw_correct_answer ?? item.correct_answer,
            nextSet
          ),
          analysis_md: filterTextBySubQuestions(item.raw_analysis_md ?? item.analysis_md, nextSet),
        };
      })
    );
  };

  const selectAllSubQuestions = (idx: number) => {
    setCandidates((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const parsed = parseSubQuestions(item.raw_question_md || item.question_md);
        if (!parsed) return item;
        const allKeys = parsed.items.map((it) => it.key);
        return {
          ...item,
          selected_sub_keys: allKeys,
          question_md: item.raw_question_md || item.question_md,
          student_answer: item.raw_student_answer ?? item.student_answer,
          correct_answer: item.raw_correct_answer ?? item.correct_answer,
          analysis_md: item.raw_analysis_md ?? item.analysis_md,
        };
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* 标题与引导 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">拍题采集</h1>
          <p className="text-sm text-zinc-500 mt-1">
            拍整页试卷自动挑错，或直接框选单道错题；AI 自动去手写还原印刷体原题与公式。
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500">学科</span>
          <select
            value={subjectHint}
            onChange={(e) => setSubjectHint(e.target.value)}
            className="h-9 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="自动识别">自动识别（推荐）</option>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 上传 / 拍照主卡片 */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm p-5 sm:p-6 space-y-5">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFileSelected(e.target.files?.[0])}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFileSelected(e.target.files?.[0])}
        />

        {!imageUrl ? (
          <div className="rounded-2xl border-2 border-dashed border-zinc-200 hover:border-indigo-300 bg-zinc-50/60 transition p-8 sm:p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
              <Camera className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-zinc-900">拍一张试卷或作业照片</h2>
            <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">
              手机端可直接调用后置高清相机，电脑端可直接从本地选择试卷照片或截图。
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium shadow-sm transition"
              >
                <Camera className="w-4 h-4" />
                手机拍照
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-200 text-sm font-medium transition"
              >
                <Upload className="w-4 h-4" />
                从相册 / 电脑选择
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <ImageCropper
              imageUrl={imageUrl}
              rect={cropRect}
              onChange={setCropRect}
              hint={
                candidates.length > 0
                  ? '如需给下方某题附带几何/实验配图，请在此框出图形区域，再点对应题目的「附为配图」'
                  : '在图上拖动框选单道题更精准；不框选则直接整页自动识错'
              }
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => handleAnalyze('auto')}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium shadow-sm transition"
                >
                  {analyzing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  {analyzing
                    ? 'AI 正在识题去手写...'
                    : cropRect
                    ? '识别框选单题'
                    : '整页自动识错'}
                </button>

                {cropRect && (
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => handleAnalyze('page')}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200/80 text-zinc-700 text-sm font-medium transition"
                  >
                    忽略选框，识别整页
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={rotating || analyzing}
                  onClick={() => handleRotate(-90)}
                  className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-50 text-xs font-medium text-zinc-700 transition"
                  title="逆时针旋转 90°"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  左旋 90°
                </button>
                <button
                  type="button"
                  disabled={rotating || analyzing}
                  onClick={() => handleRotate(90)}
                  className="inline-flex items-center gap-1 h-9 px-3 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-50 text-xs font-medium text-zinc-700 transition"
                  title="顺时针旋转 90°"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  右旋 90°
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setSourceImageFile(null);
                    setCropRect(null);
                    setCandidates([]);
                    setSourceFilename('');
                    setPaperId(null);
                    setError('');
                    setSuccessMsg('');
                  }}
                  className="ml-1 text-xs text-zinc-500 hover:text-zinc-900 transition"
                >
                  换一张照片
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200/80 px-4 py-3 text-sm text-rose-700 flex items-center justify-between gap-3">
            <span>{error}</span>
            {error.includes('API Key') && (
              <button
                type="button"
                onClick={onGoSettings}
                className="shrink-0 text-xs font-semibold underline underline-offset-2"
              >
                去设置
              </button>
            )}
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-4 py-3 text-sm text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* 识别结果确认区 */}
      {candidates.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                识别到 {candidates.length} 道题目（勾选要收录的错题）
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                已自动去除手写干扰并转为公式，可直接微调文字，或从原图框选附带配图。
              </p>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSelected}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium shadow-sm transition"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              收录已选（{candidates.filter((c) => c.selected).length} 题）
            </button>
          </div>

          <div className="space-y-4">
            {candidates.map((item, idx) => (
              <div
                key={idx}
                className={`bg-white rounded-2xl border transition p-5 space-y-4 ${
                  item.selected
                    ? 'border-indigo-300 ring-2 ring-indigo-500/10 shadow-sm'
                    : 'border-zinc-200/80 opacity-70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={!!item.selected}
                      onChange={(e) => updateCandidate(idx, { selected: e.target.checked })}
                      className="w-4 h-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-sm font-semibold text-zinc-900">第 {idx + 1} 题</span>
                    {item.is_marked_wrong && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-600">
                        疑似批改错题
                      </span>
                    )}
                    {item.has_figure && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          (item.figure_paths || []).length > 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {(item.figure_paths || []).length > 0
                          ? `已自动截取 ${item.figure_paths?.length} 张配图`
                          : '含原题配图，可从上方框选附带'}
                      </span>
                    )}
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={item.subject}
                      onChange={(e) => updateCandidate(idx, { subject: e.target.value })}
                      className="h-8 rounded-lg border border-zinc-200 px-2 text-xs text-zinc-700 bg-white"
                    >
                      {SUBJECTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <select
                      value={item.error_reason}
                      onChange={(e) => updateCandidate(idx, { error_reason: e.target.value })}
                      className="h-8 rounded-lg border border-zinc-200 px-2 text-xs text-zinc-700 bg-white"
                    >
                      {ERROR_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={attachingFigureIndex === idx}
                      onClick={() => handleAttachFigureCrop(idx)}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-zinc-200 hover:border-indigo-300 hover:text-indigo-700 text-xs font-medium text-zinc-600 transition"
                    >
                      {attachingFigureIndex === idx ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Scissors className="w-3.5 h-3.5" />
                      )}
                      将上方选框附为配图
                    </button>
                  </div>
                </div>

                {/* 多小问一键勾选条（自动检测 (1)(2)(3)(4) 等，点选即可只收录错的小问） */}
                {(() => {
                  const parsedSubs = parseSubQuestions(item.raw_question_md || item.question_md);
                  if (!parsedSubs) return null;
                  const activeSet = new Set(
                    item.selected_sub_keys || parsedSubs.items.map((it) => it.key)
                  );
                  const allSelected = activeSet.size === parsedSubs.items.length;
                  return (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-indigo-50/50 border border-indigo-100 px-3.5 py-2 text-xs">
                      <span className="font-medium text-indigo-800">
                        只收做错的小问（已选 {activeSet.size}/{parsedSubs.items.length}）：
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {parsedSubs.items.map((sub) => {
                          const checked = activeSet.has(sub.key);
                          return (
                            <button
                              key={sub.key}
                              type="button"
                              onClick={() => toggleSubQuestion(idx, sub.key)}
                              className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium border transition ${
                                checked
                                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                                  : 'bg-white border-zinc-200 text-zinc-500 hover:border-indigo-300 hover:text-indigo-700'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                              {sub.label}
                            </button>
                          );
                        })}
                        {!allSelected && (
                          <button
                            type="button"
                            onClick={() => selectAllSubQuestions(idx)}
                            className="ml-1 text-[11px] text-indigo-600 hover:underline"
                          >
                            恢复全选
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* 渲染预览 + 可编辑原文 */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-zinc-50/80 border border-zinc-100 p-4 space-y-3">
                    <div className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
                      排版预览（含公式）
                    </div>
                    <MathMarkdown text={item.question_md} className="text-sm" />
                    {(item.figure_paths || []).length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        {(item.figure_paths || []).map((fp, fIdx) => (
                          <div key={fp} className="relative group">
                            <img
                              src={`/uploads/${fp}`}
                              alt="题目配图"
                              className="h-24 rounded-lg border border-zinc-200 bg-white object-contain"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateCandidate(idx, {
                                  figure_paths: (item.figure_paths || []).filter((_, i) => i !== fIdx),
                                })
                              }
                              className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-zinc-900 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                        题干原文（支持 LaTeX 公式 $...$）
                      </label>
                      <textarea
                        rows={4}
                        value={item.question_md}
                        onChange={(e) => updateCandidate(idx, { question_md: e.target.value })}
                        className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs font-mono text-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                          标准答案（支持多行与公式）
                        </label>
                        <textarea
                          rows={2}
                          value={item.correct_answer}
                          onChange={(e) => updateCandidate(idx, { correct_answer: e.target.value })}
                          className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-mono text-zinc-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                          知识点（逗号分隔）
                        </label>
                        <input
                          value={item.knowledge_tags.join(', ')}
                          onChange={(e) =>
                            updateCandidate(idx, {
                              knowledge_tags: e.target.value
                                .split(/[,，、]/)
                                .map((t) => t.trim())
                                .filter(Boolean),
                            })
                          }
                          className="w-full h-9 rounded-lg border border-zinc-200 px-2.5 text-xs text-zinc-800"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {item.analysis_md && (
                  <div className="rounded-xl bg-indigo-50/40 border border-indigo-100/80 px-4 py-3 text-xs text-zinc-700">
                    <span className="font-semibold text-indigo-700 mr-1.5">AI 解析：</span>
                    <MathMarkdown text={item.analysis_md} className="inline text-xs" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {!imageUrl && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-zinc-500">
          <div className="bg-white rounded-xl border border-zinc-200/70 p-4 flex items-start gap-3">
            <ImagePlus className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-zinc-800 mb-0.5">自动擦除手写笔迹</div>
              识别时自动忽略红笔批改与草稿，还原干净印刷题干。
            </div>
          </div>
          <div className="bg-white rounded-xl border border-zinc-200/70 p-4 flex items-start gap-3">
            <Scissors className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-zinc-800 mb-0.5">原图配图零失真</div>
              几何图、函数图、电路图可直接框选裁剪，打印清晰不走样。
            </div>
          </div>
          <div className="bg-white rounded-xl border border-zinc-200/70 p-4 flex items-start gap-3">
            <Sparkles className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-zinc-800 mb-0.5">理科双检验算</div>
              生成变式新题后自动独立复算，避免 AI 编出无解错题。
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
