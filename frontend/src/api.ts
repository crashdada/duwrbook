import type {
  ExtractedQuestion,
  Mistake,
  ProxyTestResult,
  PublicSettings,
  Stats,
  SystemVersionInfo,
  UpdateCheckResult,
  VariantQuestion,
} from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) msg = String(data.detail);
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  getSettings: () => request<PublicSettings>('/api/settings'),
  updateSettings: (body: Record<string, unknown>) =>
    request<PublicSettings>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  testSettings: () =>
    request<{ ok: boolean; provider: string; reply: unknown }>('/api/settings/test', {
      method: 'POST',
    }),

  getSystemVersion: () => request<SystemVersionInfo>('/api/system/version'),
  checkSystemUpdate: (url?: string) =>
    request<UpdateCheckResult>('/api/system/check-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: url || '' }),
    }),
  testProxy: (body: { proxy_enabled: boolean; proxy_url: string }) =>
    request<ProxyTestResult>('/api/system/test-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  triggerRemoteUpdate: () =>
    request<{ ok: boolean; message: string }>('/api/system/trigger-update', {
      method: 'POST',
    }),

  uploadImage: (
    file: Blob,
    opts: { title?: string; subject?: string; kind?: 'paper' | 'figure'; enhance?: boolean }
  ) => {
    const fd = new FormData();
    fd.append('file', file, 'image.jpg');
    fd.append('title', opts.title || '');
    fd.append('subject', opts.subject || '数学');
    fd.append('kind', opts.kind || 'paper');
    fd.append('enhance', opts.enhance === false ? 'false' : 'true');
    return request<{ paper_id: number | null; filename: string; url: string }>('/api/capture/upload', {
      method: 'POST',
      body: fd,
    });
  },

  enhanceFigure: (filename: string, strength: 'normal' | 'strong' = 'strong') =>
    request<{ filename: string; url: string }>(
      `/api/capture/enhance-figure/${encodeURIComponent(filename)}?strength=${strength}`,
      { method: 'POST' }
    ),

  analyzeImage: (file: Blob, opts: { mode: 'single' | 'page'; subject?: string }) => {
    const fd = new FormData();
    fd.append('file', file, 'crop.jpg');
    fd.append('mode', opts.mode);
    fd.append('subject', opts.subject || '');
    return request<{
      image_filename: string;
      image_url: string;
      questions: ExtractedQuestion[];
    }>('/api/capture/analyze', {
      method: 'POST',
      body: fd,
    });
  },

  getStats: () => request<Stats>('/api/mistakes/stats'),
  listMistakes: (params: { subject?: string; due_only?: boolean; q?: string } = {}) => {
    const sp = new URLSearchParams();
    if (params.subject && params.subject !== '全部') sp.set('subject', params.subject);
    if (params.due_only) sp.set('due_only', 'true');
    if (params.q?.trim()) sp.set('q', params.q.trim());
    const qs = sp.toString();
    return request<Mistake[]>(`/api/mistakes${qs ? `?${qs}` : ''}`);
  },
  createMistake: (body: Record<string, unknown>) =>
    request<Mistake>('/api/mistakes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateMistake: (id: number, body: Record<string, unknown>) =>
    request<Mistake>(`/api/mistakes/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteMistake: (id: number) =>
    request<{ ok: boolean }>(`/api/mistakes/${id}`, { method: 'DELETE' }),

  generateVariants: (body: {
    mistake_id: number;
    count: number;
    difficulty: string;
    variant_type: string;
    extra_instruction?: string;
  }) =>
    request<{ variants: VariantQuestion[] }>('/api/variants/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateVariantStatus: (id: number, status: 'pending' | 'correct' | 'wrong') =>
    request<VariantQuestion>(`/api/variants/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),
  deleteVariant: (id: number) =>
    request<{ ok: boolean }>(`/api/variants/${id}`, { method: 'DELETE' }),

  createWorksheet: (body: {
    title: string;
    items: { kind: string; id: number }[];
    include_answer: boolean;
  }) =>
    request('/api/worksheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
};
