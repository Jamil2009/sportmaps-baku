import { SPORT_BY_ID } from './catalog';
import { fold } from './search';
import type { Lang, MetroStation, SportId, Venue } from './types';

/**
 * Making imported places findable. Two thirds of the OpenStreetMap places carry no sport tag, but
 * many say it in their name ("Mini Futbol", "Olimpiya Güləş Klubu", "Yağmur Gym"). And many have
 * no name at all, or one that is only the sport ("Futbol"): those get a plain description in the
 * reader's language ("Football pitch") instead of "no name".
 */

/** Tested on fold(name): lower case, Latin letters, no diacritics, ə as a. A name can match several. */
const NAME_SPORTS: [RegExp, SportId][] = [
  // Azfar is a Baku chain of rented football pitches.
  [/futbol|futzal|football|\bpfk\b|\bstadion|\bazfar\b/, 'football'],
  [/basketbol|basketball/, 'basketball'],
  [/voleybol|volleyball/, 'volleyball'],
  [/stolustu tennis|table tennis/, 'table_tennis'],
  [/(?<!stolustu |table )tennis/, 'tennis'],
  [/handbol|handball/, 'handball'],
  [/kikboks|kickbox/, 'kickboxing'],
  [/(?<!kik)\bboks|(?<!kick)\bboxing/, 'boxing'],
  [/\bmma\b/, 'mma'],
  [/\bgulas|wrestling/, 'wrestling'],
  [/\bcudo|\bjudo/, 'judo'],
  [/\bsambo/, 'sambo'],
  [/taekvondo|taekwondo/, 'taekwondo'],
  [/karate/, 'karate'],
  [/trenajor|fitnes|\bgym\b|bodybuilding|crossfit|agir atletika/, 'gym'],
  [/uzgucu|hovuz|swimming|\bpool\b/, 'swimming'],
  [/gimnastika|gymnastic/, 'gymnastics'],
  [/sahmat|chess/, 'chess'],
];

/** Offices of a sport, not places to play it. */
const OFFICE = /federasiya|komit|office|embassy/;

/** The place's sports; when only "other" is known, read them from the name. */
export function inferSports(v: Pick<Venue, 'name' | 'sports'>): SportId[] {
  if (v.sports.some((s) => s !== 'other')) return v.sports;
  const n = fold(v.name);
  if (!n || OFFICE.test(n)) return v.sports;
  const found = NAME_SPORTS.filter(([re]) => re.test(n)).map(([, s]) => s);
  return found.length ? [...new Set(found)] : v.sports;
}

/** A name that only says what it is ("Futbol", "Stadion", "İdman Zalı"), so it can't tell places apart. */
const GENERIC = /^((mini )?(futbol|futzal|tennis|basketbol|voleybol|idman|stadion|trenajor|football|stadium)( (meydancasi|zali|kortu|kompleksi|markazi))?|(boks|gimnastika|idman) zali|usaq idman markazi|idman meydancasi)$/;
export const hasOwnName = (v: Pick<Venue, 'name'>) => !!v.name.trim() && !GENERIC.test(fold(v.name));

type Names = Record<Lang, string>;
const GROUND: Names = { az: 'İdman meydançası', ru: 'Спортплощадка', en: 'Sports ground', zh: '运动场地' };
const HALL: Names = { az: 'İdman zalı', ru: 'Спортзал', en: 'Sports hall', zh: '体育馆' };
const STADIUM: Names = { az: 'Stadion', ru: 'Стадион', en: 'Stadium', zh: '体育场' };
const PLACE_OF: Partial<Record<SportId, Names>> = {
  football: { az: 'Futbol meydançası', ru: 'Футбольное поле', en: 'Football pitch', zh: '足球场' },
  basketball: { az: 'Basketbol meydançası', ru: 'Баскетбольная площадка', en: 'Basketball court', zh: '篮球场' },
  volleyball: { az: 'Voleybol meydançası', ru: 'Волейбольная площадка', en: 'Volleyball court', zh: '排球场' },
  tennis: { az: 'Tennis kortu', ru: 'Теннисный корт', en: 'Tennis court', zh: '网球场' },
  handball: { az: 'Həndbol meydançası', ru: 'Гандбольная площадка', en: 'Handball court', zh: '手球场' },
  table_tennis: { az: 'Stolüstü tennis', ru: 'Настольный теннис', en: 'Table tennis', zh: '乒乓球场地' },
  gym: { az: 'Trenajor zalı', ru: 'Тренажёрный зал', en: 'Gym', zh: '健身房' },
  swimming: { az: 'Hovuz', ru: 'Бассейн', en: 'Swimming pool', zh: '游泳池' },
  athletics: { az: 'Qaçış yolu', ru: 'Беговая дорожка', en: 'Running track', zh: '田径跑道' },
  boxing: { az: 'Boks zalı', ru: 'Зал бокса', en: 'Boxing gym', zh: '拳击馆' },
};

/** What kind of place this is, in words: "Football pitch", "Sports ground". */
export function describePlace(v: Pick<Venue, 'sports' | 'kind'>, lang: Lang): string {
  if (v.kind === 'stadium') return STADIUM[lang];
  const real = v.sports.filter((s) => s !== 'other');
  // A ground for several games is a sports ground, not only the first of them.
  if (real.length === 1) return PLACE_OF[real[0]!]?.[lang] ?? SPORT_BY_ID[real[0]!].names[lang];
  return (v.kind === 'outdoor' ? GROUND : HALL)[lang];
}

/** A metro station's name in the reader's language (Azerbaijani uses the station's own name). */
export const metroName = (s: MetroStation, lang: Lang): string => (lang === 'ru' ? s.ru : lang === 'en' ? s.en : undefined) ?? s.name;

/** The name to show anywhere: the place's own, or what it is. */
export const displayName = (v: Pick<Venue, 'name' | 'sports' | 'kind'>, lang: Lang): string =>
  hasOwnName(v) ? v.name.trim() : describePlace(v, lang);
