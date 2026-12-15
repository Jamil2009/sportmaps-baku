import { inBaku } from './geo';
import { parseDays, parseRanges } from './hours';
import { isMobile, normalizePhone } from './phone';
import type { Session, SportId } from './types';

/**
 * "Smart paste": the user copies text himself (an Instagram bio, a Google Maps link, a post
 * with a phone number) and we pull out what we can. Nothing is fetched from anywhere.
 */
export interface PasteResult {
  name?: string;
  phones: string[];
  whatsapp?: string;
  instagram?: string;
  website?: string;
  lat?: number;
  lng?: number;
  hours?: string;
  price?: string;
  free?: boolean;
  sports: SportId[];
  /** A maps.app.goo.gl / goo.gl short link: coordinates aren't inside it. */
  shortMapLink: boolean;
  /** Training times found in lines like "Пн, Ср, Пт 19:00–20:30". */
  sessions: Session[];
}

const SPORT_WORDS: [SportId, RegExp][] = [
  ['football', /futbol|футбол|football|soccer|minifutbol|мини-?футбол/i],
  ['basketball', /basketbol|баскетбол|basketball/i],
  ['volleyball', /voleybol|волейбол|volleyball/i],
  ['table_tennis', /stolüstü|настольн|table tennis|ping ?pong|пинг-?понг/i],
  ['tennis', /(?<!stolüstü |настольный )(tennis|теннис)/i],
  ['kickboxing', /kik ?boks|кикбоксинг|kick ?boxing/i],
  ['boxing', /(?<!kik ?)(?<!кик)\bboks\b|(?<!кик)бокс|(?<!kick ?)\bboxing\b/i],
  ['mma', /\bmma\b|\bмма\b/i],
  ['wrestling', /güləş|guleş|gulesh|борьб|wrestling|sərbəst|греко/i],
  ['judo', /cüdo|cudo|дзюдо|judo/i],
  ['sambo', /sambo|самбо/i],
  ['taekwondo', /taekvondo|taekwondo|тхэквондо|таэквондо/i],
  ['karate', /karate|карате/i],
  ['gym', /trenajor|тренаж[её]р|\bgym\b|fitness|фитнес/i],
  ['swimming', /hovuz|üzgüçülük|бассейн|плавани|swimming|\bpool\b/i],
  ['gymnastics', /gimnastika|гимнастик|gymnastics/i],
  ['chess', /şahmat|шахмат|chess/i],
  ['handball', /həndbol|гандбол|handball/i],
  ['athletics', /atletika|атлетик|athletics/i],
];

const PHONE =
  /(?<![\d+])(?:\+?994[ \t\-().]*)?\(?0?(?:10|12|18|22|24|25|50|51|55|60|70|77|99)\)?[ \t\-.]*\d{3}[ \t\-.]*\d{2}[ \t\-.]*\d{2}(?!\d)/g;

const TRAINING = /трениров|занят|групп|секци|məşq|qrup|dərs|training|classes|class\b|session/i;
const WORKING = /режим|час[ыа]? работы|работаем|график работы|iş saat|iş rejimi|açıqdır|open(ing)? hours|hours:/i;
const WORKING_LABEL = /^.*?(режим работы|часы работы|работаем|график работы|iş saatları|iş rejimi|opening hours|hours)\s*[:\-–—]?\s*/i;

const COORD = /(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/;

/** Reads coordinates from a pasted maps link or a bare "40.40, 49.86" pair. */
export function findCoordinates(text: string): { lat: number; lng: number } | undefined {
  const tries: [RegExp, boolean][] = [
    [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, false], // Google place pin (most precise)
    [/@(-?\d+\.\d+),(-?\d+\.\d+)/, false], // Google map centre
    [/[?&](?:q|query|destination|ll|daddr)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/, false],
    [/[?&](?:pt|ll|m)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/, true], // Yandex / 2GIS: lng,lat
    [COORD, false],
  ];
  for (const [re, lngFirst] of tries) {
    const m = re.exec(text);
    if (!m) continue;
    let a = Number(m[1]);
    let b = Number(m[2]);
    if (lngFirst) [a, b] = [b, a];
    if (inBaku(a, b)) return { lat: a, lng: b };
    if (inBaku(b, a)) return { lat: b, lng: a };
  }
  return undefined;
}

export function parsePaste(text: string): PasteResult {
  const result: PasteResult = { phones: [], sports: [], shortMapLink: false, sessions: [] };
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Links first, so their digits aren't read as phone numbers.
  const urls = text.match(/(?:https?:\/\/|www\.|\b(?:instagram\.com|wa\.me)\/)[^\s<>"']+/gi) ?? [];
  let rest = text;
  for (const raw of urls) {
    rest = rest.replace(raw, ' ');
    const url = raw.replace(/[).,;!]+$/, '');
    const ig = /instagram\.com\/([A-Za-z0-9._]{1,30})/i.exec(url);
    const wa = /(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?\+?(\d{9,15})/i.exec(url);
    if (ig && !['p', 'reel', 'reels', 'stories', 'explore'].includes(ig[1]!.toLowerCase())) {
      result.instagram ??= ig[1]!.replace(/\.$/, '');
    } else if (wa) {
      const phone = normalizePhone(wa[1]!);
      if (phone) result.whatsapp ??= phone;
    } else if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(url)) {
      result.shortMapLink = true;
    } else if (/google\.[a-z.]+\/maps|maps\.google|yandex\.[a-z]+\/maps|2gis\.|openstreetmap\.org/i.test(url)) {
      const c = findCoordinates(url);
      if (c) Object.assign(result, c);
    } else if (!/facebook\.com|tiktok\.com|youtube\.com|youtu\.be|t\.me\//i.test(url)) {
      result.website ??= url.startsWith('http') ? url : `https://${url}`;
    }
  }

  if (result.lat === undefined) {
    const c = findCoordinates(rest);
    if (c) {
      Object.assign(result, c);
      rest = rest.replace(COORD, ' ');
    }
  }

  // @handle (not part of an e-mail address).
  if (!result.instagram) {
    const handle = /(?:^|[^\w.])@([A-Za-z0-9._]{2,30})/.exec(rest);
    if (handle) result.instagram = handle[1]!.replace(/\.$/, '');
  }

  // Phones in Azerbaijani shapes, never across a line break: +994 50 123 45 67, (012) 493 12 34.
  for (const m of rest.matchAll(PHONE)) {
    const phone = normalizePhone(m[0]);
    if (phone && !result.phones.includes(phone)) result.phones.push(phone);
  }
  if (!result.whatsapp && /whats ?app|вотсап|ватсап|\bwp\b|\bwa\b/i.test(text)) {
    const wa = result.phones.find(isMobile);
    if (wa) result.whatsapp = wa;
  }

  const hours = /(\d{1,2}[:.]\d{2})\s*[-–—]\s*(\d{1,2}[:.]\d{2})/.exec(rest);
  if (hours) result.hours = `${hours[1]!.replace('.', ':')}–${hours[2]!.replace('.', ':')}`;
  if (/24\s*\/\s*7|24 saat|круглосуточно/i.test(text)) result.hours = '24/7';

  // Lines with days and times: opening hours if they say so, otherwise training times.
  const timeOf = (h: number) => `${String(Math.floor(h / 60) % 24).padStart(2, '0')}:${String(h % 60).padStart(2, '0')}`;
  const dayLines = lines
    .map((line) => ({ line, days: parseDays(line.replace(/\d{1,2}[:.]\d{2}/g, ' ')) }))
    .filter((x) => x.days.length && /\d{1,2}[:.]\d{2}/.test(x.line));
  const training = TRAINING.test(text) || dayLines.filter((x) => !WORKING.test(x.line)).length >= 2;
  const hourLines: string[] = [];
  for (const { line, days } of dayLines) {
    if (WORKING.test(line) || !training) {
      hourLines.push(line.replace(WORKING_LABEL, '').replace(/^[^\p{L}\d]+/u, '').trim());
      continue;
    }
    const ranges = parseRanges(line);
    if (ranges.length) for (const [s, e] of ranges) result.sessions.push({ days, start: timeOf(s), end: timeOf(e) });
    else {
      const single = /(\d{1,2})[:.](\d{2})/.exec(line)!;
      result.sessions.push({ days, start: `${single[1]!.padStart(2, '0')}:${single[2]}` });
    }
  }
  if (hourLines.length) result.hours = hourLines.join('; ');

  const price = /(\d+(?:[.,]\d+)?)\s*(azn|manat|man\b|₼|ман)/i.exec(rest);
  if (price) result.price = `${price[1]} AZN`;
  if (/pulsuz|бесплатно|\bfree\b/i.test(text)) result.free = true;

  for (const [sport, re] of SPORT_WORDS) if (re.test(text)) result.sports.push(sport);

  // A short first line without digits or links is usually the club's name.
  const first = lines[0];
  if (first && first.length <= 40 && !/\d|https?:|www\.|@/.test(first)) result.name = first;

  return result;
}
