import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { RoleType } from '@etaxwala/types';
import { Send, CheckCircle2, ShieldCheck, Clock, Trash2, UserCheck } from 'lucide-react';
import { mkt, MktError } from './api';
import { CHANNELS, InboxItem, ReadyList, type ChannelId } from './types';
import {
  Card,
  EmptyState,
  Field,
  FormError,
  FormNote,
  GhostButton,
  PrimaryButton,
  StatusPill,
  channelLabel,
  inputCls,
  platformLabel,
} from './ui';

const FILTERS = [
  { id: 'queue', label: 'Needs review' },
  { id: 'approved', label: 'Approved' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
];

export function ApprovalInbox() {
  const { staffToken, staffUser } = useAuthStore();
  const isManager =
    (staffUser?.roleIds || []).includes(1) ||
    (staffUser?.roleIds || []).includes(2) ||
    (staffUser?.roleIds || []).includes(5) ||
    staffUser?.role === RoleType.SUPER_ADMIN ||
    staffUser?.role === RoleType.ADMIN ||
    staffUser?.role === RoleType.MARKETING_MANAGER;

  const [filter, setFilter] = useState('queue');
  const [rows, setRows] = useState<InboxItem[]>([]);
  const [ready, setReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [scheduleFor, setScheduleFor] = useState<number | null>(null);
  const [when, setWhen] = useState('');
  const [channel, setChannel] = useState<ChannelId>('social');
  const [platform, setPlatform] = useState('facebook');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async (next = filter) => {
    setLoading(true);
    setError(null);
    try {
      const data = await mkt<ReadyList<InboxItem>>(staffToken, `/inbox?status=${next}`);
      setRows(data.rows);
      setReady(data.ready);
    } catch (err) {
      setRows([]);
      setError(err instanceof MktError ? err.message : 'Could not load the inbox.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(filter);
  }, [filter, staffToken]);

  const act = async (id: number, payload: Record<string, unknown>) => {
    setBusyId(id);
    setError(null);
    setNote(null);
    try {
      const data = await mkt<{ warning?: string | null; message?: string }>(
        staffToken,
        `/inbox/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      setNote(data.message || data.warning || 'Saved in the queue. Nothing was sent.');
      setEditing(null);
      setScheduleFor(null);
      await load(filter);
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not update that draft.');
    } finally {
      setBusyId(null);
    }
  };

  const addDraft = async (fromBrand: boolean) => {
    setSaving(true);
    setError(null);
    setNote(null);
    try {
      if (fromBrand) {
        await mkt(staffToken, '/inbox/draft-from-brand', {
          method: 'POST',
          body: JSON.stringify({
            channel,
            platform: channel === 'social' || channel === 'paid' ? platform : null,
          }),
        });
      } else {
        await mkt(staffToken, '/inbox', {
          method: 'POST',
          body: JSON.stringify({
            channel,
            platform: channel === 'social' || channel === 'paid' ? platform : null,
            title,
            body,
          }),
        });
        setTitle('');
        setBody('');
      }
      setNote('Draft added to the queue. Nothing was sent.');
      if (filter !== 'queue' && filter !== 'all') setFilter('queue');
      else await load(filter);
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not add the draft.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Add a draft"
        subtitle="Paste an AI draft or compose one from Brand Brain. It waits here until you approve it."
      >
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Channel">
            <select
              className={inputCls}
              value={channel}
              onChange={(e) => {
                const next = e.target.value as ChannelId;
                setChannel(next);
                setPlatform(next === 'paid' ? 'meta' : 'facebook');
              }}
            >
              {CHANNELS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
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
                      { id: 'meta', label: 'Meta Ads' },
                      { id: 'google', label: 'Google Ads' },
                    ]
                  : [
                      { id: 'facebook', label: 'Facebook' },
                      { id: 'instagram', label: 'Instagram' },
                      { id: 'gmb', label: 'Google Business' },
                      { id: 'youtube', label: 'YouTube' },
                    ]
                ).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Title">
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Draft">
              <textarea
                className={`${inputCls} min-h-24`}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </Field>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <PrimaryButton type="button" disabled={saving || !ready} onClick={() => addDraft(false)}>
            Add to inbox
          </PrimaryButton>
          <GhostButton type="button" disabled={saving || !ready} onClick={() => addDraft(true)}>
            Draft from Brand Brain
          </GhostButton>
        </div>
        <FormError text={error} />
        <FormNote text={note} />
      </Card>

      <Card
        title="Morning Approval Inbox"
        subtitle={
          isManager
            ? 'Manager Authority: Review, edit, reject, and grant final publication approval.'
            : 'Employee Workspace: Prepare and edit drafts, then submit to Manager for final approval.'
        }
        action={
          <div className="flex gap-1 overflow-x-auto">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  filter === item.id ? 'bg-[#1E3A8A] text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        }
      >
        {/* Role Mode Banner */}
        <div className="mb-4">
          {isManager ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 px-3.5 py-2.5 text-xs text-indigo-900 font-medium">
              <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
              <span>
                <strong>Manager Mode:</strong> You have full final approval, scheduling, and
                deletion authority over all drafts.
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-900 font-medium">
              <Clock className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                <strong>Employee Mode:</strong> Create &amp; refine drafts, then click{' '}
                <strong>"Send to Manager for Final Approval"</strong>.
              </span>
            </div>
          )}
        </div>

        {loading ? (
          <EmptyState text="Loading..." />
        ) : rows.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="space-y-3">
            {rows.map((item) => (
              <article
                key={item.id}
                className="space-y-2 rounded-xl border border-slate-200 bg-[#F7F8FA] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-800">{item.title}</h4>
                    <StatusPill status={item.status} />
                    <span className="whitespace-nowrap text-[11px] font-semibold text-[#1E3A8A]">
                      {channelLabel(item.channel)}
                      {item.platform ? ` · ${platformLabel(item.platform)}` : ''}
                    </span>
                  </div>
                  <span className="whitespace-nowrap text-[11px] text-slate-400">
                    {item.created_at}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                  {item.body}
                </p>
                {item.scheduled_at && (
                  <p className="text-[11px] font-semibold text-slate-500">
                    Scheduled {item.scheduled_at} IST
                  </p>
                )}
                {item.decision_note && (
                  <p className="text-[11px] text-slate-500">Note: {item.decision_note}</p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/60">
                  {isManager ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === item.id || item.status === 'approved'}
                        onClick={() => act(item.id, { action: 'approve' })}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition-all disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Final Approve
                      </button>
                      <GhostButton
                        type="button"
                        onClick={() => {
                          setScheduleFor(item.id);
                          setEditing(null);
                        }}
                      >
                        Schedule (Postiz)
                      </GhostButton>
                      <GhostButton
                        type="button"
                        onClick={() => {
                          setEditing(item.id);
                          setEditTitle(item.title);
                          setEditBody(item.body);
                          setScheduleFor(null);
                        }}
                      >
                        Edit
                      </GhostButton>
                      <GhostButton
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => act(item.id, { action: 'reject' })}
                      >
                        Reject
                      </GhostButton>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={async () => {
                          if (confirm('Delete this draft permanently?')) {
                            setBusyId(item.id);
                            try {
                              await mkt(staffToken, `/inbox/${item.id}`, { method: 'DELETE' });
                              await load(filter);
                            } catch (e: any) {
                              setError(e.message);
                            } finally {
                              setBusyId(null);
                            }
                          }
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-all disabled:opacity-50 ml-auto"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() =>
                          act(item.id, {
                            action: 'submit_for_approval',
                            note: `Submitted by ${staffUser?.username || 'Employee'} for Manager final approval`,
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#1E3A8A] transition-all disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send to Manager for Final Approval
                      </button>
                      <GhostButton
                        type="button"
                        onClick={() => {
                          setEditing(item.id);
                          setEditTitle(item.title);
                          setEditBody(item.body);
                          setScheduleFor(null);
                        }}
                      >
                        Edit Draft
                      </GhostButton>
                      <span className="text-[11px] text-slate-400 italic ml-auto">
                        Final approval requires Marketing Manager
                      </span>
                    </>
                  )}
                </div>
                {editing === item.id && (
                  <div className="space-y-2 border-t border-slate-200 pt-2">
                    <input
                      className={inputCls}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                    />
                    <textarea
                      className={`${inputCls} min-h-20`}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                    />
                    <PrimaryButton
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() =>
                        act(item.id, { action: 'edit', title: editTitle, body: editBody })
                      }
                    >
                      Save edit
                    </PrimaryButton>
                  </div>
                )}
                {scheduleFor === item.id && (
                  <div className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-2">
                    <Field label="Date and time (IST)">
                      <input
                        type="datetime-local"
                        className={inputCls}
                        value={when}
                        onChange={(e) => setWhen(e.target.value)}
                      />
                    </Field>
                    <PrimaryButton
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => act(item.id, { action: 'schedule', scheduled_at: when })}
                    >
                      Save schedule
                    </PrimaryButton>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
