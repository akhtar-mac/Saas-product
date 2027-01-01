import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { X } from 'lucide-react';

const PACKAGE_TYPE_META: Record<number, { label: string; badge: string }> = {
  1: { label: 'Basic', badge: 'bg-emerald-100 text-emerald-700' },
  2: { label: 'Standard', badge: 'bg-slate-200 text-slate-700' },
  3: { label: 'Premium', badge: 'bg-amber-100 text-amber-700' },
  4: { label: 'Diamond', badge: 'bg-red-100 text-red-700' },
};

const inr = (n: number) => `Rs. ${Number(n || 0).toLocaleString('en-IN')}/-`;

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  /** Pre-loaded combo package options. If omitted, `categories` mode is used. */
  packages?: any[];
  /** Category-driven mode: show category dropdown, fetch packages per category. */
  categories?: any[];
  initialCpId?: number | string;
  title?: string;
}

export default function FranchiseCustomerOrderModal({
  open,
  onClose,
  onSuccess,
  packages: initialPackages,
  categories,
  initialCpId,
  title = 'Add New Customer',
}: Props) {
  const { staffToken } = useAuthStore();
  const [categoryId, setCategoryId] = useState('0');
  const [packages, setPackages] = useState<any[]>(initialPackages || []);
  const [form, setForm] = useState<any>({});
  const [orderPrice, setOrderPrice] = useState(0);
  const [discountedPrice, setDiscountedPrice] = useState(0);
  const [couponMsg, setCouponMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [screenshot, setScreenshot] = useState<File | null>(null);

  // Reset when opened
  useEffect(() => {
    if (!open) return;
    setResult(null);
    setCouponMsg('');
    setScreenshot(null);
    setCategoryId('0');
    setPackages(initialPackages || []);
    const cpId = initialCpId || initialPackages?.[0]?.cp_id || '';
    setForm({
      customer_name: '',
      customer_businessName: '',
      customer_email: '',
      customer_mobile: '',
      customer_state: '',
      customer_city: '',
      customer_service: String(cpId),
      customer_payment_mode: '1',
      customer_paid_amount: '',
      customer_comment: '',
      payment_mode: '0',
      apply_coupon: '',
    });
    if (cpId) refreshPrice(String(cpId), '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Category-driven package fetch (orders page Add Order flow)
  useEffect(() => {
    if (!open || !categories || categoryId === '0') return;
    fetch(`${API_BASE_URL}/v1/crm/services-by-category/${categoryId}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          const list = (d.data || []).filter((p: any) => [1, 2, 3, 4].includes(Number(p.cp_type)));
          setPackages(list);
          const first = list[0]?.cp_id;
          if (first) {
            setForm((p: any) => ({ ...p, customer_service: String(first) }));
            refreshPrice(String(first), '');
          }
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId, open]);

  const refreshPrice = async (cpId: string | number, coupon: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-service-price?cp_id=${cpId}`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await res.json();
      const price = data.success ? Number(data.data || 0) : 0;
      setOrderPrice(price);

      if (coupon) {
        const cres = await fetch(
          `${API_BASE_URL}/v1/crm/franchise-apply-coupon?total_price=${price}&coupon_code=${encodeURIComponent(coupon)}`,
          { headers: { Authorization: `Bearer ${staffToken}` } }
        );
        const cdata = await cres.json();
        if (cdata.success) {
          setDiscountedPrice(Number(cdata.data));
          setCouponMsg('Coupon applied successfully');
        } else {
          setDiscountedPrice(price);
          setCouponMsg(cdata.error || 'Invalid coupon');
        }
      } else {
        setDiscountedPrice(price);
      }
    } catch {
      setOrderPrice(0);
      setDiscountedPrice(0);
    }
  };

  // Keep paid/unpaid in sync with the (possibly coupon-discounted) price.
  // No EMI => fully paid; EMI modes => unpaid = price - paid.
  useEffect(() => {
    setForm((p: any) => {
      if (!p || p.customer_payment_mode === undefined) return p;
      if (p.customer_payment_mode === '1') {
        return {
          ...p,
          customer_paid_amount: String(discountedPrice),
          customer_unpaid_amount: 0,
          customer_due_date: '',
        };
      }
      const paid = Number(p.customer_paid_amount) || 0;
      return { ...p, customer_unpaid_amount: Math.max(0, discountedPrice - paid) };
    });
  }, [discountedPrice]);

  const onServiceChange = (cpId: string) => {
    setForm((p: any) => ({ ...p, customer_service: cpId }));
    refreshPrice(cpId, form.apply_coupon || '');
  };

  const onPaidChange = (val: string) => {
    setForm((p: any) => {
      const paid = Number(val) || 0;
      const unpaid = Math.max(0, discountedPrice - paid);
      let due = '';
      if (p.customer_payment_mode !== '1') {
        const d = new Date();
        d.setDate(d.getDate() + 15);
        due = d.toISOString().slice(0, 10);
      }
      return {
        ...p,
        customer_paid_amount: val,
        customer_unpaid_amount: unpaid,
        customer_due_date: due,
      };
    });
  };

  const onEmiChange = (v: string) => {
    setForm((p: any) => {
      const paid = Number(p.customer_paid_amount) || 0;
      const unpaid = v === '1' ? 0 : Math.max(0, discountedPrice - paid);
      let due = p.customer_due_date;
      if (v === '1') due = '';
      else if (!due) {
        const d = new Date();
        d.setDate(d.getDate() + 15);
        due = d.toISOString().slice(0, 10);
      }
      return {
        ...p,
        customer_payment_mode: v,
        customer_paid_amount: v === '1' ? String(discountedPrice) : p.customer_paid_amount,
        customer_unpaid_amount: unpaid,
        customer_due_date: due,
      };
    });
  };

  const submit = async () => {
    setSubmitting(true);
    setResult(null);
    try {
      // Duplicate mobile check — same number cannot create a second customer
      const mobileDigits = String(form.customer_mobile || '').replace(/\D/g, '');
      if (mobileDigits.length === 10) {
        const mres = await fetch(`${API_BASE_URL}/v1/crm/customers/check-mobile`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerMobile: mobileDigits }),
        });
        const mdata = await mres.json();
        if (mdata.exists) {
          setResult({
            ok: false,
            msg: 'This mobile number already belongs to an existing customer.',
          });
          setSubmitting(false);
          return;
        }
      }

      const payload: any = {
        ...form,
        customer_service: Number(form.customer_service),
        customer_total_service_price: discountedPrice,
        customer_unpaid_amount: Number(form.customer_unpaid_amount) || 0,
        lead_type: 2,
      };
      const fd = new FormData();
      Object.entries(payload).forEach(([k, v]) => {
        if (v !== undefined && v !== null) fd.append(k, String(v));
      });
      if (screenshot) fd.append('payment_screenshot', screenshot);
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-partner-order`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${staffToken}` },
        body: fd,
      });
      const data = await res.json();
      if (data.success) {
        setResult({ ok: true, msg: data.message || 'Order created successfully' });
        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1500);
      } else {
        setResult({ ok: false, msg: data.error || 'Failed to create order' });
      }
    } catch {
      setResult({ ok: false, msg: 'Network error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const packageOptions = packages.filter((cp: any) => [1, 2, 3, 4].includes(Number(cp.cp_type)));

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <h3 className="font-bold text-slate-900 text-sm">{title}</h3>
          <button
            onClick={() => !submitting && onClose()}
            className="p-1 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          {result && (
            <div
              className={`text-xs rounded-lg px-3 py-2 ${result.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}
            >
              {result.msg}
            </div>
          )}

          {categories && (
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="0">Select Category</option>
                {categories.map((c: any) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Name</label>
              <input
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                placeholder="Customer Name"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                Business Name
              </label>
              <input
                value={form.customer_businessName}
                onChange={(e) => setForm({ ...form, customer_businessName: e.target.value })}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                placeholder="Company/Shop Name"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Email</label>
              <input
                type="email"
                value={form.customer_email}
                onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                placeholder="Email"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Mobile No</label>
              <input
                value={form.customer_mobile}
                onChange={(e) => setForm({ ...form, customer_mobile: e.target.value })}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                placeholder="Mobile No"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">State</label>
              <input
                value={form.customer_state}
                onChange={(e) => setForm({ ...form, customer_state: e.target.value })}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                placeholder="State"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">City</label>
              <input
                value={form.customer_city}
                onChange={(e) => setForm({ ...form, customer_city: e.target.value })}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                placeholder="City"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                Service (Package)
              </label>
              <select
                value={form.customer_service}
                onChange={(e) => onServiceChange(e.target.value)}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {packageOptions.length === 0 && <option value="">Select Category first</option>}
                {packageOptions.map((cp: any) => {
                  const t = Number(cp.cp_type);
                  const meta = PACKAGE_TYPE_META[t] || {
                    label: `Type ${t}`,
                    badge: 'bg-slate-100 text-slate-600',
                  };
                  return (
                    <option key={cp.cp_id} value={cp.cp_id}>
                      {`${cp.service_name || ''} = ${meta.label}`}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Total Amount</label>
              <input
                readOnly
                value={inr(orderPrice)}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-slate-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Apply Coupon</label>
              <div className="mt-1 flex gap-1.5">
                <input
                  value={form.apply_coupon}
                  onChange={(e) => setForm({ ...form, apply_coupon: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      refreshPrice(form.customer_service, form.apply_coupon);
                    }
                  }}
                  className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                  placeholder="Enter coupon code if any"
                />
                <button
                  type="button"
                  onClick={() => refreshPrice(form.customer_service, form.apply_coupon)}
                  className="h-10 px-3 text-xs font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] shrink-0"
                >
                  Apply
                </button>
              </div>
              {couponMsg && (
                <p
                  className={`text-[11px] mt-1 ${couponMsg.includes('success') ? 'text-emerald-600' : 'text-red-500'}`}
                >
                  {couponMsg}
                </p>
              )}
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                Discount Amount
              </label>
              <input
                readOnly
                value={inr(Math.max(0, orderPrice - discountedPrice))}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-slate-50"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Payment</label>
              <select
                value={form.customer_payment_mode}
                onChange={(e) => onEmiChange(e.target.value)}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="1">No EMI</option>
                <option value="2">2 EMI</option>
                <option value="3">3 EMI</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Paid Amount</label>
              <input
                type="number"
                min="0"
                value={form.customer_paid_amount}
                onChange={(e) => onPaidChange(e.target.value)}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                placeholder="Paid Amount"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                Unpaid Amount
              </label>
              <input
                readOnly
                value={form.customer_unpaid_amount ?? ''}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-slate-50"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                Next Due Date
              </label>
              <input
                type="date"
                readOnly
                value={form.customer_due_date || ''}
                className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-slate-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                Payment Details
              </label>
              <textarea
                value={form.customer_comment}
                onChange={(e) => setForm({ ...form, customer_comment: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                rows={2}
                placeholder="Add payment details..."
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                Upload Payment Screenshot
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.pdf"
                onChange={(e) => setScreenshot(e.target.files?.[0] || null)}
                className="mt-1 w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                JPG, PNG, PDF — max 5MB{screenshot ? ` · ${screenshot.name}` : ''}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={submit}
              disabled={submitting || !form.customer_name || !form.customer_mobile}
              className="px-6 py-2.5 text-sm font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit'}
            </button>
            <button
              onClick={onClose}
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-bold text-white bg-slate-600 rounded-lg hover:bg-slate-700 disabled:opacity-50"
            >
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
