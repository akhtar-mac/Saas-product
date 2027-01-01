import React, { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { mkt, MktError } from './api';
import { CHANNELS, Funnel, STAGE_KINDS, Workflow, type ChannelId, type StageId } from './types';
import {
  Card,
  CountValue,
  EmptyState,
  Field,
  FormError,
  FormNote,
  GhostButton,
  PrimaryButton,
  StatusPill,
  channelLabel,
  inputCls,
} from './ui';

const COLUMNS: { id: StageId; title: string; subtitle: string }[] = [
  {
    id: 'lead_generation',
    title: 'Lead generation',
    subtitle: 'Counts from the leads table, grouped by source.',
  },
  {
    id: 'lead_nurturing',
    title: 'Lead conversion / nurturing',
    subtitle: 'Active drip, webinar, and course rules.',
  },
  {
    id: 'client_retention',
    title: 'Client retention',
    subtitle: 'Onboarding, renewal, compliance, review, and referral rules.',
  },
];

export function FunnelView() {
  const { staffToken } = useAuthStore();
  const [data, setData] = useState<Funnel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [stage, setStage] = useState<StageId>('lead_nurturing');
  const [kind, setKind] = useState('drip');
  const [name, setName] = useState('');
  const [channel, setChannel] = useState<ChannelId>('email');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [analytics, setAnalytics] = useState<{
    ready: boolean;
    rows: {
      postiz_post_id: string | null;
      platform: string | null;
      state: string | null;
      impressions: number | null;
    }[];
  } | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [funnel, posts] = await Promise.all([
        mkt<Funnel>(staffToken, '/funnel'),
        mkt<{
          ready: boolean;
          rows: {
            postiz_post_id: string | null;
            platform: string | null;
            state: string | null;
            impressions: number | null;
          }[];
        }>(staffToken, '/analytics').catch(() => ({ ready: false, rows: [] })),
      ]);
      setData(funnel);
      setAnalytics(posts);
    } catch (err) {
      setData(null);
      setError(err instanceof MktError ? err.message : 'Could not load the funnel.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [staffToken]);

  const kinds = STAGE_KINDS[stage];

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNote(null);
    try {
      await mkt(staffToken, '/workflows', {
        method: 'POST',
        body: JSON.stringify({ name, stage, kind, channel, description, is_active: true }),
      });
      setName('');
      setDescription('');
      setNote('Rule saved. It does not message anyone.');
      await load();
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not save the rule.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (row: Workflow) => {
    setError(null);
    try {
      await mkt(staffToken, `/workflows/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !row.is_active }),
      });
      await load();
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not update the rule.');
    }
  };

  return (
    <div className="space-y-4">
      <FormError text={error} />
      <FormNote text={note} />
      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNS.map((column) => (
          <Card key={column.id} title={column.title} subtitle={column.subtitle}>
            {column.id === 'lead_generation' && (
              <div className="space-y-2">
                <p className="font-display text-2xl font-bold text-slate-800">
                  <CountValue
                    loading={loading}
                    value={data?.generation.ready ? data.generation.total : null}
                  />
                </p>
                <p className="text-[11px] text-slate-400">Leads</p>
                {loading ? (
                  <EmptyState text="Loading..." />
                ) : !data?.generation.by_source.length ? (
                  <EmptyState />
                ) : (
                  <ul className="space-y-1.5">
                    {data.generation.by_source.map((row) => (
                      <li
                        key={row.source}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate text-slate-600">{row.source}</span>
                        <span className="font-bold text-slate-800">
                          {row.count.toLocaleString('en-IN')}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {column.id === 'lead_nurturing' && (
              <p className="text-xs text-slate-500">
                Customers on the leads table:{' '}
                <span className="font-bold text-slate-800">
                  <CountValue
                    loading={loading}
                    value={data?.nurturing.leads_ready ? data.nurturing.customers : null}
                  />
                </span>
              </p>
            )}
            <RuleList
              loading={loading}
              ready={
                column.id === 'lead_generation'
                  ? data?.generation.workflows_ready
                  : column.id === 'lead_nurturing'
                    ? data?.nurturing.workflows_ready
                    : data?.retention.workflows_ready
              }
              rows={
                column.id === 'lead_generation'
                  ? data?.generation.workflows
                  : column.id === 'lead_nurturing'
                    ? data?.nurturing.workflows
                    : data?.retention.workflows
              }
              onToggle={toggle}
            />
          </Card>
        ))}
      </div>

      <Card
        title="Add a funnel rule"
        subtitle="Rules are reminders for the operator. They do not send."
      >
        <form onSubmit={save} className="grid gap-3 md:grid-cols-2">
          <Field label="Name">
            <input
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>
          <Field label="Stage">
            <select
              className={inputCls}
              value={stage}
              onChange={(e) => {
                const next = e.target.value as StageId;
                setStage(next);
                setKind(STAGE_KINDS[next][0].id);
              }}
            >
              {COLUMNS.map((column) => (
                <option key={column.id} value={column.id}>
                  {column.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Rule type">
            <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
              {kinds.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Channel">
            <select
              className={inputCls}
              value={channel}
              onChange={(e) => setChannel(e.target.value as ChannelId)}
            >
              {CHANNELS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Notes">
              <textarea
                className={`${inputCls} min-h-16`}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
          </div>
          <PrimaryButton type="submit" disabled={saving}>
            Save rule
          </PrimaryButton>
        </form>
      </Card>

      <Card title="Post analytics" subtitle="Pulled from Postiz. Empty until a sync has run.">
        {!analytics?.ready || analytics.rows.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="space-y-1 text-xs text-slate-700">
            {analytics.rows.map((row) => (
              <li key={row.postiz_post_id || row.platform} className="flex justify-between gap-2">
                <span>
                  {row.platform || 'Post'} · {row.state || 'unknown'}
                </span>
                <span className="whitespace-nowrap text-slate-500">
                  {row.impressions == null
                    ? 'No impressions yet'
                    : `${row.impressions.toLocaleString('en-IN')} impressions`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function RuleList({
  rows,
  ready,
  loading,
  onToggle,
}: {
  rows?: Workflow[];
  ready?: boolean;
  loading: boolean;
  onToggle: (row: Workflow) => void;
}) {
  if (loading) return <EmptyState text="Loading..." />;
  if (!ready || !rows?.length) return <EmptyState />;
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.id} className="rounded-xl border border-slate-200 bg-[#F7F8FA] p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-800">{row.name}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                {row.kind.replace(/_/g, ' ')} · {channelLabel(row.channel)}
              </p>
            </div>
            <StatusPill
              status={row.is_active ? 'active' : 'paused'}
              label={row.is_active ? 'Active' : 'Paused'}
            />
          </div>
          {row.description && <p className="mt-1 text-[11px] text-slate-500">{row.description}</p>}
          <GhostButton type="button" className="mt-2" onClick={() => onToggle(row)}>
            {row.is_active ? 'Pause' : 'Activate'}
          </GhostButton>
        </li>
      ))}
    </ul>
  );
}
