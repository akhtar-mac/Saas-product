/** Server-side rules for whether a marketing post may leave this server. */

export type PostMode = 'needs_approval' | 'auto';

export const DEFAULT_OFF_CHANNELS = ['whatsapp', 'sms', 'email', 'paid'] as const;

export interface PostDecisionInput {
  /** Master switch. False means nothing is sent. */
  postingEnabled: boolean;
  /** Channel is turned on. WhatsApp, SMS, email, and paid start off. */
  channelEnabled: boolean;
  mode: PostMode;
  /** A person approved this draft. Ignored when mode is auto. */
  approved: boolean;
  now: Date;
  quietStart: string;
  quietEnd: string;
  postsInWindow: number;
  maxPostsInWindow: number;
  proposedSpend: number;
  spendCap: number;
}

export interface PostDecision {
  allow: boolean;
  reason: string;
}

export function parseClock(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return 0;
  const hours = Math.min(23, Number(match[1]));
  const minutes = Math.min(59, Number(match[2]));
  return hours * 60 + minutes;
}

export function istMinutes(now: Date): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

/** Quiet window may cross midnight, as 21:00–09:00 does. The end minute is outside the window. */
export function isQuietHours(now: Date, start: string, end: string): boolean {
  const { minutes } = istMinutes(now);
  const from = parseClock(start);
  const to = parseClock(end);
  if (from === to) return false;
  if (from < to) return minutes >= from && minutes < to;
  return minutes >= from || minutes < to;
}

export function isCoachMinute(now: Date): boolean {
  return istMinutes(now).minutes === 8 * 60;
}

export function evaluatePost(input: PostDecisionInput): PostDecision {
  if (!input.postingEnabled) {
    return { allow: false, reason: 'Master posting switch is off.' };
  }
  if (!input.channelEnabled) {
    return { allow: false, reason: 'This channel is off.' };
  }
  if (input.mode === 'needs_approval' && !input.approved) {
    return { allow: false, reason: 'This channel needs approval before anything is sent.' };
  }
  if (isQuietHours(input.now, input.quietStart, input.quietEnd)) {
    return { allow: false, reason: 'Inside IST quiet hours.' };
  }
  if (input.postsInWindow >= input.maxPostsInWindow) {
    return { allow: false, reason: 'Frequency cap reached for this channel.' };
  }
  if (input.proposedSpend > input.spendCap) {
    return {
      allow: false,
      reason: `Spend ${input.proposedSpend} is above the cap ${input.spendCap}.`,
    };
  }
  return { allow: true, reason: 'Allowed by the posting rules.' };
}
