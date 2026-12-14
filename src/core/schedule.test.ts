import { describe, expect, it } from 'vitest';
import { allSports, cleanSections, formatDays, todayStatus, weekday } from './schedule';
import type { Section } from './types';

const boxing: Section = {
  id: 's1',
  sport: 'boxing',
  audience: ['kids'],
  sessions: [
    { days: [1, 3, 5], start: '19:00', end: '20:30', group: 'Kids' },
    { days: [2, 4], start: '08:00' },
  ],
};
const gym: Section = { id: 's2', sport: 'gym', audience: [], sessions: [{ days: [1, 2, 3, 4, 5, 6, 7], start: '07:00', end: '23:00' }] };

// 2026-12-14 is a Monday.
const at = (hhmm: string, day = 14) => new Date(`2026-12-${day}T${hhmm}:00`);

describe('schedule', () => {
  it('numbers weekdays from Monday', () => {
    expect(weekday(at('10:00'))).toBe(1);
    expect(weekday(at('10:00', 20))).toBe(7);
  });
  it('formats days compactly', () => {
    expect(formatDays([5, 1, 3], 'ru', 'Ежедневно')).toBe('Пн, Ср, Пт');
    expect(formatDays([1, 2, 3, 4, 5], 'ru', 'Ежедневно')).toBe('Пн–Пт');
    expect(formatDays([1, 2, 6], 'en', 'Every day')).toBe('Mon, Tue, Sat');
    expect(formatDays([1, 2, 3, 4, 5, 6, 7], 'ru', 'Ежедневно')).toBe('Ежедневно');
  });
  it('finds the next training today', () => {
    expect(todayStatus([boxing], at('17:00'))?.next?.session.start).toBe('19:00');
    expect(todayStatus([boxing], at('17:00'))?.running).toBeUndefined();
  });
  it('finds a training that is running now', () => {
    expect(todayStatus([boxing], at('19:45'))?.running?.sport).toBe('boxing');
    expect(todayStatus([boxing], at('21:00'))).toBeUndefined();
    // No end time: assume 90 minutes.
    expect(todayStatus([boxing], at('09:00', 15))?.running?.session.start).toBe('08:00');
    expect(todayStatus([boxing, gym], at('12:00'))?.running?.sport).toBe('gym');
  });
  it('lists section sports under the venue', () => {
    expect(allSports(['gym'], [boxing])).toEqual(['gym', 'boxing']);
  });
  it('drops empty schedule rows when saving', () => {
    const cleaned = cleanSections([{ ...boxing, coach: '  ', price: ' 50 AZN ', sessions: [{ days: [], start: '19:00' }, { days: [3, 1], start: '18:00', group: ' ' }] }]);
    expect(cleaned[0]).toEqual({ id: 's1', sport: 'boxing', audience: ['kids'], price: '50 AZN', sessions: [{ days: [1, 3], start: '18:00' }] });
  });
});

describe('sessions past midnight', () => {
  it('is still running after midnight', () => {
    const late: Section = { id: 'n', sport: 'football', audience: [], sessions: [{ days: [1], start: '23:00', end: '01:00' }] };
    expect(todayStatus([late], at('00:30', 15))?.running?.sport).toBe('football');
    expect(todayStatus([late], at('01:30', 15))).toBeUndefined();
  });
});
