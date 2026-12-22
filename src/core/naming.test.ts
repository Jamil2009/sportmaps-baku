import { describe, expect, it } from 'vitest';
import { displayName, hasOwnName, inferSports } from './naming';
import type { SportId } from './types';

const other = (name: string) => inferSports({ name, sports: ['other'] });

describe('sports from the name', () => {
  it('reads the sport when the import knows only "other"', () => {
    expect(other('Mini Futbol')).toEqual(['football']);
    expect(other('Zabrat Stadionu')).toEqual(['football']);
    expect(other('Olimpiya Güləş Klubu')).toEqual(['wrestling']);
    expect(other('Vətəv Kikboksinq')).toEqual(['kickboxing']);
    expect(other('Boks Zalı')).toEqual(['boxing']);
    expect(other('Yağmur Gym İdman Zalı')).toEqual(['gym']);
    expect(other('Əmək Ehtiyyatları İdman Hovuzu')).toEqual(['swimming']);
    expect(other('Taekvondo İdman Məktəbi')).toEqual(['taekwondo']);
  });
  it('leaves offices, unknown names and tagged places alone', () => {
    expect(other('Azərbaycan Boks Federasiyası')).toEqual(['other']);
    expect(other('Ruslan-93')).toEqual(['other']);
    expect(other('')).toEqual(['other']);
    const tagged: SportId[] = ['tennis'];
    expect(inferSports({ name: 'Futbol plus', sports: tagged })).toBe(tagged);
  });
  it('does not mistake table tennis for tennis', () => {
    expect(other('Stolüstü tennis')).toEqual(['table_tennis']);
  });
});

describe('display names', () => {
  it('keeps real names', () => {
    expect(hasOwnName({ name: 'Lokomotiv Voleybol' })).toBe(true);
    expect(displayName({ name: '"Ağa" Boks Klubu', sports: ['boxing'], kind: 'indoor' }, 'ru')).toBe('"Ağa" Boks Klubu');
  });
  it('describes unnamed and generic places in the reader\'s language', () => {
    expect(displayName({ name: '', sports: ['football'], kind: 'outdoor' }, 'en')).toBe('Football pitch');
    expect(displayName({ name: 'Futbol', sports: ['football'], kind: 'outdoor' }, 'ru')).toBe('Футбольное поле');
    expect(displayName({ name: '', sports: ['other'], kind: 'outdoor' }, 'az')).toBe('İdman meydançası');
    expect(displayName({ name: '', sports: ['football', 'basketball'], kind: 'outdoor' }, 'en')).toBe('Sports ground');
  });
});
