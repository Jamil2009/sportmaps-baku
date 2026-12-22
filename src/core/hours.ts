/**
 * Opening hours → "open now?". Understands the OpenStreetMap style ("Mo-Sa 08:00-21:30; Su
 * 10:00-17:30", "24/7", "Mo-Su 09:00-13:00, 14:00-20:00") and what people type themselves in
 * Russian, Azerbaijani or English ("Пн-Сб 09:00-22:00", "Hər gün 07:00–23:00", "10:00-02:00").
 * Anything it can't read gives undefined: better no badge than a wrong one.
 */

/** Day words → 1 = Monday … 7 = Sunday. Longer words first, so "cümə axşamı" beats "cümə". */
const DAY_WORDS: [RegExp, number][] = [
  [/^(bazar ertəsi|b\.?\s?e\.?)$/i, 1],
  [/^(çərşənbə axşamı|ç\.?\s?a\.?)$/i, 2],
  [/^(cümə axşamı|c\.?\s?a\.?)$/i, 4],
  [/^(çərşənbə|ç\.?)$/i, 3],
  [/^(cümə|c\.?)$/i, 5],
  [/^(şənbə|ş\.?)$/i, 6],
  [/^(bazar|b\.?)$/i, 7],
  [/^(mo|mon|monday|пн|пон|понедельник)\.?$/i, 1],
  [/^(tu|tue|tues|tuesday|вт|вто|вторник)\.?$/i, 2],
  [/^(we|wed|wednesday|ср|сре|среда)\.?$/i, 3],
  [/^(th|thu|thur|thursday|чт|чет|четверг)\.?$/i, 4],
  [/^(fr|fri|friday|пт|пят|пятница)\.?$/i, 5],
  [/^(sa|sat|saturday|сб|суб|суббота)\.?$/i, 6],
  [/^(su|sun|sunday|вс|вос|воскресенье)\.?$/i, 7],
];

const DAY_TOKEN =
  'bazar ertəsi|çərşənbə axşamı|cümə axşamı|çərşənbə|cümə|şənbə|bazar|b\\.\\s?e\\.?|ç\\.\\s?a\\.?|c\\.\\s?a\\.?|ç\\.|c\\.|ş\\.|b\\.|' +
  'monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues|tue|wed|thur|thu|fri|sat|sun|mo|tu|we|th|fr|sa|su|' +
  'понедельник|вторник|среда|четверг|пятница|суббота|воскресенье|пн|вт|ср|чт|пт|сб|вс';

const ALL = [1, 2, 3, 4, 5, 6, 7];
const EVERY_DAY = /ежедневно|каждый день|без выходных|hər gün|həftənin hər günü|every ?day|daily/i;
const WEEKDAYS = /будни|по будням|iş günləri|weekdays/i;
const WEEKEND = /выходные|həftə ?sonu|weekends?/i;

export const dayOf = (word: string): number | undefined => DAY_WORDS.find(([re]) => re.test(word.trim()))?.[1];

/** "Пн-Пт, Сб" → [1,2,3,4,5,6]; also wraps ("Сб-Пн" → [6,7,1]). */
export function parseDays(text: string): number[] {
  if (EVERY_DAY.test(text)) return ALL;
  const days = new Set<number>();
  if (WEEKDAYS.test(text)) [1, 2, 3, 4, 5].forEach((d) => days.add(d));
  if (WEEKEND.test(text)) [6, 7].forEach((d) => days.add(d));
  const re = new RegExp(`(?<![\\p{L}])(${DAY_TOKEN})(?:\\s*[-–—]\\s*(${DAY_TOKEN}))?(?![\\p{L}])`, 'giu');
  for (const m of text.matchAll(re)) {
    const a = dayOf(m[1]!);
    const b = m[2] ? dayOf(m[2]) : undefined;
    if (!a) continue;
    if (!b) days.add(a);
    else for (let d = a, i = 0; i < 7; d = (d % 7) + 1, i++) {
      days.add(d);
      if (d === b) break;
    }
  }
  return [...days].sort((x, y) => x - y);
}

const TIME_RANGE = /(\d{1,2})[:.](\d{2})\s*(?:[-–—]|до|to|dək|qədər)\s*(\d{1,2})[:.](\d{2})/g;

/** Time ranges in minutes; an end at or before the start means "after midnight". */
export function parseRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(TIME_RANGE)) {
    const s = Number(m[1]) * 60 + Number(m[2]);
    let e = Number(m[3]) * 60 + Number(m[4]);
    if (s > 24 * 60 || e > 24 * 60) continue;
    if (e <= s) e += 24 * 60;
    out.push([s, e]);
  }
  return out;
}

/** Day → open intervals, or undefined if the text isn't opening hours we understand. */
export function parseHours(hours: string | undefined): Map<number, [number, number][]> | undefined {
  if (!hours?.trim()) return undefined;
  const text = hours.trim();
  const week = new Map<number, [number, number][]>();
  if (/^24\s*\/\s*7$|^24 saat$|^круглосуточно$|^00:00\s*[-–]\s*24:00$/i.test(text)) {
    ALL.forEach((d) => week.set(d, [[0, 24 * 60]]));
    return week;
  }
  // Rules are separated by ";" or line breaks, or by "," when a new day list starts.
  const rules = text.split(new RegExp(`;|\\n|,\\s*(?=(?:${DAY_TOKEN})(?![\\p{L}]))`, 'iu')).map((r) => r.trim()).filter(Boolean);
  let understood = false;
  for (const rule of rules) {
    const ranges = parseRanges(rule);
    const closed = /\b(off|closed)\b|выходной|закрыто|bağlıdır|istirahət/i.test(rule);
    const days = parseDays(rule.replace(TIME_RANGE, ' '));
    if (!ranges.length && !closed) continue;
    understood = true;
    // No days named ("10:00-23:00") means every day. A later rule overrides earlier ones.
    for (const d of days.length ? days : ALL) week.set(d, closed ? [] : ranges);
  }
  return understood ? week : undefined;
}

export type OpenStatus =
  | { open: true; allDay: boolean; until?: string }
  | { open: false; opensAt?: string };

/** Now on a Baku clock (UTC+4 all year), whatever the phone's time zone: read it with getHours() and getDay(). */
export const bakuNow = (now = new Date()): Date => new Date(now.getTime() + (now.getTimezoneOffset() + 240) * 60000);

/**
 * The week as [days, times] groups for showing in the reader's language; no times = closed.
 * Undefined if the text says more than days and times ("by appointment"): then show it as written.
 */
export function hoursTable(hours: string | undefined): [number[], string][] | undefined {
  const week = parseHours(hours);
  if (!week) return undefined;
  const rest = hours!
    .replace(TIME_RANGE, ' ')
    .replace(new RegExp(`(?<![\\p{L}])(${DAY_TOKEN}|off|closed|выходной|закрыто|bağlıdır|istirahət|saat)(?![\\p{L}])`, 'giu'), ' ')
    .replace(new RegExp(`${EVERY_DAY.source}|${WEEKDAYS.source}|${WEEKEND.source}|круглосуточно`, 'giu'), ' ')
    .replace(/24\s*\/\s*7|00:00\s*[-–]\s*24:00/g, ' ');
  if (/\p{L}/u.test(rest)) return undefined;
  const groups = new Map<string, number[]>();
  for (const d of ALL) {
    const text = (week.get(d) ?? []).map(([s, e]) => (e - s >= 1440 ? '24/7' : `${hhmm(s)}–${e === 1440 ? '24:00' : hhmm(e)}`)).join(', ');
    groups.set(text, [...(groups.get(text) ?? []), d]);
  }
  return [...groups].map(([text, days]) => [days, text]);
}

const hhmm = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export function openStatus(hours: string | undefined, now: Date): OpenStatus | undefined {
  const week = parseHours(hours);
  if (!week) return undefined;
  const day = ((now.getDay() + 6) % 7) + 1;
  const yesterday = day === 1 ? 7 : day - 1;
  const t = now.getHours() * 60 + now.getMinutes();
  // Yesterday's late evening running past midnight ("10:00-02:00").
  for (const [, e] of week.get(yesterday) ?? []) if (e > 1440 && t < e - 1440) return { open: true, allDay: false, until: hhmm(e) };
  const today = week.get(day) ?? [];
  for (const [s, e] of today) {
    if (s <= t && t < e) {
      if (s === 0 && e >= 1440) return { open: true, allDay: true };
      return { open: true, allDay: false, until: hhmm(e) };
    }
  }
  const next = today.map(([s]) => s).filter((s) => s > t).sort((a, b) => a - b)[0];
  return next !== undefined ? { open: false, opensAt: hhmm(next) } : { open: false };
}
