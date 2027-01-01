/**
 * HR side of GPS attendance: today's board, office geofence, punch CSV,
 * leave quotas and the document wallet. Mounted on the HRMS router.
 */
import { Router } from 'express';
import { z } from 'zod';
import {
  LEAVE_TYPE_KEYS,
  LEAVE_TYPES,
  ddmmyyyy,
  isISODate,
  monthRange,
  time12,
  todayIST,
} from './hrms-core.js';
import { isFranchisePartner, loadOne, loadStaff } from './hrms-data.js';
import { monthCalendar } from './hrms-service.js';
import { audit, h, HttpError, meOf, requirePerm, tablesMissing } from './hrms-http.js';
import { docTypeLabel } from './attendance-core.js';
import {
  assignStaffBranch,
  attendanceExtras,
  companyQuotaYear,
  currentYear,
  documentFile,
  insertDocument,
  knownDocType,
  listBranches,
  listDocuments,
  punchesFor,
  readPunchPolicy,
  saveAllocation,
  saveBranch,
  saveCompanyQuotas,
  staffBranchId,
  verifyDocument,
  writePunchPolicy,
} from './attendance-data.js';
import {
  removeStaffDocument,
  resolveStaffDocument,
  saveStaffDocument,
  staffDocUpload,
} from './staff-documents.js';

const router = Router();
const VIEW = ['hr:attendance_view', 'hr:attendance_manage'];

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? '' : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function istTime(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return time12(`${hh}:${mm}`);
}

router.get(
  '/attendance/board',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, ...VIEW);
    const date = isISODate(req.query.date) ? (req.query.date as string) : todayIST();
    const extras = await attendanceExtras();
    if (!extras.punches) {
      return res.json({
        success: true,
        data: { date, rows: [], tables_ready: false, offices: [], policy: await readPunchPolicy() },
      });
    }
    const [staff, punches, offices, policy] = await Promise.all([
      loadStaff(),
      punchesFor(null, date, date),
      listBranches(false),
      readPunchPolicy(),
    ]);
    const byPerson = new Map<string, typeof punches>();
    for (const p of punches) {
      const k = `${p.user_source}:${p.user_id}`;
      const list = byPerson.get(k) || [];
      list.push(p);
      byPerson.set(k, list);
    }
    const q = String(req.query.search || '')
      .trim()
      .toLowerCase();
    const rows = staff
      .filter(
        (person) =>
          !isFranchisePartner(person) &&
          (!q ||
            person.name.toLowerCase().includes(q) ||
            (person.employee_code || '').toLowerCase().includes(q) ||
            (person.department || '').toLowerCase().includes(q))
      )
      .map((person) => {
        const list = byPerson.get(`${person.source}:${person.id}`) || [];
        const inn = list.find((p) => p.punch_type === 'in') || null;
        const out = list.find((p) => p.punch_type === 'out') || null;
        const loc = out || inn;
        return {
          source: person.source,
          id: person.id,
          name: person.name,
          employee_code: person.employee_code,
          department: person.department,
          designation: person.designation,
          shift: person.shift_start
            ? `${time12(person.shift_start)} – ${time12(person.shift_end)}`
            : null,
          state: !inn ? 'not_checked_in' : out ? 'checked_out' : 'present',
          check_in: inn ? istTime(inn.punched_at) : null,
          check_out: out ? istTime(out.punched_at) : null,
          late_minutes: inn?.late_minutes ?? null,
          early_minutes: out?.early_minutes ?? null,
          lat: loc?.lat ?? null,
          lng: loc?.lng ?? null,
          accuracy_m: loc?.accuracy_m ?? null,
          address: loc?.address ?? null,
          address_fallback: loc?.address_fallback ?? null,
          inside_geofence: loc?.inside_geofence ?? null,
          distance_m: loc?.distance_m ?? null,
          device_label: loc?.device_label ?? null,
        };
      });
    res.json({
      success: true,
      data: {
        date,
        rows,
        offices,
        policy,
        tables_ready: true,
        can_manage: me.ctx.has('hr:attendance_manage'),
      },
    });
  })
);

router.get(
  '/attendance/report',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, ...VIEW);
    const source = req.query.user_source;
    const id = Number(req.query.user_id);
    const month = String(req.query.month || todayIST().slice(0, 7));
    const range = monthRange(month);
    if ((source !== 'users' && source !== 'staff_users') || !id) {
      throw new HttpError(400, 'Pick a staff member.');
    }
    if (!range) throw new HttpError(400, 'Month must be YYYY-MM.');
    const who = { source, id } as const;
    const staff = await loadOne(who);
    if (!staff) throw new HttpError(404, 'Staff member not found.');
    const [cal, punches] = await Promise.all([
      monthCalendar(staff, month),
      punchesFor(who, range.from, range.to),
    ]);
    const byDate = new Map<string, typeof punches>();
    for (const punch of punches) {
      const list = byDate.get(punch.punch_date) || [];
      list.push(punch);
      byDate.set(punch.punch_date, list);
    }
    res.json({
      success: true,
      data: {
        month,
        person: {
          source: staff.source,
          id: staff.id,
          name: staff.name,
          employee_code: staff.employee_code,
          department: staff.department,
        },
        days: cal.days.map((day) => ({
          date: day.date,
          status: day.status,
          check_in: day.check_in,
          check_out: day.check_out,
          late_minutes: day.late_minutes ?? null,
          punches: (byDate.get(day.date) || []).map((punch) => ({
            type: punch.punch_type,
            time: istTime(punch.punched_at),
            lat: punch.lat,
            lng: punch.lng,
            accuracy_m: punch.accuracy_m,
            address: punch.address,
            address_fallback: punch.address_fallback,
          })),
        })),
        punches_ready: (await attendanceExtras()).punches,
      },
    });
  })
);

router.get(
  '/attendance/punches/export',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, ...VIEW);
    const month = String(req.query.month || todayIST().slice(0, 7));
    const range = monthRange(month);
    if (!range) throw new HttpError(400, 'Month must be YYYY-MM.');
    if (!(await attendanceExtras()).punches) throw tablesMissing('Punch export');
    const [staff, punches] = await Promise.all([
      loadStaff({ includeInactive: true }).then((list) =>
        list.filter((s) => !isFranchisePartner(s))
      ),
      punchesFor(null, range.from, range.to),
    ]);
    const people = new Map(staff.map((person) => [`${person.source}:${person.id}`, person]));
    const head = [
      'Date',
      'Employee code',
      'Name',
      'Department',
      'Punch',
      'Time (IST)',
      'Late minutes',
      'Early minutes',
      'Latitude',
      'Longitude',
      'Accuracy (m)',
      'Address',
      'Inside geofence',
      'Distance (m)',
      'Device',
      'IP',
    ];
    const lines = [head.map(csvCell).join(',')];
    for (const p of punches) {
      const person = people.get(`${p.user_source}:${p.user_id}`);
      lines.push(
        [
          ddmmyyyy(p.punch_date),
          person?.employee_code || '',
          person?.name || '',
          person?.department || '',
          p.punch_type === 'in' ? 'Check in' : 'Check out',
          istTime(p.punched_at),
          p.late_minutes ?? '',
          p.early_minutes ?? '',
          p.lat ?? '',
          p.lng ?? '',
          p.accuracy_m ?? '',
          p.address || '',
          p.inside_geofence == null ? '' : p.inside_geofence ? 'Yes' : 'No',
          p.distance_m ?? '',
          p.device_label || '',
          p.ip || '',
        ]
          .map(csvCell)
          .join(',')
      );
    }
    audit(req, res, me, {
      module: 'HR',
      action: 'attendance.punch_export',
      resource: 'hr_attendance_punches',
      summary: `Exported GPS punches for ${month} (${punches.length} rows)`,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="attendance-punches-${month}.csv"`);
    res.send('\uFEFF' + lines.join('\n'));
  })
);

router.get(
  '/attendance/settings',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, ...VIEW, 'hr:employees_manage');
    res.json({ success: true, data: await readPunchPolicy() });
  })
);

router.put(
  '/attendance/settings',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:attendance_manage');
    if (!(await attendanceExtras()).settings) throw tablesMissing('Attendance settings');
    const require_location = Boolean(req.body?.require_location);
    const enforce_geofence = Boolean(req.body?.enforce_geofence);
    await writePunchPolicy({ require_location, enforce_geofence }, me.who);
    audit(req, res, me, {
      module: 'HR',
      action: 'attendance.settings',
      resource: 'hr_attendance_settings',
      summary: `Punch rules: location ${require_location ? 'required' : 'optional'}, geofence ${enforce_geofence ? 'enforced' : 'recorded only'}`,
      newState: { require_location, enforce_geofence },
    });
    res.json({ success: true, data: await readPunchPolicy() });
  })
);

const branchBody = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2).max(120),
  address: z.union([z.string().trim().max(300), z.null()]).optional(),
  lat: z.union([z.null(), z.coerce.number().gte(-90).lte(90)]).optional(),
  lng: z.union([z.null(), z.coerce.number().gte(-180).lte(180)]).optional(),
  radius_m: z.coerce.number().int().min(20).max(50000),
  is_active: z.boolean().optional().default(true),
});

router.get(
  '/offices',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, ...VIEW, 'hr:employees_manage');
    res.json({
      success: true,
      data: await listBranches(false),
      tables_ready: (await attendanceExtras()).branches,
    });
  })
);

router.post(
  '/offices',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:attendance_manage', 'hr:employees_manage');
    if (!(await attendanceExtras()).branches) throw tablesMissing('Office locations');
    const body = branchBody.parse(req.body ?? {});
    const id = await saveBranch(
      {
        name: body.name,
        address: body.address ?? null,
        lat: body.lat ?? null,
        lng: body.lng ?? null,
        radius_m: body.radius_m,
        is_active: body.is_active,
      },
      me.who
    );
    audit(req, res, me, {
      module: 'HR',
      action: 'office.create',
      resource: 'hr_office_branches',
      resourceId: id,
      summary: `Added office ${body.name} (${body.radius_m} m)`,
    });
    res
      .status(201)
      .json({ success: true, data: (await listBranches(false)).find((b) => b.id === id) });
  })
);

router.patch(
  '/offices/:id',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:attendance_manage', 'hr:employees_manage');
    if (!(await attendanceExtras()).branches) throw tablesMissing('Office locations');
    const id = Number(req.params.id);
    const existing = (await listBranches(false)).find((b) => b.id === id);
    if (!existing) throw new HttpError(404, 'Office not found.');
    const body = branchBody.parse({ ...req.body, id });
    await saveBranch(
      {
        id,
        name: body.name,
        address: body.address ?? null,
        lat: body.lat ?? null,
        lng: body.lng ?? null,
        radius_m: body.radius_m,
        is_active: body.is_active,
      },
      me.who
    );
    audit(req, res, me, {
      module: 'HR',
      action: 'office.update',
      resource: 'hr_office_branches',
      resourceId: id,
      summary: `Updated office ${body.name}`,
      newState: { is_active: body.is_active, radius_m: body.radius_m },
    });
    res.json({ success: true, data: (await listBranches(false)).find((b) => b.id === id) });
  })
);

router.put(
  '/staff-branch',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:attendance_manage', 'hr:employees_manage');
    if (!(await attendanceExtras()).staffBranches) throw tablesMissing('Office assignment');
    const source = req.body?.user_source;
    const id = Number(req.body?.user_id);
    const branchId =
      req.body?.branch_id == null || req.body?.branch_id === '' ? null : Number(req.body.branch_id);
    if ((source !== 'users' && source !== 'staff_users') || !id) {
      throw new HttpError(400, 'Pick a staff member.');
    }
    if (branchId != null && !(await listBranches(false)).some((b) => b.id === branchId)) {
      throw new HttpError(400, 'That office does not exist.');
    }
    await assignStaffBranch({ source, id }, branchId);
    audit(req, res, me, {
      module: 'HR',
      action: 'office.assign',
      resource: 'hr_staff_branches',
      summary: branchId
        ? `Assigned staff ${source}:${id} to office #${branchId}`
        : `Cleared the office assignment for ${source}:${id}`,
    });
    res.json({ success: true, data: { branch_id: await staffBranchId({ source, id }) } });
  })
);

router.get(
  '/leave-quotas',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:leaves_approve', 'hr:employees_manage');
    const year = Number(req.query.year) || currentYear();
    const saved = await companyQuotaYear(year);
    const byType = new Map(saved.map((r) => [r.leave_type, r]));
    res.json({
      success: true,
      data: {
        year,
        tables_ready: (await attendanceExtras()).quotas,
        types: LEAVE_TYPES.map((t) => ({
          key: t.key,
          label: t.label,
          allocated: byType.get(t.key)?.allocated ?? null,
          unlimited: t.key === 'LWP' || Boolean(byType.get(t.key)?.unlimited),
          configured: t.key === 'LWP' || byType.has(t.key),
        })),
      },
    });
  })
);

router.put(
  '/leave-quotas',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:leaves_approve');
    if (!(await attendanceExtras()).quotas) throw tablesMissing('Leave quotas');
    const year = Number(req.body?.year) || currentYear();
    if (year < 2000 || year > 2100) throw new HttpError(400, 'Year looks wrong.');
    const items = z
      .array(
        z.object({
          leave_type: z.string().refine((v) => LEAVE_TYPE_KEYS.includes(v), 'Unknown leave type'),
          allocated: z.coerce.number().min(0).max(366),
          unlimited: z.boolean().optional().default(false),
        })
      )
      .min(1)
      .parse(req.body?.items ?? []);
    await saveCompanyQuotas(year, items, me.who);
    audit(req, res, me, {
      module: 'HR',
      action: 'leave.quotas',
      resource: 'hr_leave_quotas',
      summary: `Updated leave quotas for ${year}`,
      newState: items,
    });
    res.json({ success: true });
  })
);

router.put(
  '/leave-quotas/allocation',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:leaves_approve');
    if (!(await attendanceExtras()).allocations) throw tablesMissing('Leave allocations');
    const source = req.body?.user_source;
    const id = Number(req.body?.user_id);
    const leave_type = String(req.body?.leave_type || '');
    const year = Number(req.body?.year) || currentYear();
    if ((source !== 'users' && source !== 'staff_users') || !id) {
      throw new HttpError(400, 'Pick a staff member.');
    }
    if (!LEAVE_TYPE_KEYS.includes(leave_type)) throw new HttpError(400, 'Unknown leave type.');
    const clear = req.body?.allocated === null || req.body?.allocated === '';
    const allocated = clear ? null : Number(req.body?.allocated);
    if (allocated != null && (!Number.isFinite(allocated) || allocated < 0 || allocated > 366)) {
      throw new HttpError(400, 'Allocation must be between 0 and 366 days.');
    }
    await saveAllocation({ source, id }, leave_type, year, allocated, me.who);
    audit(req, res, me, {
      module: 'HR',
      action: 'leave.allocation',
      resource: 'hr_leave_allocations',
      summary: clear
        ? `Cleared ${leave_type} allocation for ${source}:${id} in ${year}`
        : `Set ${leave_type} allocation for ${source}:${id} in ${year} to ${allocated}`,
    });
    res.json({ success: true });
  })
);

router.get(
  '/documents',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:employees_manage');
    const docs = await listDocuments();
    const staff = await loadStaff({ includeInactive: true });
    const people = new Map(staff.map((person) => [`${person.source}:${person.id}`, person]));
    res.json({
      success: true,
      tables_ready: (await attendanceExtras()).documents,
      data: docs.map((d) => {
        const person = people.get(`${d.user_source}:${d.user_id}`);
        return {
          ...d,
          name: person?.name || null,
          employee_code: person?.employee_code || null,
          department: person?.department || null,
        };
      }),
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
    const me = await meOf(req);
    requirePerm(me, 'hr:employees_manage');
    if (!(await attendanceExtras()).documents) throw tablesMissing('Document wallet');
    const source = req.body?.user_source;
    const id = Number(req.body?.user_id);
    const docType = String(req.body?.doc_type || '');
    if ((source !== 'users' && source !== 'staff_users') || !id) {
      throw new HttpError(400, 'Pick a staff member.');
    }
    if (!knownDocType(docType)) throw new HttpError(400, 'Pick a document type.');
    const number =
      String(req.body?.doc_number || '')
        .trim()
        .slice(0, 40) || null;
    let saved: { filename: string; mime: string; size: number } | null = null;
    try {
      saved = saveStaffDocument(req.file, { source, id });
      const docId = await insertDocument(
        { source, id },
        {
          doc_type: docType,
          title: docTypeLabel(docType),
          doc_number: number,
          file_name: saved.filename,
          mime: saved.mime,
          size: saved.size,
        },
        me.who
      );
      audit(req, res, me, {
        module: 'HR',
        action: 'document.upload',
        resource: 'hr_employee_documents',
        resourceId: docId,
        summary: `Uploaded ${docTypeLabel(docType)} for ${source}:${id}`,
      });
      res.status(201).json({ success: true, data: { id: docId } });
    } catch (err) {
      if (saved) removeStaffDocument(saved.filename);
      throw err;
    }
  })
);

router.post(
  '/documents/:id/verify',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:employees_manage');
    if (!(await attendanceExtras()).documents) throw tablesMissing('Document wallet');
    const id = Number(req.params.id);
    const ok = await verifyDocument(id, me.who, me.name);
    if (!ok) throw new HttpError(409, 'This document is already verified or was not found.');
    audit(req, res, me, {
      module: 'HR',
      action: 'document.verify',
      resource: 'hr_employee_documents',
      resourceId: id,
      summary: `Verified document #${id}`,
    });
    res.json({ success: true });
  })
);

router.get(
  '/documents/:id/file',
  h(async (req, res) => {
    const me = await meOf(req);
    requirePerm(me, 'hr:employees_manage');
    const row = await documentFile(Number(req.params.id));
    if (!row?.file_name) throw new HttpError(404, 'Document not found.');
    const file = resolveStaffDocument(row.file_name);
    if (!file) throw new HttpError(404, 'The file is no longer on disk.');
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(file.fullPath);
  })
);

export default router;
