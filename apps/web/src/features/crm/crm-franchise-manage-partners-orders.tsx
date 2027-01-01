import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '@/lib/api-base';

// Authenticated payment-proof thumbnail — fetches via staff JWT (auto-attached
// by staff-auth-fetch) and renders the image inline.
function ProofImage({ filename }: { filename: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setSrc(null);
    setFailed(false);
    fetch(`${API_BASE_URL}/v1/crm/emi-proofs/${encodeURIComponent(filename)}`)
      .then((res) => {
        if (!res.ok) throw new Error('Not found');
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [filename]);

  if (failed) {
    return <span className="text-[11px] text-slate-400">{filename} (unavailable)</span>;
  }
  if (!src) {
    return <span className="text-[11px] text-slate-400">Loading proof…</span>;
  }
  if (filename.toLowerCase().endsWith('.pdf')) {
    return (
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className="text-xs font-semibold text-[#1B365D] hover:underline"
      >
        View PDF proof
      </a>
    );
  }
  return (
    <a href={src} target="_blank" rel="noreferrer">
      <img
        src={src}
        alt="Payment proof"
        className="w-40 h-28 object-cover rounded-lg border border-slate-200 hover:opacity-90"
      />
    </a>
  );
}

export default function CrmFranchiseManagePartnersOrders() {
  const { staffUser, staffToken } = useAuthStore();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showRecords, setShowRecords] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [activeTab, setActiveTab] = useState('chat');
  const [tasks, setTasks] = useState<any[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [taskTimeline, setTaskTimeline] = useState<any[]>([]);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatMsg, setChatMsg] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [emiList, setEmiList] = useState<any[]>([]);
  const [emiForm, setEmiForm] = useState({
    paid_amount: '',
    payment_screenshot: null as File | null,
  });
  const [payingEmi, setPayingEmi] = useState(false);
  const [payments, setPayments] = useState<{ emis: any[]; dues: any[] } | null>(null);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [approving, setApproving] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/franchise-partners-orders`, {
        headers: {
          Authorization: `Bearer ${staffToken}`,
        },
      });
      const data = await response.json();
      if (data.success) {
        setOrders(data.data);
      }
    } catch (error) {
      console.error('Error fetching orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleShowRecords = (value: number) => {
    setShowRecords(value);
    setCurrentPage(1);
  };

  const apiHeaders = () => ({
    Authorization: `Bearer ${staffToken}`,
    'Content-Type': 'application/json',
  });

  const handleNameClick = async (order: any) => {
    setSelectedOrder(order);
    setShowTaskModal(true);
    setActiveTab('chat');
    setTasks([]);
    setTaskTimeline([]);
    setSelectedTaskId('');
    setChatMessages([]);
    setEmiList([]);

    const custId = order.customer_id;
    const svcId = order.service_id || order.cp_title;

    // Fetch tasks, chat, EMI in parallel
    const [tasksRes, chatRes, emiRes] = await Promise.all([
      fetch(
        `${API_BASE_URL}/v1/crm/franchise-customer-tasks?cust_id=${custId}&service_id=${svcId}`,
        { headers: apiHeaders() }
      ),
      fetch(
        `${API_BASE_URL}/v1/crm/franchise-customer-chat?customer_id=${custId}&service_id=${svcId}`,
        { headers: apiHeaders() }
      ),
      fetch(`${API_BASE_URL}/v1/crm/franchise-customer-emi?order_id=${order.orderID}`, {
        headers: apiHeaders(),
      }),
    ]);

    const tasksData = await tasksRes.json();
    if (tasksData.success) setTasks(tasksData.data || []);

    const chatData = await chatRes.json();
    if (chatData.success) setChatMessages(chatData.data || []);

    const emiData = await emiRes.json();
    if (emiData.success) setEmiList(emiData.data || []);
  };

  const handleTaskSelect = async (taskId: string) => {
    setSelectedTaskId(taskId);
    if (!taskId) {
      setTaskTimeline([]);
      return;
    }
    const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-task-timeline?task_id=${taskId}`, {
      headers: apiHeaders(),
    });
    const data = await res.json();
    if (data.success) setTaskTimeline(data.data || []);
  };

  const sendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMsg.trim() || !selectedOrder) return;
    setSendingChat(true);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-customer-chat`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          customer_id: Number(selectedOrder.customer_id),
          service_id: Number(selectedOrder.service_id || selectedOrder.cp_title),
          chat_msg: chatMsg.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setChatMsg('');
        const chatRes = await fetch(
          `${API_BASE_URL}/v1/crm/franchise-customer-chat?customer_id=${selectedOrder.customer_id}&service_id=${selectedOrder.service_id || selectedOrder.cp_title}`,
          { headers: apiHeaders() }
        );
        const d = await chatRes.json();
        if (d.success) setChatMessages(d.data || []);
      }
    } catch (err) {
      console.error('Error sending chat:', err);
    } finally {
      setSendingChat(false);
    }
  };

  const submitEmiPayment = async (emi: any) => {
    if (!emiForm.paid_amount || !selectedOrder) return;
    setPayingEmi(true);
    try {
      const fd = new FormData();
      fd.append('paid_amount', emiForm.paid_amount);
      fd.append('emi_no', String(emi.emi_id));
      fd.append('customer_id', String(selectedOrder.customer_id));
      if (emiForm.payment_screenshot) {
        fd.append('payment_screenshot', emiForm.payment_screenshot);
      }
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-update-emi`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${staffToken}` },
        body: fd,
      });
      const data = await res.json();
      if (data.success) {
        setEmiForm({ paid_amount: '', payment_screenshot: null });
        fetchOrders();
        // refresh EMI list
        const emiRes = await fetch(
          `${API_BASE_URL}/v1/crm/franchise-customer-emi?order_id=${selectedOrder.orderID}`,
          { headers: apiHeaders() }
        );
        const d = await emiRes.json();
        if (d.success) setEmiList(d.data || []);
      } else {
        alert(data.error || 'Payment update failed');
      }
    } catch (err) {
      console.error('Error updating EMI:', err);
    } finally {
      setPayingEmi(false);
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleServiceClick = (order: any) => {
    // Navigate to service details page
    navigate(
      `/crm/franchise-single-service-fm?service_id=${order.cp_title}&customer_id=${order.customer_id}`
    );
  };

  const handleStatusClick = async (order: any) => {
    setSelectedOrder(order);
    setShowPaymentModal(true);
    setPayments(null);
    setPaymentsLoading(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-order-payments?order_id=${order.orderID}`,
        { headers: apiHeaders() }
      );
      const data = await res.json();
      if (data.success) setPayments(data.data || { emis: [], dues: [] });
    } catch (err) {
      console.error('Error fetching order payments:', err);
    } finally {
      setPaymentsLoading(false);
    }
  };

  const handleApprove = async (action: 'approve' | 'reject') => {
    if (!selectedOrder) return;
    setApproving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-approve-order`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ customer_id: Number(selectedOrder.customer_id), action }),
      });
      const data = await res.json();
      if (data.success) {
        setSelectedOrder({ ...selectedOrder, is_approve: action === 'approve' ? 1 : 2 });
        fetchOrders();
      } else {
        alert(data.error || 'Failed to update status');
      }
    } catch (err) {
      console.error('Error approving order:', err);
    } finally {
      setApproving(false);
    }
  };

  const q = searchTerm.trim().toLowerCase();
  const filteredOrders = orders.filter((order) => {
    if (!q) return true;
    return [
      order.name,
      order.contact,
      order.email,
      order.business,
      order.service_name,
      order.sub_customer_name,
      order.added_by_name,
      order.order_id,
    ].some((field) =>
      String(field || '')
        .toLowerCase()
        .includes(q)
    );
  });

  const totalPages = Math.ceil(filteredOrders.length / showRecords);
  const startIndex = (currentPage - 1) * showRecords;
  const endIndex = startIndex + showRecords;
  const displayedOrders = filteredOrders.slice(startIndex, endIndex);

  const STATUS_BADGES: Record<number, { label: string; cls: string }> = {
    0: { label: 'Not Started', cls: 'bg-slate-100 text-slate-600' },
    1: { label: 'Work In Progress', cls: 'bg-amber-100 text-amber-800' },
    2: { label: 'Work In Progress', cls: 'bg-amber-100 text-amber-800' },
    3: { label: 'Pending From Client', cls: 'bg-red-100 text-red-800' },
    4: { label: 'Invoiced', cls: 'bg-slate-200 text-slate-700' },
    5: { label: 'Completed', cls: 'bg-emerald-100 text-emerald-800' },
    6: { label: 'Return Back', cls: 'bg-blue-100 text-blue-800' },
    7: { label: 'Cancelled', cls: 'bg-red-100 text-red-800' },
  };

  const getCpTypeLabel = (cpType: number) => {
    switch (cpType) {
      case 1:
        return <span className="px-2 py-1 bg-green-100 text-green-800 rounded text-xs">Basic</span>;
      case 2:
        return (
          <span className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-xs">Standard</span>
        );
      case 3:
        return (
          <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-xs">Premium</span>
        );
      case 4:
        return <span className="px-2 py-1 bg-red-100 text-red-800 rounded text-xs">Diamond</span>;
      default:
        return <span className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-xs">-</span>;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="p-6 bg-white rounded-lg shadow-sm">
      <h1 className="text-2xl font-semibold text-slate-800 mb-6">Manage Partners Orders</h1>

      {/* Search and Filter */}
      <div className="flex justify-between items-center mb-4 gap-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search by name, contact, added by..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-600">Show</span>
          <select
            value={showRecords}
            onChange={(e) => handleShowRecords(Number(e.target.value))}
            className="px-3 py-2 border border-slate-300 rounded-lg"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value={filteredOrders.length}>All ({filteredOrders.length})</option>
          </select>
          <span className="text-sm text-slate-600">entries</span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-[#1E3A8A] text-white">
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                Name
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                Contact
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                Category
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                Service
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                Type
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                EMI Total
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                EMI Paid
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                Pay Now
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                Added By
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                Due Date
              </th>
              <th className="py-3 px-4 text-left uppercase tracking-wider text-xs font-semibold">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {displayedOrders.map((order, index) => (
              <tr
                key={order.orderID}
                className={`border-b border-slate-200 hover:bg-slate-50 ${
                  index % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                }`}
              >
                <td
                  className="py-3 px-4 font-medium text-blue-600 cursor-pointer hover:underline"
                  onClick={() => handleNameClick(order)}
                >
                  {order.name}
                </td>
                <td className="py-3 px-4">{order.contact}</td>
                <td className="py-3 px-4">{order.category_name}</td>
                <td
                  className="py-3 px-4 text-blue-600 cursor-pointer hover:underline"
                  onClick={() => handleServiceClick(order)}
                >
                  {order.service_name}
                </td>
                <td className="py-3 px-4">{getCpTypeLabel(order.cp_type)}</td>
                <td className="py-3 px-4">Rs. {order.emi_total_amount || 0}</td>
                <td className="py-3 px-4 text-green-600">Rs. {order.emi_paid_amount || 0}</td>
                <td className="py-3 px-4">
                  {order.emi_unpaid_amount > 0 ? (
                    <a
                      href={order.link_url || '#'}
                      target="_blank"
                      className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs hover:bg-blue-200"
                    >
                      Pay Rs - {order.emi_unpaid_amount}
                    </a>
                  ) : (
                    <span className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-xs">
                      No Due
                    </span>
                  )}
                </td>
                <td className="py-3 px-4">{order.added_by_name}</td>
                <td className="py-3 px-4">
                  {order.emi_due_date ? String(order.emi_due_date).split('T')[0] : '—'}
                </td>
                <td className="py-3 px-4">
                  {order.is_approve === 0 && (
                    <span
                      className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-[11px] font-semibold cursor-pointer hover:bg-amber-100"
                      onClick={() => handleStatusClick(order)}
                    >
                      Pending
                    </span>
                  )}
                  {order.is_approve === 1 && (
                    <span
                      className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[11px] font-semibold cursor-pointer hover:bg-emerald-100"
                      onClick={() => handleStatusClick(order)}
                    >
                      Approved
                    </span>
                  )}
                  {order.is_approve === 2 && (
                    <span
                      className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-full text-[11px] font-semibold cursor-pointer hover:bg-rose-100"
                      onClick={() => handleStatusClick(order)}
                    >
                      Rejected
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex justify-between items-center mt-4">
        <div className="text-sm text-slate-600">
          Showing {startIndex + 1} to {Math.min(endIndex, filteredOrders.length)} of{' '}
          {filteredOrders.length} entries
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            className="px-3 py-1 border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
          >
            Previous
          </button>
          <span className="px-3 py-1 text-slate-600">
            Page {currentPage} of {totalPages}
          </span>
          <button
            onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
            disabled={currentPage === totalPages}
            className="px-3 py-1 border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {/* Work Timeline Modal with Tabs */}
      {showTaskModal && selectedOrder && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center p-4 border-b">
              <h2 className="text-xl font-semibold">Customer Details - {selectedOrder.name}</h2>
              <button
                onClick={() => setShowTaskModal(false)}
                className="text-slate-500 hover:text-slate-700 text-2xl"
              >
                ✕
              </button>
            </div>

            {/* Tabs */}
            <div className="border-b">
              <div className="flex">
                <button
                  onClick={() => setActiveTab('chat')}
                  className={`flex-1 py-3 px-4 text-center font-medium ${
                    activeTab === 'chat'
                      ? 'border-b-2 border-blue-600 text-blue-600'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  Direct Chat
                </button>
                <button
                  onClick={() => setActiveTab('timeline')}
                  className={`flex-1 py-3 px-4 text-center font-medium ${
                    activeTab === 'timeline'
                      ? 'border-b-2 border-blue-600 text-blue-600'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  Work Timeline
                </button>
                <button
                  onClick={() => setActiveTab('price')}
                  className={`flex-1 py-3 px-4 text-center font-medium ${
                    activeTab === 'price'
                      ? 'border-b-2 border-blue-600 text-blue-600'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  Service Price
                </button>
              </div>
            </div>

            {/* Tab Content */}
            <div className="p-6">
              {activeTab === 'chat' && (
                <div>
                  <h3 className="text-lg font-semibold mb-4">Direct Chat</h3>
                  <div className="bg-slate-50 rounded-lg p-4 h-72 overflow-y-auto mb-4 space-y-3">
                    {chatMessages.length === 0 ? (
                      <p className="text-slate-500 text-center py-8">No messages yet</p>
                    ) : (
                      chatMessages.map((msg) => {
                        const isStaff = Number(msg.chat_from) !== Number(selectedOrder.customer_id);
                        return (
                          <div
                            key={msg.chat_id}
                            className={`flex ${isStaff ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${
                                isStaff
                                  ? 'bg-[#1E3A8A] text-white'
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
                  <form onSubmit={sendChatMessage} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Type Message ..."
                      value={chatMsg}
                      onChange={(e) => setChatMsg(e.target.value)}
                      className="flex-1 px-4 py-2 border border-slate-300 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={sendingChat}
                      className="btn-multicolor px-4 py-2 disabled:opacity-50"
                    >
                      {sendingChat ? 'Sending...' : 'Send'}
                    </button>
                  </form>
                </div>
              )}

              {activeTab === 'timeline' && (
                <div>
                  <h3 className="text-lg font-semibold mb-4">Work Timeline</h3>
                  <div className="mb-4">
                    <select
                      className="w-full px-4 py-2 border border-slate-300 rounded-lg"
                      value={selectedTaskId}
                      onChange={(e) => handleTaskSelect(e.target.value)}
                    >
                      <option value="">Select Task</option>
                      {tasks.map((t) => (
                        <option key={t.task_id} value={t.task_id}>
                          {t.task_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {!selectedTaskId ? (
                    <p className="text-slate-500 text-center py-8">
                      Select a task to view its work timeline
                    </p>
                  ) : taskTimeline.length === 0 ? (
                    <p className="text-slate-500 text-center py-8">No work updates for this task</p>
                  ) : (
                    <div className="space-y-3">
                      {taskTimeline.map((item) => {
                        const st = STATUS_BADGES[Number(item.status)] || STATUS_BADGES[0];
                        return (
                          <div
                            key={item.cwt_id || item.id}
                            className="border-l-2 border-slate-300 pl-4"
                          >
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${st.cls}`}
                            >
                              {st.label}
                            </span>
                            <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">
                              {item.work}
                            </p>
                            <p className="text-xs text-slate-500">
                              {item.username || 'System'} —{' '}
                              {item.date ? String(item.date).slice(0, 16) : ''}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'price' && (
                <div>
                  <h3 className="text-lg font-semibold mb-4">Service Price</h3>
                  {emiList.length === 0 ? (
                    <p className="text-slate-500 text-center py-8">No EMI records for this order</p>
                  ) : (
                    <div className="space-y-6">
                      {emiList.map((emi) => {
                        const unpaid = Number(emi.emi_unpaid_amount || 0);
                        return (
                          <div key={emi.emi_id} className="border border-slate-200 rounded-lg p-4">
                            <div className="flex justify-between mb-2">
                              <span className="text-slate-600">
                                <b>Total Amount:</b>
                                <br /> Rs. {emi.emi_total_amount}
                              </span>
                              <span className="text-slate-600">
                                <b>Paid Amount:</b>
                                <br />
                                <span className="text-green-600">Rs. {emi.emi_paid_amount}</span>
                              </span>
                            </div>
                            <hr />
                            <div className="flex justify-between mb-2">
                              <span className="text-slate-600">
                                <b>Unpaid Amount:</b>
                                <br /> {unpaid > 0 ? `Rs ${unpaid}` : 'No Pending Payment'}
                              </span>
                              <span className="text-slate-600">
                                <b>Next Due Date:</b>
                                <br />{' '}
                                {emi.emi_due_date
                                  ? String(emi.emi_due_date).split('T')[0]
                                  : 'Not required'}
                              </span>
                            </div>
                            {unpaid > 0 && (
                              <div className="pt-3 border-t mt-3">
                                <div className="grid grid-cols-2 gap-3 mb-3">
                                  <div>
                                    <label className="block text-sm text-slate-600 mb-1">
                                      Paid Amount
                                    </label>
                                    <input
                                      type="number"
                                      placeholder="Paid Amount"
                                      value={emiForm.paid_amount}
                                      onChange={(e) =>
                                        setEmiForm({ ...emiForm, paid_amount: e.target.value })
                                      }
                                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm text-slate-600 mb-1">
                                      Payment Screenshot
                                    </label>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) =>
                                        setEmiForm({
                                          ...emiForm,
                                          payment_screenshot: e.target.files?.[0] || null,
                                        })
                                      }
                                      className="w-full text-sm"
                                    />
                                  </div>
                                </div>
                                <button
                                  onClick={() => submitEmiPayment(emi)}
                                  disabled={payingEmi || !emiForm.paid_amount}
                                  className="btn-multicolor w-full py-2 disabled:opacity-50"
                                >
                                  {payingEmi ? 'Processing...' : 'Pay Now'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Payment Approval Modal */}
      {showPaymentModal && selectedOrder && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">Payment Details - {selectedOrder.name}</h2>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="text-slate-500 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="text-slate-600">
              <p>Order ID: {selectedOrder.orderID}</p>
              <p>Total Amount: Rs. {selectedOrder.emi_total_amount || 0}</p>
              <p>Paid Amount: Rs. {selectedOrder.emi_paid_amount || 0}</p>
              <p>Unpaid Amount: Rs. {selectedOrder.emi_unpaid_amount || 0}</p>
              <p>
                Status:{' '}
                {selectedOrder.is_approve === 0
                  ? 'Pending'
                  : selectedOrder.is_approve === 1
                    ? 'Approved'
                    : 'Rejected'}
              </p>

              {/* Payment records with screenshots */}
              <div className="mt-4">
                <h3 className="text-sm font-bold text-slate-800 mb-2">Payment Records</h3>
                {paymentsLoading ? (
                  <p className="text-xs text-slate-400">Loading payment records…</p>
                ) : !payments || (payments.emis.length === 0 && payments.dues.length === 0) ? (
                  <p className="text-xs text-slate-400">No payment records yet.</p>
                ) : (
                  <div className="space-y-3">
                    {/* EMI-level initial payment */}
                    {payments.emis.map((emi: any) =>
                      emi.payment_screenshot ? (
                        <div
                          key={`emi-${emi.emi_id}`}
                          className="border border-slate-200 rounded-lg p-3"
                        >
                          <p className="text-[11px] font-bold text-slate-500 uppercase mb-1">
                            Initial Payment — EMI #{emi.emi_id}
                          </p>
                          <p className="text-xs text-slate-600 mb-2">
                            Paid: Rs. {emi.emi_paid_amount || 0} · Total: Rs.{' '}
                            {emi.emi_total_amount || 0}
                            {emi.emi_due_date
                              ? ` · Due: ${String(emi.emi_due_date).split('T')[0]}`
                              : ''}
                          </p>
                          <ProofImage filename={emi.payment_screenshot} />
                        </div>
                      ) : null
                    )}
                    {/* Dues / subsequent payments */}
                    {payments.dues.map((due: any) => (
                      <div
                        key={`due-${due.cd_id}`}
                        className="border border-slate-200 rounded-lg p-3"
                      >
                        <p className="text-[11px] font-bold text-slate-500 uppercase mb-1">
                          Payment #{due.cd_id}
                          {due.is_approve === 1 && (
                            <span className="ml-2 text-emerald-600">(Approved)</span>
                          )}
                          {due.is_approve === 2 && (
                            <span className="ml-2 text-rose-600">(Rejected)</span>
                          )}
                        </p>
                        <p className="text-xs text-slate-600 mb-2">
                          Paid: Rs. {due.paid_amount || 0} · Unpaid: Rs. {due.unpaid_amount || 0} ·{' '}
                          {due.date ? String(due.date).split('T')[0] : ''}
                        </p>
                        {due.payment_screenshot ? (
                          <ProofImage filename={due.payment_screenshot} />
                        ) : (
                          <p className="text-[11px] text-slate-400">No screenshot</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Approve / Reject */}
              {selectedOrder.is_approve === 0 && (
                <div className="mt-5 flex gap-3">
                  <button
                    onClick={() => handleApprove('approve')}
                    disabled={approving}
                    className="px-6 py-2.5 text-sm font-bold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {approving ? 'Updating…' : 'Approve'}
                  </button>
                  <button
                    onClick={() => handleApprove('reject')}
                    disabled={approving}
                    className="px-6 py-2.5 text-sm font-bold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
                  >
                    {approving ? 'Updating…' : 'Reject'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
