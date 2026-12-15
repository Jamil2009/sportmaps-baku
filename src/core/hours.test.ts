import { describe, expect, it } from 'vitest';
import { openStatus, parseDays, parseHours } from './hours';

// 2026-12-14 is a Monday.
const at = (hhmm: string, day = 14) => new Date(`2026-12-${day}T${hhmm}:00`);

describe('opening hours', () => {
  it('reads OpenStreetMap rules', () => {
    const h = 'Mo-Sa 08:00-21:30; Su 10:00-17:30';
    expect(openStatus(h, at('12:00'))).toEqual({ open: true, allDay: false, until: '21:30' });
    expect(openStatus(h, at('22:00'))).toEqual({ open: false });
    expect(openStatus(h, at('09:00', 20))).toEqual({ open: false, opensAt: '10:00' });
  });
  it('reads a comma between rules and a lunch break', () => {
    expect(openStatus('Mo-Fr 09:00-23:00, Sa 10:00-21:30', at('09:30', 19))).toEqual({ open: false, opensAt: '10:00' });
    expect(openStatus('Mo-Su 09:00-13:00, 14:00-20:00', at('13:30'))).toEqual({ open: false, opensAt: '14:00' });
  });
  it('handles 24/7 and past midnight', () => {
    expect(openStatus('24/7', at('03:00'))).toEqual({ open: true, allDay: true });
    expect(openStatus('10:00-02:00', at('01:00', 15))).toEqual({ open: true, allDay: false, until: '02:00' });
    expect(openStatus('Mo-Su 08:00-24:00', at('23:30'))).toEqual({ open: true, allDay: false, until: '00:00' });
  });
  it('reads Russian and Azerbaijani', () => {
    expect(parseDays('Пн-Пт')).toEqual([1, 2, 3, 4, 5]);
    expect(parseDays('Сб, Вс')).toEqual([6, 7]);
    expect(parseDays('Bazar ertəsi - Cümə')).toEqual([1, 2, 3, 4, 5]);
    expect(parseDays('Hər gün')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(openStatus('Пн-Сб 09:00-22:00; Вс выходной', at('12:00', 20))).toEqual({ open: false });
    expect(openStatus('Hər gün 07:00–23:00', at('06:00'))).toEqual({ open: false, opensAt: '07:00' });
  });
  it('gives up on text it does not understand', () => {
    expect(parseHours('by appointment')).toBeUndefined();
    expect(openStatus(undefined, at('12:00'))).toBeUndefined();
  });
});
