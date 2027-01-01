import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { API_BASE_URL } from '@/lib/api-base';
import { CheckCircle2, Loader2 } from 'lucide-react';

const SERVICES = [
  'PoCRA 2 Subsidy Assistance',
  'Business Consultation',
  'Business Funding Consultancy',
  'Private Limited Registration',
  'LLP/OPC Registration',
  'Multi-state Registration',
  'Credit Co-operative Registration',
  'Micro Finance (Section 8) Registration',
  'FPC Registration',
  'NGO Registration',
  'Company Audit & Compliance',
  'GST Registration & Return',
  'Startup Registration',
  'Food Registration',
  'Trademark Registration',
  'Export/Import License',
  'Income Tax Return',
  'Project Report',
  'Marketing & Branding',
  'ETaxwala partner',
  'Others',
];

export default function FranchiseInquiryFormPage() {
  const [searchParams] = useSearchParams();
  const ref = searchParams.get('ref') || '';

  const [form, setForm] = useState({
    name: '',
    email: '',
    contact: '',
    service: '',
    state: '',
    city: '',
  });
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const update =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!consent) {
      setError('Please accept the terms to continue');
      return;
    }
    const digits = form.contact.replace(/\D/g, '');
    if (digits.length !== 10) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/public/inquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, contact: digits, ref }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || 'Something went wrong. Please try again.');
        return;
      }
      setSuccess(true);
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-10 text-center">
          <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-[#1B365D] mb-2">Inquiry Submitted!</h2>
          <p className="text-slate-600 mb-6">
            Thank you for your interest. Our team will contact you shortly to discuss your
            requirements.
          </p>
          <button
            onClick={() => {
              setSuccess(false);
              setForm({ name: '', email: '', contact: '', service: '', state: '', city: '' });
              setConsent(false);
            }}
            className="px-6 py-2.5 bg-[#1B365D] text-white rounded-lg font-semibold hover:bg-[#16304d] transition-colors"
          >
            Submit Another Inquiry
          </button>
        </div>
      </div>
    );
  }

  const inputCls =
    'w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D] focus:border-[#1B365D] transition-all text-slate-800';
  const labelCls = 'block text-sm font-semibold text-slate-700 mb-1.5';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1B365D] via-[#1B365D] to-[#2E5A8F] py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
            ETaxwala
          </h1>
          <p className="text-blue-100 mt-2 text-lg">Business Registration & Compliance Experts</p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="bg-[#1B365D] px-8 py-5">
            <h2 className="text-xl font-bold text-white">Submit Your Inquiry</h2>
            <p className="text-blue-100 text-sm mt-1">
              Fill in your details and our team will get back to you
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-8 space-y-5">
            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <label className={labelCls}>Full Name *</label>
                <input
                  required
                  type="text"
                  value={form.name}
                  onChange={update('name')}
                  placeholder="Enter your name"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Email *</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={update('email')}
                  placeholder="you@example.com"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <label className={labelCls}>Phone Number *</label>
                <input
                  required
                  type="tel"
                  value={form.contact}
                  onChange={update('contact')}
                  placeholder="10-digit mobile number"
                  maxLength={10}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Service Interested *</label>
                <select
                  required
                  value={form.service}
                  onChange={update('service')}
                  className={inputCls}
                >
                  <option value="" disabled>
                    Select a service
                  </option>
                  {SERVICES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <label className={labelCls}>State *</label>
                <input
                  required
                  type="text"
                  value={form.state}
                  onChange={update('state')}
                  placeholder="Your state"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>City *</label>
                <input
                  required
                  type="text"
                  value={form.city}
                  onChange={update('city')}
                  placeholder="Your city"
                  className={inputCls}
                />
              </div>
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#1B365D]"
              />
              <span className="text-sm text-slate-600">
                I agree to be contacted by ETaxwala regarding my inquiry. I understand my
                information will be used to provide relevant services and updates.
              </span>
            </label>

            {error && <p className="text-red-600 text-sm font-medium">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-[#1B365D] text-white font-bold rounded-lg hover:bg-[#16304d] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-5 h-5 animate-spin" />}
              {loading ? 'Submitting...' : 'Submit Inquiry'}
            </button>
          </form>
        </div>

        <p className="text-center text-blue-100 text-sm mt-6">
          © {new Date().getFullYear()} ETaxwala. All rights reserved.
        </p>
      </div>
    </div>
  );
}
