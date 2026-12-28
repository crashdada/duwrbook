import React from 'react';
import { BookOpen, Camera, LayoutDashboard, Printer, Settings, Sparkles } from 'lucide-react';

export type TabKey = 'home' | 'capture' | 'mistakes' | 'print' | 'settings';

interface LayoutProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  basketCount: number;
  dueCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'home', label: '首页总览', icon: LayoutDashboard },
  { key: 'capture', label: '拍题采集', icon: Camera },
  { key: 'mistakes', label: '错题本', icon: BookOpen },
  { key: 'print', label: '组卷打印', icon: Printer },
  { key: 'settings', label: '设置', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onTabChange,
  basketCount,
  dueCount,
  children,
}) => {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F7F8FA]">
      {/* 桌面端极简左侧栏 */}
      <aside className="no-print hidden md:flex md:flex-col md:w-60 md:shrink-0 border-r border-zinc-200/80 bg-white px-4 py-6 sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-2 mb-8">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-600/20">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="font-semibold text-[15px] tracking-tight text-zinc-900">拾错 WrongBook</div>
            <div className="text-[11px] text-zinc-400">中学全科智能错题本</div>
          </div>
        </div>

        <nav className="space-y-1 flex-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onTabChange(item.key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-indigo-600' : 'text-zinc-400'}`} />
                  {item.label}
                </span>
                {item.key === 'print' && basketCount > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-indigo-600 text-white text-[11px] font-semibold flex items-center justify-center">
                    {basketCount}
                  </span>
                )}
                {item.key === 'mistakes' && dueCount > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-100 text-amber-700 text-[11px] font-semibold flex items-center justify-center">
                    {dueCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto pt-4 border-t border-zinc-100 px-2 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-zinc-400">当前版本</span>
            <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 text-zinc-600 font-mono text-[10px]">
              v{__APP_VERSION__}
            </span>
          </div>
          <div className="text-[11px] text-zinc-400 leading-relaxed">
            数据本地存储于挂载卷，隐私可控。
          </div>
        </div>
      </aside>

      {/* 手机端顶部极简栏 */}
      <header className="no-print md:hidden sticky top-0 z-20 flex items-center justify-between px-4 h-14 bg-white/90 backdrop-blur border-b border-zinc-200/80">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-semibold text-sm text-zinc-900">拾错 · 智能错题本</span>
          <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-500 font-mono text-[10px]">
            v{__APP_VERSION__}
          </span>
        </div>
        {basketCount > 0 && (
          <button
            type="button"
            onClick={() => onTabChange('print')}
            className="text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700"
          >
            待打印 {basketCount} 题
          </button>
        )}
      </header>

      {/* 主内容区 */}
      <main className="flex-1 min-w-0 pb-20 md:pb-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-8">{children}</div>
      </main>

      {/* 手机端底部导航 */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-zinc-200/80 px-1 py-1.5 grid grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onTabChange(item.key)}
              className={`relative flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium transition ${
                active ? 'text-indigo-600' : 'text-zinc-500'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              {item.label}
              {item.key === 'print' && basketCount > 0 && (
                <span className="absolute top-0.5 right-4 min-w-[16px] h-4 px-1 rounded-full bg-indigo-600 text-white text-[10px] flex items-center justify-center">
                  {basketCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
