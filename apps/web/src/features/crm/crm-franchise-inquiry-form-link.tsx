import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { Copy, Check, ExternalLink, MessageCircle, RefreshCw, Link2 } from 'lucide-react';

export default function CrmFranchiseInquiryFormLink() {
  const { staffToken } = useAuthStore();
  const [link, setLink] = useState('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const fetchLink = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-partner-inquiry-link`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await res.json();
      const row = data?.data;
      if (row?.code) {
        // New app's public inquiry form — ?ref=CODE assigns leads to this partner
        setLink(`${window.location.origin}/inquiry-form?ref=${row.code}`);
      } else if (row?.url) {
        setLink(row.url);
      }
    } catch (error) {
      console.error('Error fetching inquiry link:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLink();
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const el = document.createElement('textarea');
      el.value = link;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`Hey! Check out this customer inquiry link:\n${link}`)}`;

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Link2 className="w-6 h-6 text-[#1B365D]" />
          Inquiry Form Link
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Share this link with customers — their inquiries will be added to your Manage Leads
          automatically.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        {loading ? (
          <div className="flex items-center gap-2 text-slate-500 py-6">
            <RefreshCw className="w-4 h-4 animate-spin" /> Loading your inquiry link...
          </div>
        ) : !link ? (
          <p className="text-slate-500 py-6">
            Inquiry link not found for your account. Please contact support.
          </p>
        ) : (
          <>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Franchise Inquiry Form Link
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <input
                type="text"
                readOnly
                value={link}
                className="flex-1 px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-700 text-sm focus:outline-none"
              />
              <button
                onClick={copyLink}
                className="px-5 py-2.5 bg-[#1B365D] text-white rounded-lg font-semibold text-sm hover:bg-[#16304d] transition-colors flex items-center justify-center gap-2"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="px-5 py-2.5 bg-emerald-600 text-white rounded-lg font-semibold text-sm hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
              <a
                href={link}
                target="_blank"
                rel="noreferrer"
                className="px-5 py-2.5 bg-slate-700 text-white rounded-lg font-semibold text-sm hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                Open
              </a>
            </div>
            <p className="text-xs text-slate-400 mt-3">
              Ref code: {link.split('ref=')[1] || '—'} · Anyone opening this form and submitting an
              inquiry will appear in your Manage Leads.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
