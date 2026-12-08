import { config } from './config.js';

/** Data locala (fus orar aplicatie) in format AAAA-LL-ZZ. */
export function localDate(d: Date = new Date(), tz = config.tz): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function localTime(d: Date, tz = config.tz): string {
  return new Intl.DateTimeFormat('ro-RO', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function utcDate(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Zile ramase in luna curenta (inclusiv azi). */
export function daysLeftInMonth(d: Date = new Date()): number {
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return last - d.getUTCDate() + 1;
}
