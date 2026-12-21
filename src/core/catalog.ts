import type { DistrictId, FeatureId, Lang, SportId, VenueKind } from './types';

type Names = Record<Lang, string>;

/**
 * Four colours, one per group of sports (the icons tell the sports apart): ball games, combat
 * sports, fitness and water, mind and other. All dark enough for a white icon on top.
 */
const BALL = '#0b7a55';
const COMBAT = '#c2410c';
const BODY = '#2f5bd3';
const MIND = '#5b6b7a';

export interface SportInfo {
  id: SportId;
  emoji: string;
  color: string;
  names: Names;
}


export const SPORTS: SportInfo[] = [
  { id: 'football', emoji: '⚽', color: BALL, names: { az: 'Futbol', ru: 'Футбол', en: 'Football', zh: '足球' } },
  { id: 'basketball', emoji: '🏀', color: BALL, names: { az: 'Basketbol', ru: 'Баскетбол', en: 'Basketball', zh: '篮球' } },
  { id: 'volleyball', emoji: '🏐', color: BALL, names: { az: 'Voleybol', ru: 'Волейбол', en: 'Volleyball', zh: '排球' } },
  { id: 'tennis', emoji: '🎾', color: BALL, names: { az: 'Tennis', ru: 'Теннис', en: 'Tennis', zh: '网球' } },
  { id: 'table_tennis', emoji: '🏓', color: BALL, names: { az: 'Stolüstü tennis', ru: 'Настольный теннис', en: 'Table tennis', zh: '乒乓球' } },
  { id: 'boxing', emoji: '🥊', color: COMBAT, names: { az: 'Boks', ru: 'Бокс', en: 'Boxing', zh: '拳击' } },
  { id: 'mma', emoji: '🥊', color: COMBAT, names: { az: 'MMA', ru: 'ММА', en: 'MMA', zh: '综合格斗' } },
  { id: 'kickboxing', emoji: '🥊', color: COMBAT, names: { az: 'Kikboksinq', ru: 'Кикбоксинг', en: 'Kickboxing', zh: '踢拳' } },
  { id: 'wrestling', emoji: '🤼', color: COMBAT, names: { az: 'Güləş', ru: 'Борьба', en: 'Wrestling', zh: '摔跤' } },
  { id: 'judo', emoji: '🥋', color: COMBAT, names: { az: 'Cüdo', ru: 'Дзюдо', en: 'Judo', zh: '柔道' } },
  { id: 'sambo', emoji: '🥋', color: COMBAT, names: { az: 'Sambo', ru: 'Самбо', en: 'Sambo', zh: '桑搏' } },
  { id: 'taekwondo', emoji: '🥋', color: COMBAT, names: { az: 'Taekvondo', ru: 'Тхэквондо', en: 'Taekwondo', zh: '跆拳道' } },
  { id: 'karate', emoji: '🥋', color: COMBAT, names: { az: 'Karate', ru: 'Карате', en: 'Karate', zh: '空手道' } },
  { id: 'martial_arts', emoji: '🥋', color: COMBAT, names: { az: 'Döyüş sənətləri', ru: 'Единоборства', en: 'Martial arts', zh: '武术' } },
  { id: 'gym', emoji: '🏋️', color: BODY, names: { az: 'Trenajor zalı', ru: 'Тренажёрный зал', en: 'Gym', zh: '健身房' } },
  { id: 'swimming', emoji: '🏊', color: BODY, names: { az: 'Üzgüçülük', ru: 'Плавание', en: 'Swimming', zh: '游泳' } },
  { id: 'gymnastics', emoji: '🤸', color: BODY, names: { az: 'Gimnastika', ru: 'Гимнастика', en: 'Gymnastics', zh: '体操' } },
  { id: 'athletics', emoji: '🏃', color: BODY, names: { az: 'Atletika', ru: 'Лёгкая атлетика', en: 'Athletics', zh: '田径' } },
  { id: 'handball', emoji: '🤾', color: BALL, names: { az: 'Həndbol', ru: 'Гандбол', en: 'Handball', zh: '手球' } },
  { id: 'chess', emoji: '♟️', color: MIND, names: { az: 'Şahmat', ru: 'Шахматы', en: 'Chess', zh: '国际象棋' } },
  { id: 'other', emoji: '🏅', color: MIND, names: { az: 'Digər', ru: 'Другое', en: 'Other', zh: '其他' } },
];

export const SPORT_BY_ID = Object.fromEntries(SPORTS.map((s) => [s.id, s])) as Record<SportId, SportInfo>;

export const KINDS: { id: VenueKind; names: Names }[] = [
  { id: 'outdoor', names: { az: 'Açıq meydança', ru: 'Открытая площадка', en: 'Outdoor court', zh: '室外场地' } },
  { id: 'indoor', names: { az: 'Qapalı zal', ru: 'Крытый зал', en: 'Indoor hall', zh: '室内场馆' } },
  { id: 'stadium', names: { az: 'Stadion', ru: 'Стадион', en: 'Stadium', zh: '体育场' } },
  { id: 'club', names: { az: 'Klub / bölmə', ru: 'Клуб / секция', en: 'Club / school', zh: '俱乐部' } },
];

export const FEATURES: { id: FeatureId; emoji: string; names: Names }[] = [
  { id: 'lights', emoji: '💡', names: { az: 'İşıqlandırma', ru: 'Освещение', en: 'Floodlights', zh: '照明' } },
  { id: 'changing', emoji: '🚪', names: { az: 'Soyunma otağı', ru: 'Раздевалка', en: 'Changing room', zh: '更衣室' } },
  { id: 'showers', emoji: '🚿', names: { az: 'Duş', ru: 'Душ', en: 'Showers', zh: '淋浴' } },
  { id: 'parking', emoji: '🅿️', names: { az: 'Parkovka', ru: 'Парковка', en: 'Parking', zh: '停车场' } },
  { id: 'coach', emoji: '🧑‍🏫', names: { az: 'Məşqçi var', ru: 'Есть тренер', en: 'Coach', zh: '有教练' } },
  { id: 'kids', emoji: '🧒', names: { az: 'Uşaqlar üçün', ru: 'Для детей', en: 'For kids', zh: '儿童班' } },
  { id: 'women', emoji: '👩', names: { az: 'Qadınlar üçün', ru: 'Для женщин', en: 'For women', zh: '女子班' } },
  { id: 'rental', emoji: '⏱️', names: { az: 'Saatlıq icarə', ru: 'Почасовая аренда', en: 'Hourly rental', zh: '按小时租' } },
];

export const DISTRICTS: { id: DistrictId; osm: number; names: Names }[] = [
  { id: 'sabail', osm: 11826940, names: { az: 'Səbail', ru: 'Сабаил', en: 'Sabail', zh: '萨巴伊尔区' } },
  { id: 'nasimi', osm: 11826962, names: { az: 'Nəsimi', ru: 'Насими', en: 'Nasimi', zh: '纳西米区' } },
  { id: 'yasamal', osm: 11826939, names: { az: 'Yasamal', ru: 'Ясамал', en: 'Yasamal', zh: '亚萨马尔区' } },
  { id: 'narimanov', osm: 11827003, names: { az: 'Nərimanov', ru: 'Нариманов', en: 'Narimanov', zh: '纳里曼诺夫区' } },
  { id: 'nizami', osm: 11827201, names: { az: 'Nizami', ru: 'Низами', en: 'Nizami', zh: '尼扎米区' } },
  { id: 'khatai', osm: 11827202, names: { az: 'Xətai', ru: 'Хатаи', en: 'Khatai', zh: '哈塔伊区' } },
  { id: 'binagadi', osm: 11825936, names: { az: 'Binəqədi', ru: 'Бинагади', en: 'Binagadi', zh: '比纳加迪区' } },
  { id: 'sabunchu', osm: 11827203, names: { az: 'Sabunçu', ru: 'Сабунчу', en: 'Sabunchu', zh: '萨本丘区' } },
  { id: 'surakhani', osm: 11827250, names: { az: 'Suraxanı', ru: 'Сураханы', en: 'Surakhani', zh: '苏拉哈尼区' } },
  { id: 'khazar', osm: 11827332, names: { az: 'Xəzər', ru: 'Хазар', en: 'Khazar', zh: '哈扎尔区' } },
  { id: 'garadagh', osm: 11825937, names: { az: 'Qaradağ', ru: 'Гарадаг', en: 'Garadagh', zh: '加拉达格区' } },
  { id: 'pirallahi', osm: 11827333, names: { az: 'Pirallahı', ru: 'Пираллахы', en: 'Pirallahi', zh: '皮拉拉希区' } },
];

export const DISTRICT_BY_ID = Object.fromEntries(DISTRICTS.map((d) => [d.id, d])) as Record<
  DistrictId,
  (typeof DISTRICTS)[number]
>;

export const PITCH_SIZES = ['5x5', '6x6', '7x7', '8x8', '11x11'];
