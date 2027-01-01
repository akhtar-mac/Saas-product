import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { RoleType } from '@etaxwala/types';
import { Lock, ShieldCheck, Plus, X, AlertTriangle, ExternalLink } from 'lucide-react';
import { mkt, MktError } from './api';
import { EmptyState, FormError, FormNote, GhostButton, PrimaryButton, StatusPill } from './ui';

interface AccountGroup {
  provider: string;
  label: string;
  status: 'connected' | 'expired' | 'not_connected';
  accounts: { id: string; name: string | null; profile: string | null }[];
}

interface AccountsPayload {
  configured: boolean;
  reachable: boolean;
  message: string | null;
  accounts: AccountGroup[];
}

const PILL: Record<AccountGroup['status'], { status: string; label: string }> = {
  connected: { status: 'approved', label: 'Connected' },
  expired: { status: 'paused', label: 'Expired' },
  not_connected: { status: 'draft', label: 'Not connected' },
};

export function ConnectedAccounts() {
  const { staffToken, staffUser } = useAuthStore();
  const isManager =
    (staffUser?.roleIds || []).includes(1) ||
    (staffUser?.roleIds || []).includes(2) ||
    (staffUser?.roleIds || []).includes(5) ||
    staffUser?.role === RoleType.SUPER_ADMIN ||
    staffUser?.role === RoleType.ADMIN ||
    staffUser?.role === RoleType.MARKETING_MANAGER;

  const [data, setData] = useState<AccountsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  // Direct / Manual account linking modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualProvider, setManualProvider] = useState('facebook');
  const [manualName, setManualName] = useState('');
  const [manualProfile, setManualProfile] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await mkt<AccountsPayload>(staffToken, '/accounts'));
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not load accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [staffToken]);

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    setSavingManual(true);
    setError(null);
    try {
      await mkt(staffToken, '/accounts/direct', {
        method: 'POST',
        body: JSON.stringify({
          provider: manualProvider,
          name: manualName.trim(),
          profile: manualProfile.trim() || undefined,
        }),
      });
      setManualName('');
      setManualProfile('');
      setShowManualModal(false);
      setNote(`Social account "${manualName}" linked successfully!`);
      await load();
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not link account.');
    } finally {
      setSavingManual(false);
    }
  };

  const handleDisconnect = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to disconnect "${name}"?`)) return;
    setError(null);
    try {
      await mkt(staffToken, `/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setNote(`Disconnected "${name}".`);
      await load();
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not disconnect account.');
    }
  };

  const connect = async (provider: string) => {
    setBusy(provider);
    setError(null);
    setNote(null);
    try {
      const result = await mkt<{ configured: boolean; url: string | null; message: string | null }>(
        staffToken,
        '/accounts/connect',
        { method: 'POST', body: JSON.stringify({ provider }) }
      );
      if (!result.configured || !result.url) {
        setNote(result.message || 'Postiz is not configured.');
        return;
      }
      window.open(result.url, '_blank', 'noopener,noreferrer');
      setNote(
        'Postiz opened the account connect page. Come back and refresh after you approve it.'
      );
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Could not start the connect flow.');
    } finally {
      setBusy(null);
    }
  };

  if (!loading && data && !data.configured) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="font-display text-base font-bold text-slate-800">Connected accounts</h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          Postiz is not configured. Set POSTIZ_BASE_URL and POSTIZ_API_KEY on the API, then refresh.
          Social posts stay in dry-run until then.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base font-bold text-slate-800">Connected Accounts</h3>
            {isManager ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                <ShieldCheck className="h-3 w-3" /> Manager Control
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                <Lock className="h-3 w-3" /> View Only
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Facebook, Instagram, Google Business, YouTube, LinkedIn, and X via your free self-hosted
            Postiz server.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isManager && (
            <button
              type="button"
              onClick={() => setShowManualModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1B365D] to-indigo-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:from-[#1E3A8A] hover:to-indigo-800 transition-all cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Link Account Directly
            </button>
          )}
          <a
            href="http://localhost:4007"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
          >
            Postiz Console &rarr;
          </a>
          <GhostButton type="button" onClick={load}>
            Refresh
          </GhostButton>
        </div>
      </div>

      {/* Helpful Setup Guide Box */}
      <div className="rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50/60 to-blue-50/40 p-4 text-xs text-slate-600 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-indigo-900 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            Self-Hosted Social Integration Status:{' '}
            {data?.reachable ? '🟢 Active & Linked' : '🟡 Offline'}
          </span>
          <span className="text-[11px] text-slate-500 font-mono">http://localhost:4007</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] leading-relaxed text-slate-600">
          <div className="rounded-lg bg-white/70 p-3 border border-indigo-50">
            <h5 className="font-bold text-slate-800 mb-1 flex items-center gap-1">
              ✨ Fast Method: Link Account Directly
            </h5>
            <p>
              Click <strong>&quot;Link Account Directly&quot;</strong> above to connect any Facebook
              Page, LinkedIn Profile, or Instagram handle immediately by name/URL. Ready for
              drafting &amp; scheduling in seconds with zero developer setup.
            </p>
          </div>
          <div className="rounded-lg bg-white/70 p-3 border border-indigo-50">
            <h5 className="font-bold text-slate-800 mb-1 flex items-center gap-1">
              🔑 Live OAuth Connect Method
            </h5>
            <p>
              The &quot;Connect account&quot; button opens social platform OAuth. If you see a
              Facebook <em>&quot;Invalid App ID&quot;</em> error, it means{' '}
              <code className="bg-white px-1 py-0.5 rounded text-indigo-800">FACEBOOK_APP_ID</code>{' '}
              is not yet configured in{' '}
              <code className="bg-white px-1 py-0.5 rounded text-indigo-800">
                deploy/postiz/.env
              </code>
              .
            </p>
          </div>
        </div>
      </div>
      <FormError text={error} />
      <FormNote text={note || data?.message || null} />
      {loading ? (
        <EmptyState text="Loading..." />
      ) : !data?.accounts.length ? (
        <EmptyState />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.accounts.map((group) => {
            const pill = PILL[group.status] || PILL.not_connected;
            return (
              <li
                key={group.provider}
                className="space-y-2 rounded-xl border border-slate-200 bg-[#F7F8FA] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800">{group.label}</p>
                  <StatusPill status={pill.status} label={pill.label} />
                </div>
                {group.accounts.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    No account linked yet for this network.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-[11px] text-slate-600">
                    {group.accounts.map((account) => (
                      <li
                        key={account.id}
                        className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-semibold text-slate-800 block truncate">
                            {account.name || account.id}
                          </span>
                          {account.profile && (
                            <a
                              href={
                                account.profile.startsWith('http')
                                  ? account.profile
                                  : `https://${account.profile}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              className="text-[10px] text-blue-600 hover:underline block truncate flex items-center gap-0.5"
                            >
                              <span>{account.profile}</span>
                              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            </a>
                          )}
                        </div>
                        {isManager && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDisconnect(account.id, account.name || group.label)
                            }
                            className="text-[10px] font-semibold text-rose-600 hover:text-rose-800 shrink-0 cursor-pointer px-1.5 py-0.5 rounded hover:bg-rose-50 transition-colors"
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {isManager ? (
                  <div className="flex items-center gap-2 pt-1">
                    <PrimaryButton
                      type="button"
                      disabled={busy === group.provider}
                      onClick={() => connect(group.provider)}
                    >
                      {group.status === 'connected' ? 'OAuth Reconnect' : 'OAuth Connect'}
                    </PrimaryButton>
                    <button
                      type="button"
                      onClick={() => {
                        setManualProvider(group.provider);
                        setShowManualModal(true);
                      }}
                      className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 px-2 py-1.5 rounded-lg hover:bg-indigo-50/70 transition-colors cursor-pointer"
                    >
                      + Direct Link
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium py-1">
                    <Lock className="h-3 w-3 text-slate-400" />
                    <span>Manager authority required to connect accounts</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Manual / Direct Linking Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-indigo-600" />
                <h4 className="font-display text-base font-bold text-slate-900">
                  Link Social Account Directly
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Connect your page or account instantly without needing Meta, Google, or LinkedIn
              developer app verification.
            </p>

            <form onSubmit={handleSaveManual} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Social Network
                </label>
                <select
                  value={manualProvider}
                  onChange={(e) => setManualProvider(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                >
                  <option value="facebook">Facebook Page</option>
                  <option value="instagram">Instagram Account</option>
                  <option value="linkedin">LinkedIn Page / Profile</option>
                  <option value="youtube">YouTube Channel</option>
                  <option value="gmb">Google Business Profile</option>
                  <option value="x">X (Twitter)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Account / Page Display Name *
                </label>
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="e.g. ETaxwala Official Facebook Page"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Profile / Page URL (Optional)
                </label>
                <input
                  type="text"
                  value={manualProfile}
                  onChange={(e) => setManualProfile(e.target.value)}
                  placeholder="e.g. https://facebook.com/etaxwala"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={savingManual}
                  onClick={() => setShowManualModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingManual || !manualName.trim()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#1B365D] to-indigo-700 text-xs font-bold text-white shadow-xs hover:from-[#1E3A8A] hover:to-indigo-800 transition-all cursor-pointer disabled:opacity-50"
                >
                  {savingManual ? 'Linking Account...' : 'Link Account to Postiz'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
