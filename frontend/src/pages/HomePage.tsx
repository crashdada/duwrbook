import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  Printer,
  Sparkles,
  Tag,
} from 'lucide-react';
import { api } from '../api';
import { MathMarkdown } from '../components/MathMarkdown';
import { Mistake, PrintBasketItem, Stats } from '../types';

interface HomePageProps {
  refreshKey: number;
  basketCount: number;
  basketKeys: Set<string>;
  onGoCapture: () => void;
  onGoPrint: () => void;
  onGoMistakes: (opts?: { subject?: string; dueOnly?: boolean }) => void;
  onToggleBasket: (item: PrintBasketItem) => void;
  onStatsChange: (stats: Stats) => void;
}

const SUBJECT_BAR_COLORS = [
  'bg-indigo-500',
  'bg-sky-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-violet-500',
  'bg-teal-500',
];

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return '上午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export const HomePage: React.FC<HomePageProps> = ({
  refreshKey,
  basketCount,
  basketKeys,
  onGoCapture,
  onGoPrint,
  onGoMistakes,
  onToggleBasket,
  onStatsChange,
}) => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getStats()
      .then((st) => {
        setStats(st);
        onStatsChange(st);
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const masteryRate =
    stats && stats.total > 0 ? Math.round((stats.mastered / stats.total) * 100) : 0;

  const toBasketItem = (m: Mistake): PrintBasketItem => ({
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

  if (loading && !stats) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-zinc-400">
        <Loader2 className="w-4 h-4 animate-spin" />
        正在加载学习总览...
      </div>
    );
  }

  const bySubject = stats?.by_subject || [];
  const byReason = stats?.by_reason || [];
  const topTags = stats?.top_tags || [];
  const dueList = stats?.due_mistakes || [];
  const recentList = stats?.recent_mistakes || [];
  const maxSubjectCount = Math.max(1, ...bySubject.map((s) => s.count));
  const maxReasonCount = Math.max(1, ...byReason.map((r) => r.count));

  return (
    <div className="space-y-6">
      {/* 顶部问候与快捷动作 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-zinc-400">
            {new Date().toLocaleDateString('zh-CN', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              weekday: 'long',
            })}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 mt-1">
            {getGreeting()}，今日错题复盘
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onGoCapture}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium shadow-sm transition"
          >
            <Camera className="w-4 h-4" />
            拍新试卷
          </button>
          <button
            type="button"
            onClick={onGoPrint}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-800 text-sm font-medium transition"
          >
            <Printer className="w-4 h-4 text-zinc-500" />
            组卷打印{basketCount > 0 ? ` (${basketCount})` : ''}
          </button>
        </div>
      </div>

      {/* 核心 4 项指标卡片 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onGoMistakes({ subject: '全部', dueOnly: false })}
          className="text-left bg-white rounded-2xl border border-zinc-200/80 hover:border-indigo-300 transition p-4 sm:p-5 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">累计收录错题</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
            {stats?.total ?? 0}
          </div>
          <div className="text-[11px] text-zinc-400">覆盖 {bySubject.length} 个学科</div>
        </button>

        <button
          type="button"
          onClick={() => onGoMistakes({ subject: '全部', dueOnly: true })}
          className="text-left bg-white rounded-2xl border border-zinc-200/80 hover:border-amber-300 transition p-4 sm:p-5 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">今日待复习</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-semibold tracking-tight text-amber-600">
            {stats?.due ?? 0}
          </div>
          <div className="text-[11px] text-zinc-400">按艾宾浩斯遗忘曲线到期</div>
        </button>

        <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">已彻底掌握</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
              {stats?.mastered ?? 0}
            </span>
            <span className="text-xs font-medium text-emerald-600">{masteryRate}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-zinc-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${masteryRate}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">举一反三新题</span>
            <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
            {stats?.variants_total ?? 0}
          </div>
          <div className="text-[11px] text-zinc-400">
            已组卷打印 {stats?.worksheets_total ?? 0} 份
          </div>
        </div>
      </div>

      {/* 主体两栏：左侧分析洞察，右侧待复习与最近收录 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 左栏（5/12）：学科分布 + 高频错因 + 薄弱知识点 */}
        <div className="lg:col-span-5 space-y-5">
          {/* 学科分布 */}
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-500" />
                各学科错题分布
              </h2>
              <span className="text-[11px] text-zinc-400">点击直达该科</span>
            </div>

            {bySubject.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center">暂无数据，先去拍一张试卷吧</p>
            ) : (
              <div className="space-y-3">
                {bySubject.map((item, idx) => (
                  <button
                    key={item.subject}
                    type="button"
                    onClick={() => onGoMistakes({ subject: item.subject, dueOnly: false })}
                    className="w-full text-left group space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-700 group-hover:text-indigo-600 transition">
                        {item.subject}
                      </span>
                      <span className="text-zinc-500">{item.count} 题</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          SUBJECT_BAR_COLORS[idx % SUBJECT_BAR_COLORS.length]
                        } transition-all`}
                        style={{ width: `${Math.max(8, (item.count / maxSubjectCount) * 100)}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 常见错因 + 薄弱知识点 */}
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-5">
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-zinc-900">高频错因复盘</h2>
              {byReason.length === 0 ? (
                <p className="text-xs text-zinc-400">收录错题后自动统计常见丢分原因</p>
              ) : (
                <div className="space-y-2.5">
                  {byReason.map((r) => (
                    <div key={r.reason} className="flex items-center gap-3 text-xs">
                      <span className="w-24 shrink-0 text-zinc-600 truncate">{r.reason}</span>
                      <div className="flex-1 h-2 rounded-full bg-zinc-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-rose-400/80"
                          style={{ width: `${Math.max(10, (r.count / maxReasonCount) * 100)}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-zinc-500">{r.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {topTags.length > 0 && (
              <div className="pt-4 border-t border-zinc-100 space-y-2.5">
                <h3 className="text-xs font-semibold text-zinc-600 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-indigo-500" />
                  高频薄弱知识点
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {topTags.map((t) => (
                    <span
                      key={t.tag}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 text-zinc-700 text-xs"
                    >
                      <span>#{t.tag}</span>
                      <span className="text-[10px] text-zinc-400">{t.count}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 右栏（7/12）：待复习提醒 + 最近收录 */}
        <div className="lg:col-span-7 space-y-5">
          {/* 今日待复习 */}
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" />
                今日待复习错题
              </h2>
              {dueList.length > 0 && (
                <button
                  type="button"
                  onClick={() => onGoMistakes({ subject: '全部', dueOnly: true })}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                >
                  查看全部 <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {dueList.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 px-4 py-5 text-center text-xs text-emerald-700">
                今日暂无到期复习任务，保持节奏很棒！
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {dueList.map((m) => {
                  const inBasket = basketKeys.has(`mistake-${m.id}`);
                  return (
                    <div key={m.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div
                        onClick={() => onGoMistakes({ subject: m.subject, dueOnly: true })}
                        className="min-w-0 flex-1 cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-medium">
                            {m.subject}
                          </span>
                          <span className="text-[11px] text-zinc-400">{m.error_reason}</span>
                        </div>
                        <div className="line-clamp-2 text-xs text-zinc-700 group-hover:text-zinc-950">
                          <MathMarkdown text={m.question_md} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleBasket(toBasketItem(m))}
                        className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                          inBasket
                            ? 'bg-indigo-600 text-white'
                            : 'bg-zinc-100 text-zinc-700 hover:bg-indigo-50 hover:text-indigo-700'
                        }`}
                      >
                        {inBasket ? '已入卷' : '+ 打印'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 最近收录 */}
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900">最近收录</h2>
              <button
                type="button"
                onClick={() => onGoMistakes({ subject: '全部', dueOnly: false })}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900"
              >
                进入错题本 <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 py-8 text-center space-y-2">
                <p className="text-xs text-zinc-500">还没有收录任何错题</p>
                <button
                  type="button"
                  onClick={onGoCapture}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                >
                  <Camera className="w-3.5 h-3.5" />
                  拍第一张试卷
                </button>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {recentList.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => onGoMistakes({ subject: m.subject, dueOnly: false })}
                    className="py-3 first:pt-0 last:pb-0 cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[11px] font-medium">
                          {m.subject}
                        </span>
                        {m.knowledge_tags.slice(0, 2).map((tag) => (
                          <span key={tag} className="text-[11px] text-zinc-400">
                            #{tag}
                          </span>
                        ))}
                      </div>
                      <span className="text-[11px] text-zinc-400">
                        {m.created_at.slice(0, 10)}
                      </span>
                    </div>
                    <div className="line-clamp-2 text-xs text-zinc-700 group-hover:text-zinc-950">
                      <MathMarkdown text={m.question_md} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
