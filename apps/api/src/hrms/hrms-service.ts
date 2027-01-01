/** HRMS read models shared by My Profile, the HR desk and the old dashboard endpoints. */
import {
  ATTENDANCE_STATUSES,
  AttendanceStatus,
  addDays,
  countLeaveDays,
  ddmmyyyy,
  eachDate,
  monthRange,
  summarize,
  todayBucket,
  todayIST,
  weekdayOf,
  workedMinutes,
} from './hrms-core.js';
import {
  attendanceFor,
  attendanceOne,
  holidaysBetween,
  hrmsTables,
  leavesQuery,
  loadStaff,
  pkey,
  Principal,
  StaffRow,
} from './hrms-data.js';
import {
  branchFor,
  branchesForStaff,
  leaveAccount,
  latestPunchesOn,
  listNotifications,
  listShifts,
  notify,
  sessionView,
} from './hrms-suite.js';

export interface CalendarDay {
  date: string;
  weekday: string;
  status: AttendanceStatus | 'unmarked' | 'upcoming';
  /** true when filled from the holiday calendar / weekly off, not a saved mark */
  derived: boolean;
  holiday?: string | null;
  leave_type?: string | null;
  half_day_slot?: string | null;
  check_in?: string | null;
  check_out?: string | null;
  late_minutes?: number | null;
  remarks?: string | null;
  marked_by?: string | null;
}

/** One person's month: saved marks + holidays + weekly offs, newest rules first. */
export async function monthCalendar(staff: StaffRow, month: string) {
  const range = monthRange(month);
  if (!range) throw Object.assign(new Error('Month must be YYYY-MM'), { statusCode: 400 });
  const who: Principal = { source: staff.source, id: staff.id };
  const [records, holidays] = await Promise.all([
    attendanceFor(range.from, range.to, who),
    holidaysBetween(range.from, range.to),
  ]);
  const byDate = new Map(records.map((r) => [r.date, r]));
  const hol = new Map(holidays.map((h) => [h.holiday_date, h.title]));
  const today = todayIST();
  const days: CalendarDay[] = eachDate(range.from, range.to).map((d) => {
    const r = byDate.get(d);
    const weekday = weekdayOf(d);
    if (r) {
      return {
        date: d,
        weekday,
        status: r.status,
        derived: false,
        holiday: hol.get(d) ?? null,
        leave_type: r.leave_type,
        half_day_slot: r.half_day_slot,
        check_in: r.check_in,
        check_out: r.check_out,
        late_minutes: r.late_minutes,
        remarks: r.remarks,
        marked_by: r.marked_by_name,
      };
    }
    if (hol.has(d))
      return { date: d, weekday, status: 'holiday', derived: true, holiday: hol.get(d) };
    if (staff.weekly_off_days.includes(weekday))
      return { date: d, weekday, status: 'week_off', derived: true };
    return { date: d, weekday, status: d > today ? 'upcoming' : 'unmarked', derived: true };
  });
  const counted = days
    .filter((d) => (ATTENDANCE_STATUSES as readonly string[]).includes(d.status) && d.date <= today)
    .map((d) => ({ date: d.date, status: d.status as AttendanceStatus }));
  const sum = summarize(counted);
  const unmarked = days.filter((d) => d.status === 'unmarked').length;
  // Unmarked working days up to today count in the rate. Week offs, holidays,
  // and future days do not. One present day must not become 100%.
  const rateDays = sum.working_days_marked + unmarked;
  const attendance_rate = rateDays
    ? Math.round((sum.present_days / rateDays) * 1000) / 10
    : null;
  const late = days.filter((d) => d.status === 'late');
  const minutes = days.reduce((a, d) => a + (workedMinutes(d.check_in, d.check_out) || 0), 0);
  return {
    month,
    days,
    holidays,
    summary: {
      ...sum,
      attendance_rate,
      unmarked,
      late_days: late.length,
      late_minutes_total: late.reduce((a, d) => a + (d.late_minutes || 0), 0),
      hours: Math.round((minutes / 60) * 10) / 10,
    },
  };
}

/**
 * Leave used, pending and remaining per type for a year.
 * Quotas come from hr_leave_types (and a per-person override). When that table
 * is missing, `enforced` is false and nothing is blocked — the old "days used" view.
 */
export async function leaveUsedByType(who: Principal, year: number) {
  return leaveAccount(who, year);
}

/** Working days for a leave request, using the person's weekly offs + holiday calendar. */
export async function leaveDaysFor(staff: StaffRow, from: string, to: string, halfDay: boolean) {
  const hol = await holidaysBetween(from, to);
  return countLeaveDays(from, to, {
    halfDay,
    weeklyOffs: staff.weekly_off_days,
    holidays: new Set(hol.map((h) => h.holiday_date)),
  });
}

/** Today's company picture (HR overview, old /attendance and /workforce-summary). */
export async function overview(date: string = todayIST()) {
  const t = await hrmsTables();
  const staff = await loadStaff();
  const [records, holidaysToday, upcoming, pending, onLeave] = await Promise.all([
    attendanceFor(date, date),
    holidaysBetween(date, date),
    holidaysBetween(addDays(date, 1), addDays(date, 90)),
    leavesQuery({ status: 'pending' }),
    leavesQuery({ status: 'approved', from: date, to: date }),
  ]);
  const active = new Set(staff.map((s) => pkey({ source: s.source, id: s.id })));
  const todays = records.filter((r) => active.has(`${r.user_source}:${r.user_id}`));
  const counts: Record<string, number> = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s, 0]));
  for (const r of todays) counts[r.status] += 1;
  const weekday = weekdayOf(date);
  const offToday = staff.filter(
    (s) =>
      s.weekly_off_days.includes(weekday) &&
      !todays.some((r) => r.user_source === s.source && r.user_id === s.id)
  ).length;
  const isHoliday = holidaysToday.length > 0;
  const present = counts.present + counts.late + counts.wfh + counts.half_day;
  const expected = isHoliday ? 0 : staff.length - offToday;
  const byDept = new Map<string, { department: string; total: number; present: number }>();
  for (const s of staff) {
    const k = s.department || 'Other';
    if (!byDept.has(k)) byDept.set(k, { department: k, total: 0, present: 0 });
    const g = byDept.get(k)!;
    g.total += 1;
    const r = todays.find((x) => x.user_source === s.source && x.user_id === s.id);
    if (r && ['present', 'late', 'wfh', 'half_day'].includes(r.status)) g.present += 1;
  }
  return {
    tables_ready: t.all,
    tables: t,
    date,
    weekday,
    is_holiday: isHoliday,
    holiday: holidaysToday[0]?.title ?? null,
    total_staff: staff.length,
    expected_today: expected,
    marked: todays.length,
    unmarked: Math.max(
      0,
      expected - todays.filter((r) => r.status !== 'week_off' && r.status !== 'holiday').length
    ),
    counts,
    present_today: present,
    attendance_rate: expected ? Math.round((present / expected) * 1000) / 10 : null,
    with_shift: staff.filter((s) => !!s.shift_start).length,
    pending_leaves: pending.length,
    on_leave_today: onLeave.length,
    upcoming_holidays: upcoming.slice(0, 5),
    departments: [...byDept.values()].sort((a, b) => b.total - a.total),
  };
}

/** One in-app note if the previous working day has no punch. Deduped by date. */
export async function noteMissedPunch(staff: StaffRow) {
  const today = todayIST();
  const y = addDays(today, -1);
  if (staff.weekly_off_days.includes(weekdayOf(y))) return;
  const who: Principal = { source: staff.source, id: staff.id };
  const [hol, approved, rec] = await Promise.all([
    holidaysBetween(y, y),
    leavesQuery({ who, status: 'approved', from: y, to: y }),
    attendanceOne(who, y),
  ]);
  if (hol.length || approved.length) return;
  if (rec?.check_in) return;
  if (
    rec &&
    ['leave', 'holiday', 'week_off', 'present', 'late', 'wfh', 'half_day'].includes(rec.status)
  )
    return;
  await notify(who, {
    kind: 'missed_punch',
    title: 'Missed punch',
    body: `No check-in was recorded for ${ddmmyyyy(y)}.`,
    ref: y,
  });
}

/** Employee home: open session, month counts, leave balances, unread notes. */
export async function employeeHome(staff: StaffRow) {
  const today = todayIST();
  const month = today.slice(0, 7);
  const year = Number(today.slice(0, 4));
  const who: Principal = { source: staff.source, id: staff.id };
  await noteMissedPunch(staff);
  const [cal, balances, session, notes, branch, shifts] = await Promise.all([
    monthCalendar(staff, month),
    leaveAccount(who, year),
    sessionView(staff),
    listNotifications(who),
    branchFor(who),
    listShifts(),
  ]);
  const assigned = shifts.find(
    (sh) => sh.start_time === staff.shift_start && sh.end_time === staff.shift_end
  );
  return {
    today,
    session,
    shift: {
      name: assigned?.name ?? (staff.shift_start ? 'Your shift' : null),
      start: staff.shift_start,
      end: staff.shift_end,
      grace: staff.late_grace_minutes,
    },
    branch: branch
      ? {
          id: branch.id,
          name: branch.name,
          mode: branch.geofence_mode,
          radius_meters: branch.radius_meters,
        }
      : null,
    month: {
      label: month,
      present: cal.summary.counts.present,
      absent: cal.summary.counts.absent,
      late: cal.summary.counts.late,
      leave: cal.summary.counts.leave,
      half_day: cal.summary.counts.half_day,
      hours: cal.summary.hours,
      attendance_rate: cal.summary.attendance_rate,
    },
    balances,
    notifications: notes,
    unread: notes.filter((n) => !n.is_read).length,
    geocode_configured: ['nominatim', 'openstreetmap', 'google', 'google_maps'].includes(
      String(process.env.HRMS_GEOCODE_PROVIDER || '').toLowerCase()
    ),
  };
}

/** HR today board: in / out / late / on leave, with the latest punch address. */
export async function todayBoard(date: string = todayIST()) {
  const staff = await loadStaff();
  const weekday = weekdayOf(date);
  const [records, holidaysToday, onLeave, branchMap, punchMap] = await Promise.all([
    attendanceFor(date, date),
    holidaysBetween(date, date),
    leavesQuery({ status: 'approved', from: date, to: date }),
    branchesForStaff(),
    latestPunchesOn(date),
  ]);
  const holiday = holidaysToday[0]?.title ?? null;
  const rows: any[] = [];
  for (const s of staff) {
    const r = records.find((x) => x.user_source === s.source && x.user_id === s.id) || null;
    const leave = onLeave.find((l) => l.user_source === s.source && l.user_id === s.id);
    const suggested = r
      ? null
      : holiday
        ? 'holiday'
        : s.weekly_off_days.includes(weekday)
          ? 'week_off'
          : leave
            ? 'leave'
            : null;
    const bucket = todayBucket({
      status: r?.status ?? null,
      checkIn: r?.check_in ?? null,
      checkOut: r?.check_out ?? null,
      lateMinutes: r?.late_minutes ?? null,
      suggested: suggested as 'holiday' | 'week_off' | 'leave' | null,
    });
    const last = punchMap.get(pkey({ source: s.source, id: s.id })) || null;
    const branch = branchMap.get(pkey({ source: s.source, id: s.id }));
    rows.push({
      source: s.source,
      id: s.id,
      name: s.name,
      employee_code: s.employee_code,
      department: s.department,
      photo: s.photo,
      bucket,
      still_in: Boolean(r?.check_in && !r?.check_out),
      status: r?.status ?? null,
      check_in: r?.check_in ?? null,
      check_out: r?.check_out ?? null,
      late_minutes: r?.late_minutes ?? null,
      early_leave_minutes: last?.action === 'out' ? last.early_leave_minutes : null,
      address: last?.address ?? null,
      geofence_status: last?.geofence_status ?? null,
      branch: branch?.name ?? null,
      leave_type: leave?.leave_type ?? r?.leave_type ?? null,
    });
  }
  const count = (b: string) => rows.filter((r) => r.bucket === b).length;
  return {
    date,
    weekday,
    holiday,
    counts: {
      in: count('in'),
      out: count('out'),
      late: count('late'),
      leave: count('leave'),
      absent: count('absent'),
      unmarked: count('unmarked'),
    },
    rows,
  };
}
