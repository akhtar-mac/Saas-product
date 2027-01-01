import React from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp, PieChart as PieIcon, BarChart3, Activity } from 'lucide-react';

/* ─── Real-data prop types (from /v1/crm/analytics) ─── */
export interface AnalyticsData {
  leadTrend: Record<string, number | string>[];
  brandLeads: Record<string, number>;
  taskStatus: Record<number, number>;
  salesVelocity: {
    day: string;
    'Calls Logged': number;
    'Quotations Sent': number;
    Payments: number;
  }[];
}

const BRAND_SERIES = [
  { key: 'etaxwala', name: 'ETaxwala', color: '#003A66' },
  { key: 'udyami', name: 'Udyami Kisan', color: '#059669' },
  { key: 'sahakar', name: 'Sahakar Samriddhi', color: '#D97706' },
];

const TASK_STATUS_LABELS: Record<number, string> = {
  1: '1. Not Started',
  2: '2. Work in Progress',
  3: '3. Pending Client',
  4: '4. Invoiced',
  5: '5. Completed',
  6: '6. Return Back',
  7: '7. Cancelled',
  8: '8. Fees Pending',
  9: '9. On Hold',
  10: '10. Delivered',
};
const TASK_FUNNEL_COLORS = [
  '#94a3b8',
  '#60a5fa',
  '#f59e0b',
  '#a78bfa',
  '#34d399',
  '#10b981',
  '#f87171',
  '#fbbf24',
  '#94a3b8',
  '#059669',
];

/* ─── Custom Tooltip ─── */
const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[150px]">
      <p className="font-bold text-slate-700 mb-1.5">{label}</p>
      {payload.map((p: any) => (
        <div key={p.name} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="w-2 h-2 rounded-full" style={{ background: p.color || p.fill }} />
            {p.name}
          </span>
          <span className="font-bold text-slate-800">{p.value?.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
};

/* ─── Weekly Lead Inflow by Brand ─── */
export function LeadAcquisitionChart({ data }: { data?: AnalyticsData | null }) {
  const trend = data?.leadTrend?.length
    ? data.leadTrend
    : [{ week: 'No data', etaxwala: 0, udyami: 0, sahakar: 0 }];
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display font-bold text-sm text-slate-800">Lead Acquisition Trends</h3>
          <p className="text-[10px] text-slate-400 mt-0.5">Weekly inflow across brands</p>
        </div>
        <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center">
          <TrendingUp className="w-4 h-4 text-brand-navy" />
        </div>
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={trend} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
          <defs>
            {BRAND_SERIES.map((s, i) => (
              <linearGradient key={s.key} id={`colorBrand${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={s.color} stopOpacity={0.25} />
                <stop offset="95%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis
            dataKey="week"
            tick={{ fontSize: 9, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          {BRAND_SERIES.map((s, i) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={2}
              fill={`url(#colorBrand${i})`}
            />
          ))}
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: '10px', paddingTop: '8px' }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ─── Multi-Brand Lead Donut ─── */
const RADIAN = Math.PI / 180;
const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text
      x={x}
      y={y}
      fill="white"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={10}
      fontWeight="bold"
    >
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

export function MultiBrandRevenueDonut({ data }: { data?: AnalyticsData | null }) {
  const pieData = BRAND_SERIES.map((s) => ({
    name: s.name,
    key: s.key,
    value: Number(data?.brandLeads?.[s.key] || 0),
    color: s.color,
  }));
  const total = pieData.reduce((a, b) => a + b.value, 0);
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display font-bold text-sm text-slate-800">
            Multi-Brand Lead Distribution
          </h3>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {total.toLocaleString('en-IN')} total leads across 3 brands
          </p>
        </div>
        <div className="w-8 h-8 rounded-xl bg-amber-50 flex items-center justify-center">
          <PieIcon className="w-4 h-4 text-brand-gold-dark" />
        </div>
      </div>
      <div className="flex items-center gap-4">
        <ResponsiveContainer width="55%" height={170}>
          <PieChart>
            <Pie
              data={pieData}
              cx="50%"
              cy="50%"
              innerRadius={45}
              outerRadius={75}
              dataKey="value"
              labelLine={false}
              label={renderCustomLabel}
            >
              {pieData.map((entry) => (
                <Cell key={entry.key} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: any) => [Number(value).toLocaleString() + ' leads', '']}
              contentStyle={{ fontSize: '11px', borderRadius: '10px', border: '1px solid #e2e8f0' }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="flex-1 space-y-2.5 text-xs">
          {pieData.map((d) => (
            <div key={d.key} className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ background: d.color }} />
              <div>
                <p className="font-semibold text-slate-700 leading-tight">{d.name}</p>
                <p className="text-slate-400 text-[10px]">{d.value.toLocaleString()} leads</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─── Operations Task Status Funnel ─── */
export function TaskFunnelChart({ data }: { data?: AnalyticsData | null }) {
  const statusMap = data?.taskStatus || {};
  const funnelData = Object.keys(TASK_STATUS_LABELS)
    .map(Number)
    .filter((s) => (statusMap[s] || 0) > 0)
    .map((s, i) => ({
      stage: TASK_STATUS_LABELS[s],
      tasks: statusMap[s],
      fill: TASK_FUNNEL_COLORS[(s - 1) % TASK_FUNNEL_COLORS.length] || '#94a3b8',
    }));
  const chartData = funnelData.length
    ? funnelData
    : [{ stage: 'No tasks', tasks: 0, fill: '#e2e8f0' }];
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display font-bold text-sm text-slate-800">
            Operations Task Pipeline
          </h3>
          <p className="text-[10px] text-slate-400 mt-0.5">Live task counts by pipeline stage</p>
        </div>
        <div className="w-8 h-8 rounded-xl bg-purple-50 flex items-center justify-center">
          <BarChart3 className="w-4 h-4 text-purple-600" />
        </div>
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 0, right: 20, left: 8, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
          <XAxis
            type="number"
            tick={{ fontSize: 9, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            dataKey="stage"
            type="category"
            tick={{ fontSize: 9, fill: '#64748b' }}
            axisLine={false}
            tickLine={false}
            width={120}
          />
          <Tooltip
            formatter={(value: any) => [value.toLocaleString() + ' tasks', 'Tasks']}
            contentStyle={{ fontSize: '11px', borderRadius: '10px', border: '1px solid #e2e8f0' }}
          />
          <Bar dataKey="tasks" radius={[0, 6, 6, 0]}>
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ─── Weekly Sales Velocity ─── */
export function SalesVelocityChart({ data }: { data?: AnalyticsData | null }) {
  const velocity = data?.salesVelocity?.length
    ? data.salesVelocity
    : [{ day: 'Mon', 'Calls Logged': 0, 'Quotations Sent': 0, Payments: 0 }];
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display font-bold text-sm text-slate-800">
            Sales Team Conversion Velocity
          </h3>
          <p className="text-[10px] text-slate-400 mt-0.5">Calls → Quotations → Orders this week</p>
        </div>
        <div className="w-8 h-8 rounded-xl bg-emerald-50 flex items-center justify-center">
          <Activity className="w-4 h-4 text-emerald-600" />
        </div>
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={velocity} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis
            dataKey="day"
            tick={{ fontSize: 9, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          <Line
            type="monotone"
            dataKey="Calls Logged"
            stroke="#003A66"
            strokeWidth={2.5}
            dot={{ r: 3, fill: '#003A66' }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="Quotations Sent"
            stroke="#D97706"
            strokeWidth={2.5}
            dot={{ r: 3, fill: '#D97706' }}
            activeDot={{ r: 5 }}
            strokeDasharray="5 3"
          />
          <Line
            type="monotone"
            dataKey="Payments"
            stroke="#059669"
            strokeWidth={2.5}
            dot={{ r: 3, fill: '#059669' }}
            activeDot={{ r: 5 }}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: '10px', paddingTop: '8px' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
