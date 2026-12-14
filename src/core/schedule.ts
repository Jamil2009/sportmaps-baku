import type { Lang, Section, Session, SportId, Venue } from './types';

/** 1 = Monday … 7 = Sunday. */
export const weekday = (d: Date) => ((d.getDay() + 6) % 7) + 1;

const FALLBACK: Record<Lang, string[]> = {
  az: ['B.e.', 'Ç.a.', 'Ç.', 'C.a.', 'C.', 'Ş.', 'B.'],
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  zh: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
};

/** Short weekday names, Monday first. */
export const dayNames = (lang: Lang): string[] => FALLBACK[lang];

/** [1,3,5] → "Пн, Ср, Пт"; [1,2,3,4,5] → "Пн–Пт"; all seven → everyDay. */
export function formatDays(days: number[], lang: Lang, everyDay: string): string {
  const d = [...new Set(days)].filter((x) => x >= 1 && x <= 7).sort((a, b) => a - b);
  if (d.length === 7) return everyDay;
  const names = dayNames(lang);
  const parts: string[] = [];
  for (let i = 0; i < d.length; ) {
    let j = i;
    while (j + 1 < d.length && d[j + 1] === d[j]! + 1) j++;
    const from = names[d[i]! - 1]!;
    const to = names[d[j]! - 1]!;
    if (j - i >= 2) parts.push(`${from}–${to}`);
    else for (let k = i; k <= j; k++) parts.push(names[d[k]! - 1]!);
    i = j + 1;
  }
  return parts.join(', ');
}

const minutes = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

export const formatTime = (s: Session) => (s.end ? `${s.start}–${s.end}` : s.start);

export interface TodayItem {
  sport: SportId;
  session: Session;
}

/**
 * What is on today at this venue: a training that is running now (until its end, or 90 minutes
 * if no end is given), else the next one later today.
 */
export function todayStatus(
  sections: Section[] | undefined,
  now: Date,
): { running?: TodayItem; next?: TodayItem } | undefined {
  if (!sections?.length) return undefined;
  const day = weekday(now);
  const t = now.getHours() * 60 + now.getMinutes();
  let running: TodayItem | undefined;
  let next: TodayItem | undefined;
  let nextStart = Infinity;
  const yesterday = day === 1 ? 7 : day - 1;
  for (const section of sections) {
    for (const session of section.sessions) {
      // A session that started yesterday evening and runs past midnight is still on now.
      if (session.days.includes(yesterday) && session.end) {
        const s0 = minutes(session.start);
        const e0 = minutes(session.end);
        if (e0 <= s0 && t < e0) running ??= { sport: section.sport, session };
      }
      if (!session.days.includes(day)) continue;
      const start = minutes(session.start);
      if (Number.isNaN(start)) continue;
      const endRaw = session.end ? minutes(session.end) : NaN;
      const end = Number.isNaN(endRaw) ? start + 90 : endRaw <= start ? endRaw + 24 * 60 : endRaw;
      if (start <= t && t < end) running ??= { sport: section.sport, session };
      else if (start > t && start < nextStart) {
        nextStart = start;
        next = { sport: section.sport, session };
      }
    }
  }
  if (!running && !next) return undefined;
  return { ...(running ? { running } : {}), ...(next ? { next } : {}) };
}

export const hasTrainingToday = (v: Venue, now: Date) =>
  !!v.sections?.some((s) => s.sessions.some((x) => x.days.includes(weekday(now))));

export const isForKids = (v: Venue) =>
  v.features.includes('kids') || !!v.sections?.some((s) => s.audience.includes('kids'));

/** Sports of the venue plus those of its sections, without duplicates. */
export const allSports = (sports: SportId[], sections: Section[] = []): SportId[] => [
  ...new Set([...sports, ...sections.map((s) => s.sport)]),
];

/** Drops empty schedule rows and blank fields before saving. */
export function cleanSections(sections: Section[]): Section[] {
  return sections.map((s) => {
    const out: Section = {
      id: s.id,
      sport: s.sport,
      audience: s.audience,
      sessions: s.sessions
        .filter((x) => x.days.length && /^\d{1,2}:\d{2}$/.test(x.start))
        .map((x) => ({
          days: [...x.days].sort((a, b) => a - b),
          start: x.start,
          ...(x.end ? { end: x.end } : {}),
          ...(x.group?.trim() ? { group: x.group.trim() } : {}),
        })),
    };
    for (const k of ['price', 'ages', 'coach', 'coachId', 'note'] as const) {
      const val = s[k]?.trim();
      if (val) out[k] = val;
    }
    return out;
  });
}
