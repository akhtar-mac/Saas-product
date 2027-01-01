import { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import {
  Search,
  RefreshCw,
  FileText,
  X,
  CheckCircle2,
  ShoppingCart,
  MessageCircleQuestion,
} from 'lucide-react';
import FranchiseCustomerOrderModal from './components/franchise-customer-order-modal';

const PACKAGE_TYPE_META: Record<number, { label: string; headerClass: string }> = {
  1: { label: 'Basic', headerClass: 'bg-slate-400' },
  2: { label: 'Standard', headerClass: 'bg-[#1B365D]' },
  3: { label: 'Premium', headerClass: 'bg-blue-700' },
  4: { label: 'Diamond', headerClass: 'bg-slate-800' },
};

const inr = (n: number) => `Rs. ${Number(n || 0).toLocaleString('en-IN')}/-`;

export default function CrmFranchiseAllServices() {
  const { staffToken } = useAuthStore();
  const [services, setServices] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryId, setCategoryId] = useState('0');

  // Docs modal
  const [docsModal, setDocsModal] = useState<{
    service: any;
    docs: any[];
    loading: boolean;
  } | null>(null);

  // Package (Buy Now) modal
  const [pkgModal, setPkgModal] = useState<{
    service: any;
    packages: any[];
    pkgServices: any[];
  } | null>(null);
  const [pkgLoading, setPkgLoading] = useState(false);

  // Customer order form modal (shared component)
  const [orderModal, setOrderModal] = useState<{ packages: any[]; cpId: number } | null>(null);

  // Inquiry modal
  const [inqModal, setInqModal] = useState<{
    service: any;
    query: string;
    submitting: boolean;
    done: boolean;
  } | null>(null);

  const headers = () => ({
    Authorization: `Bearer ${staffToken}`,
    'Content-Type': 'application/json',
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchServices();
  }, [debouncedSearch, categoryId]);

  const fetchServices = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (categoryId && categoryId !== '0') params.set('category_id', categoryId);
      if (debouncedSearch) params.set('service_name', debouncedSearch);
      const response = await fetch(`${API_BASE_URL}/v1/crm/franchise-all-services?${params}`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await response.json();
      if (data.success) {
        setServices(data.data.services || []);
        setCategories(data.data.categories || []);
      }
    } catch (err) {
      console.error('Error fetching services:', err);
    } finally {
      setLoading(false);
    }
  };

  const openDocs = async (service: any) => {
    setDocsModal({ service, docs: [], loading: true });
    try {
      const response = await fetch(
        `${API_BASE_URL}/v1/crm/service-docs-by-service/${service.service_id}`,
        {
          headers: { Authorization: `Bearer ${staffToken}` },
        }
      );
      const data = await response.json();
      setDocsModal({ service, docs: data.success ? data.data || [] : [], loading: false });
    } catch {
      setDocsModal({ service, docs: [], loading: false });
    }
  };

  // Buy Now → fetch combo packages for this service (old showPremiun)
  const openPackages = async (service: any) => {
    setPkgLoading(true);
    setPkgModal(null);
    try {
      const response = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-package-info?service_id=${service.service_id}`,
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
      const data = await response.json();
      if (data.success) {
        setPkgModal({
          service,
          packages: data.data.packages || [],
          pkgServices: data.data.services || [],
        });
      }
    } catch (err) {
      console.error('Error fetching packages:', err);
    } finally {
      setPkgLoading(false);
    }
  };

  // Package card "Buy Now" → open customer form with that cp_id (old showCustomerForm)
  const openOrderForm = (_service: any, packages: any[], pkgServices: any[], cpId: number) => {
    setPkgModal(null);
    // Inject service_name (from cp_title → services) so the shared modal can label options
    const svcMap = new Map<number, any>(pkgServices.map((s: any) => [Number(s.service_id), s]));
    const mapped = packages.map((cp: any) => ({
      ...cp,
      service_name: svcMap.get(Number(cp.cp_title))?.service_name || _service.service_name,
    }));
    setOrderModal({ packages: mapped, cpId });
  };

  const submitInquiry = async () => {
    if (!inqModal || !inqModal.query.trim()) return;
    setInqModal({ ...inqModal, submitting: true });
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-customer-inquiry`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ service_id: inqModal.service.service_id, query: inqModal.query }),
      });
      const data = await res.json();
      setInqModal({ ...inqModal, submitting: false, done: data.success });
      setTimeout(() => setInqModal(null), 1200);
    } catch {
      setInqModal({ ...inqModal, submitting: false });
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const s of services) {
      const cat = s.category_name || 'Other';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(s);
    }
    return Array.from(map.entries());
  }, [services]);

  const descriptionItems = (desc: string) =>
    (desc || '')
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);

  // Package card totals — same logic as old showPremiun
  const packageCards = (pkgModal: any) => {
    if (!pkgModal) return [];
    const { packages, pkgServices } = pkgModal;
    const svcMap = new Map<number, any>(pkgServices.map((s: any) => [Number(s.service_id), s]));
    const count = packages.length;
    const widthClass =
      count === 1
        ? 'md:col-span-1 lg:col-span-1'
        : count === 2
          ? 'md:col-span-1 lg:col-span-1'
          : count === 3
            ? 'md:col-span-1 lg:col-span-1'
            : 'md:col-span-1 lg:col-span-1';

    // Old CRM only shows the 4 standard tiers (cp_type 1-4); type 5+ are internal/custom packages
    return packages
      .filter((cp: any) => [1, 2, 3, 4].includes(Number(cp.cp_type)))
      .map((cp: any) => {
        const ids = String(cp.service_id || '')
          .split(',')
          .map((s: string) => parseInt(s.trim(), 10))
          .filter((n: number) => !isNaN(n));
        const included = ids.map((id: number) => svcMap.get(id)).filter(Boolean);
        const gross = included.reduce((a: number, s: any) => a + Number(s.service_price || 0), 0);
        const type = Number(cp.cp_type);
        const discount = Number(cp.cp_discount || 0);
        const total = type === 1 ? gross : Math.floor(gross - (gross * discount) / 100);
        const meta = PACKAGE_TYPE_META[type] || {
          label: `Type ${type}`,
          headerClass: 'bg-slate-500',
        };

        return { cp, ids, included, gross, total, type, discount, meta, widthClass };
      });
  };

  const cards = packageCards(pkgModal);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-800">All Services</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {services.length} services across {categories.length} categories
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search.."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 w-56 pl-9 pr-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 bg-white"
            />
          </div>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-9 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none"
          >
            <option value="0">All</option>
            {categories.map((c) => (
              <option key={c.category_id} value={c.category_id}>
                {c.category_name}
              </option>
            ))}
          </select>
          <button
            onClick={fetchServices}
            className="btn-multicolor w-9 h-9 shadow-2xs flex items-center justify-center"
            style={
              {
                '--c-base': '#64748B',
                '--c-light': '#94A3B8',
                '--c-dark': '#334155',
              } as React.CSSProperties
            }
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {pkgLoading && (
        <div className="text-center text-xs text-slate-500 py-2">Loading packages...</div>
      )}

      {/* Services Grid — card style: navy header, price, bullets, action buttons */}
      {loading ? (
        <div className="flex items-center justify-center h-64 text-slate-500 bg-white rounded-2xl border border-slate-200">
          Loading services...
        </div>
      ) : services.length === 0 ? (
        <div className="text-center py-16 text-slate-500 bg-white rounded-2xl border border-slate-200">
          No services found
        </div>
      ) : (
        grouped.map(([categoryName, items]) => (
          <div key={categoryName} className="space-y-3">
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <span className="w-1.5 h-5 bg-[#1B365D] rounded-full inline-block" />
              {categoryName}
              <span className="text-[11px] font-normal text-slate-400">({items.length})</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((service) => {
                const bullets = descriptionItems(service.description);
                const price = Number(service.service_price || 0);
                const hasPrice = price > 0;
                return (
                  <div
                    key={service.service_id}
                    className="bg-white rounded-xl border border-slate-200 overflow-hidden hover:shadow-md transition-shadow flex flex-col"
                  >
                    <div className="bg-gradient-to-r from-[#1B365D] to-[#2E5A8F] px-4 py-3 text-center">
                      <h3 className="font-bold text-white text-sm leading-snug">
                        {service.service_name}
                      </h3>
                      <p className="text-white/90 font-bold text-sm mt-1">
                        {hasPrice ? `Rs ${price.toLocaleString('en-IN')}` : ''}
                      </p>
                    </div>
                    <div className="px-4 py-3 flex-1 max-h-44 overflow-y-auto">
                      {bullets.length > 0 ? (
                        <ul className="space-y-1.5">
                          {bullets.map((b, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-slate-600">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-400 italic">No description available</p>
                      )}
                    </div>
                    <div className="px-4 py-3 border-t border-slate-100 flex flex-col gap-2">
                      {hasPrice && (
                        <button
                          onClick={() => openPackages(service)}
                          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] transition-colors"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" /> Buy Now
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setInqModal({ service, query: '', submitting: false, done: false })
                        }
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-slate-700 rounded-lg hover:bg-slate-800 transition-colors"
                      >
                        <MessageCircleQuestion className="w-3.5 h-3.5" /> Inquiry Now
                      </button>
                      <button
                        onClick={() => openDocs(service)}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5" /> Documents
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}

      {/* Documents Modal */}
      {docsModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setDocsModal(null)}
        >
          <div
            className="bg-white rounded-xl w-full max-w-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h3 className="font-semibold text-slate-900">Service Documents</h3>
                <p className="text-xs text-slate-500 mt-0.5">{docsModal.service.service_name}</p>
              </div>
              <button
                onClick={() => setDocsModal(null)}
                className="p-1 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="p-6">
              {docsModal.loading ? (
                <p className="text-sm text-slate-500 text-center py-4">Loading documents...</p>
              ) : docsModal.docs.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-4">
                  No documents found for this service.
                </p>
              ) : (
                <ul className="space-y-2">
                  {docsModal.docs.map((doc) => (
                    <li
                      key={doc.sd_id}
                      className="flex items-center gap-2 text-sm text-slate-700 bg-slate-50 rounded-lg px-3 py-2"
                    >
                      <FileText className="w-4 h-4 text-[#1B365D] shrink-0" />
                      {doc.sd_name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Package Offers Modal (Basic / Standard / Premium / Diamond) */}
      {pkgModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setPkgModal(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-5xl max-h-[85vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
              <div>
                <h3 className="font-bold text-slate-900">
                  Choose Package — {pkgModal.service.service_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Select a plan to continue</p>
              </div>
              <button
                onClick={() => setPkgModal(null)}
                className="p-1 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="p-6">
              {cards.length === 0 ? (
                <p className="text-center text-sm text-red-500 py-8">No Package Found!!</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                  {cards.map(({ cp, included, gross, total, type, discount, meta }: any) => (
                    <div
                      key={cp.cp_id}
                      className="border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                    >
                      <div className={`${meta.headerClass} px-4 py-3 text-center relative`}>
                        <h5 className="font-bold text-white">{meta.label}</h5>
                        {type !== 1 && discount > 0 && (
                          <span className="absolute top-2 right-2 bg-white text-slate-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {discount}% OFF
                          </span>
                        )}
                      </div>
                      <div className="p-4 flex-1 max-h-72 overflow-y-auto">
                        {type !== 1 && gross > total && (
                          <p className="text-xs text-slate-400 line-through mb-1">{inr(gross)}</p>
                        )}
                        <h3 className="font-display font-bold text-lg text-slate-800 mb-3">
                          {inr(total)}
                        </h3>
                        <ul className="space-y-1.5">
                          {included.map((s: any) => (
                            <li
                              key={s.service_id}
                              className="flex items-start gap-1.5 text-[11px] text-slate-600"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              <span>
                                {type === 1
                                  ? s.service_name
                                  : `${s.service_name} - ${s.service_price}`}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="p-3 border-t border-slate-100">
                        <button
                          onClick={() =>
                            openOrderForm(
                              pkgModal.service,
                              pkgModal.packages,
                              pkgModal.pkgServices,
                              Number(cp.cp_id)
                            )
                          }
                          className="w-full py-2 text-xs font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] transition-colors"
                        >
                          Buy Now
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <FranchiseCustomerOrderModal
        open={!!orderModal}
        onClose={() => setOrderModal(null)}
        packages={orderModal?.packages || []}
        initialCpId={orderModal?.cpId}
      />

      {/* Inquiry Modal */}
      {inqModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => !inqModal.submitting && setInqModal(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-xl font-bold text-slate-800">Inquire Now</h2>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              {inqModal.service.service_name} — Inquire Now and get updates
            </p>
            {inqModal.done ? (
              <p className="text-sm font-semibold text-emerald-600 py-4">Inquiry Submitted</p>
            ) : (
              <>
                <textarea
                  value={inqModal.query}
                  onChange={(e) => setInqModal({ ...inqModal, query: e.target.value })}
                  rows={5}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-left"
                  placeholder="Write your query here..."
                />
                <button
                  onClick={submitInquiry}
                  disabled={inqModal.submitting || !inqModal.query.trim()}
                  className="mt-4 px-6 py-2.5 text-sm font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] disabled:opacity-50"
                >
                  {inqModal.submitting ? 'Submitting...' : 'Inquiry Now'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
