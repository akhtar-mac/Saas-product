import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { mkt, MktError } from './api';
import { FormError, StatusPill } from './ui';

interface Setting {
  channel: string;
  mode: 'needs_approval' | 'auto';
  external_enabled: boolean;
  daily_cap: number;
  saved: boolean;
}

const OFF = new Set(['whatsapp', 'email', 'sms', 'paid']);

export function ChannelModeBar({ channel }: { channel: string }) {
  const { staffToken } = useAuthStore();
  const [row, setRow] = useState<Setting | null>(null);
  const [ready, setReady] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const data = await mkt<{ ready: boolean; rows: Setting[] }>(staffToken, '/channel-settings');
      setReady(data.ready);
      setRow(data.rows.find((item) => item.channel === channel) || null);
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not load channel mode.');
    }
  };

  useEffect(() => {
    load();
  }, [channel, staffToken]);

  const save = async (patch: Partial<Setting>) => {
    if (!row) return;
    setError(null);
    const next = { ...row, ...patch };
    setRow(next);
    try {
      const saved = await mkt<Setting>(staffToken, '/channel-settings', {
        method: 'PUT',
        body: JSON.stringify({
          channel,
          mode: next.mode,
          external_enabled: next.external_enabled,
          daily_cap: next.daily_cap,
        }),
      });
      setRow(saved);
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not save the channel mode.');
      load();
    }
  };

  if (!row) return null;
  const hardOff = OFF.has(channel);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <span className="text-[11px] font-bold text-slate-500">Posting mode</span>
      <button
        type="button"
        onClick={() => save({ mode: 'needs_approval' })}
        className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${
          row.mode === 'needs_approval' ? 'bg-[#1E3A8A] text-white' : 'bg-slate-100 text-slate-600'
        }`}
      >
        Needs approval
      </button>
      <button
        type="button"
        onClick={() => save({ mode: 'auto' })}
        className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${
          row.mode === 'auto' ? 'bg-[#1E3A8A] text-white' : 'bg-slate-100 text-slate-600'
        }`}
      >
        Auto
      </button>
      <button
        type="button"
        onClick={() => save({ external_enabled: !row.external_enabled })}
        className="cursor-pointer"
      >
        <StatusPill
          status={row.external_enabled ? 'approved' : 'dry_run'}
          label={row.external_enabled ? 'Channel on' : 'Channel off'}
        />
      </button>
      <span className="text-[11px] text-slate-400">
        {hardOff
          ? 'Off by default. This build has no live sender for this channel, so it stays dry-run.'
          : 'Auto still waits for quiet hours, the daily cap, and the master lock. Coach drafts still need approval.'}
        {!ready ? ' Settings are not saved yet.' : ''}
      </span>
      <FormError text={error} />
    </div>
  );
}
