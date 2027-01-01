import React, { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { mkt, MktError } from './api';
import { BrandBrain, DryRunRow, Guardrails, ReadyList } from './types';
import {
  Card,
  EmptyState,
  Field,
  FormError,
  FormNote,
  GhostButton,
  PrimaryButton,
  SafetyBanner,
  StatusPill,
  inputCls,
} from './ui';

export function BrandGuardrails({ onLockChange }: { onLockChange?: (locked: boolean) => void }) {
  const { staffToken } = useAuthStore();
  const [brand, setBrand] = useState<BrandBrain | null>(null);
  const [guard, setGuard] = useState<Guardrails | null>(null);
  const [log, setLog] = useState<ReadyList<DryRunRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState<'brand' | 'guard' | 'lock' | null>(null);
  const [locked, setLocked] = useState(true);
  const [lockReady, setLockReady] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextBrand, nextGuard, nextLog, kill] = await Promise.all([
        mkt<BrandBrain>(staffToken, '/brand-brain'),
        mkt<Guardrails>(staffToken, '/guardrails'),
        mkt<ReadyList<DryRunRow>>(staffToken, '/dry-run-log'),
        mkt<{ locked: boolean; ready: boolean }>(staffToken, '/kill-switch'),
      ]);
      setBrand(nextBrand);
      setGuard(nextGuard);
      setLog(nextLog);
      setLocked(kill.locked !== false);
      setLockReady(kill.ready !== false);
      onLockChange?.(kill.locked !== false);
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not load brand settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [staffToken]);

  const saveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brand) return;
    setSaving('brand');
    setError(null);
    setNote(null);
    try {
      const saved = await mkt<BrandBrain>(staffToken, '/brand-brain', {
        method: 'PUT',
        body: JSON.stringify({
          offers: brand.offers,
          tone: brand.tone,
          faqs: brand.faqs.filter((faq) => faq.q.trim()),
        }),
      });
      setBrand(saved);
      setNote('Brand Brain saved.');
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not save Brand Brain.');
    } finally {
      setSaving(null);
    }
  };

  const saveGuard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guard) return;
    setSaving('guard');
    setError(null);
    setNote(null);
    try {
      const saved = await mkt<Guardrails>(staffToken, '/guardrails', {
        method: 'PUT',
        body: JSON.stringify({
          quiet_start: guard.quiet_start.slice(0, 5),
          quiet_end: guard.quiet_end.slice(0, 5),
          max_sms_per_day: Number(guard.max_sms_per_day),
          max_whatsapp_per_day: Number(guard.max_whatsapp_per_day),
          max_email_per_week: Number(guard.max_email_per_week),
          sms_enabled: false,
          whatsapp_enabled: false,
          email_enabled: false,
          paid_spend_enabled: false,
          sending_mode: 'dry_run',
        }),
      });
      setGuard(saved);
      setNote('Guardrails saved. Sending is still Dry-Run / OFF.');
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not save guardrails.');
    } finally {
      setSaving(null);
    }
  };

  if (loading && !brand) return <EmptyState text="Loading..." />;

  return (
    <div className="space-y-4">
      <SafetyBanner locked={locked} />
      <Card
        title="Master kill switch"
        subtitle="Off means social posts may go to Postiz. WhatsApp, SMS, email, and paid spend still have no live sender."
      >
        {!lockReady ? (
          <EmptyState />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status="dry_run" label={locked ? 'Locked' : 'Social unlocked'} />
            <PrimaryButton
              type="button"
              disabled={saving === 'lock'}
              onClick={async () => {
                setSaving('lock');
                setError(null);
                try {
                  const saved = await mkt<{ locked: boolean }>(staffToken, '/kill-switch', {
                    method: 'PUT',
                    body: JSON.stringify({ locked: !locked }),
                  });
                  setLocked(saved.locked);
                  onLockChange?.(saved.locked);
                  setNote(
                    saved.locked
                      ? 'Master lock is on. Nothing will send.'
                      : 'Social posting is unlocked. Other channels stay dry-run.'
                  );
                } catch (err) {
                  setError(err instanceof MktError ? err.message : 'Could not change the lock.');
                } finally {
                  setSaving(null);
                }
              }}
            >
              {locked ? 'Unlock social posting' : 'Lock everything'}
            </PrimaryButton>
          </div>
        )}
      </Card>
      <FormError text={error} />
      <FormNote text={note} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Brand Brain"
          subtitle={brand?.saved ? 'Saved offers, tone, and FAQs.' : 'No saved brand profile yet.'}
        >
          {!brand?.ready ? (
            <EmptyState />
          ) : (
            <form onSubmit={saveBrand} className="space-y-3">
              <Field label="Offers (one per line)">
                <textarea
                  className={`${inputCls} min-h-24`}
                  value={brand.offers}
                  onChange={(e) => setBrand({ ...brand, offers: e.target.value })}
                />
              </Field>
              <Field label="Tone">
                <textarea
                  className={`${inputCls} min-h-16`}
                  value={brand.tone}
                  onChange={(e) => setBrand({ ...brand, tone: e.target.value })}
                />
              </Field>
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-slate-600">FAQs</p>
                {brand.faqs.length === 0 && <EmptyState text="No FAQs yet" />}
                {brand.faqs.map((faq, index) => (
                  <div key={index} className="grid gap-2 rounded-xl border border-slate-200 p-2">
                    <input
                      className={inputCls}
                      placeholder="Question"
                      value={faq.q}
                      onChange={(e) => {
                        const faqs = brand.faqs.slice();
                        faqs[index] = { ...faq, q: e.target.value };
                        setBrand({ ...brand, faqs });
                      }}
                    />
                    <textarea
                      className={`${inputCls} min-h-14`}
                      placeholder="Answer"
                      value={faq.a}
                      onChange={(e) => {
                        const faqs = brand.faqs.slice();
                        faqs[index] = { ...faq, a: e.target.value };
                        setBrand({ ...brand, faqs });
                      }}
                    />
                  </div>
                ))}
                <GhostButton
                  type="button"
                  onClick={() => setBrand({ ...brand, faqs: [...brand.faqs, { q: '', a: '' }] })}
                >
                  Add FAQ
                </GhostButton>
              </div>
              <PrimaryButton type="submit" disabled={saving === 'brand'}>
                Save Brand Brain
              </PrimaryButton>
            </form>
          )}
        </Card>

        <Card
          title="Guardrails"
          subtitle="IST quiet hours and per-contact caps. Caps apply only if sending is ever enabled."
        >
          {!guard?.ready ? (
            <EmptyState />
          ) : (
            <form onSubmit={saveGuard} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status="dry_run" label="Dry-Run / OFF" />
                <StatusPill
                  status={guard.quiet_hours_now ? 'paused' : 'ready'}
                  label={guard.quiet_hours_now ? 'Inside quiet hours' : 'Outside quiet hours'}
                />
              </div>
              {!guard.saved && (
                <p className="text-[11px] text-slate-500">
                  These times are defaults until you save them.
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Quiet hours start (IST)">
                  <input
                    type="time"
                    className={inputCls}
                    value={guard.quiet_start}
                    onChange={(e) => setGuard({ ...guard, quiet_start: e.target.value })}
                  />
                </Field>
                <Field label="Quiet hours end (IST)">
                  <input
                    type="time"
                    className={inputCls}
                    value={guard.quiet_end}
                    onChange={(e) => setGuard({ ...guard, quiet_end: e.target.value })}
                  />
                </Field>
                <Field label="SMS cap / contact / day">
                  <input
                    type="number"
                    min={0}
                    max={20}
                    className={inputCls}
                    value={guard.max_sms_per_day}
                    onChange={(e) =>
                      setGuard({ ...guard, max_sms_per_day: Number(e.target.value) })
                    }
                  />
                </Field>
                <Field label="WhatsApp cap / contact / day">
                  <input
                    type="number"
                    min={0}
                    max={20}
                    className={inputCls}
                    value={guard.max_whatsapp_per_day}
                    onChange={(e) =>
                      setGuard({ ...guard, max_whatsapp_per_day: Number(e.target.value) })
                    }
                  />
                </Field>
                <Field label="Email cap / contact / week">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    className={inputCls}
                    value={guard.max_email_per_week}
                    onChange={(e) =>
                      setGuard({ ...guard, max_email_per_week: Number(e.target.value) })
                    }
                  />
                </Field>
              </div>
              <PrimaryButton type="submit" disabled={saving === 'guard'}>
                Save guardrails
              </PrimaryButton>
            </form>
          )}
        </Card>
      </div>

      <Card title="Dry-run log" subtitle="Actions that could have sent or spent, and did not.">
        {!log?.ready || log.rows.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="space-y-2">
            {log.rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="text-slate-700">
                  <span className="font-bold">{row.action}</span>
                  {row.channel ? ` · ${row.channel}` : ''} — {row.detail}
                </span>
                <span className="whitespace-nowrap text-[11px] text-slate-400">
                  {row.created_at}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
