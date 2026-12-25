/**
 * East Africa Time (EAT / Uganda / Africa/Kampala / UTC+3) Date Utilities
 * Ensures consistent timezone conversions and date boundary calculations across all server modules.
 */

export const EAT_TIMEZONE = 'Africa/Kampala';

/**
 * Returns YYYY-MM-DD string according to East Africa Time (EAT) calendar date.
 */
export function getKampalaDateString(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: EAT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Returns current timestamp formatted in 12-hour or 24-hour East Africa Time.
 */
export function getKampalaTimeString(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: EAT_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(d);
}

/**
 * Returns today's date string (YYYY-MM-DD) in Uganda.
 */
export function getKampalaToday(): string {
  return getKampalaDateString(new Date());
}

/**
 * Returns yesterday's date string (YYYY-MM-DD) in Uganda.
 */
export function getKampalaYesterday(): string {
  return getKampalaDateString(new Date(Date.now() - 24 * 60 * 60 * 1000));
}

/**
 * Returns the next calendar date string (YYYY-MM-DD) using pure UTC date math
 * so it is immune to the server OS timezone.
 */
export function getNextDayString(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

/**
 * Converts a Date, ISO string, or epoch ms into a MySQL DATETIME string
 * (`YYYY-MM-DD HH:MM:SS`) in East Africa Time (EAT / Africa/Kampala).
 * Storing literal EAT DATETIME strings guarantees alignment with MySQL
 * session time_zone = '+03:00' and NOW().
 */
export function toKampalaDateTimeSQL(input: string | number | Date = new Date()): string {
  const d = input instanceof Date ? input : new Date(input);
  const valid = isNaN(d.getTime()) ? new Date() : d;

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: EAT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(valid);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}:${get('second')}`;
}
