import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LATE_GRACE_MINUTES,
  countLeaveDays,
  ddmmyyyy,
  documentRecord,
  earlyLeaveMinutes,
  geofenceDecision,
  exitDateBeforeJoining,
  holidaySchema,
  hrProfileSchema,
  selfProfileSchema,
  isValidShiftStart,
  lateMinutes,
  leaveApplySchema,
  leaveBalanceCheck,
  markSchema,
  maskDocumentNumber,
  monthRange,
  parseWeeklyOffs,
  resolveStatus,
  SELF_FIELDS,
  shiftEndFor,
  shiftStartOptions,
  summarize,
  time12,
  todayBucket,
  todayIST,
  workedMinutes,
} from './hrms-core';
import { safePhotoName, sniffImage } from './staff-photos';

describe('shifts', () => {
  it('offers 08:30 to 10:30 every 15 minutes, 9 hours each, inside 08:30–19:30', () => {
    const o = shiftStartOptions();
    expect(o[0]).toBe('08:30');
    expect(o[o.length - 1]).toBe('10:30');
    expect(o).toHaveLength(9);
    expect(shiftEndFor('08:30')).toBe('17:30');
    expect(shiftEndFor('10:30')).toBe('19:30');
  });
  it('rejects starts outside the window or off the 15-minute grid', () => {
    expect(isValidShiftStart('09:30')).toBe(true);
    expect(isValidShiftStart('9:45')).toBe(true);
    expect(isValidShiftStart('08:15')).toBe(false);
    expect(isValidShiftStart('10:45')).toBe(false);
    expect(isValidShiftStart('09:10')).toBe(false);
    expect(isValidShiftStart('nonsense')).toBe(false);
  });
  it('formats 12-hour IST labels', () => {
    expect(time12('09:30')).toBe('09:30 am');
    expect(time12('18:30')).toBe('06:30 pm');
    expect(time12('12:00')).toBe('12:00 pm');
  });
});

describe('late minutes (own shift + grace)', () => {
  it('is 0 inside the grace period', () => {
    expect(lateMinutes('09:30', '09:30', 15)).toBe(0);
    expect(lateMinutes('09:30', '09:45', 15)).toBe(0);
  });
  it('counts from the shift start once past grace', () => {
    expect(lateMinutes('09:30', '09:46', 15)).toBe(16);
    expect(lateMinutes('10:00', '10:50', 15)).toBe(50);
  });
  it('uses each person’s own shift', () => {
    expect(lateMinutes('08:30', '09:00', 15)).toBe(30);
    expect(lateMinutes('10:30', '09:00', 15)).toBe(0);
  });
  it('defaults to a 30-minute grace period', () => {
    expect(DEFAULT_LATE_GRACE_MINUTES).toBe(30);
    expect(lateMinutes('09:30', '10:00')).toBe(0);
    expect(lateMinutes('09:30', '10:01')).toBe(31);
  });
  it('cannot tell without a shift or check-in', () => {
    expect(lateMinutes(null, '10:00')).toBeNull();
    expect(lateMinutes('09:30', null)).toBeNull();
  });
  it('turns present into late and back', () => {
    expect(resolveStatus('present', 20)).toEqual({ status: 'late', late_minutes: 20 });
    expect(resolveStatus('late', 0)).toEqual({ status: 'present', late_minutes: 0 });
    expect(resolveStatus('absent', null)).toEqual({ status: 'absent', late_minutes: null });
    expect(resolveStatus('present', null)).toEqual({ status: 'present', late_minutes: null });
  });
});

describe('leave day counting', () => {
  it('skips Sundays and holidays', () => {
    // 01-12-2026 is a Tuesday; 06-12-2026 a Sunday
    const r = countLeaveDays('2026-12-01', '2026-12-07', { holidays: new Set(['2026-12-03']) });
    expect(r.dates).toEqual(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-07']);
    expect(r.days).toBe(5);
  });
  it('respects custom weekly offs', () => {
    const r = countLeaveDays('2026-12-04', '2026-12-07', { weeklyOffs: ['Saturday', 'Sunday'] });
    expect(r.days).toBe(2);
  });
  it('counts a half day as 0.5', () => {
    expect(countLeaveDays('2026-12-01', '2026-12-01', { halfDay: true }).days).toBe(0.5);
    expect(countLeaveDays('2026-12-06', '2026-12-06', { halfDay: true }).days).toBe(0);
  });
  it('validates leave requests', () => {
    const ok = leaveApplySchema.safeParse({
      leave_type: 'CL',
      from_date: '2026-12-01',
      to_date: '2026-12-02',
      reason: 'Family function',
    });
    expect(ok.success).toBe(true);
    const back = leaveApplySchema.safeParse({
      leave_type: 'CL',
      from_date: '2026-12-03',
      to_date: '2026-12-02',
      reason: 'abc',
    });
    expect(back.success).toBe(false);
    const half = leaveApplySchema.safeParse({
      leave_type: 'SL',
      from_date: '2026-12-01',
      to_date: '2026-12-02',
      is_half_day: true,
      half_day_slot: 'first_half',
      reason: 'Doctor',
    });
    expect(half.success).toBe(false);
    const noslot = leaveApplySchema.safeParse({
      leave_type: 'SL',
      from_date: '2026-12-01',
      to_date: '2026-12-01',
      is_half_day: true,
      reason: 'Doctor',
    });
    expect(noslot.success).toBe(false);
    const badType = leaveApplySchema.safeParse({
      leave_type: 'XX',
      from_date: '2026-12-01',
      to_date: '2026-12-01',
      reason: 'Doctor',
    });
    expect(badType.success).toBe(false);
  });
});

describe('dates and summary', () => {
  it('formats DD-MM-YYYY and month ranges', () => {
    expect(ddmmyyyy('2026-11-25')).toBe('25-11-2026');
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthRange('2026-13')).toBeNull();
  });
  it('uses the IST calendar date', () => {
    expect(todayIST(new Date('2026-11-24T19:00:00Z'))).toBe('2026-11-25');
    expect(todayIST(new Date('2026-11-24T18:00:00Z'))).toBe('2026-11-24');
  });
  it('defaults weekly off to Sunday', () => {
    expect(parseWeeklyOffs(null)).toEqual(['Sunday']);
    expect(parseWeeklyOffs('saturday,Sunday')).toEqual(['Saturday', 'Sunday']);
    expect(parseWeeklyOffs('junk')).toEqual(['Sunday']);
  });
  it('summarises present-equivalent days', () => {
    const s = summarize([
      { date: 'a', status: 'present' },
      { date: 'b', status: 'late' },
      { date: 'c', status: 'half_day' },
      { date: 'd', status: 'absent' },
      { date: 'e', status: 'holiday' },
    ]);
    expect(s.present_days).toBe(2.5);
    expect(s.working_days_marked).toBe(4);
    expect(s.attendance_rate).toBe(62.5);
  });
});

describe('input validation', () => {
  it('validates attendance marks', () => {
    expect(
      markSchema.safeParse({
        user_source: 'users',
        user_id: 5,
        date: '2026-11-25',
        status: 'present',
        check_in: '09:40',
      }).success
    ).toBe(true);
    expect(
      markSchema.safeParse({
        user_source: 'users',
        user_id: 5,
        date: '2026-02-30',
        status: 'present',
      }).success
    ).toBe(false);
    expect(
      markSchema.safeParse({ user_source: 'x', user_id: 5, date: '2026-11-25', status: 'present' })
        .success
    ).toBe(false);
    expect(
      markSchema.safeParse({
        user_source: 'users',
        user_id: 5,
        date: '2026-11-25',
        status: 'present',
        check_in: '25:00',
      }).success
    ).toBe(false);
  });
  it('validates holidays and HR shift override', () => {
    expect(
      holidaySchema.safeParse({ holiday_date: '2026-12-25', title: 'Christmas' }).success
    ).toBe(true);
    expect(hrProfileSchema.safeParse({ shift_start: '11:00' }).success).toBe(false);
    expect(hrProfileSchema.safeParse({ shift_start: '10:00', shift_locked: true }).success).toBe(
      true
    );
    expect(hrProfileSchema.safeParse({ employee_code: 'DV 01' }).success).toBe(false);
  });
  it('accepts an optional exit date, including future notice-period dates', () => {
    expect(hrProfileSchema.safeParse({ exit_date: '2026-12-31' }).success).toBe(true);
    expect(hrProfileSchema.safeParse({ exit_date: '2027-03-15' }).success).toBe(true);
    expect(hrProfileSchema.safeParse({ exit_date: null }).success).toBe(true);
    expect(hrProfileSchema.safeParse({ exit_date: '' }).success).toBe(true);
    expect(hrProfileSchema.safeParse({ exit_date: '31-12-2026' }).success).toBe(false);
  });
  it('does not let staff change joining or exit dates on their own profile', () => {
    expect(selfProfileSchema.safeParse({ joining_date: '2026-01-01' }).success).toBe(true);
    expect(selfProfileSchema.parse({ joining_date: '2026-01-01', exit_date: '2026-06-01' })).toEqual(
      {}
    );
    expect(SELF_FIELDS).not.toContain('joining_date');
    expect(SELF_FIELDS).not.toContain('exit_date');
  });
  it('rejects an exit date earlier than the joining date', () => {
    expect(exitDateBeforeJoining('2026-04-01', '2026-03-31')).toBe(true);
    expect(exitDateBeforeJoining('2026-04-01', '2026-04-01')).toBe(false);
    expect(exitDateBeforeJoining('2026-04-01', '2027-01-15')).toBe(false);
    expect(exitDateBeforeJoining(null, '2026-04-01')).toBe(false);
    expect(exitDateBeforeJoining('2026-04-01', null)).toBe(false);
  });
});

describe('early leave and hours', () => {
  it('treats grace as a cut-off, then counts back to the shift end', () => {
    expect(earlyLeaveMinutes('18:30', '18:30', 30)).toBe(0);
    expect(earlyLeaveMinutes('18:30', '18:00', 30)).toBe(0);
    expect(earlyLeaveMinutes('18:30', '17:59', 30)).toBe(31);
    expect(earlyLeaveMinutes('18:30', '18:45', 30)).toBe(0);
  });
  it('handles an overnight shift', () => {
    expect(earlyLeaveMinutes('06:00', '05:50', 15, '22:00')).toBe(0);
    expect(earlyLeaveMinutes('06:00', '05:40', 15, '22:00')).toBe(20);
    expect(earlyLeaveMinutes('06:00', '23:00', 15, '22:00')).toBe(420);
  });
  it('cannot tell without an end or a check-out', () => {
    expect(earlyLeaveMinutes(null, '17:00', 15)).toBeNull();
    expect(earlyLeaveMinutes('18:30', null, 15)).toBeNull();
  });
  it('counts worked minutes, including overnight', () => {
    expect(workedMinutes('09:30', '18:30')).toBe(540);
    expect(workedMinutes('22:00', '06:00')).toBe(480);
    expect(workedMinutes('09:30', null)).toBeNull();
  });
});

describe('geofence', () => {
  const pune = { lat: 18.5204, lng: 73.8567, radiusMeters: 150 };
  it('allows a punch on the branch pin', () => {
    const r = geofenceDecision({ lat: 18.5204, lng: 73.8567, branch: pune, mode: 'block' });
    expect(r.inside).toBe(true);
    expect(r.outcome).toBe('allow');
    expect(r.distanceMeters).toBe(0);
  });
  it('blocks or flags a punch outside the radius', () => {
    const far = { lat: 18.5294, lng: 73.8567, branch: pune, mode: 'block' as const };
    const blocked = geofenceDecision(far);
    expect(blocked.inside).toBe(false);
    expect(blocked.outcome).toBe('block');
    expect(blocked.distanceMeters).toBeGreaterThan(150);
    expect(geofenceDecision({ ...far, mode: 'flag' }).outcome).toBe('flag');
  });
  it('skips the fence when it is off or the branch has no pin', () => {
    expect(geofenceDecision({ lat: 0, lng: 0, branch: pune, mode: 'off' })).toEqual({
      inside: null,
      distanceMeters: null,
      outcome: 'allow',
    });
    expect(geofenceDecision({ lat: 18.52, lng: 73.85, branch: null, mode: 'block' }).outcome).toBe(
      'allow'
    );
  });
});

describe('leave balance', () => {
  it('blocks a request that would exceed the remaining balance', () => {
    const over = leaveBalanceCheck({ allocated: 12, used: 10, pending: 1, requested: 2 });
    expect(over.ok).toBe(false);
    expect(over.remaining).toBe(1);
    expect(over.error).toMatch(/only 1 day/);
  });
  it('allows a request that fits, including a half day on the last half day', () => {
    expect(leaveBalanceCheck({ allocated: 12, used: 10, pending: 0, requested: 2 })).toEqual({
      ok: true,
      remaining: 0,
    });
    expect(leaveBalanceCheck({ allocated: 8, used: 7.5, pending: 0, requested: 0.5 })).toEqual({
      ok: true,
      remaining: 0,
    });
  });
  it('does not cap types with no quota', () => {
    expect(leaveBalanceCheck({ allocated: null, used: 40, pending: 3, requested: 5 })).toEqual({
      ok: true,
      remaining: null,
    });
  });
  it('rejects a zero-day request', () => {
    expect(leaveBalanceCheck({ allocated: 12, used: 0, pending: 0, requested: 0 }).ok).toBe(false);
  });
});

describe('document masking', () => {
  it('masks an Aadhaar-style number as XXXX-XXXX-1234', () => {
    expect(maskDocumentNumber('1234 1234 1234')).toBe('XXXX-XXXX-1234');
    expect(maskDocumentNumber('123412341234')).not.toContain('12341234');
  });
  it('masks a PAN and never returns the full value', () => {
    expect(maskDocumentNumber('ABCDE1234F')).toBe('XXXXXX234F');
    expect(maskDocumentNumber('ab cde 1234 f')).not.toContain('ABCDE');
  });
  it('stores a hash and a mask, not the number', () => {
    const raw = '999900001234';
    const rec = documentRecord(raw, 'pepper');
    expect(rec.masked).toBe('XXXX-XXXX-1234');
    expect(rec.last4).toBe('1234');
    expect(rec.hash).toMatch(/^[a-f0-9]{64}$/);
    expect(Object.values(rec).join(' ')).not.toContain(raw);
    expect(documentRecord(raw, 'pepper').hash).toBe(rec.hash);
    expect(documentRecord(raw, 'other-pepper').hash).not.toBe(rec.hash);
  });
});

describe('today board buckets', () => {
  it('separates in, out, late and leave', () => {
    expect(
      todayBucket({ status: 'present', checkIn: '09:30', checkOut: null, lateMinutes: 0 })
    ).toBe('in');
    expect(todayBucket({ status: 'late', checkIn: '10:10', checkOut: null, lateMinutes: 40 })).toBe(
      'late'
    );
    expect(
      todayBucket({ status: 'present', checkIn: '09:30', checkOut: '18:30', lateMinutes: 0 })
    ).toBe('out');
    expect(todayBucket({ status: 'leave', checkIn: null, checkOut: null, lateMinutes: null })).toBe(
      'leave'
    );
    expect(
      todayBucket({
        status: null,
        checkIn: null,
        checkOut: null,
        lateMinutes: null,
        suggested: 'holiday',
      })
    ).toBe('holiday');
  });
});

describe('photo checks', () => {
  it('sniffs real image bytes', () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('.jpg');
    expect(
      sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))
    ).toBe('.png');
    expect(sniffImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'binary'))).toBe('.webp');
    expect(sniffImage(Buffer.from('<?php echo 1; ?>....'))).toBeNull();
    expect(sniffImage(Buffer.from('%PDF-1.7 hello'))).toBeNull();
  });
  it('accepts only plain image file names', () => {
    expect(safePhotoName('sp-u5-1-ab12.jpg')).toBe('sp-u5-1-ab12.jpg');
    expect(safePhotoName('1736161367.jpg')).toBe('1736161367.jpg');
    expect(safePhotoName('../.env')).toBeNull();
    expect(safePhotoName('a/b.jpg')).toBeNull();
    expect(safePhotoName('x.php')).toBeNull();
    expect(safePhotoName('x.svg')).toBeNull();
  });
});
