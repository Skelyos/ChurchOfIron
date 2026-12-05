export function localEventInput(value: string): string {
  const date = new Date(value);
  const pad = (number: number, length = 2) => String(number).padStart(length, '0');
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

export function parseLocalEventInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, seconds = '0', fraction = ''] = match;
  const millis = Number(fraction.padEnd(3, '0'));
  const date = new Date(0);
  date.setFullYear(Number(year), Number(month) - 1, Number(day));
  date.setHours(Number(hour), Number(minute), Number(seconds), millis);
  if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 ||
      date.getDate() !== Number(day) || date.getHours() !== Number(hour) ||
      date.getMinutes() !== Number(minute) || date.getSeconds() !== Number(seconds) ||
      date.getMilliseconds() !== millis) return null;
  return date;
}

const HOUR_MS = 3600000;

/** Formats an instant as a wall-clock value in a fixed-offset server zone. */
export function serverEventInput(value: string, offsetHours: number): string {
  return new Date(Date.parse(value) + offsetHours * HOUR_MS).toISOString().slice(0, 23);
}

/** Parses a server wall-clock value without consulting the browser's time zone. */
export function parseServerEventInput(value: string, offsetHours: number): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, seconds = '0', fraction = ''] = match;
  const date = new Date(0);
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  date.setUTCHours(Number(hour), Number(minute), Number(seconds), Number(fraction.padEnd(3, '0')));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 ||
      date.getUTCDate() !== Number(day) || date.getUTCHours() !== Number(hour) ||
      date.getUTCMinutes() !== Number(minute) || date.getUTCSeconds() !== Number(seconds)) return null;
  return new Date(date.getTime() - offsetHours * HOUR_MS);
}

export function nextServerReset(start: string, resetHour: number): string | null {
  const date = parseServerEventInput(start, 0);
  if (!date) return null;
  const reset = new Date(date);
  reset.setUTCHours(resetHour, 0, 0, 0);
  if (reset.getTime() <= date.getTime()) reset.setUTCDate(reset.getUTCDate() + 1);
  if (reset.getUTCFullYear() > 9999) return null;
  return reset.toISOString().slice(0, 23);
}
