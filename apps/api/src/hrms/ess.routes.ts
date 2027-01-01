/**
 * Employee self-service (own data only). Mounted at /v1/crm/profile/ess
 * so the existing "any signed-in staff" profile rule covers it.
 * Missing add-only tables return an empty payload or 503, never a crash.
 */
import { Router } from 'express';
import { z } from 'zod';
import {
  LEAVE_TYPES,
  STATUS_LABEL,
  lateMinutes,
  leaveApplySchema,
  monthRange,
  resolveStatus,
  time12,
  todayIST,
} from './hrms-core.js';
import {
  attendanceOne,
  hrmsTables,
  holidaysBetween,
  leavesQuery,
  loadOne,
  writeAttendance,
} from './hrms-data.js';
import { leaveDaysFor, monthCalendar } from './hrms-service.js';
import { audit, h, HttpError, Me, meOf, tablesMissing } from './hrms-http.js';
import {
  DOC_TYPES,
  cleanDeviceLabel,
  docTypeLabel,
  earlyMinutes,
  leaveBalanceDecision,
  punchDecision,
  readCoords,
  sessionFromPunches,
} from './attendance-core.js';
import { clientIpFromRequest, decidePunchLocation, officeNetworkStatus } from './office-network.js';
import {
  assertLeaveBalance,
  attendanceExtras,
  currentYear,
  documentFile,
  insertDocument,
  insertPunch,
  isDuplicate,
  leaveBalances,
  listBranches,
  listDocuments,
  listNotifications,
  listOfficeNetworks,
  markNotificationRead,
  markSelfPunch,
  notifyLeaveReviewers,
  notifyUser,
  punchesFor,
  readPunchPolicy,
  staffBranchId,
  unreadCount,
} from './attendance-data.js';
import { reverseGeocode } from './geocode.js';
import {
  removeStaffDocument,
  resolveStaffDocument,
  saveStaffDocument,
  staffDocUpload,
} from './staff-documents.js';

const router = Router();

async function mine(req: any) {
  const me = await meOf(req);
  const row = await loadOne(me.who);
  if (!row) throw new HttpError(404, 'Your staff record was not found.');
  return { me, row, who: me.who };
}

function clientIp(req: any): string | null {
  const ip = clientIpFromRequest(req);
  return ip ? ip.slice(0, 64) : null;
}

function istSlice(isoUtc: string): string {
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hh}:${mm}`;
}

function publicPunch(p: {
  punch_type: string;
  punched_at: string;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  address: string | null;
  address_fallback: boolean;
  inside_geofence: boolean | null;
  distance_m: number | null;
  late_minutes: number | null;
  early_minutes: number | null;
  device_label: string | null;
}) {
  return {
    type: p.punch_type,
    at: p.punched_at,
    time: time12(istSlice(p.punched_at)),
    lat: p.lat,
    lng: p.lng,
    accuracy_m: p.accuracy_m,
    address: p.address,
    address_fallback: p.address_fallback,
    inside_geofence: p.inside_geofence,
    distance_m: p.distance_m,
    late_minutes: p.late_minutes,
    early_minutes: p.early_minutes,
    device_label: p.device_label,
  };
}

router.get(
  '/dashboard',
  h(async (req, res) => {
    const { row, who } = await mine(req);
    const today = todayIST();
    const month = today.slice(0, 7);
    const extras = await attendanceExtras();
    const [policy, dayPunches, cal, balances, unread, branchId, networks, branches] =
      await Promise.all([
        readPunchPolicy(),
        punchesFor(who, today, today),
        monthCalendar(row, month).catch(() => null),
        leaveBalances(who, currentYear()),
        unreadCount(who),
        staffBranchId(who),
        listOfficeNetworks(),
        listBranches(true),
      ]);
    const officeNetwork = officeNetworkStatus(clientIp(req), networks, branches, branchId);
    const inn = dayPunches.find((p) => p.punch_type === 'in') || null;
    const out = dayPunches.find((p) => p.punch_type === 'out') || null;
    const session = sessionFromPunches(dayPunches.map((p) => ({ type: p.punch_type })));
    const counts = cal?.summary.counts;
    res.json({
      success: true,
      data: {
        today,
        profile: {
          name: row.name,
          employee_code: row.employee_code,
          department: row.department,
          designation: row.designation,
          work_location: row.work_location,
          photo: row.photo,
        },
        shift: {
          start: row.shift_start,
          end: row.shift_end,
          label: row.shift_start ? `${time12(row.shift_start)} – ${time12(row.shift_end)}` : null,
          grace_minutes: row.late_grace_minutes,
          branch_id: branchId,
        },
        session: {
          ...session,
          check_in_at: inn?.punched_at ?? null,
          check_out_at: out?.punched_at ?? null,
          check_in_time: inn ? time12(istSlice(inn.punched_at)) : null,
          check_out_time: out ? time12(istSlice(out.punched_at)) : null,
          late_minutes: inn?.late_minutes ?? null,
          early_minutes: out?.early_minutes ?? null,
          address: (out || inn)?.address ?? null,
          address_fallback: (out || inn)?.address_fallback ?? null,
        },
        policy,
        office_network: officeNetwork,
        month: cal
          ? {
              month,
              present: (counts?.present || 0) + (counts?.late || 0) + (counts?.wfh || 0),
              absent: counts?.absent || 0,
              leave: (counts?.leave || 0) + (counts?.half_day || 0),
              holiday: counts?.holiday || 0,
              half_day: counts?.half_day || 0,
              late: counts?.late || 0,
            }
          : null,
        leave_balances: balances.rows,
        quotas_ready: balances.quotas_ready,
        unread_notifications: unread,
        tables: { ...(await hrmsTables()), ...extras },
      },
    });
  })
);

router.get(
  '/geocode',
  h(async (req, res) => {
    await meOf(req);
    const parsed = readCoords(req.query.lat, req.query.lng, null);
    if (!parsed.ok || !parsed.coords) {
      throw new HttpError(400, parsed.ok ? 'Latitude and longitude are required.' : parsed.message);
    }
    const geo = await reverseGeocode(parsed.coords.lat, parsed.coords.lng);
    res.json({ success: true, data: geo });
  })
);

const punchBody = z.object({
  type: z.enum(['in', 'out']),
  lat: z.union([z.number(), z.string(), z.null()]).optional(),
  lng: z.union([z.number(), z.string(), z.null()]).optional(),
  accuracy: z.union([z.number(), z.string(), z.null()]).optional(),
  device_label: z.string().max(120).optional(),
});

router.post(
  '/punch',
  h(async (req, res) => {
    const { me, row, who } = await mine(req);
    if (!(await attendanceExtras()).punches) throw tablesMissing('Attendance punch');
    const body = punchBody.parse(req.body ?? {});
    const coords = readCoords(body.lat, body.lng, body.accuracy);
    if (!coords.ok) throw new HttpError(400, coords.message);
    const today = todayIST();
    const ip = clientIp(req);
    const [policy, existing, branches, assigned, networks] = await Promise.all([
      readPunchPolicy(),
      punchesFor(who, today, today),
      listBranches(true),
      staffBranchId(who),
      listOfficeNetworks(),
    ]);
    const fences = branches
      .filter((b) => Number.isFinite(b.lat) && Number.isFinite(b.lng))
      .map((b) => ({ id: b.id, name: b.name, lat: b.lat, lng: b.lng, radius_m: b.radius_m }));
    const location = decidePunchLocation({
      parsed: coords,
      clientIp: ip,
      networks,
      branches: fences,
      requireLocation: policy.require_location,
      enforceGeofence: policy.enforce_geofence,
      assignedBranchId: assigned,
    });
    if (!location.ok) throw new HttpError(400, location.message, location.code);
    const decision = punchDecision(
      {
        checkIn: existing.some((p) => p.punch_type === 'in'),
        checkOut: existing.some((p) => p.punch_type === 'out'),
      },
      body.type
    );
    if (!decision.ok) throw new HttpError(409, decision.message, 'PUNCH_NOT_ALLOWED');
    const fence = location.fence;
    const now = new Date();
    const hhmm = istSlice(now.toISOString());
    const inn = existing.find((p) => p.punch_type === 'in');
    const inTime = body.type === 'in' ? hhmm : inn ? istSlice(inn.punched_at) : null;
    const outTime = body.type === 'out' ? hhmm : null;
    const late = lateMinutes(row.shift_start, inTime, row.late_grace_minutes);
    const early =
      body.type === 'out' ? earlyMinutes(row.shift_end, outTime, row.late_grace_minutes) : null;
    let address: string | null = location.address;
    let addressFallback = true;
    if (location.coords) {
      const geo = await reverseGeocode(location.coords.lat, location.coords.lng);
      address = geo.address;
      addressFallback = geo.fallback;
    } else if (location.address) {
      addressFallback = false;
    }
    try {
      await insertPunch(who, {
        date: today,
        type: body.type,
        lat: location.coords?.lat ?? null,
        lng: location.coords?.lng ?? null,
        accuracy: location.storedAccuracy,
        address,
        address_fallback: addressFallback,
        ip,
        user_agent: String(req.headers['user-agent'] || '').slice(0, 400) || null,
        device_label: cleanDeviceLabel(body.device_label),
        inside_geofence: fence.applicable ? fence.inside : null,
        branch_id: fence.branch_id,
        distance_m: fence.distance_m,
        late_minutes: body.type === 'in' ? late : (inn?.late_minutes ?? null),
        early_minutes: early,
      });
    } catch (err) {
      if (isDuplicate(err))
        throw new HttpError(409, 'This punch was already recorded.', 'PUNCH_NOT_ALLOWED');
      throw err;
    }
    let sheet: 'updated' | 'kept' | 'skipped' = 'skipped';
    if ((await hrmsTables()).attendance) {
      const cur = await attendanceOne(who, today);
      const locked =
        cur &&
        (cur.source === 'hr_manual' || cur.source === 'leave_approved' || cur.source === 'holiday');
      if (locked) {
        sheet = 'kept';
      } else {
        const resolved = resolveStatus(late && late > 0 ? 'late' : 'present', late);
        await writeAttendance(
          who,
          today,
          {
            status: resolved.status,
            check_in: inTime,
            check_out: outTime,
            late_minutes: resolved.late_minutes,
            remarks:
              early && early > 0 ? `Left ${early} min before shift end` : (cur?.remarks ?? null),
            source: 'system',
          },
          { source: me.ctx.profile.source, id: me.ctx.profile.id, name: me.name }
        );
        await markSelfPunch(who, today);
        sheet = 'updated';
      }
    }
    audit(req, res, me, {
      module: 'Profile',
      action: body.type === 'in' ? 'attendance.punch_in' : 'attendance.punch_out',
      resource: 'hr_attendance_punches',
      summary: `${row.name} checked ${body.type === 'in' ? 'in' : 'out'} at ${time12(hhmm)} IST`,
      newState: {
        date: today,
        type: body.type,
        late_minutes: late,
        early_minutes: early,
        inside_geofence: fence.inside,
        via_office_network: location.viaOfficeNetwork,
        address_fallback: addressFallback,
        sheet,
      },
    });
    const punches = await punchesFor(who, today, today);
    res.status(201).json({
      success: true,
      data: {
        sheet,
        session: sessionFromPunches(punches.map((p) => ({ type: p.punch_type }))),
        punches: punches.map(publicPunch),
      },
    });
  })
);

router.get(
  '/attendance',
  h(async (req, res) => {
    const { row, who } = await mine(req);
    const month = String(req.query.month || todayIST().slice(0, 7));
    if (!monthRange(month)) throw new HttpError(400, 'Month must be YYYY-MM.');
    const cal = await monthCalendar(row, month);
    const range = monthRange(month)!;
    const punches = await punchesFor(who, range.from, range.to);
    const byDate = new Map<string, typeof punches>();
    for (const p of punches) {
      const list = byDate.get(p.punch_date) || [];
      list.push(p);
      byDate.set(p.punch_date, list);
    }
    res.json({
      success: true,
      data: {
        ...cal,
        status_labels: STATUS_LABEL,
        days: cal.days.map((d) => ({ ...d, punches: (byDate.get(d.date) || []).map(publicPunch) })),
        tables_ready: (await hrmsTables()).attendance,
        punches_ready: (await attendanceExtras()).punches,
      },
    });
  })
);

router.get(
  '/shift',
  h(async (req, res) => {
    const { row, who } = await mine(req);
    const branchId = await staffBranchId(who);
    const branches = await listBranches(true);
    const branch = branches.find((b) => b.id === branchId) || null;
    res.json({
      success: true,
      data: {
        start: row.shift_start,
        end: row.shift_end,
        label: row.shift_start ? `${time12(row.shift_start)} – ${time12(row.shift_end)}` : null,
        grace_minutes: row.late_grace_minutes,
        weekly_off_days: row.weekly_off_days,
        shift_locked: row.shift_locked,
        work_location: row.work_location,
        branch: branch ? { id: branch.id, name: branch.name, address: branch.address } : null,
        read_only: true,
        tables_ready: (await hrmsTables()).profiles,
      },
    });
  })
);

router.get(
  '/leaves',
  h(async (req, res) => {
    const { who } = await mine(req);
    const year = Number(req.query.year) || currentYear();
    const [requests, balances] = await Promise.all([
      leavesQuery({ who }),
      leaveBalances(who, year),
    ]);
    res.json({
      success: true,
      data: {
        year,
        requests,
        balances: balances.rows,
        quotas_ready: balances.quotas_ready,
        leave_types: LEAVE_TYPES,
        tables_ready: (await hrmsTables()).leaves,
      },
    });
  })
);

router.post(
  '/leave-preview',
  h(async (req, res) => {
    const { row, who } = await mine(req);
    const body = leaveApplySchema.parse(req.body ?? {});
    const { days } = await leaveDaysFor(
      row,
      body.from_date,
      body.to_date,
      Boolean(body.is_half_day)
    );
    const year = Number(body.from_date.slice(0, 4));
    const balances = await leaveBalances(who, year);
    const rowB = balances.rows.find((b) => b.key === body.leave_type);
    const decision = leaveBalanceDecision({
      leaveType: body.leave_type,
      unlimited: rowB?.unlimited,
      configured: balances.quotas_ready ? Boolean(rowB?.configured) : true,
      allocated: rowB?.allocated ?? null,
      approvedDays: rowB?.approved ?? 0,
      pendingDays: rowB?.pending ?? 0,
      requestedDays: days,
    });
    const enforced = balances.quotas_ready;
    res.json({
      success: true,
      data: {
        days,
        quotas_ready: balances.quotas_ready,
        balance: rowB || null,
        ok: days > 0 && (!enforced || decision.ok),
        message:
          days <= 0
            ? 'These dates are all week offs or holidays — no leave needed.'
            : enforced && !decision.ok
              ? decision.message
              : null,
      },
    });
  })
);

router.get(
  '/holidays',
  h(async (req, res) => {
    await meOf(req);
    const year = Number(req.query.year) || currentYear();
    if (!(await hrmsTables()).holidays) {
      return res.json({ success: true, data: [], tables_ready: false });
    }
    const from = todayIST();
    const all = await holidaysBetween(`${year}-01-01`, `${year}-12-31`);
    res.json({
      success: true,
      tables_ready: true,
      data: all,
      upcoming: all.filter((hday) => hday.holiday_date >= from),
    });
  })
);

router.get(
  '/notifications',
  h(async (req, res) => {
    const { who } = await mine(req);
    const items = await listNotifications(who);
    res.json({
      success: true,
      data: items,
      unread: items.filter((i) => i.unread).length,
      tables_ready: (await attendanceExtras()).notifications,
    });
  })
);

router.post(
  '/notifications/read',
  h(async (req, res) => {
    const { who } = await mine(req);
    const id = req.body?.id;
    if (id !== 'all' && !Number(id)) throw new HttpError(400, 'Pick a notification to mark read.');
    await markNotificationRead(who, id === 'all' ? 'all' : Number(id));
    res.json({ success: true, unread: await unreadCount(who) });
  })
);

router.get(
  '/documents',
  h(async (req, res) => {
    const { who } = await mine(req);
    res.json({
      success: true,
      data: await listDocuments(who),
      types: DOC_TYPES,
      tables_ready: (await attendanceExtras()).documents,
    });
  })
);

router.post(
  '/documents',
  (req, res, next) =>
    staffDocUpload.single('file')(req, res, (err: any) => {
      if (!err) return next();
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 5 MB.' : err.message;
      res.status(400).json({ success: false, error: msg });
    }),
  h(async (req, res) => {
    const { me, who } = await mine(req);
    if (!(await attendanceExtras()).documents) throw tablesMissing('Document wallet');
    const docType = String(req.body?.doc_type || '').trim();
    if (!['aadhaar', 'pan', 'offer_letter', 'induction', 'other'].includes(docType)) {
      throw new HttpError(400, 'Pick a document type.');
    }
    const number =
      String(req.body?.doc_number || '')
        .trim()
        .slice(0, 40) || null;
    let saved: { filename: string; mime: string; size: number } | null = null;
    try {
      saved = saveStaffDocument(req.file, who);
      const id = await insertDocument(
        who,
        {
          doc_type: docType,
          title: docTypeLabel(docType),
          doc_number: number,
          file_name: saved.filename,
          mime: saved.mime,
          size: saved.size,
        },
        { source: me.ctx.profile.source, id: me.ctx.profile.id }
      );
      audit(req, res, me, {
        module: 'Profile',
        action: 'document.upload',
        resource: 'hr_employee_documents',
        resourceId: id,
        summary: `Uploaded ${docTypeLabel(docType)}`,
      });
      const docs = await listDocuments(who);
      res.status(201).json({ success: true, data: docs.find((d) => d.id === id) || null });
    } catch (err) {
      if (saved) removeStaffDocument(saved.filename);
      throw err;
    }
  })
);

router.get(
  '/documents/:id/file',
  h(async (req, res) => {
    const { who } = await mine(req);
    const row = await documentFile(Number(req.params.id), who);
    if (!row?.file_name) throw new HttpError(404, 'Document not found.');
    const file = resolveStaffDocument(row.file_name);
    if (!file) throw new HttpError(404, 'The file is no longer on disk.');
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(file.fullPath);
  })
);

export async function afterLeaveApplied(
  me: Me,
  who: { source: 'users' | 'staff_users'; id: number },
  info: { id?: number; leave_type: string; days: number; from: string; to: string }
) {
  const label = LEAVE_TYPES.find((t) => t.key === info.leave_type)?.label || info.leave_type;
  try {
    await notifyUser(who, {
      kind: 'leave_submitted',
      title: 'Leave request sent',
      body: `${label} · ${info.from} to ${info.to} (${info.days} day(s)) is waiting for review.`,
      href: '/crm/me/leave',
      ref_type: 'leave',
      ref_id: info.id ?? null,
    });
    await notifyLeaveReviewers(who, {
      kind: 'leave_submitted',
      title: 'Leave request to review',
      body: `${me.name} applied for ${label} (${info.days} day(s)).`,
      href: '/crm/hr/leaves',
      ref_type: 'leave',
      ref_id: info.id ?? null,
    });
  } catch (err) {
    console.error('[hrms] notify leave', (err as any)?.message || err);
  }
}

export async function afterLeaveReviewed(
  who: { source: 'users' | 'staff_users'; id: number },
  info: { id: number; approved: boolean; leave_type: string; remark: string | null }
) {
  const label = LEAVE_TYPES.find((t) => t.key === info.leave_type)?.label || info.leave_type;
  try {
    await notifyUser(who, {
      kind: info.approved ? 'leave_approved' : 'leave_rejected',
      title: info.approved ? 'Leave approved' : 'Leave rejected',
      body: info.remark ? `${label}. ${info.remark}` : label,
      href: '/crm/me/leave',
      ref_type: 'leave',
      ref_id: info.id,
    });
  } catch (err) {
    console.error('[hrms] notify review', (err as any)?.message || err);
  }
}

export { assertLeaveBalance };
export default router;
