import React, { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { Layout, TabKey } from './components/Layout';
import { CapturePage } from './pages/CapturePage';
import { HomePage } from './pages/HomePage';
import { MistakesPage } from './pages/MistakesPage';
import { PrintPage } from './pages/PrintPage';
import { SettingsPage } from './pages/SettingsPage';
import { PrintBasketItem, Stats } from './types';

export default function App() {
  const [tab, setTab] = useState<TabKey>('home');
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [dueCount, setDueCount] = useState<number>(0);
  const [mistakeFilter, setMistakeFilter] = useState<{ subject: string; dueOnly: boolean; nonce: number }>({
    subject: '全部',
    dueOnly: false,
    nonce: 0,
  });

  const [basket, setBasket] = useState<PrintBasketItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('wrongbook_basket') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('wrongbook_basket', JSON.stringify(basket));
  }, [basket]);

  useEffect(() => {
    api
      .getStats()
      .then((st) => setDueCount(st.due))
      .catch(() => {});
  }, [refreshKey]);

  const basketKeys = useMemo(() => new Set(basket.map((i) => i.key)), [basket]);

  const toggleBasket = (item: PrintBasketItem) => {
    setBasket((prev) =>
      prev.some((x) => x.key === item.key) ? prev.filter((x) => x.key !== item.key) : [...prev, item]
    );
  };

  const handleStatsChange = (st: Stats) => {
    setDueCount(st.due);
  };

  const handleGoMistakes = (opts?: { subject?: string; dueOnly?: boolean }) => {
    setMistakeFilter((prev) => ({
      subject: opts?.subject ?? '全部',
      dueOnly: opts?.dueOnly ?? false,
      nonce: prev.nonce + 1,
    }));
    setTab('mistakes');
  };

  return (
    <Layout
      activeTab={tab}
      onTabChange={setTab}
      basketCount={basket.length}
      dueCount={dueCount}
    >
      {tab === 'home' && (
        <HomePage
          refreshKey={refreshKey}
          basketCount={basket.length}
          basketKeys={basketKeys}
          onGoCapture={() => setTab('capture')}
          onGoPrint={() => setTab('print')}
          onGoMistakes={handleGoMistakes}
          onToggleBasket={toggleBasket}
          onStatsChange={handleStatsChange}
        />
      )}
      {tab === 'capture' && (
        <CapturePage
          onSaved={() => setRefreshKey((k) => k + 1)}
          onGoSettings={() => setTab('settings')}
        />
      )}
      {tab === 'mistakes' && (
        <MistakesPage
          key={mistakeFilter.nonce}
          refreshKey={refreshKey}
          initialSubject={mistakeFilter.subject}
          initialDueOnly={mistakeFilter.dueOnly}
          basketKeys={basketKeys}
          onToggleBasket={toggleBasket}
          onStatsChange={handleStatsChange}
        />
      )}
      {tab === 'print' && <PrintPage basket={basket} onUpdateBasket={setBasket} />}
      {tab === 'settings' && <SettingsPage />}
    </Layout>
  );
}
