import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Globe,
  Loader2,
  RefreshCw,
  Rocket,
  Save,
  Wifi,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import {
  ProxyTestResult,
  PublicSettings,
  SystemVersionInfo,
  UpdateCheckResult,
} from '../types';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [provider, setProvider] = useState<string>('gemini');
  const [geminiApiKey, setGeminiApiKey] = useState<string>('');
  const [geminiBaseUrl, setGeminiBaseUrl] = useState<string>(
    'https://generativelanguage.googleapis.com'
  );
  const [geminiVisionModel, setGeminiVisionModel] = useState<string>('gemini-3.5-flash-lite');
  const [geminiReasoningModel, setGeminiReasoningModel] = useState<string>('gemini-3.5-flash-lite');

  const [openaiApiKey, setOpenaiApiKey] = useState<string>('');
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState<string>('https://api.openai.com/v1');
  const [openaiVisionModel, setOpenaiVisionModel] = useState<string>('gpt-4o-mini');
  const [openaiReasoningModel, setOpenaiReasoningModel] = useState<string>('gpt-4o-mini');

  const [proxyEnabled, setProxyEnabled] = useState<boolean>(true);
  const [proxyUrl, setProxyUrl] = useState<string>('');
  const [doubleCheck, setDoubleCheck] = useState<boolean>(true);

  const [updateCheckUrl, setUpdateCheckUrl] = useState<string>(
    'https://raw.githubusercontent.com/crashdada/duwrbook/main/VERSION'
  );
  const [updateWebhookUrl, setUpdateWebhookUrl] = useState<string>('');
  const [updateWebhookToken, setUpdateWebhookToken] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [savingProxy, setSavingProxy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingProxy, setTestingProxy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [proxyMsg, setProxyMsg] = useState<string>('');
  const [proxyResult, setProxyResult] = useState<ProxyTestResult | null>(null);

  const [versionInfo, setVersionInfo] = useState<SystemVersionInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [triggeringUpdate, setTriggeringUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [updateErr, setUpdateErr] = useState<string>('');
  const [updateOkMsg, setUpdateOkMsg] = useState<string>('');

  useEffect(() => {
    api.getSettings().then((s) => {
      setSettings(s);
      setProvider(s.provider);
      setGeminiBaseUrl(s.gemini_base_url);
      setGeminiVisionModel(s.gemini_vision_model);
      setGeminiReasoningModel(s.gemini_reasoning_model);
      setOpenaiBaseUrl(s.openai_base_url);
      setOpenaiVisionModel(s.openai_vision_model);
      setOpenaiReasoningModel(s.openai_reasoning_model);
      setProxyEnabled(s.proxy_enabled ?? true);
      setProxyUrl(s.proxy_url || '');
      setDoubleCheck(s.enable_science_double_check);
      setUpdateCheckUrl(
        s.update_check_url ||
          'https://raw.githubusercontent.com/crashdada/duwrbook/main/VERSION'
      );
      setUpdateWebhookUrl(s.update_webhook_url || '');
    });
    api
      .getSystemVersion()
      .then((info) => setVersionInfo(info))
      .catch(() => {});
  }, []);

  const handleSaveAI = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const updated = await api.updateSettings({
        provider,
        gemini_api_key: geminiApiKey.trim(),
        gemini_base_url: geminiBaseUrl.trim(),
        gemini_vision_model: geminiVisionModel.trim(),
        gemini_reasoning_model: geminiReasoningModel.trim(),
        openai_api_key: openaiApiKey.trim(),
        openai_base_url: openaiBaseUrl.trim(),
        openai_vision_model: openaiVisionModel.trim(),
        openai_reasoning_model: openaiReasoningModel.trim(),
        enable_science_double_check: doubleCheck,
      });
      setSettings(updated);
      setGeminiApiKey('');
      setOpenaiApiKey('');
      setMsg({ type: 'ok', text: 'AI 模型配置已保存并立即生效。' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProxy = async () => {
    setSavingProxy(true);
    setProxyMsg('');
    try {
      const updated = await api.updateSettings({
        proxy_enabled: proxyEnabled,
        proxy_url: proxyUrl.trim(),
      });
      setSettings(updated);
      setProxyMsg(
        proxyEnabled && proxyUrl.trim()
          ? `代理配置已保存（${proxyUrl.trim()}），对 AI 接口和版本检查立即生效。`
          : '已切换为直连模式（不使用代理）。'
      );
    } catch (err) {
      setProxyMsg(err instanceof Error ? err.message : '保存代理失败');
    } finally {
      setSavingProxy(false);
    }
  };

  const handleTestProxy = async () => {
    setTestingProxy(true);
    setProxyResult(null);
    try {
      const res = await api.testProxy({
        proxy_enabled: proxyEnabled,
        proxy_url: proxyUrl.trim(),
      });
      setProxyResult(res);
    } finally {
      setTestingProxy(false);
    }
  };

  const handleTestAI = async () => {
    setTesting(true);
    setMsg(null);
    try {
      const res = await api.testSettings();
      setMsg({ type: 'ok', text: `AI 连通性测试成功（通道：${res.provider}），可以正常拍题！` });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : '连接失败' });
    } finally {
      setTesting(false);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateErr('');
    setUpdateOkMsg('');
    setUpdateResult(null);
    try {
      if (updateCheckUrl.trim() !== (settings?.update_check_url || '')) {
        await api.updateSettings({ update_check_url: updateCheckUrl.trim() });
      }
      const res = await api.checkSystemUpdate(updateCheckUrl.trim());
      setUpdateResult(res);
    } catch (err) {
      setUpdateErr(err instanceof Error ? err.message : '检查更新失败');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleSaveWebhookAndTrigger = async (triggerNow: boolean) => {
    setTriggeringUpdate(true);
    setUpdateErr('');
    setUpdateOkMsg('');
    try {
      const updated = await api.updateSettings({
        update_check_url: updateCheckUrl.trim(),
        update_webhook_url: updateWebhookUrl.trim(),
        update_webhook_token: updateWebhookToken.trim(),
      });
      setSettings(updated);
      setUpdateWebhookToken('');
      if (triggerNow) {
        const res = await api.triggerRemoteUpdate();
        setUpdateOkMsg(res.message);
      } else {
        setUpdateOkMsg('更新配置已保存。');
      }
    } catch (err) {
      setUpdateErr(err instanceof Error ? err.message : '操作失败');
    } finally {
      setTriggeringUpdate(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">系统设置</h1>
        <p className="text-sm text-zinc-500 mt-1">
          所有配置均在网页端完成并持久化保存在挂载卷本地，无需手动改配置文件或重启容器。
        </p>
      </div>

      {/* 卡片 1：网络代理配置 */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-indigo-600" />
            <div>
              <h2 className="text-base font-semibold text-zinc-900">网络代理设置</h2>
              <p className="text-xs text-zinc-500">
                同时用于 Gemini / OpenAI 接口调用与 GitHub 远程版本检查，支持 HTTP / SOCKS5。
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-zinc-700 shrink-0">
            <input
              type="checkbox"
              checked={proxyEnabled}
              onChange={(e) => setProxyEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            启用代理
          </label>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-600 mb-1">代理服务器地址</label>
          <input
            value={proxyUrl}
            disabled={!proxyEnabled}
            onChange={(e) => setProxyUrl(e.target.value)}
            placeholder="例如：http://192.168.31.2:7890 或 socks5://192.168.31.2:7891"
            className="w-full h-10 rounded-xl border border-zinc-200 disabled:bg-zinc-50 disabled:text-zinc-400 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={savingProxy}
            onClick={handleSaveProxy}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-medium transition shadow-sm"
          >
            {savingProxy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            保存代理
          </button>
          <button
            type="button"
            disabled={testingProxy}
            onClick={handleTestProxy}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-700 text-xs font-medium transition"
          >
            {testingProxy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
            测试代理连通性
          </button>
        </div>

        {proxyMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-3.5 py-2.5 text-xs text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{proxyMsg}</span>
          </div>
        )}

        {proxyResult && (
          <div className="rounded-xl bg-zinc-50 border border-zinc-200/80 p-3.5 space-y-2 text-xs">
            <div className="text-[11px] font-medium text-zinc-500">
              当前测试通道：{proxyResult.mode}
            </div>
            <div className="space-y-1.5">
              {proxyResult.results.map((r) => (
                <div key={r.name} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800">
                    {r.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-500" />
                    )}
                    {r.name}
                  </span>
                  <span className={r.ok ? 'text-emerald-700 font-mono' : 'text-rose-600 truncate max-w-[60%]'}>
                    {r.ok ? `${r.ms} ms` : r.error || '连接失败'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 卡片 2：AI 模型与密钥 */}
      <form
        onSubmit={handleSaveAI}
        className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm p-6 space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold text-zinc-900">AI 模型与密钥</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            支持 Google Gemini 或任意 OpenAI 兼容接口（通义千问、DeepSeek 等）。
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setProvider('gemini')}
            className={`h-10 rounded-xl border text-sm font-medium transition ${
              provider === 'gemini'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            Google Gemini API（推荐）
          </button>
          <button
            type="button"
            onClick={() => setProvider('openai_compatible')}
            className={`h-10 rounded-xl border text-sm font-medium transition ${
              provider === 'openai_compatible'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            OpenAI 兼容接口
          </button>
        </div>

        {provider === 'gemini' ? (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Gemini API Key
                {settings?.has_gemini_key && (
                  <span className="ml-2 text-emerald-600 font-normal">
                    已配置（{settings.gemini_api_key_masked}，留空则保持不变）
                  </span>
                )}
              </label>
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="粘贴从 Google AI Studio 创建的 AIza... 密钥"
                className="w-full h-10 rounded-xl border border-zinc-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">识图模型</label>
                <input
                  value={geminiVisionModel}
                  onChange={(e) => setGeminiVisionModel(e.target.value)}
                  className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">出题/验算模型</label>
                <input
                  value={geminiReasoningModel}
                  onChange={(e) => setGeminiReasoningModel(e.target.value)}
                  className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Gemini Base URL（默认官方地址，如有中转可修改）
              </label>
              <input
                value={geminiBaseUrl}
                onChange={(e) => setGeminiBaseUrl(e.target.value)}
                className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-sm"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                API Key
                {settings?.has_openai_key && (
                  <span className="ml-2 text-emerald-600 font-normal">
                    已配置（{settings.openai_api_key_masked}）
                  </span>
                )}
              </label>
              <input
                type="password"
                value={openaiApiKey}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full h-10 rounded-xl border border-zinc-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Base URL</label>
              <input
                value={openaiBaseUrl}
                onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
                className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">多模态识图模型</label>
                <input
                  value={openaiVisionModel}
                  onChange={(e) => setOpenaiVisionModel(e.target.value)}
                  className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">出题/验算模型</label>
                <input
                  value={openaiReasoningModel}
                  onChange={(e) => setOpenaiReasoningModel(e.target.value)}
                  className="w-full h-9 rounded-xl border border-zinc-200 px-3 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
          <input
            type="checkbox"
            checked={doubleCheck}
            onChange={(e) => setDoubleCheck(e.target.checked)}
            className="mt-0.5 rounded border-zinc-300 text-indigo-600"
          />
          <span className="text-xs text-zinc-600 leading-relaxed">
            <strong className="text-zinc-900">开启理科变式题独立复算验算</strong>
            （数理化生生成新题后自动独立重算核对答案一致性，减少 AI 出错题）
          </span>
        </label>

        {msg && (
          <div
            className={`rounded-xl px-4 py-3 text-sm flex items-center gap-2 ${
              msg.type === 'ok'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                : 'bg-rose-50 text-rose-700 border border-rose-200/80'
            }`}
          >
            {msg.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{msg.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-medium transition shadow-sm"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            保存 AI 设置
          </button>
          <button
            type="button"
            disabled={testing}
            onClick={handleTestAI}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-700 text-xs font-medium transition"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
            测试 AI 连接
          </button>
        </div>
      </form>

      {/* 卡片 3：版本检查、备份与网页更新 */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">版本与网页更新</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              更新容器不会影响挂载卷 <code className="px-1 py-0.5 rounded bg-zinc-100">./data</code> 中的错题与图片。
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-mono font-semibold">
              v{versionInfo?.version || __APP_VERSION__}
            </span>
            <span className="px-2 py-1 rounded-lg bg-zinc-100 text-zinc-600">
              {versionInfo?.in_docker ? 'Docker 容器' : '本地模式'}
            </span>
          </div>
        </div>

        {/* 数据库热备下载 */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-zinc-50 border border-zinc-200/70 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-zinc-600">
            <Database className="w-4 h-4 text-indigo-500 shrink-0" />
            <div>
              <div className="font-medium text-zinc-800">一键下载数据库热备</div>
              <div className="text-[11px] text-zinc-400">
                当前数据库体积：{versionInfo ? `${versionInfo.db_size_kb} KB` : '...'}
              </div>
            </div>
          </div>
          <a
            href="/api/system/backup"
            download
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-xs font-medium text-zinc-700 transition"
          >
            <Download className="w-3.5 h-3.5" />
            下载备份
          </a>
        </div>

        {/* 远程版本检查 */}
        <div className="space-y-2.5">
          <label className="block text-xs font-medium text-zinc-600">远程版本检查地址</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={updateCheckUrl}
              onChange={(e) => setUpdateCheckUrl(e.target.value)}
              className="flex-1 h-9 rounded-xl border border-zinc-200 px-3 text-xs text-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={handleCheckUpdate}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-medium shrink-0 transition"
            >
              {checkingUpdate ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              检查新版本
            </button>
          </div>

          {updateResult && (
            <div
              className={`rounded-xl px-4 py-3 text-xs space-y-1 ${
                updateResult.has_update
                  ? 'bg-amber-50 border border-amber-200 text-amber-800'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-700'
              }`}
            >
              <div className="font-semibold">
                {updateResult.has_update
                  ? `发现新版本 v${updateResult.latest_version}（当前 v${updateResult.current_version}）`
                  : `已是最新版本（v${updateResult.current_version}）`}
              </div>
              {updateResult.release_notes && (
                <div className="whitespace-pre-wrap opacity-90">{updateResult.release_notes}</div>
              )}
            </div>
          )}
        </div>

        {/* 网页端一键触发更新（可选对接 NAS Watchtower HTTP API） */}
        <div className="space-y-2.5 pt-3 border-t border-zinc-100">
          <div>
            <div className="text-xs font-medium text-zinc-700">
              网页端一键触发 Docker 更新（可选，对接 NAS Watchtower API）
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              如果在 NAS 上部署了 Watchtower HTTP API，填入地址与 Token 后即可直接在此点按钮拉取最新镜像重启，无需登录 SSH。
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              value={updateWebhookUrl}
              onChange={(e) => setUpdateWebhookUrl(e.target.value)}
              placeholder="Webhook URL（如 http://192.168.x.x:8090/v1/update）"
              className="h-9 rounded-xl border border-zinc-200 px-3 text-xs text-zinc-800"
            />
            <input
              type="password"
              value={updateWebhookToken}
              onChange={(e) => setUpdateWebhookToken(e.target.value)}
              placeholder={
                settings?.has_update_webhook_token
                  ? `已配置 Token（${settings.update_webhook_token_masked}）`
                  : 'Bearer Token（可选）'
              }
              className="h-9 rounded-xl border border-zinc-200 px-3 text-xs text-zinc-800"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={triggeringUpdate}
              onClick={() => handleSaveWebhookAndTrigger(false)}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700"
            >
              <Save className="w-3.5 h-3.5" />
              保存更新地址
            </button>
            <button
              type="button"
              disabled={triggeringUpdate || !updateWebhookUrl.trim()}
              onClick={() => handleSaveWebhookAndTrigger(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium"
            >
              {triggeringUpdate ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Rocket className="w-3.5 h-3.5" />
              )}
              立即触发升级
            </button>
          </div>
        </div>

        {updateErr && <div className="text-xs text-rose-600">{updateErr}</div>}
        {updateOkMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-3.5 py-2.5 text-xs text-emerald-700">
            {updateOkMsg}
          </div>
        )}

        {/* 更新日志 */}
        {versionInfo?.changelog_md && (
          <details className="pt-2 border-t border-zinc-100 text-xs">
            <summary className="cursor-pointer font-medium text-zinc-600 hover:text-zinc-900 select-none">
              查看版本更新日志
            </summary>
            <pre className="mt-3 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/70 text-[11px] text-zinc-700 whitespace-pre-wrap font-sans leading-relaxed max-h-60 overflow-y-auto">
              {versionInfo.changelog_md}
            </pre>
          </details>
        )}
      </div>
    </div>
  );
};
