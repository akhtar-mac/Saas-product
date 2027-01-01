import React from 'react';
import { Lock } from 'lucide-react';

export const inputCls =
  'w-full bg-[#FAF9F5] border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20';

const TONES: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  edited: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  scheduled: 'bg-blue-50 text-blue-800 border-blue-200',
  draft: 'bg-slate-50 text-slate-700 border-slate-200',
  paused: 'bg-amber-50 text-amber-800 border-amber-200',
  archived: 'bg-slate-100 text-slate-600 border-slate-200',
  ready: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  completed: 'bg-slate-100 text-slate-700 border-slate-200',
  launch_requested_dry_run: 'bg-blue-50 text-blue-800 border-blue-200',
  dry_run: 'bg-amber-50 text-amber-900 border-amber-200',
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  retired: 'bg-slate-100 text-slate-600 border-slate-200',
};

const LABELS: Record<string, string> = {
  launch_requested_dry_run: 'Dry-run launch',
  dry_run: 'Dry-Run / OFF',
  gmb: 'Google Business',
  meta: 'Meta Ads',
  google: 'Google Ads',
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const tone = TONES[status] || TONES.draft;
  const text = label || LABELS[status] || status.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none ${tone}`}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70" />
      <span className="truncate">{text}</span>
    </span>
  );
}

export function EmptyState({ text = 'No data yet' }: { text?: string }) {
  return <div className="px-2 py-8 text-center text-xs text-slate-400">{text}</div>;
}

export function CountValue({
  value,
  loading,
}: {
  value: number | null | undefined;
  loading?: boolean;
}) {
  if (loading) return <span className="text-slate-400">Loading...</span>;
  if (value === null || value === undefined) {
    return <span className="text-lg font-semibold text-slate-400">No data yet</span>;
  }
  return <>{value.toLocaleString('en-IN')}</>;
}

export function Card({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-800">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-bold text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export function PrimaryButton({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-50 ${props.className || ''}`}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ${props.className || ''}`}
    >
      {children}
    </button>
  );
}

export function SafetyBanner({ locked = true }: { locked?: boolean }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
        <div>
          <p className="text-xs font-bold text-amber-950">
            {locked ? 'Master lock is on · Dry-Run / OFF' : 'Master lock is off for social posting'}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900">
            {locked
              ? 'SMS, WhatsApp, Email, Paid Spend, and social posts stay dry-run. Approving a draft does not send or spend.'
              : 'Connected social accounts can publish through Postiz when that channel allows it. WhatsApp, SMS, Email, and Paid Spend still have no live sender.'}
          </p>
        </div>
      </div>
      <StatusPill status="dry_run" label={locked ? 'Dry-Run / OFF' : 'Social unlocked'} />
    </div>
  );
}

export function FormError({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
      {text}
    </p>
  );
}

export function FormNote({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
      {text}
    </p>
  );
}

export function platformLabel(platform: string | null | undefined) {
  if (!platform) return null;
  return (
    SOCIAL_LABELS[platform] ||
    LABELS[platform] ||
    platform.charAt(0).toUpperCase() + platform.slice(1)
  );
}

const SOCIAL_LABELS: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  gmb: 'Google Business',
  youtube: 'YouTube',
};

export function channelLabel(id: string) {
  const found = {
    social: 'Social',
    whatsapp: 'WhatsApp',
    email: 'Email',
    sms: 'SMS',
    blog: 'Blog',
    webinar: 'Webinar',
    course: 'Course',
    website: 'Website',
    paid: 'Paid',
  }[id];
  return found || id;
}
