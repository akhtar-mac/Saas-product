import { useEffect, useState } from 'react';
import {
  ShieldAlert,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Cpu,
  RefreshCw,
  Zap,
  Globe2,
  Lock,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { RoleType } from '@etaxwala/types';
import { mkt, MktError } from './api';

export interface AdminAiConfig {
  provider: 'gemini' | 'openai' | 'anthropic' | 'ollama';
  model: string;
  has_gemini_key: boolean;
  gemini_key_preview: string | null;
  has_openai_key: boolean;
  openai_key_preview: string | null;
  has_anthropic_key: boolean;
  anthropic_key_preview: string | null;
  ollama_base_url: string;
  ollama_model: string;
  has_ollama_key: boolean;
  postiz_base_url: string;
  has_postiz_key: boolean;
  postiz_key_preview: string | null;
  updated_at?: string;
  updated_by_name?: string | null;
}

export function AdminAiSettings({ onConfigSaved }: { onConfigSaved?: () => void }) {
  const { staffToken, staffUser } = useAuthStore();
  const [config, setConfig] = useState<AdminAiConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    latencyMs: number;
    reply: string;
  } | null>(null);

  // Form states
  const [provider, setProvider] = useState<'gemini' | 'openai' | 'anthropic' | 'ollama'>('gemini');
  const [model, setModel] = useState('gemini-2.0-flash');
  const [geminiKey, setGeminiKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [anthropicKey, setAnthropicKey] = useState('');
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState('http://localhost:11434');
  const [ollamaModel, setOllamaModel] = useState('llama3.2');
  const [postizUrl, setPostizUrl] = useState('http://localhost:4007');
  const [postizKey, setPostizKey] = useState('');

  // Password visibility
  const [showGemini, setShowGemini] = useState(false);
  const [showOpenai, setShowOpenai] = useState(false);
  const [showAnthropic, setShowAnthropic] = useState(false);
  const [showPostiz, setShowPostiz] = useState(false);

  const isSuperAdmin =
    (staffUser?.roleIds || []).includes(1) || staffUser?.role === RoleType.SUPER_ADMIN;
  const isAdmin =
    isSuperAdmin || (staffUser?.roleIds || []).includes(2) || staffUser?.role === RoleType.ADMIN;
  const isMarketingManager =
    (staffUser?.roleIds || []).includes(5) || staffUser?.role === RoleType.MARKETING_MANAGER;
  const hasAccess = isAdmin || isMarketingManager;

  const loadConfig = async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const data = await mkt<AdminAiConfig>(staffToken, '/ai-config');
      setConfig(data);
      setProvider(data.provider);
      setModel(data.model);
      setOllamaBaseUrl(data.ollama_base_url || 'http://localhost:11434');
      setOllamaModel(data.ollama_model || 'llama3.2');
      setPostizUrl(data.postiz_base_url || 'http://localhost:4007');
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not load AI configuration.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, [staffToken, hasAccess]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await mkt<AdminAiConfig>(staffToken, '/ai-config', {
        method: 'PUT',
        body: JSON.stringify({
          provider,
          model,
          gemini_api_key: geminiKey || undefined,
          openai_api_key: openaiKey || undefined,
          anthropic_api_key: anthropicKey || undefined,
          ollama_base_url: ollamaBaseUrl || undefined,
          ollama_model: ollamaModel || undefined,
          postiz_base_url: postizUrl || undefined,
          postiz_api_key: postizKey || undefined,
        }),
      });
      setConfig(updated);
      setSuccess('AI & Postiz configuration saved successfully!');
      setGeminiKey('');
      setOpenaiKey('');
      setAnthropicKey('');
      setPostizKey('');
      if (onConfigSaved) onConfigSaved();
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Failed to save configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setError(null);
    setTestResult(null);
    try {
      const res = await mkt<{ success: boolean; latencyMs: number; reply: string }>(
        staffToken,
        '/ai-test',
        {
          method: 'POST',
          body: JSON.stringify({
            provider,
            model,
            apiKey:
              provider === 'gemini'
                ? geminiKey || undefined
                : provider === 'openai'
                  ? openaiKey || undefined
                  : provider === 'anthropic'
                    ? anthropicKey || undefined
                    : undefined,
            baseUrl: provider === 'ollama' ? ollamaBaseUrl : undefined,
          }),
        }
      );
      setTestResult(res);
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'AI connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  if (!hasAccess) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-8 text-center text-rose-800">
        <Lock className="mx-auto h-10 w-10 text-rose-500 mb-3" />
        <h3 className="text-lg font-bold">Marketing Manager &amp; Admin Restricted Area</h3>
        <p className="mt-1 text-sm text-rose-600 max-w-md mx-auto">
          AI API credentials and server keys can only be viewed and modified by authorized Marketing
          Managers or General Administrators. Marketing employees do not have access to manage API
          keys.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white p-8">
        <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
        <span className="ml-3 text-sm font-medium text-slate-600">Loading AI configuration...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Security Banner */}
      <div className="flex items-start gap-4 rounded-2xl border border-blue-200/80 bg-blue-50/70 p-5 shadow-sm">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-bold text-blue-900">Admin AI & Integration Vault</h4>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-200/70 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
              <Lock className="h-3 w-3" /> RBAC Protected
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-blue-700/90">
            Configure your AI LLM provider and self-hosted Postiz connection. Keys are securely
            stored and masked on client fetches. Only Super Admins and Admins have access to this
            screen.
          </p>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
          <span>{success}</span>
        </div>
      )}
      {testResult && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-900">
          <Zap className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
          <div>
            <p className="font-bold">AI Connection Verified ({testResult.latencyMs}ms)</p>
            <p className="mt-0.5 text-emerald-700 italic">"{testResult.reply}"</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Section 1: AI Provider Selection */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5 mb-4">
            <Cpu className="h-5 w-5 text-indigo-600" />
            <h3 className="font-display text-base font-bold text-slate-800">
              Active AI Model Provider
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                id: 'gemini',
                name: 'Google Gemini',
                badge: 'Recommended',
                desc: 'Ultra-fast, cost-effective multimodal AI',
                configured: config?.has_gemini_key,
              },
              {
                id: 'openai',
                name: 'OpenAI GPT-4o',
                badge: 'Industry Standard',
                desc: 'Powerful reasoning & copywriting',
                configured: config?.has_openai_key,
              },
              {
                id: 'anthropic',
                name: 'Anthropic Claude',
                badge: 'Top Copywriter',
                desc: 'Human-like tone & nuanced creative text',
                configured: config?.has_anthropic_key,
              },
              {
                id: 'ollama',
                name: 'Ollama (Local LLM)',
                badge: '100% Private',
                desc: 'Self-hosted Llama 3 / Mistral on server',
                configured: Boolean(config?.ollama_base_url),
              },
            ].map((p) => {
              const active = provider === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    setProvider(p.id as any);
                    if (p.id === 'gemini') setModel('gemini-2.0-flash');
                    else if (p.id === 'openai') setModel('gpt-4o-mini');
                    else if (p.id === 'anthropic') setModel('claude-3-5-haiku-20241022');
                    else if (p.id === 'ollama') setModel('llama3.2');
                  }}
                  className={`relative cursor-pointer rounded-xl border p-4 transition-all ${
                    active
                      ? 'border-indigo-600 bg-indigo-50/40 shadow-sm ring-2 ring-indigo-500/20'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span className="font-semibold text-sm text-slate-800">{p.name}</span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                    >
                      {p.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{p.desc}</p>
                  <div className="mt-3 flex items-center justify-between text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${p.configured ? 'text-emerald-600' : 'text-slate-400'}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${p.configured ? 'bg-emerald-500' : 'bg-slate-300'}`}
                      />
                      {p.configured ? 'Key Configured' : 'Needs Key'}
                    </span>
                    <input
                      type="radio"
                      name="provider"
                      checked={active}
                      onChange={() => {}}
                      className="text-indigo-600 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Model selector for chosen provider */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Target Model Name
              </label>
              {provider === 'gemini' ? (
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                >
                  <option value="gemini-2.0-flash">gemini-2.0-flash (Fastest & recommended)</option>
                  <option value="gemini-1.5-flash">gemini-1.5-flash</option>
                  <option value="gemini-1.5-pro">gemini-1.5-pro (High reasoning)</option>
                </select>
              ) : provider === 'openai' ? (
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                >
                  <option value="gpt-4o-mini">gpt-4o-mini (Fast & affordable)</option>
                  <option value="gpt-4o">gpt-4o (Flagship omni model)</option>
                </select>
              ) : provider === 'anthropic' ? (
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                >
                  <option value="claude-3-5-haiku-20241022">
                    claude-3-5-haiku (Lightning fast)
                  </option>
                  <option value="claude-3-5-sonnet-20241022">
                    claude-3-5-sonnet (Highest quality)
                  </option>
                </select>
              ) : (
                <input
                  type="text"
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  placeholder="e.g. llama3.2, mistral, qwen2.5"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
              )}
            </div>

            {/* Test Connection Button */}
            <div className="flex flex-col justify-end">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-2.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100/70 transition-all disabled:opacity-50"
              >
                <Zap className={`h-4 w-4 ${testing ? 'animate-bounce' : ''}`} />
                {testing
                  ? 'Verifying AI API Connection...'
                  : `Test ${provider.toUpperCase()} Connection`}
              </button>
            </div>
          </div>
        </div>

        {/* Section 2: API Keys Vault */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-amber-600" />
            <h3 className="font-display text-base font-bold text-slate-800">
              API Credentials Vault
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Enter your API keys below. If a key is already configured, leave the field blank to keep
            the current key.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
            {/* Google Gemini API Key */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">Google Gemini API Key</label>
                {config?.has_gemini_key && (
                  <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Saved ({config.gemini_key_preview})
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type={showGemini ? 'text' : 'password'}
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder={config?.has_gemini_key ? 'Enter new key to replace' : 'AIzaSy...'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 pr-10 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowGemini(!showGemini)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showGemini ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* OpenAI API Key */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">OpenAI API Key</label>
                {config?.has_openai_key && (
                  <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Saved ({config.openai_key_preview})
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type={showOpenai ? 'text' : 'password'}
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                  placeholder={config?.has_openai_key ? 'Enter new key to replace' : 'sk-...'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 pr-10 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowOpenai(!showOpenai)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showOpenai ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Anthropic API Key */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">Anthropic Claude API Key</label>
                {config?.has_anthropic_key && (
                  <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Saved ({config.anthropic_key_preview})
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type={showAnthropic ? 'text' : 'password'}
                  value={anthropicKey}
                  onChange={(e) => setAnthropicKey(e.target.value)}
                  placeholder={
                    config?.has_anthropic_key ? 'Enter new key to replace' : 'sk-ant-...'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 pr-10 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowAnthropic(!showAnthropic)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showAnthropic ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Ollama Local URL */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  Ollama Base URL (Local/Server)
                </label>
                <span className="text-[11px] font-medium text-slate-500">
                  Default: http://localhost:11434
                </span>
              </div>
              <input
                type="text"
                value={ollamaBaseUrl}
                onChange={(e) => setOllamaBaseUrl(e.target.value)}
                placeholder="http://localhost:11434"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Postiz Server Integration */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Globe2 className="h-5 w-5 text-blue-600" />
              <div>
                <h3 className="font-display text-base font-bold text-slate-800">
                  Self-Hosted Postiz Service (100% Free &amp; Open Source)
                </h3>
                <span className="text-[11px] text-slate-400 font-normal">
                  gitroomhq/postiz-app &bull; Local Docker Container &bull; Zero Subscription Cost
                </span>
              </div>
            </div>
            {config?.has_postiz_key ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Postiz Linked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                Awaiting Local Token
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Postiz is running directly on your machine via Docker from the open-source GitHub
            repository{' '}
            <a
              href="https://github.com/gitroomhq/postiz-app"
              target="_blank"
              rel="noreferrer"
              className="text-blue-600 underline font-medium"
            >
              gitroomhq/postiz-app
            </a>
            . It connects ETaxwala to Facebook, Instagram, Google Business, YouTube, LinkedIn, and X
            with <strong>no paid plan or subscriptions</strong>. Open your local dashboard at{' '}
            <a
              href="http://localhost:4007"
              target="_blank"
              rel="noreferrer"
              className="text-blue-600 underline font-semibold"
            >
              http://localhost:4007
            </a>{' '}
            to copy your free local API token under Settings &rarr; API.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Postiz Local URL</label>
              <input
                type="text"
                value={postizUrl}
                onChange={(e) => setPostizUrl(e.target.value)}
                placeholder="http://localhost:4007"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  Postiz Local API Token (Free)
                </label>
                {config?.has_postiz_key && (
                  <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Saved ({config.postiz_key_preview})
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPostiz ? 'text' : 'password'}
                  value={postizKey}
                  onChange={(e) => setPostizKey(e.target.value)}
                  placeholder={
                    config?.has_postiz_key
                      ? 'Enter new token to replace'
                      : 'Paste free token from http://localhost:4007'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 pr-10 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPostiz(!showPostiz)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showPostiz ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-400">
            {config?.updated_at
              ? `Last updated: ${new Date(config.updated_at).toLocaleString()}`
              : ''}
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1B365D] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1E3A8A] transition-all disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {saving ? 'Saving Changes...' : 'Save Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
}
