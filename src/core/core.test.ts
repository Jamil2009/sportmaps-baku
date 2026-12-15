import { describe, expect, it } from 'vitest';
import { distance, findDistrict, inRing, roundDistance, simplify } from './geo';
import { formatPhone, normalizePhone } from './phone';
import { fold, matches } from './search';
import { findCoordinates, parsePaste } from './smartPaste';

describe('phone', () => {
  it('normalises the usual Azerbaijani formats', () => {
    for (const raw of ['+994 50 123 45 67', '050-123-45-67', '(050) 1234567', '994501234567', '501234567', '00994501234567'])
      expect(normalizePhone(raw)).toBe('+994501234567');
    expect(normalizePhone('(012) 493 12 34')).toBe('+994124931234');
  });
  it('rejects numbers that are not Azerbaijani', () => {
    expect(normalizePhone('12345')).toBeUndefined();
    expect(normalizePhone('+7 912 345 67 89')).toBeUndefined();
    expect(normalizePhone('2024-2025')).toBeUndefined();
  });
  it('formats for display', () => {
    expect(formatPhone('+994551112233')).toBe('+994 55 111 22 33');
  });
});

describe('search folding', () => {
  it('matches Cyrillic queries against Azerbaijani Latin', () => {
    expect(fold('Ясамал')).toBe(fold('Yasamal'));
    expect(fold('Хатаи')).toBe(fold('Xətai'));
    expect(fold('Насими')).toBe(fold('Nəsimi'));
    expect(fold('Гянджлик')).toBe(fold('Gənclik'));
    expect(fold('Дарнагюль')).toBe(fold('Dərnəgül'));
    expect(fold('Ени Ясамал')).toBe(fold('Yeni Yasamal'));
    expect(fold('İçərişəhər')).toBe('icarisahar');
  });
  it('needs every word of the query', () => {
    const hay = fold('Atlant Gym Nərimanov boks');
    expect(matches(hay, 'atlant бокс')).toBe(true);
    expect(matches(hay, 'atlant футбол')).toBe(false);
  });
});

describe('smart paste', () => {
  it('reads an Instagram bio', () => {
    const r = parsePaste(`Champion Boxing Club
🥊 Boks və kikboksinq | uşaqlar və böyüklər
📍 Yasamal, Şərifzadə 12
📞 +994 50 123 45 67 (WhatsApp)
⏰ 09:00 - 22:00
Aylıq 60 AZN
instagram.com/champion.boxing.baku`);
    expect(r.name).toBe('Champion Boxing Club');
    expect(r.phones).toEqual(['+994501234567']);
    expect(r.whatsapp).toBe('+994501234567');
    expect(r.instagram).toBe('champion.boxing.baku');
    expect(r.hours).toBe('09:00–22:00');
    expect(r.price).toBe('60 AZN');
    expect(r.sports).toContain('boxing');
    expect(r.sports).toContain('kickboxing');
  });
  it('reads Google Maps links in both pin styles', () => {
    expect(
      findCoordinates('https://www.google.com/maps/place/X/@40.3800,49.8400,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d40.381234!4d49.841234'),
    ).toEqual({ lat: 40.381234, lng: 49.841234 });
    expect(findCoordinates('https://maps.google.com/?q=40.4093,49.8671')).toEqual({ lat: 40.4093, lng: 49.8671 });
  });
  it('swaps Yandex lng,lat order', () => {
    expect(findCoordinates('https://yandex.az/maps/?ll=49.8671%2C40.4093&z=16')).toEqual({ lat: 40.4093, lng: 49.8671 });
  });
  it('flags short Google links it cannot read', () => {
    expect(parsePaste('https://maps.app.goo.gl/AbCdEf123').shortMapLink).toBe(true);
  });
  it('does not read an e-mail as an Instagram handle', () => {
    expect(parsePaste('info@club.az').instagram).toBeUndefined();
  });
});

describe('geo', () => {
  it('measures distance', () => {
    expect(Math.round(distance(40.4, 49.8, 40.41, 49.8))).toBe(1112);
  });
  it('finds a point inside a district', () => {
    const square: [number, number][] = [[40, 49], [40, 50], [41, 50], [41, 49]];
    expect(inRing(40.5, 49.5, square)).toBe(true);
    expect(inRing(41.5, 49.5, square)).toBe(false);
    expect(findDistrict(40.5, 49.5, [{ id: 'yasamal', rings: [square] }])).toBe('yasamal');
  });
  it('rounds distances', () => {
    expect(roundDistance(340)).toEqual({ value: '350', unit: 'm' });
    expect(roundDistance(1840)).toEqual({ value: '1.8', unit: 'km' });
  });
  it('simplifies a straight line to its ends', () => {
    expect(simplify([[0, 0], [0.5, 0.5], [1, 1]], 0.01)).toEqual([[0, 0], [1, 1]]);
  });
});

describe('smart paste phones (review fixes)', () => {
  it('does not swallow the next line or a second number', () => {
    expect(parsePaste('050 123 45 67\n09:00-22:00').phones).toEqual(['+994501234567']);
    expect(parsePaste('050 123 45 67 055 765 43 21').phones).toEqual(['+994501234567', '+994557654321']);
  });
  it('reads +994 (012) landlines', () => {
    expect(parsePaste('+994 (012) 493 12 34').phones).toEqual(['+994124931234']);
    expect(normalizePhone('+994 (012) 493 12 34')).toBe('+994124931234');
  });
});

describe('smart paste schedules', () => {
  it('turns training lines into sessions', () => {
    const r = parsePaste(`Тренировки по боксу:
Пн, Ср, Пт 19:00–20:30 дети
Вт, Чт 18:00-19:30 взрослые`);
    expect(r.sessions).toEqual([
      { days: [1, 3, 5], start: '19:00', end: '20:30' },
      { days: [2, 4], start: '18:00', end: '19:30' },
    ]);
  });
  it('keeps opening hours as hours', () => {
    const r = parsePaste('Режим работы: Пн-Сб 09:00-22:00');
    expect(r.sessions).toEqual([]);
    expect(r.hours).toBe('Пн-Сб 09:00-22:00');
  });
  it('reads Azerbaijani training days', () => {
    const r = parsePaste('Məşq günləri: Bazar ertəsi, Çərşənbə, Cümə 18:00');
    expect(r.sessions).toEqual([{ days: [1, 3, 5], start: '18:00' }]);
  });
});
