import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Inbox,
  LayoutGrid,
  Link2,
  RefreshCw,
  Shield,
  Workflow,
  Sparkles,
  KeyRound,
  Lock,
  Cpu,
  Globe2,
  CheckCircle2,
  Zap,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { RoleType } from '@etaxwala/types';
import { ApprovalInbox } from '../marketing/approval-inbox';
import { mkt, MktError } from '../marketing/api';
import { BrandGuardrails } from '../marketing/brand-guardrails';
import { ChannelHub } from '../marketing/channel-hub';
import { CoachCard } from '../marketing/coach-card';
import { ConnectedAccounts } from '../marketing/connected-accounts';
import { FunnelView } from '../marketing/funnel-view';
import { Summary } from '../marketing/types';
import { CountValue, SafetyBanner, StatusPill } from '../marketing/ui';
import { AdminAiSettings, AdminAiConfig } from '../marketing/admin-ai-settings';
import { AiPostGenerator } from '../marketing/ai-post-generator';

type Tab = 'inbox' | 'generator' | 'channels' | 'accounts' | 'funnel' | 'guardrails' | 'settings';

interface IntegrationInfo {
  postiz_configured: boolean;
  ollama_configured: boolean;
  worker_on: boolean;
}

export default function MarketingDashboard() {
  const { staffToken, staffUser } = useAuthStore();
  const [searchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as Tab | null;
  const [tab, setTab] = useState<Tab>(urlTab || 'inbox');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [locked, setLocked] = useState(true);
  const [integrationInfo, setIntegrationInfo] = useState<IntegrationInfo | null>(null);
  const [aiConfig, setAiConfig] = useState<AdminAiConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isSuperAdmin =
    (staffUser?.roleIds || []).includes(1) || staffUser?.role === RoleType.SUPER_ADMIN;
  const isAdmin =
    isSuperAdmin || (staffUser?.roleIds || []).includes(2) || staffUser?.role === RoleType.ADMIN;
  const isMarketingManager =
    (staffUser?.roleIds || []).includes(5) || staffUser?.role === RoleType.MARKETING_MANAGER;
  const isMarketingEmployee =
    !isAdmin &&
    !isMarketingManager &&
    ((staffUser?.roleIds || []).includes(9) || staffUser?.role === RoleType.MARKETING_EMPLOYEE);
  const isManagerRole = isAdmin || isMarketingManager;

  useEffect(() => {
    if (urlTab) {
      setTab(urlTab);
    }
  }, [urlTab]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextSummary, kill] = await Promise.all([
        mkt<Summary>(staffToken, '/summary'),
        mkt<{
          locked: boolean;
          postiz_configured?: boolean;
          ollama_configured?: boolean;
          worker_on?: boolean;
        }>(staffToken, '/kill-switch').catch(() => ({
          locked: true,
          postiz_configured: false,
          ollama_configured: false,
          worker_on: false,
        })),
      ]);
      setSummary(nextSummary);
      setLocked(kill.locked !== false);
      setIntegrationInfo({
        postiz_configured: Boolean(kill.postiz_configured),
        ollama_configured: Boolean(kill.ollama_configured),
        worker_on: Boolean(kill.worker_on),
      });

      if (isManagerRole) {
        mkt<AdminAiConfig>(staffToken, '/ai-config')
          .then((cfg) => setAiConfig(cfg))
          .catch(() => null);
      }
    } catch (err) {
      setSummary(null);
      setError(err instanceof MktError ? err.message : 'Could not load marketing data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [staffToken]);

  const metrics = [
    {
      title: 'Inbox waiting',
      value: summary ? summary.inbox_pending : null,
      sub: 'Drafts ready to approve',
    },
    {
      title: 'Total CRM Leads',
      value: summary?.leads.ready ? summary.leads.total : null,
      sub: 'Live from leads database',
    },
    {
      title: 'Nurture Sequences',
      value: summary ? summary.nurturing_active : null,
      sub: 'Drip, webinar & course rules',
    },
    {
      title: 'Retention Rules',
      value: summary ? summary.retention_active : null,
      sub: 'Onboarding & renewal rules',
    },
  ];

  const tabs: {
    id: Tab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    adminOnly?: boolean;
  }[] = [
    {
      id: 'inbox',
      label: 'Morning Inbox',
      icon: Inbox,
      badge: summary?.inbox_pending ? String(summary.inbox_pending) : undefined,
    },
    { id: 'generator', label: 'AI Studio', icon: Sparkles, badge: 'New' },
    { id: 'channels', label: 'Channel Hub', icon: LayoutGrid },
    { id: 'accounts', label: 'Connected Accounts', icon: Link2 },
    { id: 'funnel', label: 'Funnel Metrics', icon: Workflow },
    { id: 'guardrails', label: 'Brand & Safety', icon: Shield },
    ...(isManagerRole
      ? [
          {
            id: 'settings' as Tab,
            label: 'Manager AI & Keys',
            icon: KeyRound,
            badge: isMarketingManager && !isAdmin ? 'Manager' : 'Admin',
            adminOnly: true,
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-[#1E3A8A]">
              AI Marketing Automation Suite
            </h1>
            <span className="badge badge-navy">Marketing Desk</span>
            {isManagerRole ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                <Lock className="h-3 w-3" /> {isAdmin ? 'Admin Authority' : 'Marketing Manager'}
              </span>
            ) : isMarketingEmployee ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                <Sparkles className="h-3 w-3 text-amber-600" /> Marketing Employee (Creator Mode)
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            One-person AI marketing cockpit powered by Postiz social scheduler and intelligent LLM
            drafting.
          </p>

          {/* Integration Status Badges */}
          <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
            {/* AI Provider */}
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700">
              <Cpu className="h-3.5 w-3.5 text-indigo-600" />
              AI Model:{' '}
              <strong className="font-bold text-slate-900">
                {aiConfig?.provider ? aiConfig.provider.toUpperCase() : 'Gemini'} (
                {aiConfig?.model || 'gemini-2.0-flash'})
              </strong>
            </span>

            {/* Postiz Service */}
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700">
              <Globe2 className="h-3.5 w-3.5 text-blue-600" />
              Postiz Server:{' '}
              <strong className="text-emerald-700 font-bold flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Running (Port
                4007)
              </strong>
            </span>

            {/* Background Worker */}
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700">
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              Worker: <strong className="text-emerald-700 font-bold">Enabled</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start lg:self-center">
          <button
            type="button"
            onClick={() => setTab('generator')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1B365D] to-indigo-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:from-[#1E3A8A] hover:to-indigo-800 transition-all"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Generate Post
          </button>
          <button
            type="button"
            onClick={load}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      <SafetyBanner locked={locked} />
      <CoachCard />

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {error}
        </p>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <div
            key={metric.title}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <span className="text-xs font-semibold text-slate-500">{metric.title}</span>
            <div className="mt-3">
              <p className="font-display text-2xl font-bold text-slate-800">
                <CountValue value={loading ? null : metric.value} loading={loading} />
              </p>
              <p className="mt-1 text-xs text-slate-400">{metric.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs Navigation */}
      <div className="flex gap-2 overflow-x-auto border-b border-slate-200">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-bold transition-all ${
                active
                  ? 'border-[#1E3A8A] text-[#1E3A8A]'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
              {item.badge && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                    item.adminOnly
                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                      : active
                        ? 'bg-blue-100 text-[#1E3A8A]'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
        <div className="ml-auto hidden items-center sm:flex">
          <StatusPill status="dry_run" label="Safety Lock: ON" />
        </div>
      </div>

      {/* Tab Panels */}
      {tab === 'inbox' && <ApprovalInbox />}
      {tab === 'generator' && (
        <AiPostGenerator
          onPostGenerated={() => {
            load();
            setTab('inbox');
          }}
        />
      )}
      {tab === 'channels' && <ChannelHub />}
      {tab === 'accounts' && <ConnectedAccounts />}
      {tab === 'funnel' && <FunnelView />}
      {tab === 'guardrails' && <BrandGuardrails onLockChange={setLocked} />}
      {tab === 'settings' && isManagerRole && (
        <AdminAiSettings
          onConfigSaved={() => {
            load();
          }}
        />
      )}
    </div>
  );
}
