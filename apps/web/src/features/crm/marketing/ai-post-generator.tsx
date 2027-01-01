import { useState } from 'react';
import {
  Sparkles,
  Send,
  CheckCircle2,
  AlertCircle,
  FileText,
  Share2,
  Mail,
  MessageCircle,
  Layers,
  Wand2,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { RoleType } from '@etaxwala/types';
import { mkt, MktError } from './api';

const TAX_PRESETS = [
  {
    id: 'itr',
    title: 'July ITR Filing Rush',
    desc: 'Income Tax Return deadline reminder for salaried individuals & professionals',
    topic:
      'Individual & Salaried Income Tax Return (ITR-1 / ITR-2) deadline reminder and maximum tax deductions under 80C, 80D, and HRA',
    channel: 'social',
    platform: 'linkedin',
    tone: 'Professional, urgent, and helpful',
    audience: 'Salaried tech employees, corporate managers, and consultants in India',
  },
  {
    id: 'gst',
    title: 'GST Monthly Compliance & ITC',
    desc: 'GSTR-1, GSTR-3B filing and input tax credit reconciliation for MSMEs',
    topic:
      'Monthly GST Return Filing tips: How to reconcile GSTR-2B with purchase register to claim 100% genuine Input Tax Credit without notice risk',
    channel: 'social',
    platform: 'facebook',
    tone: 'Informative, business-oriented, and practical',
    audience: 'Indian traders, retailers, manufacturers, and small business owners',
  },
  {
    id: 'incorporation',
    title: 'Pvt Ltd & Startup Incorporation',
    desc: 'Turn your idea into a legally compliant registered entity with MCA & DPIIT',
    topic:
      'Everything founders need to know before registering a Private Limited Company or LLP in India in 2026: PAN, TAN, Bank Account, GST & Startup India benefits',
    channel: 'social',
    platform: 'instagram',
    tone: 'Inspiring, educational, and founder-focused',
    audience: 'Early-stage entrepreneurs, startup founders, and innovators',
  },
  {
    id: 'accounting',
    title: 'Virtual CFO & Bookkeeping',
    desc: 'Outsourced accounting, TDS compliance, and monthly MIS reports for scale',
    topic:
      'Why fast-growing businesses choose Virtual CFO services over in-house accounting teams: cost savings, compliance accuracy, and tax advisory',
    channel: 'social',
    platform: 'linkedin',
    tone: 'Authoritative, value-focused, and polished',
    audience: 'SMB CEOs, directors, and finance heads',
  },
];

export function AiPostGenerator({ onPostGenerated }: { onPostGenerated?: () => void }) {
  const { staffToken, staffUser } = useAuthStore();
  const isManager =
    (staffUser?.roleIds || []).includes(1) ||
    (staffUser?.roleIds || []).includes(2) ||
    (staffUser?.roleIds || []).includes(5) ||
    staffUser?.role === RoleType.SUPER_ADMIN ||
    staffUser?.role === RoleType.ADMIN ||
    staffUser?.role === RoleType.MARKETING_MANAGER;

  const [topic, setTopic] = useState(TAX_PRESETS[0].topic);
  const [channel, setChannel] = useState(TAX_PRESETS[0].channel);
  const [platform, setPlatform] = useState<string | null>(TAX_PRESETS[0].platform);
  const [tone, setTone] = useState(TAX_PRESETS[0].tone);
  const [audience, setAudience] = useState(TAX_PRESETS[0].audience);
  const [customCta, setCustomCta] = useState(
    'Visit ETaxwala.com to file or consult our CA team today!'
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedPost, setGeneratedPost] = useState<{
    id: number;
    title: string;
    body: string;
  } | null>(null);

  const handleSelectPreset = (preset: (typeof TAX_PRESETS)[0]) => {
    setTopic(preset.topic);
    setChannel(preset.channel);
    setPlatform(preset.platform);
    setTone(preset.tone);
    setAudience(preset.audience);
    setGeneratedPost(null);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await mkt<{
        success: boolean;
        item: { id: number; title: string; body: string };
      }>(staffToken, '/generate-post', {
        method: 'POST',
        body: JSON.stringify({
          channel,
          platform,
          topic,
          tone,
          audience,
          cta: customCta,
        }),
      });
      setGeneratedPost(res.item);
      if (onPostGenerated) onPostGenerated();
    } catch (err) {
      setError(err instanceof MktError ? err.message : 'Failed to generate AI post.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1B365D] via-[#1E3A8A] to-indigo-800 p-6 text-white shadow-md">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" /> AI Marketing Generator
              </span>
              <span className="text-xs text-blue-200">Instant CA-grade Copy</span>
            </div>
            <h2 className="mt-2 text-xl font-bold font-display tracking-tight text-white">
              Generate High-Conversion Marketing Posts
            </h2>
            <p className="mt-1 text-xs text-blue-100 max-w-xl leading-relaxed">
              Create ready-to-publish social captions, educational blogs, or email alerts tailored
              specifically for Indian taxpayers, businesses, and startups.
            </p>
          </div>
          <div className="shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-medium text-blue-100 border border-white/10">
              <TrendingUp className="h-4 w-4 text-emerald-300" />
              {isManager ? 'Auto-Adds to Morning Inbox' : 'Submits to Manager for Approval'}
            </span>
          </div>
        </div>
      </div>

      {/* Tax Presets Carousel */}
      <div className="space-y-2.5">
        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
          <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
          Quick Tax & Compliance Themes
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {TAX_PRESETS.map((preset) => {
            const isSelected = topic === preset.topic;
            return (
              <div
                key={preset.id}
                onClick={() => handleSelectPreset(preset)}
                className={`cursor-pointer rounded-xl border p-3.5 transition-all text-left ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-50/50 shadow-sm ring-2 ring-indigo-500/20'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">{preset.title}</span>
                  {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 leading-snug line-clamp-2">
                  {preset.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* Generator Form & Result Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Parameters */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Target Topic / Campaign Goal
              </label>
              <textarea
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Describe what you want to communicate (e.g. ITR filing rush, GST penalty amnesty, advance tax due date)..."
                className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Channel
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                >
                  <option value="social">Social Media Post</option>
                  <option value="blog">SEO Blog Article</option>
                  <option value="email">Email Newsletter / Alert</option>
                  <option value="whatsapp">WhatsApp Broadcast</option>
                  <option value="sms">SMS Notification</option>
                </select>
              </div>

              {channel === 'social' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Platform
                  </label>
                  <select
                    value={platform || 'linkedin'}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                  >
                    <option value="linkedin">LinkedIn</option>
                    <option value="facebook">Facebook</option>
                    <option value="instagram">Instagram</option>
                    <option value="x">X (Twitter)</option>
                    <option value="gmb">Google Business</option>
                    <option value="youtube">YouTube Community</option>
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Target Audience
                </label>
                <input
                  type="text"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  placeholder="e.g. Salaried individuals, MSME owners, Freelancers"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Brand Tone
                </label>
                <input
                  type="text"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  placeholder="e.g. Professional, friendly, urgent"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Call to Action (CTA)
              </label>
              <input
                type="text"
                value={customCta}
                onChange={(e) => setCustomCta(e.target.value)}
                placeholder="e.g. Visit ETaxwala.com to file now"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B365D] to-indigo-700 px-5 py-3 text-xs font-bold text-white shadow-sm hover:from-[#1E3A8A] hover:to-indigo-800 transition-all cursor-pointer disabled:opacity-50"
            >
              <Sparkles
                className={`h-4 w-4 ${loading ? 'animate-spin text-amber-300' : 'text-amber-300'}`}
              />
              {loading
                ? 'Consulting AI Model & Crafting Draft...'
                : isManager
                  ? 'Generate AI Post & Add to Morning Inbox'
                  : 'Generate AI Post & Send to Manager for Approval'}
            </button>
          </form>
        </div>

        {/* Live Preview Box */}
        <div className="lg:col-span-5 flex flex-col rounded-2xl border border-slate-200 bg-slate-50/60 p-6 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Share2 className="h-4 w-4 text-blue-600" /> Draft Output Preview
            </h4>
            {generatedPost && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3 w-3" /> Draft #{generatedPost.id} Created
              </span>
            )}
          </div>

          <div className="flex-1 mt-4">
            {generatedPost ? (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-xs">
                <h5 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
                  {generatedPost.title}
                </h5>
                <p className="whitespace-pre-line text-xs text-slate-700 leading-relaxed font-sans max-h-80 overflow-y-auto pr-1">
                  {generatedPost.body}
                </p>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isManager ? 'Added to Morning Inbox' : 'Draft Submitted to Manager'}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {isManager
                      ? 'Ready for 1-click approval'
                      : 'Manager will review for final publish'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center p-6 text-slate-400">
                <Wand2 className="h-10 w-10 text-slate-300 mb-2" />
                <p className="text-xs font-medium text-slate-500">No post generated yet</p>
                <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                  Pick a tax theme or write a custom topic on the left and click Generate to see the
                  AI output here.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
