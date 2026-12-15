export type Lang = 'az' | 'ru' | 'en' | 'zh';

export type SportId =
  | 'football'
  | 'basketball'
  | 'volleyball'
  | 'tennis'
  | 'table_tennis'
  | 'boxing'
  | 'mma'
  | 'kickboxing'
  | 'wrestling'
  | 'judo'
  | 'sambo'
  | 'taekwondo'
  | 'karate'
  | 'martial_arts'
  | 'gym'
  | 'swimming'
  | 'gymnastics'
  | 'athletics'
  | 'handball'
  | 'chess'
  | 'other';

export type VenueKind = 'outdoor' | 'indoor' | 'stadium' | 'club';

export type FeatureId =
  | 'lights'
  | 'changing'
  | 'showers'
  | 'parking'
  | 'coach'
  | 'kids'
  | 'women'
  | 'rental';

export type DistrictId =
  | 'sabail'
  | 'nasimi'
  | 'yasamal'
  | 'narimanov'
  | 'nizami'
  | 'khatai'
  | 'binagadi'
  | 'sabunchu'
  | 'surakhani'
  | 'khazar'
  | 'garadagh'
  | 'pirallahi';

/** visit = found in person; internet = from a website or social media; osm = imported;
 *  community = suggested by a visitor and approved by a moderator. */
export type Source = 'visit' | 'internet' | 'osm' | 'community';

export interface Venue {
  id: string;
  /** As written on the sign; may be empty for an unnamed public court. */
  name: string;
  sports: SportId[];
  kind: VenueKind;
  lat: number;
  lng: number;
  district?: DistrictId;
  /** Settlement (qəsəbə) or neighbourhood, e.g. "Badamdar". */
  settlement?: string;
  address?: string;
  /** How locals explain the way: "behind 28 Mall", "next to school 132". */
  landmark?: string;
  /** Photo ids; files are photos/<id>.jpg and photos/<id>_t.jpg. */
  photos: string[];
  /** E.164, e.g. +994501234567. */
  phone?: string;
  whatsapp?: string;
  /** Instagram handle without @. */
  instagram?: string;
  website?: string;
  hours?: string;
  free?: boolean;
  /** 1 cheap · 2 medium · 3 expensive: changes less often than exact prices. */
  priceLevel?: 1 | 2 | 3;
  /** Exact price as someone said it; approximate by nature. */
  price?: string;
  /** YYYY-MM-DD when a price (here or in a section) was last written down. */
  priceCheckedAt?: string;
  /** Football only: 5x5, 7x7, 11x11. */
  pitchSize?: string;
  surface?: string;
  features: FeatureId[];
  description?: string;
  source: Source;
  /** ISO date (YYYY-MM-DD) of the last in-person check. */
  verifiedAt?: string;
  /** e.g. node/123456 for venues imported from OpenStreetMap. */
  osmId?: string;
  /** Where the information came from (a federation list, the club's site…). */
  sourceUrl?: string;
  /** The place on Google Maps (a link the owner shared): photos, reviews and phone are there. */
  mapsUrl?: string;
  createdAt: string;
  updatedAt: string;
  /** Sections (boxing, gym, wrestling…) with prices and schedules. A venue is listed under
   *  every sport in `sports`, which always includes the sports of its sections. */
  sections?: Section[];
  /** Tombstone: hides a published or imported venue. */
  deleted?: boolean;
}

export type Audience = 'kids' | 'adults' | 'women';

/** One recurring training time: days are 1 = Monday … 7 = Sunday; times "HH:MM". */
export interface Session {
  days: number[];
  start: string;
  end?: string;
  /** "Beginners", "Kids 7–10", "Competition team". */
  group?: string;
}

export interface Section {
  id: string;
  sport: SportId;
  price?: string;
  ages?: string;
  audience: Audience[];
  /** Free-text coach name; coachId links to a coach page when there is one. */
  coach?: string;
  coachId?: string;
  sessions: Session[];
  note?: string;
}

export interface Coach {
  id: string;
  name: string;
  sports: SportId[];
  /** Photo id, like venue photos. */
  photo?: string;
  /** "12 years", "since 2010". */
  experience?: string;
  achievements?: string;
  bio?: string;
  phone?: string;
  whatsapp?: string;
  instagram?: string;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

export interface ListedCoach extends Coach {
  status: 'published' | 'draft';
  haystack: string;
}

/** osm = imported, published = in the repo, draft = changed on this device and not yet published. */
export type VenueStatus = 'osm' | 'published' | 'draft';

export interface ListedVenue extends Venue {
  status: VenueStatus;
  /** Lower-cased, transliterated text used by search. */
  haystack: string;
}

export interface MetroStation {
  name: string;
  ru?: string;
  en?: string;
  lat: number;
  lng: number;
}

export interface DistrictShape {
  id: DistrictId;
  /** Outer rings as [lat, lng] pairs. */
  rings: [number, number][][];
}
