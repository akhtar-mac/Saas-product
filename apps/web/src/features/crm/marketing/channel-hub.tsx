import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { mkt, MktError } from './api';
import {
  AdRow,
  BlogRow,
  CHANNELS,
  Campaign,
  Course,
  LegacyWebinar,
  PostRow,
  ReadyList,
  Template,
  Webinar,
  type ChannelId,
} from './types';
import { ChannelModeBar } from './channel-mode';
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
  inputCls,
  platformLabel,
} from './ui';

interface Bundle {
  campaigns: ReadyList<Campaign>;
  templates: ReadyList<Template>;
  courses: ReadyList<Course>;
  webinars: ReadyList<Webinar>;
  blogs: ReadyList<BlogRow>;
  ads: ReadyList<AdRow>;
  posts: ReadyList<PostRow>;
  legacyWebinars: ReadyList<LegacyWebinar>;
}

export function ChannelHub() {
  const { staffToken } = useAuthStore();
  const [channel, setChannel] = useState<ChannelId>('social');
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const meta = CHANNELS.find((item) => item.id === channel)!;

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [campaigns, templates, courses, webinars, blogs, ads, posts, legacyWebinars] =
        await Promise.all([
          mkt<ReadyList<Campaign>>(staffToken, '/campaigns'),
          mkt<ReadyList<Template>>(staffToken, '/templates'),
          mkt<ReadyList<Course>>(staffToken, '/courses'),
          mkt<ReadyList<Webinar>>(staffToken, '/webinars'),
          mkt<ReadyList<BlogRow>>(staffToken, '/blogs'),
          mkt<ReadyList<AdRow>>(staffToken, '/ads'),
          mkt<ReadyList<PostRow>>(staffToken, '/posts'),
          mkt<ReadyList<LegacyWebinar>>(staffToken, '/legacy-webinars'),
        ]);
      setBundle({ campaigns, templates, courses, webinars, blogs, ads, posts, legacyWebinars });
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not load channels.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [staffToken]);

  const campaigns = (bundle?.campaigns.rows || []).filter((row) => row.channel === channel);
  const templates = (bundle?.templates.rows || []).filter((row) => row.channel === channel);

  const run = async (path: string, method: string, body?: unknown) => {
    setSaving(true);
    setError(null);
    setNote(null);
    try {
      const data = await mkt<{ message?: string }>(staffToken, path, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      setNote(data?.message || 'Saved. Nothing was sent and nothing was spent.');
      await load();
      return true;
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not save.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
      <div className="flex gap-2 overflow-x-auto lg:flex-col">
        {CHANNELS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setChannel(item.id);
              setError(null);
              setNote(null);
            }}
            className={`min-w-[180px] cursor-pointer rounded-xl border px-3 py-2 text-left lg:min-w-0 ${
              channel === item.id
                ? 'border-[#1E3A8A] bg-blue-50'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">{item.label}</span>
              <StatusPill
                status={item.group === 'paid' ? 'dry_run' : 'draft'}
                label={item.group === 'paid' ? 'Paid' : 'Organic'}
              />
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-4">
        <Card title={meta.label} subtitle={meta.detail}>
          <div className="grid gap-2 sm:grid-cols-2">
            <MiniStat
              label="Campaigns"
              value={
                channel === 'course'
                  ? bundle?.courses.ready
                    ? bundle.courses.rows.length
                    : null
                  : channel === 'webinar'
                    ? bundle?.webinars.ready
                      ? bundle.webinars.rows.length
                      : null
                    : channel === 'sms' || channel === 'whatsapp' || channel === 'email'
                      ? bundle?.templates.ready
                        ? templates.length
                        : null
                      : bundle?.campaigns.ready
                        ? campaigns.length
                        : null
              }
              loading={loading}
            />
            {meta.legacyLabel && (
              <MiniStat
                label={meta.legacyLabel}
                value={legacyCount(channel, bundle)}
                loading={loading}
              />
            )}
          </div>
          <FormError text={error} />
          <FormNote text={note} />
        </Card>

        <ChannelModeBar channel={channel} />

        {(channel === 'social' ||
          channel === 'website' ||
          channel === 'blog' ||
          channel === 'paid') && (
          <CampaignForm
            channel={channel}
            saving={saving}
            onSubmit={(body) => run('/campaigns', 'POST', body)}
          />
        )}

        {(channel === 'sms' || channel === 'whatsapp' || channel === 'email') && (
          <TemplateForm
            channel={channel}
            saving={saving}
            onSubmit={(body) => run('/templates', 'POST', body)}
          />
        )}

        {channel === 'course' && (
          <CourseForm saving={saving} onSubmit={(body) => run('/courses', 'POST', body)} />
        )}
        {channel === 'webinar' && (
          <WebinarForm saving={saving} onSubmit={(body) => run('/webinars', 'POST', body)} />
        )}

        <Card title="Workspace records" subtitle="Rows saved for this channel.">
          {loading ? (
            <EmptyState text="Loading..." />
          ) : channel === 'course' ? (
            <CourseList rows={bundle?.courses.ready ? bundle.courses.rows : []} />
          ) : channel === 'webinar' ? (
            <WebinarList rows={bundle?.webinars.ready ? bundle.webinars.rows : []} />
          ) : channel === 'sms' || channel === 'whatsapp' || channel === 'email' ? (
            <TemplateList rows={bundle?.templates.ready ? templates : []} />
          ) : campaigns.length === 0 || !bundle?.campaigns.ready ? (
            <EmptyState />
          ) : (
            <ul className="space-y-2">
              {campaigns.map((row) => (
                <li key={row.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-800">{row.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {platformLabel(row.platform) || 'No platform'}
                        {row.daily_spend_cap != null
                          ? ` · Daily cap ₹${row.daily_spend_cap.toLocaleString('en-IN')} · Monthly cap ₹${(row.monthly_spend_cap ?? 0).toLocaleString('en-IN')}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <StatusPill status={row.status} />
                      {row.channel === 'paid' && (
                        <StatusPill
                          status={row.launch_approved ? 'approved' : 'paused'}
                          label={row.launch_approved ? 'Launch approved' : 'Launch locked'}
                        />
                      )}
                    </div>
                  </div>
                  {row.channel === 'paid' && (
                    <div className="flex flex-wrap gap-2">
                      <GhostButton
                        type="button"
                        disabled={saving || row.launch_approved}
                        onClick={() => run(`/campaigns/${row.id}/approve-launch`, 'POST')}
                      >
                        Approve launch
                      </GhostButton>
                      <GhostButton
                        type="button"
                        disabled={saving || !row.launch_approved}
                        onClick={() => run(`/campaigns/${row.id}/launch`, 'POST')}
                      >
                        Dry-run launch
                      </GhostButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {channel === 'blog' && (
          <LegacyCard
            title="Blog posts in CRM"
            rows={bundle?.blogs}
            render={(row: BlogRow) => row.title}
          />
        )}
        {channel === 'social' && (
          <LegacyCard
            title="Existing social posts"
            rows={bundle?.posts}
            render={(row: PostRow) => row.title}
          />
        )}
        {channel === 'paid' && (
          <Card
            title="Existing ad campaigns"
            subtitle="Read from the CRM ads tables. Spend is not changed here."
          >
            {!bundle?.ads.ready || bundle.ads.rows.length === 0 ? (
              <EmptyState />
            ) : (
              <ul className="space-y-2">
                {bundle.ads.rows.map((row) => (
                  <li
                    key={`${row.source_table}-${row.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-semibold text-slate-800">
                      {row.name}
                      <span className="ml-2 font-normal text-slate-400">{row.source_table}</span>
                    </span>
                    <span className="whitespace-nowrap text-slate-500">
                      {row.recorded_spend == null
                        ? 'No spend figure'
                        : `Recorded ₹${row.recorded_spend.toLocaleString('en-IN')}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        {channel === 'webinar' && (
          <Card
            title="Existing webinars"
            subtitle="Shown when a webinars table is already on this database."
          >
            {!bundle?.legacyWebinars.ready || bundle.legacyWebinars.rows.length === 0 ? (
              <EmptyState />
            ) : (
              <ul className="space-y-1 text-xs text-slate-700">
                {bundle.legacyWebinars.rows.map((row, index) => (
                  <li key={row.id ?? index}>{row.title || 'Untitled webinar'}</li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}

function legacyCount(channel: ChannelId, bundle: Bundle | null): number | null {
  if (!bundle) return null;
  if (channel === 'blog') return listed(bundle.blogs);
  if (channel === 'social') return listed(bundle.posts);
  if (channel === 'paid') return listed(bundle.ads);
  if (channel === 'webinar') return listed(bundle.legacyWebinars);
  return null;
}

function listed(list?: { ready: boolean; rows: unknown[]; total?: number | null }) {
  if (!list?.ready) return null;
  return list.total ?? list.rows.length;
}

function MiniStat({
  label,
  value,
  loading,
  hint,
}: {
  label: string;
  value: number | null;
  loading?: boolean;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-[#F7F8FA] px-3 py-2">
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 font-display text-lg font-bold text-slate-800">
        {hint && value === null ? (
          <span className="text-sm font-semibold text-slate-400">{hint}</span>
        ) : (
          <CountValue value={value} loading={loading} />
        )}
      </p>
    </div>
  );
}

function CampaignForm({
  channel,
  saving,
  onSubmit,
}: {
  channel: ChannelId;
  saving: boolean;
  onSubmit: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState(channel === 'paid' ? 'meta' : 'facebook');
  const [summary, setSummary] = useState('');
  const [daily, setDaily] = useState('');
  const [monthly, setMonthly] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setPlatform(channel === 'paid' ? 'meta' : 'facebook');
  }, [channel]);

  return (
    <Card
      title={channel === 'paid' ? 'New paid campaign' : 'New campaign'}
      subtitle={
        channel === 'paid'
          ? 'Both spend caps are required. Launch stays locked until you approve it, and even then it is a dry run.'
          : 'Planning record only.'
      }
    >
      <form
        className="grid gap-3 md:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setLocalError(null);
          const body: Record<string, unknown> = { name, summary, channel };
          if (channel === 'social' || channel === 'paid') body.platform = platform;
          if (channel === 'paid') {
            const dailyCap = Number(daily);
            const monthlyCap = Number(monthly);
            if (!(dailyCap > 0) || !(monthlyCap > 0)) {
              setLocalError('Enter a daily cap and a monthly cap greater than 0.');
              return;
            }
            if (monthlyCap < dailyCap) {
              setLocalError('Monthly cap must be at least the daily cap.');
              return;
            }
            body.daily_spend_cap = dailyCap;
            body.monthly_spend_cap = monthlyCap;
          }
          const ok = await onSubmit(body);
          if (!ok) return;
          setName('');
          setSummary('');
          setDaily('');
          setMonthly('');
        }}
      >
        <Field label="Name">
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </Field>
        {(channel === 'social' || channel === 'paid') && (
          <Field label="Platform">
            <select
              className={inputCls}
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
            >
              {(channel === 'paid'
                ? [
                    ['meta', 'Meta Ads'],
                    ['google', 'Google Ads'],
                  ]
                : [
                    ['facebook', 'Facebook'],
                    ['instagram', 'Instagram'],
                    ['gmb', 'Google Business'],
                    ['youtube', 'YouTube'],
                  ]
              ).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        )}
        {channel === 'paid' && (
          <>
            <Field label="Daily spend cap (₹)">
              <input
                className={inputCls}
                type="number"
                min={1}
                value={daily}
                onChange={(e) => setDaily(e.target.value)}
                required
              />
            </Field>
            <Field label="Monthly spend cap (₹)">
              <input
                className={inputCls}
                type="number"
                min={1}
                value={monthly}
                onChange={(e) => setMonthly(e.target.value)}
                required
              />
            </Field>
          </>
        )}
        <div className="md:col-span-2">
          <Field label="Notes">
            <textarea
              className={`${inputCls} min-h-16`}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </Field>
        </div>
        <FormError text={localError} />
        <PrimaryButton type="submit" disabled={saving}>
          Save campaign
        </PrimaryButton>
      </form>
    </Card>
  );
}

function TemplateForm({
  channel,
  saving,
  onSubmit,
}: {
  channel: 'sms' | 'whatsapp' | 'email';
  saving: boolean;
  onSubmit: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [name, setName] = useState('');
  const [dlt, setDlt] = useState('');
  const [entity, setEntity] = useState('');
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  return (
    <Card title="Template" subtitle="Stored for review. Sending stays off.">
      <form
        className="grid gap-3 md:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await onSubmit({
            channel,
            name,
            body,
            dlt_template_id: dlt || null,
            dlt_entity_id: entity || null,
            sender_id: sender || null,
            subject: subject || null,
          });
          if (!ok) return;
          setName('');
          setDlt('');
          setEntity('');
          setSender('');
          setSubject('');
          setBody('');
        }}
      >
        <Field label="Name">
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </Field>
        {channel === 'sms' && (
          <Field label="DLT template ID">
            <input
              className={inputCls}
              value={dlt}
              onChange={(e) => setDlt(e.target.value)}
              required
            />
          </Field>
        )}
        {channel === 'sms' && (
          <Field label="DLT entity ID">
            <input
              className={inputCls}
              value={entity}
              onChange={(e) => setEntity(e.target.value)}
            />
          </Field>
        )}
        {channel !== 'email' && (
          <Field label="Sender ID">
            <input
              className={inputCls}
              value={sender}
              onChange={(e) => setSender(e.target.value)}
            />
          </Field>
        )}
        {channel === 'email' && (
          <Field label="Subject">
            <input
              className={inputCls}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </Field>
        )}
        <div className="md:col-span-2">
          <Field label="Body">
            <textarea
              className={`${inputCls} min-h-20`}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </Field>
        </div>
        <PrimaryButton type="submit" disabled={saving}>
          Save template
        </PrimaryButton>
      </form>
    </Card>
  );
}

function CourseForm({
  saving,
  onSubmit,
}: {
  saving: boolean;
  onSubmit: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [starts, setStarts] = useState('');
  return (
    <Card title="Course plan" subtitle="No checkout and no student messages.">
      <form
        className="grid gap-3 md:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await onSubmit({ title, summary, starts_on: starts || null, status: 'draft' });
          if (!ok) return;
          setTitle('');
          setSummary('');
          setStarts('');
        }}
      >
        <Field label="Title">
          <input
            className={inputCls}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </Field>
        <Field label="Starts on">
          <input
            type="date"
            className={inputCls}
            value={starts}
            onChange={(e) => setStarts(e.target.value)}
          />
        </Field>
        <div className="md:col-span-2">
          <Field label="Summary">
            <textarea
              className={`${inputCls} min-h-16`}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </Field>
        </div>
        <PrimaryButton type="submit" disabled={saving}>
          Save course
        </PrimaryButton>
      </form>
    </Card>
  );
}

function WebinarForm({
  saving,
  onSubmit,
}: {
  saving: boolean;
  onSubmit: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [title, setTitle] = useState('');
  const [host, setHost] = useState('');
  const [when, setWhen] = useState('');
  const [notes, setNotes] = useState('');
  return (
    <Card title="Webinar plan" subtitle="Saving a webinar does not email or WhatsApp anyone.">
      <form
        className="grid gap-3 md:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await onSubmit({
            title,
            host_name: host || null,
            scheduled_at: when || null,
            notes,
            status: when ? 'scheduled' : 'draft',
          });
          if (!ok) return;
          setTitle('');
          setHost('');
          setWhen('');
          setNotes('');
        }}
      >
        <Field label="Title">
          <input
            className={inputCls}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </Field>
        <Field label="Host">
          <input className={inputCls} value={host} onChange={(e) => setHost(e.target.value)} />
        </Field>
        <Field label="When (IST)">
          <input
            type="datetime-local"
            className={inputCls}
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </Field>
        <div className="md:col-span-2">
          <Field label="Notes">
            <textarea
              className={`${inputCls} min-h-16`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </div>
        <PrimaryButton type="submit" disabled={saving}>
          Save webinar
        </PrimaryButton>
      </form>
    </Card>
  );
}

function TemplateList({ rows }: { rows: Template[] }) {
  if (!rows.length) return <EmptyState />;
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.id} className="rounded-xl border border-slate-200 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-800">{row.name}</span>
            <StatusPill status={row.status} />
          </div>
          {row.dlt_template_id && (
            <p className="mt-1 text-[11px] text-slate-500">DLT template {row.dlt_template_id}</p>
          )}
          {row.subject && <p className="mt-1 text-[11px] text-slate-500">Subject: {row.subject}</p>}
          <p className="mt-1 whitespace-pre-wrap text-slate-600">{row.body}</p>
        </li>
      ))}
    </ul>
  );
}

function CourseList({ rows }: { rows: Course[] }) {
  if (!rows.length) return <EmptyState />;
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li
          key={row.id}
          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
        >
          <span>
            <span className="font-bold text-slate-800">{row.title}</span>
            {row.starts_on && <span className="ml-2 text-slate-400">{row.starts_on}</span>}
          </span>
          <StatusPill status={row.status} />
        </li>
      ))}
    </ul>
  );
}

function WebinarList({ rows }: { rows: Webinar[] }) {
  if (!rows.length) return <EmptyState />;
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li
          key={row.id}
          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
        >
          <span>
            <span className="font-bold text-slate-800">{row.title}</span>
            {row.scheduled_at && (
              <span className="ml-2 text-slate-400">{row.scheduled_at} IST</span>
            )}
          </span>
          <StatusPill status={row.status} />
        </li>
      ))}
    </ul>
  );
}

function LegacyCard<T extends { id: number | null }>({
  title,
  rows,
  render,
}: {
  title: string;
  rows?: ReadyList<T>;
  render: (row: T) => string;
}) {
  return (
    <Card title={title} subtitle="Read from the existing CRM table.">
      {!rows?.ready || rows.rows.length === 0 ? (
        <EmptyState />
      ) : (
        <ul className="space-y-1 text-xs text-slate-700">
          {rows.rows.map((row) => (
            <li key={row.id ?? render(row)}>{render(row)}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}
