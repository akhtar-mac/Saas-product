/** Calendar helpers in India time (Asia/Kolkata, UTC+05:30, no DST). */

const KOLKATA = 'Asia/Kolkata';

export function kolkataYmd(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: KOLKATA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function kolkataWeekday(date: Date = new Date()): number {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: KOLKATA,
    weekday: 'short',
  }).format(date);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[weekday] ?? 0;
}

export function startOfKolkataDay(ymd: string): Date {
  return new Date(`${ymd}T00:00:00+05:30`);
}

export function endOfKolkataDay(ymd: string): Date {
  return new Date(`${ymd}T23:59:59.999+05:30`);
}

function addDaysYmd(ymd: string, days: number): string {
  const start = startOfKolkataDay(ymd);
  const shifted = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
  return kolkataYmd(shifted);
}

export type DatePeriod = 'today' | 'week' | 'month' | 'custom' | 'all';

export function resolveKolkataRange(opts: {
  period?: string;
  from?: string;
  to?: string;
}): { from: Date | null; to: Date | null; period: DatePeriod; fromYmd: string | null; toYmd: string | null } {
  const rawPeriod = String(opts.period || '').toLowerCase();
  const today = kolkataYmd();

  if (rawPeriod === 'today') {
    return {
      period: 'today',
      from: startOfKolkataDay(today),
      to: endOfKolkataDay(today),
      fromYmd: today,
      toYmd: today,
    };
  }

  if (rawPeriod === 'week') {
    const weekday = kolkataWeekday();
    const daysFromMonday = weekday === 0 ? 6 : weekday - 1;
    const monday = addDaysYmd(today, -daysFromMonday);
    const sunday = addDaysYmd(monday, 6);
    return {
      period: 'week',
      from: startOfKolkataDay(monday),
      to: endOfKolkataDay(sunday),
      fromYmd: monday,
      toYmd: sunday,
    };
  }

  if (rawPeriod === 'month') {
    const [year, month] = today.split('-');
    const first = `${year}-${month}-01`;
    const nextMonth =
      Number(month) === 12
        ? `${Number(year) + 1}-01-01`
        : `${year}-${String(Number(month) + 1).padStart(2, '0')}-01`;
    const last = addDaysYmd(nextMonth, -1);
    return {
      period: 'month',
      from: startOfKolkataDay(first),
      to: endOfKolkataDay(last),
      fromYmd: first,
      toYmd: last,
    };
  }

  const fromYmd = opts.from && /^\d{4}-\d{2}-\d{2}$/.test(opts.from) ? opts.from : null;
  const toYmd = opts.to && /^\d{4}-\d{2}-\d{2}$/.test(opts.to) ? opts.to : null;
  if (fromYmd || toYmd || rawPeriod === 'custom') {
    return {
      period: 'custom',
      from: fromYmd ? startOfKolkataDay(fromYmd) : null,
      to: toYmd ? endOfKolkataDay(toYmd) : null,
      fromYmd,
      toYmd,
    };
  }

  return { period: 'all', from: null, to: null, fromYmd: null, toYmd: null };
}
