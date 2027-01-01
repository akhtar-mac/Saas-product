import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import {
  ArrowLeft,
  Ticket,
  Download,
  Mail,
  Info,
  Send,
  Upload,
  RefreshCw,
  FileText,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const STATUS_LABELS: Record<number, { label: string; cls: string }> = {
  0: { label: 'Not Started', cls: 'bg-slate-100 text-slate-600' },
  1: { label: 'Work In Progress', cls: 'bg-amber-100 text-amber-800' },
  2: { label: 'Work In Progress', cls: 'bg-amber-100 text-amber-800' },
  3: { label: 'Pending From Client', cls: 'bg-red-100 text-red-800' },
  4: { label: 'Invoiced', cls: 'bg-slate-200 text-slate-700' },
  5: { label: 'Completed', cls: 'bg-emerald-100 text-emerald-800' },
  6: { label: 'Return Back', cls: 'bg-blue-100 text-blue-800' },
  7: { label: 'Cancelled', cls: 'bg-red-100 text-red-800' },
};

export default function CrmFranchiseSingleService() {
  const { staffToken, staffUser } = useAuthStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const serviceId = searchParams.get('service_id') || '';
  const customerId = searchParams.get('customer_id') || '';

  const [service, setService] = useState<any>(null);
  const [requiredDocs, setRequiredDocs] = useState<any[]>([]);
  const [customer, setCustomer] = useState<any>(null);
  const [chat, setChat] = useState<any[]>([]);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [chatMsg, setChatMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [docForm, setDocForm] = useState({ docs_name: '', customer_docs: null as File | null });
  const [showDocsInfo, setShowDocsInfo] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const headers = { Authorization: `Bearer ${staffToken}` };

  useEffect(() => {
    if (serviceId) loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId, customerId]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ service_id: serviceId });
      if (customerId) params.set('customer_id', customerId);
      const [svcRes, chatRes, tlRes, docRes] = await Promise.all([
        fetch(`${API_BASE_URL}/v1/crm/franchise-single-service?${params}`, { headers }),
        customerId
          ? fetch(
              `${API_BASE_URL}/v1/crm/franchise-customer-chat?customer_id=${customerId}&service_id=${serviceId}`,
              { headers }
            )
          : Promise.resolve(null),
        customerId
          ? fetch(
              `${API_BASE_URL}/v1/crm/franchise-work-timeline?cust_id=${customerId}&service_id=${serviceId}`,
              { headers }
            )
          : Promise.resolve(null),
        customerId
          ? fetch(
              `${API_BASE_URL}/v1/crm/franchise-customer-documents?customer_id=${customerId}&service_id=${serviceId}`,
              { headers }
            )
          : Promise.resolve(null),
      ]);

      const svcData = await svcRes.json();
      if (svcData.success) {
        setService(svcData.data.service);
        setRequiredDocs(svcData.data.docs || []);
        setCustomer(svcData.data.customer);
      }
      if (chatRes) {
        const d = await chatRes.json();
        if (d.success) setChat(d.data || []);
      }
      if (tlRes) {
        const d = await tlRes.json();
        if (d.success) setTimeline(d.data || []);
      }
      if (docRes) {
        const d = await docRes.json();
        if (d.success) setDocuments(d.data || []);
      }
    } catch (err) {
      console.error('Error loading service page:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat]);

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMsg.trim() || !customerId) return;
    setSending(true);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-customer-chat`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: Number(customerId),
          service_id: Number(serviceId),
          chat_msg: chatMsg.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setChatMsg('');
        // reload chat
        const chatRes = await fetch(
          `${API_BASE_URL}/v1/crm/franchise-customer-chat?customer_id=${customerId}&service_id=${serviceId}`,
          { headers }
        );
        const d = await chatRes.json();
        if (d.success) setChat(d.data || []);
      }
    } catch (err) {
      console.error('Error sending chat:', err);
    } finally {
      setSending(false);
    }
  };

  const uploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docForm.customer_docs || !docForm.docs_name.trim() || !customerId) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('customer_docs', docForm.customer_docs);
      fd.append('docs_name', docForm.docs_name.trim());
      fd.append('doc_customer_id', customerId);
      fd.append('doc_service_id', serviceId);
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-upload-document`, {
        method: 'POST',
        headers,
        body: fd,
      });
      const data = await res.json();
      if (data.success) {
        setDocForm({ docs_name: '', customer_docs: null });
        const docRes = await fetch(
          `${API_BASE_URL}/v1/crm/franchise-customer-documents?customer_id=${customerId}&service_id=${serviceId}`,
          { headers }
        );
        const d = await docRes.json();
        if (d.success) setDocuments(d.data || []);
      } else {
        alert(data.error || 'Upload failed');
      }
    } catch (err) {
      console.error('Error uploading doc:', err);
    } finally {
      setUploading(false);
    }
  };

  const bullets = (service?.description || '')
    .split(',')
    .map((d: string) => d.trim())
    .filter(Boolean);

  const sentDocs = documents.filter((d) => d.doc_type === 'sent');
  const receivedDocs = documents.filter((d) => d.doc_type !== 'sent');
  const docDownloadUrl = (doc: string) => `${API_BASE_URL}/public/Docs/${doc}`;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Back + Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowDocsInfo(true)}
            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
            title="Required Documents"
          >
            <Info className="w-5 h-5" />
          </button>
          <a
            href="mailto:support@etaxwala.com"
            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
          >
            <Mail className="w-5 h-5" />
          </a>
        </div>
      </div>

      {/* Service Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-start justify-between mb-4">
          <h1 className="text-xl font-bold text-slate-900">{service?.service_name || 'Service'}</h1>
          {customer && <span className="text-sm text-slate-500">Customer: {customer.name}</span>}
        </div>
        {bullets.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {bullets.map((b: string, i: number) => (
              <p key={i} className="flex items-start gap-2 text-sm text-slate-700">
                <span className="text-emerald-600 font-bold">✓</span> {b}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Chat + Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Direct Chat */}
        <div className="bg-white rounded-xl border border-slate-200 flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-800">
            Direct Chat
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-80 min-h-48 bg-slate-50">
            {chat.length === 0 ? (
              <p className="text-center text-slate-400 text-sm py-8">No messages yet</p>
            ) : (
              chat.map((msg) => {
                const isStaff = Number(msg.chat_from) !== Number(customerId);
                return (
                  <div
                    key={msg.chat_id}
                    className={`flex ${isStaff ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${
                        isStaff
                          ? 'bg-[#1B365D] text-white'
                          : 'bg-white border border-slate-200 text-slate-800'
                      }`}
                    >
                      <p className="text-xs opacity-70 mb-0.5">
                        {isStaff ? 'You' : msg.from_name || 'Customer'}
                      </p>
                      <p className="whitespace-pre-wrap">{msg.chat_msg}</p>
                      <p className="text-[10px] opacity-60 mt-1 text-right">
                        {msg.date ? String(msg.date).slice(0, 16) : ''}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>
          <form onSubmit={sendChat} className="p-3 border-t border-slate-200 flex gap-2">
            <input
              type="text"
              value={chatMsg}
              onChange={(e) => setChatMsg(e.target.value)}
              placeholder="Type Message ..."
              className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
            <button
              type="submit"
              disabled={sending}
              className="px-4 py-2 bg-[#1B365D] text-white rounded-lg text-sm disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Work Timeline */}
        <div className="bg-white rounded-xl border border-slate-200 flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-800 flex items-center justify-between">
            Work Timeline
            <button onClick={loadAll} className="text-slate-400 hover:text-slate-600">
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-80 min-h-48 bg-slate-50">
            {timeline.length === 0 ? (
              <p className="text-center text-slate-400 text-sm py-8">No work updates yet</p>
            ) : (
              timeline.map((item) => {
                const st = STATUS_LABELS[Number(item.status)] || STATUS_LABELS[0];
                return (
                  <div
                    key={item.cwt_id || item.id}
                    className="bg-white rounded-lg border border-slate-200 p-3"
                  >
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${st.cls}`}
                    >
                      {st.label}
                    </span>
                    <p className="text-sm text-slate-700 mt-1.5 whitespace-pre-wrap">{item.work}</p>
                    <div className="flex justify-between text-xs text-slate-400 mt-1">
                      <span>{item.username || 'System'}</span>
                      <span>{item.date ? String(item.date).slice(0, 16) : ''}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Documents */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Sent */}
          <div>
            <h3 className="font-semibold text-slate-800 mb-3 text-sm uppercase tracking-wide">
              Send Documents
            </h3>
            <div className="space-y-1 text-sm">
              {sentDocs.length === 0 ? (
                <p className="text-slate-400">No Sent Documents</p>
              ) : (
                sentDocs.map((d) => (
                  <a
                    key={d.cd_id}
                    href={docDownloadUrl(d.cd_doc)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-blue-600 hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" /> {d.cd_name}
                  </a>
                ))
              )}
            </div>
          </div>

          {/* Received */}
          <div>
            <h3 className="font-semibold text-slate-800 mb-3 text-sm uppercase tracking-wide">
              Received Documents
            </h3>
            <div className="space-y-1 text-sm">
              {receivedDocs.length === 0 ? (
                <p className="text-slate-400">No Received Documents</p>
              ) : (
                receivedDocs.map((d) => (
                  <a
                    key={d.cd_id}
                    href={docDownloadUrl(d.cd_doc)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-blue-600 hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" /> {d.cd_name}
                  </a>
                ))
              )}
            </div>
          </div>

          {/* Upload */}
          <div>
            <h3 className="font-semibold text-slate-800 mb-3 text-sm uppercase tracking-wide">
              Upload Documents
            </h3>
            <form onSubmit={uploadDoc} className="space-y-2">
              <input
                type="text"
                placeholder="Document Name..."
                value={docForm.docs_name}
                onChange={(e) => setDocForm({ ...docForm, docs_name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                required
              />
              <input
                type="file"
                onChange={(e) =>
                  setDocForm({ ...docForm, customer_docs: e.target.files?.[0] || null })
                }
                className="w-full text-sm text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#1B365D] file:text-white file:text-xs file:font-medium hover:file:bg-[#142a4a]"
                required
              />
              <button
                type="submit"
                disabled={uploading}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-[#1B365D] text-white rounded-lg text-sm font-medium disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                {uploading ? 'Uploading...' : 'Upload'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Required Docs Modal */}
      {showDocsInfo && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setShowDocsInfo(false)}
        >
          <div
            className="bg-white rounded-xl w-full max-w-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900">Required Documents</h3>
              <button
                onClick={() => setShowDocsInfo(false)}
                className="p-1 hover:bg-slate-100 rounded-lg"
              >
                ✕
              </button>
            </div>
            <div className="p-6">
              {requiredDocs.length === 0 ? (
                <p className="text-sm text-slate-500">No documents required for this service.</p>
              ) : (
                <ul className="space-y-2">
                  {requiredDocs.map((d, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-sm text-slate-700 bg-slate-50 rounded-lg px-3 py-2 whitespace-pre-wrap"
                    >
                      <FileText className="w-4 h-4 text-[#1B365D] shrink-0 mt-0.5" />
                      {d.sd_name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
