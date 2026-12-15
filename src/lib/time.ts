/**
 * Africa/Nairobi time helpers.
 *
 * The database stores UTC ISO timestamps (see src/lib/visibility.ts). The owner
 * enters and reads times in Kenya time, which is UTC+03:00 all year round — the
 * country does not observe daylight saving. Keeping the conversion here means
 * the admin form, API and tests share one implementation.
 */

import { parsePublishAt } from './visibility';

/** Kenya is UTC+03:00 with no daylight saving. */
export const NAIROBI_OFFSET_MINUTES = 180;

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/**
 * Convert a `datetime-local` value (YYYY-MM-DDTHH:mm) entered as Nairobi time
 * into an ISO UTC timestamp, or null when it is missing or not a real time.
 *
 * The round-trip check rejects values such as 31 February, which `Date` would
 * otherwise silently roll into March.
 */
export function nairobiInputToUtc(value: string | null | undefined): string | null {
  if (!value) return null;

  const match = LOCAL_INPUT.exec(value.trim());
  if (!match) return null;

  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);

  if (year < 2000 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59) return null;

  const utcMilliseconds =
    Date.UTC(year, month - 1, day, hour, minute) - NAIROBI_OFFSET_MINUTES * 60 * 1000;
  const roundTrip = new Date(utcMilliseconds + NAIROBI_OFFSET_MINUTES * 60 * 1000);

  if (
    roundTrip.getUTCFullYear() !== year ||
    roundTrip.getUTCMonth() !== month - 1 ||
    roundTrip.getUTCDate() !== day ||
    roundTrip.getUTCHours() !== hour ||
    roundTrip.getUTCMinutes() !== minute
  ) {
    return null;
  }

  return new Date(utcMilliseconds).toISOString();
}

/**
 * Convert a stored UTC ISO timestamp into the value a `datetime-local` input
 * expects, expressed in Nairobi time. Returns an empty string when missing or
 * invalid so the input simply stays blank.
 */
export function utcToNairobiInput(value: string | null | undefined): string {
  const milliseconds = parsePublishAt(value);
  if (milliseconds === null) return '';

  const local = new Date(milliseconds + NAIROBI_OFFSET_MINUTES * 60 * 1000);
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(
    local.getUTCDate(),
  )}T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`;
}

/** Friendly Nairobi date and time for admin screens, for example "15 Dec 2026, 09:00". */
export function formatNairobi(value: string | null | undefined): string {
  const milliseconds = parsePublishAt(value);
  if (milliseconds === null) return '';

  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(milliseconds));
}
