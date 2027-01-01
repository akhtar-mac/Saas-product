import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { mkt, MktError } from './api';
import { FormError, FormNote, GhostButton, PrimaryButton, StatusPill } from './ui';

interface FocusItem {
  title: string;
  reason: string;
}

interface CoachView {
  ollama_configured: boolean;
  ollama_model: string | null;
  postiz_configured: boolean;
  kill_switch: { locked: boolean };
  latest: {
    run_date: string | null;
    note: string | null;
    focus: FocusItem[];
    configured: boolean;
  } | null;
  tables_ready: boolean;
  learnings: {
    ready: boolean;
    rows: { id: number; summary: string | null; created_at: string | null }[];
  };
}

export function CoachCard() {
  const { staffToken } = useAuthStore();
  const [view, setView] = useState<CoachView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const load = async () => {
    try {
      setView(await mkt<CoachView>(staffToken, '/coach'));
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not load the coach.');
    }
  };

  useEffect(() => {
    load();
  }, [staffToken]);

  const run = async () => {
    setRunning(true);
    setError(null);
    setNote(null);
    try {
      const data = await mkt<{ created_drafts?: number; plan?: { note?: string } }>(
        staffToken,
        '/coach/run',
        {
          method: 'POST',
          body: '{}',
        }
      );
      setNote(data.plan?.note || 'Coach run saved. Drafts wait in the inbox.');
      await load();
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not run the coach.');
    } finally {
      setRunning(false);
    }
  };

  const focus = view?.latest?.focus || [];

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#1E3A8A]">
            <Sparkles className="h-4 w-4" /> AI Coach
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Today&apos;s focus from brand memory, leads, and post analytics. The daily run is 8:00
            AM IST when the worker is on.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill
            status={view?.ollama_configured ? 'ready' : 'dry_run'}
            label={
              view?.ollama_configured ? `Ollama · ${view.ollama_model}` : 'Ollama not configured'
            }
          />
          <PrimaryButton type="button" disabled={running} onClick={run}>
            {running ? 'Running...' : 'Run coach now'}
          </PrimaryButton>
        </div>
      </div>
      <FormError text={error} />
      <FormNote text={note} />
      {!view?.tables_ready && view ? (
        <p className="text-xs text-slate-400">
          No data yet. Apply MIGRATION-MARKETING-AUTOMATION-2.sql to store coach runs.
        </p>
      ) : focus.length === 0 ? (
        <p className="text-xs text-slate-400">
          No data yet. Run the coach to read the numbers on file.
        </p>
      ) : (
        <ol className="grid gap-2 md:grid-cols-3">
          {focus.slice(0, 3).map((item, index) => (
            <li
              key={`${item.title}-${index}`}
              className="rounded-xl border border-slate-200 bg-[#F7F8FA] p-3"
            >
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Priority {index + 1}
              </p>
              <p className="mt-1 text-xs font-bold text-slate-800">{item.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{item.reason}</p>
            </li>
          ))}
        </ol>
      )}
      {view?.latest?.note && <p className="text-[11px] text-slate-400">{view.latest.note}</p>}
      {view?.learnings?.rows?.length ? (
        <p className="text-[11px] text-slate-500">
          Latest learning: {view.learnings.rows[0].summary || 'Saved'}{' '}
          <span className="text-slate-400">{view.learnings.rows[0].created_at}</span>
        </p>
      ) : null}
      <GhostButton type="button" onClick={load}>
        Refresh coach
      </GhostButton>
    </section>
  );
}
