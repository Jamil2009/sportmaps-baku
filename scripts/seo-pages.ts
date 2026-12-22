/**
 * Static pages for search engines and link previews, written into dist/ after `vite build`.
 *
 * The app itself is one page with #/v/<id> links: Google can't tell places apart and WhatsApp /
 * Telegram show the home preview for every link. So for every named place this writes a real,
 * fast page (no JavaScript) in four languages, with a photo or the default picture for previews,
 * the address, hours, phone, nearest metro, classes and nearby places — and an "Open on the map"
 * button into the app. Plus "Boxing — Yasamal" style lists, a page per sport, a hub per language,
 * sitemap.xml, robots.txt and a 404 page that sends old/unknown place links into the app.
 *
 * Run: npm run build (it runs this). Env: SITE_URL (default: package.json homepage),
 * VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY (optional, to include places approved online).
 */
import fs from 'node:fs';
import path from 'node:path';
import { DISTRICT_BY_ID, DISTRICTS, FEATURES, KINDS, SPORT_BY_ID, SPORTS } from '../src/core/catalog';
import { distance, nearestMetro } from '../src/core/geo';
import { hoursTable } from '../src/core/hours';
import { displayName, hasOwnName, inferSports } from '../src/core/naming';
import { priceSigns } from '../src/core/price';
import { allSports, formatDays, formatTime } from '../src/core/schedule';
import type { DistrictId, Lang, MetroStation, SportId, Venue } from '../src/core/types';
import { cleanVenues } from '../src/core/validate';
import { sportSvg } from '../src/core/sportIcons';
import { FEATURE_ICON, UI_ICONS, type UiIconName } from '../src/ui/uiIcons';

/** A sport icon (chips, lists). */
const sIco = (id: SportId, size = 18) => `<span class="si" style="--c:${SPORT_BY_ID[id].color}">${sportSvg(id, size)}</span>`;
/** A sport icon on a tile (page titles). */
const sBadge = (id: SportId) => `<span class="sb" style="--c:${SPORT_BY_ID[id].color}">${sportSvg(id, 24)}</span>`;
const uIco = (name: UiIconName) =>
  `<svg class="ui" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_ICONS[name]}</svg>`;

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')) as { homepage: string };
const SITE = (process.env.SITE_URL || pkg.homepage).replace(/\/?$/, '/');
const BASE_PATH = new URL(SITE).pathname; // "/sportmaps-baku/"
const DIST = path.resolve('dist');
const LANGS: Lang[] = ['az', 'ru', 'en', 'zh'];
const DEFAULT_LANG: Lang = 'az';
const SUPABASE = (process.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const TODAY = new Date().toISOString().slice(0, 10);

// ── Words ─────────────────────────────────────────────────────────────────────────────────────

const W = {
  tagline: { az: 'Bakının idman yerləri xəritəsi', ru: 'Карта спортивных мест Баку', en: 'Map of sports venues in Baku', zh: '巴库体育场地地图' },
  city: { az: 'Bakı', ru: 'Баку', en: 'Baku', zh: '巴库' },
  openMap: { az: 'Xəritədə aç', ru: 'Открыть на карте', en: 'Open on the map', zh: '在地图上打开' },
  route: { az: 'Marşrut', ru: 'Маршрут', en: 'Directions', zh: '路线' },
  call: { az: 'Zəng et', ru: 'Позвонить', en: 'Call', zh: '打电话' },
  address: { az: 'Ünvan', ru: 'Адрес', en: 'Address', zh: '地址' },
  metro: { az: 'Metro', ru: 'Метро', en: 'Metro', zh: '地铁' },
  hours: { az: 'İş saatları', ru: 'Часы работы', en: 'Opening hours', zh: '营业时间' },
  price: { az: 'Qiymət', ru: 'Цена', en: 'Price', zh: '价格' },
  free: { az: 'Pulsuz', ru: 'Бесплатно', en: 'Free', zh: '免费' },
  phone: { az: 'Telefon', ru: 'Телефон', en: 'Phone', zh: '电话' },
  website: { az: 'Sayt', ru: 'Сайт', en: 'Website', zh: '网站' },
  features: { az: 'Şərait', ru: 'Удобства', en: 'Facilities', zh: '设施' },
  classes: { az: 'Bölmələr və məşqlər', ru: 'Секции и тренировки', en: 'Classes and training', zh: '课程与训练' },
  ages: { az: 'yaş', ru: 'возраст', en: 'ages', zh: '年龄' },
  coach: { az: 'məşqçi', ru: 'тренер', en: 'coach', zh: '教练' },
  nearby: { az: 'Yaxınlıqda', ru: 'Рядом', en: 'Nearby', zh: '附近' },
  verified: { az: 'Şəxsən yoxlanılıb: {d}', ru: 'Проверено лично: {d}', en: 'Checked in person: {d}', zh: '实地核实：{d}' },
  unverified: { az: 'Hələ şəxsən yoxlanılmayıb', ru: 'Ещё не проверено лично', en: 'Not checked in person yet', zh: '尚未实地核实' },
  community: { az: 'Ziyarətçi təklif edib', ru: 'Предложено посетителем', en: 'Suggested by a visitor', zh: '由访客推荐' },
  osmSource: {
    az: 'Məlumat: OpenStreetMap iştirakçıları (ODbL).',
    ru: 'Данные: участники OpenStreetMap (ODbL).',
    en: 'Data: OpenStreetMap contributors (ODbL).',
    zh: '数据：OpenStreetMap 贡献者（ODbL）。',
  },
  allPlaces: { az: 'Bütün yerlər', ru: 'Все места', en: 'All places', zh: '全部场地' },
  bySport: { az: 'İdman növləri', ru: 'Виды спорта', en: 'Sports', zh: '运动项目' },
  byDistrict: { az: 'Rayonlar', ru: 'Районы', en: 'Districts', zh: '区' },
  otherDistricts: { az: 'Digər rayonlarda', ru: 'В других районах', en: 'In other districts', zh: '其他区' },
  hubTitle: {
    az: 'Bakıda idman yerləri — rayonlar və idman növləri üzrə',
    ru: 'Спортивные места Баку — по районам и видам спорта',
    en: 'Sports venues in Baku — by district and sport',
    zh: '巴库体育场地 — 按区和运动项目',
  },
  hubIntro: {
    az: 'Futbol meydançaları, idman zalları, boks, güləş, üzgüçülük və digər yerlər — ünvan, iş saatları, telefon və marşrutla.',
    ru: 'Футбольные поля, залы, бокс, борьба, плавание и другие места — с адресом, часами работы, телефоном и маршрутом.',
    en: 'Football pitches, gyms, boxing, wrestling, swimming and more — with address, opening hours, phone and directions.',
    zh: '足球场、健身房、拳击、摔跤、游泳等场地 — 附地址、营业时间、电话和路线。',
  },
  listIntro: {
    az: '{sport} üçün yerlər: {where}. Ünvan, iş saatları, telefon və xəritədə marşrut.',
    ru: 'Где заниматься: {sport}, {where}. Адреса, часы работы, телефоны и маршрут на карте.',
    en: 'Where to do {sport} in {where}: addresses, opening hours, phones and directions on the map.',
    zh: '{where}的{sport}场地：地址、营业时间、电话和地图路线。',
  },
  descTail: {
    az: 'İş saatları, telefon və marşrut — SportMaps Baku.',
    ru: 'Часы работы, телефон и маршрут — SportMaps Baku.',
    en: 'Opening hours, phone and directions — SportMaps Baku.',
    zh: '营业时间、电话和路线 — SportMaps Baku。',
  },
  notFound: { az: 'Səhifə tapılmadı', ru: 'Страница не найдена', en: 'Page not found', zh: '页面未找到' },
  everyDay: { az: 'Hər gün', ru: 'Ежедневно', en: 'Every day', zh: '每天' },
  closed: { az: 'bağlıdır', ru: 'закрыто', en: 'closed', zh: '休息' },
} satisfies Record<string, Record<Lang, string>>;

const LANG_LABEL: Record<Lang, string> = { az: 'AZ', ru: 'RU', en: 'EN', zh: '中文' };
const LOCALE: Record<Lang, string> = { az: 'az-AZ', ru: 'ru-RU', en: 'en-GB', zh: 'zh-CN' };

function places(n: number, lang: Lang): string {
  if (lang === 'ru') {
    const t = n % 10, h = n % 100;
    const w = t === 1 && h !== 11 ? 'место' : t >= 2 && t <= 4 && (h < 12 || h > 14) ? 'места' : 'мест';
    return `${n} ${w}`;
  }
  if (lang === 'en') return `${n} ${n === 1 ? 'place' : 'places'}`;
  if (lang === 'zh') return `${n} 个场地`;
  return `${n} yer`;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');

// ── Data ──────────────────────────────────────────────────────────────────────────────────────

const readJson = <T>(file: string, fallback: T): T => {
  try {
    return JSON.parse(fs.readFileSync(path.join(DIST, 'data', file), 'utf8')) as T;
  } catch {
    return fallback;
  }
};

async function onlineVenues(): Promise<Venue[]> {
  if (!SUPABASE || !SUPABASE_KEY) return [];
  try {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const res = await fetch(`${SUPABASE}/rest/v1/venues?select=data&order=id&limit=1000&offset=${from}`, {
        headers: { apikey: SUPABASE_KEY },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const page = (await res.json()) as { data: unknown }[];
      rows.push(...page.map((r) => r.data));
      if (page.length < 1000) break;
    }
    return cleanVenues(rows);
  } catch (e) {
    console.warn(`seo-pages: online venues skipped (${e instanceof Error ? e.message : e})`);
    return [];
  }
}

type Item = Venue & { osm: boolean };

async function loadVenues(): Promise<{ items: Item[]; metro: MetroStation[] }> {
  const osm = cleanVenues(readJson<{ venues: unknown }>('osm-venues.json', { venues: [] }).venues);
  const published = cleanVenues(readJson<{ venues: unknown }>('venues.json', { venues: [] }).venues);
  const online = await onlineVenues();
  const metro = readJson<MetroStation[]>('metro.json', []);
  const byId = new Map<string, Item>();
  for (const v of osm) byId.set(v.id, { ...v, osm: true });
  for (const v of published) byId.set(v.id, { ...v, osm: false });
  for (const v of online) {
    const prev = byId.get(v.id);
    if (!prev || prev.osm || prev.updatedAt <= v.updatedAt) byId.set(v.id, { ...v, osm: false });
  }
  // Nameless imported places ("Stadium") would be thin pages: they stay on the map only.
  const items = [...byId.values()].filter((v) => !v.deleted && (!v.osm || hasOwnName(v))).map((v) => ({ ...v, sports: inferSports(v) }));
  return { items, metro };
}

// ── Links ─────────────────────────────────────────────────────────────────────────────────────

const enc = encodeURIComponent;
const placeUrl = (lang: Lang, id: string) => `${SITE}${lang}/v/${enc(id)}/`;
const listUrl = (lang: Lang, sport: SportId, district?: DistrictId) => `${SITE}${lang}/${sport}/${district ? `${district}/` : ''}`;
const hubUrl = (lang: Lang) => `${SITE}${lang}/`;
const appUrl = (lang: Lang, id?: string) => `${SITE}?lang=${lang}${id ? `#/v/${enc(id)}` : ''}`;
/** The app with this list's filters already on. */
const appListUrl = (lang: Lang, sport: SportId, district?: DistrictId) => `${SITE}?lang=${lang}&amp;sport=${sport}${district ? `&amp;district=${district}` : ''}`;

const photoUrl = (id: string, thumb = false) =>
  id.startsWith('r_') && SUPABASE
    ? `${SUPABASE}/storage/v1/object/public/photos/${id}${thumb ? '_t' : ''}.jpg`
    : `${SITE}data/photos/${id}${thumb ? '_t' : ''}.jpg`;

const nameOf = (v: Venue, lang: Lang) => displayName(v, lang);
const sportsOf = (v: Venue) => allSports(v.sports, v.sections ?? []);
const metroName = (m: MetroStation, lang: Lang) =>
  (lang === 'ru' ? m.ru : lang === 'en' || lang === 'zh' ? m.en : undefined) ?? m.name;
const fmtDist = (metres: number, lang: Lang) => {
  const km = lang === 'ru' ? 'км' : lang === 'zh' ? '公里' : 'km';
  const m = lang === 'ru' ? 'м' : lang === 'zh' ? '米' : 'm';
  return metres < 950 ? `${Math.max(50, Math.round(metres / 50) * 50)} ${m}` : `${(metres / 1000).toFixed(1)} ${km}`;
};

// ── Page shell ────────────────────────────────────────────────────────────────────────────────

const CSS = `
:root{--g:#ff7a2f;--on:#1d0f05;--soft:#eef0f3;--link:#a8450b;--ink:#16191f;--mu:#596070;--line:#e0e3e8;--bg:#f4f5f7;--card:#fff;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--g:#ff8a47;--soft:#23272f;--link:#ffa877;--ink:#f0f1f4;--mu:#a3a9b5;--line:#2d323b;--bg:#0f1115;--card:#191c22}}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--bg)}
a{color:var(--link)}header{display:flex;align-items:center;gap:12px;padding:10px 16px;background:var(--card);border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;color:var(--ink);text-decoration:none}.brand b{font-weight:800}
.langs{margin-left:auto;display:flex;gap:4px}.langs a{padding:6px 9px;border-radius:8px;text-decoration:none;font-size:14px;color:var(--mu)}
.langs a[aria-current]{background:var(--bg);color:var(--ink);font-weight:600}
main{max-width:760px;margin:0 auto;padding:16px}.crumbs{font-size:14px;color:var(--mu)}.crumbs a{color:var(--mu)}
h1{font-size:28px;line-height:1.2;margin:10px 0 4px}h2{font-size:19px;margin:28px 0 10px}.sub{color:var(--mu);margin:0 0 10px}
.photo{width:100%;max-height:420px;object-fit:cover;border-radius:16px;background:var(--line);display:block}
.chips{display:flex;flex-wrap:wrap;gap:6px;padding:0;margin:10px 0;list-style:none}
.chips li>a,.chips li>span{display:inline-block;padding:6px 12px;border:1px solid var(--line);border-radius:11px;background:var(--card);text-decoration:none;color:var(--ink);font-size:14px}
.status{font-size:14px;color:var(--mu)}.ok{color:var(--link);font-weight:600}
.actions{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.btn{display:inline-flex;align-items:center;gap:6px;min-height:46px;padding:10px 16px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);text-decoration:none;font-weight:600}
.btn.primary{background:var(--g);border-color:var(--g);color:var(--on)}
dl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:16px 0;padding:16px;background:var(--card);border:1px solid var(--line);border-radius:16px}
dt{color:var(--mu)}dd{margin:0;overflow-wrap:anywhere}
.list{list-style:none;padding:0;margin:0;display:grid;gap:8px}
.list li{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.list a.t{font-weight:600;text-decoration:none;color:var(--ink)}.list .m{display:block;color:var(--mu);font-size:14px}
.cls li{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:8px}
.grid{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0}
.si,.ui{display:inline-block;vertical-align:-.25em}.si svg{display:block}
.sb{display:inline-grid;place-items:center;width:40px;height:40px;border-radius:11px;background:var(--soft);vertical-align:-.2em;margin-right:4px}.sb svg{display:block}
.si,.sb{color:var(--c)}@media (prefers-color-scheme:dark){.si,.sb{color:color-mix(in srgb,var(--c) 58%,#fff)}}
footer{max-width:760px;margin:24px auto 40px;padding:0 16px;color:var(--mu);font-size:14px}
`;

const LOGO = fs.readFileSync('public/icon.svg', 'utf8').replace('<svg ', '<svg width="28" height="28" aria-hidden="true" ');

const CSP = [
  "default-src 'none'",
  `img-src 'self' data:${SUPABASE ? ` ${new URL(SUPABASE).origin}` : ''}`,
  "style-src 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

interface Shell {
  lang: Lang;
  title: string;
  description: string;
  url: string;
  /** The same page in each language. */
  alternates: Record<Lang, string>;
  image?: string;
  jsonLd?: unknown[];
  body: string;
  footer?: string;
}

function page(s: Shell): string {
  const alt = LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(s.alternates[l])}">`).join('\n');
  const image = s.image ?? `${SITE}og.png`;
  const ld = (s.jsonLd ?? []).map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n');
  return `<!doctype html>
<html lang="${s.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${esc(s.title)}</title>
<meta name="description" content="${esc(s.description)}">
<link rel="canonical" href="${esc(s.url)}">
${alt}
<link rel="alternate" hreflang="x-default" href="${esc(s.alternates[DEFAULT_LANG])}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="SportMaps Baku">
<meta property="og:title" content="${esc(s.title)}">
<meta property="og:description" content="${esc(s.description)}">
<meta property="og:url" content="${esc(s.url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:locale" content="${LOCALE[s.lang].replace('-', '_')}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f4f5f7">
<link rel="icon" type="image/svg+xml" href="${SITE}icon.svg">
<style>${CSS}</style>
${ld}
</head>
<body>
<header>
<a class="brand" href="${hubUrl(s.lang)}">${LOGO}<span>SportMaps <b>Baku</b></span></a>
<nav class="langs" aria-label="Language">${LANGS.map((l) => `<a href="${esc(s.alternates[l])}" hreflang="${l}" lang="${l}"${l === s.lang ? ' aria-current="page"' : ''}>${LANG_LABEL[l]}</a>`).join('')}</nav>
</header>
<main>
${s.body}
</main>
<footer>
${s.footer ?? ''}
<p><a href="${appUrl(s.lang)}">SportMaps Baku</a> — ${esc(W.tagline[s.lang])}. <a href="${hubUrl(s.lang)}">${esc(W.allPlaces[s.lang])}</a></p>
</footer>
</body>
</html>
`;
}

// ── Place page ────────────────────────────────────────────────────────────────────────────────

function placePage(v: Item, lang: Lang, all: Item[], metro: MetroStation[]): string {
  const name = nameOf(v, lang);
  const sports = sportsOf(v);
  const district = v.district ? DISTRICT_BY_ID[v.district].names[lang] : undefined;
  const kind = KINDS.find((k) => k.id === v.kind)?.names[lang];
  const m = nearestMetro(v.lat, v.lng, metro, 2500);
  const sportNames = sports.map((s) => SPORT_BY_ID[s].names[lang]);
  const where = [district, W.city[lang]].filter(Boolean).join(', ');

  const title = `${name} — ${sportNames.slice(0, 3).join(', ')} · ${where}`;
  const description = [
    `${name}: ${sportNames.join(', ')}.`,
    [kind, where].filter(Boolean).join(', ') + '.',
    v.address ? `${W.address[lang]}: ${v.address}.` : '',
    W.descTail[lang],
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 300);

  const facts: [string, string][] = [];
  const addr = [v.address, v.settlement, v.landmark].filter(Boolean).join(', ');
  if (addr) facts.push([W.address[lang], esc(addr)]);
  if (m) facts.push([W.metro[lang], `${esc(metroName(m.station, lang))} · ${fmtDist(m.metres, lang)}`]);
  if (v.hours) facts.push([W.hours[lang], hoursTable(v.hours)?.map(([d, x]) => (x === '24/7' ? x : `${esc(formatDays(d, lang, W.everyDay[lang]))}: ${x || W.closed[lang]}`)).join('<br>') ?? esc(v.hours)]);
  if (v.free) facts.push([W.price[lang], esc(W.free[lang])]);
  else if (v.priceLevel) facts.push([W.price[lang], esc(priceSigns(v.priceLevel) + (v.price ? ` · ≈ ${v.price}` : ''))]);
  if (v.phone) facts.push([W.phone[lang], `<a href="tel:${esc(v.phone)}">${esc(v.phone)}</a>`]);
  if (v.website) facts.push([W.website[lang], `<a href="${esc(v.website)}" rel="nofollow noopener">${esc(v.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`]);
  if (v.instagram) {
    const ig = v.instagram.replace(/^@/, '');
    facts.push(['Instagram', `<a href="https://instagram.com/${esc(enc(ig))}" rel="nofollow noopener">@${esc(ig)}</a>`]);
  }
  const feats = (v.features ?? []).map((f) => FEATURES.find((x) => x.id === f)).filter((f) => !!f);
  if (feats.length) facts.push([W.features[lang], feats.map((f) => `${uIco(FEATURE_ICON[f.id] ?? 'check')} ${esc(f.names[lang])}`).join(' · ')]);

  const classes = (v.sections ?? [])
    .map((s) => {
      const head = [SPORT_BY_ID[s.sport].names[lang], s.ages && `${W.ages[lang]} ${s.ages}`, s.price && `≈ ${s.price}`, s.coach && `${W.coach[lang]}: ${s.coach}`]
        .filter(Boolean)
        .map((x) => esc(String(x)))
        .join(' · ');
      const times = s.sessions
        .map((x) => esc(`${formatDays(x.days, lang, '')} ${formatTime(x)}${x.group ? ` (${x.group})` : ''}`.trim()))
        .join('<br>');
      return `<li><strong>${head}</strong>${times ? `<br>${times}` : ''}${s.note ? `<br><span class="sub">${esc(s.note)}</span>` : ''}</li>`;
    })
    .join('');

  const near = all
    .filter((o) => o.id !== v.id)
    .map((o) => ({ o, d: distance(v.lat, v.lng, o.lat, o.lng) }))
    .filter((x) => x.d < 3000)
    .sort((a, b) => a.d - b.d)
    .slice(0, 6);

  const status = v.verifiedAt
    ? `<span class="ok">✓ ${esc(fill(W.verified[lang], { d: new Date(v.verifiedAt).toLocaleDateString(LOCALE[lang], { year: 'numeric', month: 'long' }) }))}</span>`
    : v.source === 'community'
      ? esc(W.community[lang])
      : esc(W.unverified[lang]);

  const photo = v.photos[0];
  const jsonLd: unknown[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'SportsActivityLocation',
      name,
      url: placeUrl(lang, v.id),
      description,
      geo: { '@type': 'GeoCoordinates', latitude: v.lat, longitude: v.lng },
      address: { '@type': 'PostalAddress', ...(addr ? { streetAddress: addr } : {}), addressLocality: 'Baku', addressCountry: 'AZ' },
      ...(v.phone ? { telephone: v.phone } : {}),
      ...(photo ? { image: photoUrl(photo) } : {}),
      ...(v.website || v.instagram
        ? { sameAs: [v.website, v.instagram && `https://instagram.com/${v.instagram.replace(/^@/, '')}`].filter(Boolean) }
        : {}),
      ...(v.free ? { isAccessibleForFree: true } : {}),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'SportMaps Baku', item: hubUrl(lang) },
        ...(sports[0] ? [{ '@type': 'ListItem', position: 2, name: SPORT_BY_ID[sports[0]].names[lang], item: listUrl(lang, sports[0]) }] : []),
        { '@type': 'ListItem', position: sports[0] ? 3 : 2, name, item: placeUrl(lang, v.id) },
      ],
    },
  ];

  const body = `
<nav class="crumbs"><a href="${hubUrl(lang)}">SportMaps Baku</a>${sports[0] ? ` › <a href="${listUrl(lang, sports[0])}">${esc(SPORT_BY_ID[sports[0]].names[lang])}</a>` : ''}${sports[0] && v.district ? ` › <a href="${listUrl(lang, sports[0], v.district)}">${esc(district!)}</a>` : ''}</nav>
${photo ? `<img class="photo" src="${esc(photoUrl(photo))}" alt="${esc(name)}" width="760" height="420">` : ''}
<h1>${esc(name)}</h1>
<p class="sub">${esc([kind, where].filter(Boolean).join(' · '))}</p>
<ul class="chips">${sports.map((s) => `<li><a href="${v.district ? listUrl(lang, s, v.district) : listUrl(lang, s)}">${sIco(s)} ${esc(SPORT_BY_ID[s].names[lang])}</a></li>`).join('')}</ul>
<p class="status">${status}</p>
<div class="actions">
<a class="btn primary" href="${appUrl(lang, v.id)}">${uIco('map')} ${esc(W.openMap[lang])}</a>
<a class="btn" href="https://www.google.com/maps/dir/?api=1&amp;destination=${v.lat},${v.lng}" rel="nofollow noopener">${uIco('route')} ${esc(W.route[lang])}</a>
${v.phone ? `<a class="btn" href="tel:${esc(v.phone)}">${uIco('phone')} ${esc(W.call[lang])}</a>` : ''}
</div>
${facts.length ? `<dl>${facts.map(([k, val]) => `<dt>${esc(k)}</dt><dd>${val}</dd>`).join('')}</dl>` : ''}
${v.description ? `<p>${esc(v.description)}</p>` : ''}
${classes ? `<h2>${esc(W.classes[lang])}</h2><ul class="cls list">${classes}</ul>` : ''}
${near.length ? `<h2>${esc(W.nearby[lang])}</h2><ul class="list">${near.map(({ o, d }) => `<li><a class="t" href="${placeUrl(lang, o.id)}">${esc(nameOf(o, lang))}</a><span class="m">${esc(sportsOf(o).map((s) => SPORT_BY_ID[s].names[lang]).join(', '))} · ${fmtDist(d, lang)}</span></li>`).join('')}</ul>` : ''}
`;
  const alternates = Object.fromEntries(LANGS.map((l) => [l, placeUrl(l, v.id)])) as Record<Lang, string>;
  return page({
    lang,
    title,
    description,
    url: placeUrl(lang, v.id),
    alternates,
    ...(photo ? { image: photoUrl(photo) } : {}),
    jsonLd,
    body,
    footer: v.osm || v.source === 'osm' ? `<p>${esc(W.osmSource[lang])}</p>` : '',
  });
}

// ── Lists ─────────────────────────────────────────────────────────────────────────────────────

function listItems(items: Item[], lang: Lang, metro: MetroStation[]): string {
  return `<ul class="list">${items
    .map((v) => {
      const m = nearestMetro(v.lat, v.lng, metro, 2500);
      const meta = [
        KINDS.find((k) => k.id === v.kind)?.names[lang],
        v.address,
        m && `${W.metro[lang]} ${metroName(m.station, lang)}`,
        v.verifiedAt ? '✓' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `<li><a class="t" href="${placeUrl(lang, v.id)}">${esc(nameOf(v, lang))}</a><span class="m">${esc(meta)}</span></li>`;
    })
    .join('')}</ul>`;
}

const byQuality = (a: Item, b: Item) =>
  Number(!!b.verifiedAt) - Number(!!a.verifiedAt) ||
  Number(!a.osm) - Number(!b.osm) ||
  b.photos.length - a.photos.length ||
  nameOf(a, 'az').localeCompare(nameOf(b, 'az'), 'az');

// ── Write ─────────────────────────────────────────────────────────────────────────────────────

function write(url: string, html: string) {
  const rel = decodeURIComponent(new URL(url).pathname.slice(BASE_PATH.length));
  const file = path.join(DIST, rel, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

async function main() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('run vite build first (dist/ is missing)');
  const { items, metro } = await loadVenues();
  const sitemap: { url: string; lastmod: string }[] = [{ url: SITE, lastmod: TODAY }];

  // Places
  for (const v of items)
    for (const lang of LANGS) {
      write(placeUrl(lang, v.id), placePage(v, lang, items, metro));
      sitemap.push({ url: placeUrl(lang, v.id), lastmod: v.updatedAt.slice(0, 10) });
    }

  // Sport (city) and sport × district lists
  const sportIds = SPORTS.map((s) => s.id).filter((s) => s !== 'other');
  const counts = new Map<SportId, number>();
  for (const sport of sportIds) {
    const inSport = items.filter((v) => sportsOf(v).includes(sport)).sort(byQuality);
    if (!inSport.length) continue;
    counts.set(sport, inSport.length);
    const districts = DISTRICTS.filter((d) => inSport.some((v) => v.district === d.id));
    for (const lang of LANGS) {
      const sName = SPORT_BY_ID[sport].names[lang];
      const alternates = Object.fromEntries(LANGS.map((l) => [l, listUrl(l, sport)])) as Record<Lang, string>;
      const title = `${sName} — ${W.city[lang]}: ${places(inSport.length, lang)}`;
      const body = `
<nav class="crumbs"><a href="${hubUrl(lang)}">SportMaps Baku</a> › ${esc(sName)}</nav>
<h1>${sBadge(sport)} ${esc(sName)} — ${esc(W.city[lang])}</h1>
<p class="sub">${esc(fill(W.listIntro[lang], { sport: sName, where: W.city[lang] }))}</p>
<div class="actions"><a class="btn primary" href="${appListUrl(lang, sport)}">${uIco('map')} ${esc(W.openMap[lang])}</a></div>
<h2>${esc(W.byDistrict[lang])}</h2>
<ul class="grid chips">${districts.map((d) => `<li><a href="${listUrl(lang, sport, d.id)}">${esc(d.names[lang])} · ${inSport.filter((v) => v.district === d.id).length}</a></li>`).join('')}</ul>
<h2>${esc(W.allPlaces[lang])}</h2>
${listItems(inSport, lang, metro)}`;
      write(listUrl(lang, sport), page({ lang, title, description: fill(W.listIntro[lang], { sport: sName, where: W.city[lang] }), url: listUrl(lang, sport), alternates, body }));
      sitemap.push({ url: listUrl(lang, sport), lastmod: TODAY });

      for (const d of districts) {
        const here = inSport.filter((v) => v.district === d.id);
        const dName = d.names[lang];
        const where = `${dName}, ${W.city[lang]}`;
        const alt = Object.fromEntries(LANGS.map((l) => [l, listUrl(l, sport, d.id)])) as Record<Lang, string>;
        const others = districts.filter((x) => x.id !== d.id);
        const b = `
<nav class="crumbs"><a href="${hubUrl(lang)}">SportMaps Baku</a> › <a href="${listUrl(lang, sport)}">${esc(sName)}</a> › ${esc(dName)}</nav>
<h1>${sBadge(sport)} ${esc(sName)} — ${esc(where)}</h1>
<p class="sub">${esc(fill(W.listIntro[lang], { sport: sName, where }))} ${esc(places(here.length, lang))}.</p>
<div class="actions"><a class="btn primary" href="${appListUrl(lang, sport, d.id)}">${uIco('map')} ${esc(W.openMap[lang])}</a></div>
${listItems(here, lang, metro)}
${others.length ? `<h2>${esc(W.otherDistricts[lang])}</h2><ul class="grid chips">${others.map((x) => `<li><a href="${listUrl(lang, sport, x.id)}">${esc(x.names[lang])}</a></li>`).join('')}</ul>` : ''}`;
        write(
          listUrl(lang, sport, d.id),
          page({ lang, title: `${sName} — ${where}: ${places(here.length, lang)}`, description: fill(W.listIntro[lang], { sport: sName, where }), url: listUrl(lang, sport, d.id), alternates: alt, body: b }),
        );
        sitemap.push({ url: listUrl(lang, sport, d.id), lastmod: TODAY });
      }
    }
  }

  // Hub per language
  for (const lang of LANGS) {
    const alternates = Object.fromEntries(LANGS.map((l) => [l, hubUrl(l)])) as Record<Lang, string>;
    const sportsList = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const body = `
<h1>${esc(W.hubTitle[lang])}</h1>
<p class="sub">${esc(W.hubIntro[lang])}</p>
<div class="actions"><a class="btn primary" href="${appUrl(lang)}">${uIco('map')} ${esc(W.openMap[lang])}</a></div>
<h2>${esc(W.bySport[lang])}</h2>
<ul class="grid chips">${sportsList.map(([s, n]) => `<li><a href="${listUrl(lang, s)}">${sIco(s)} ${esc(SPORT_BY_ID[s].names[lang])} · ${n}</a></li>`).join('')}</ul>
<h2>${esc(W.allPlaces[lang])} · ${places(items.length, lang)}</h2>
${listItems([...items].sort(byQuality), lang, metro)}`;
    write(hubUrl(lang), page({ lang, title: `${W.hubTitle[lang]} | SportMaps Baku`, description: W.hubIntro[lang], url: hubUrl(lang), alternates, body }));
    sitemap.push({ url: hubUrl(lang), lastmod: TODAY });
  }

  // 404: old or not-yet-built place links still open the place in the app.
  fs.writeFileSync(
    path.join(DIST, '404.html'),
    `<!doctype html><html lang="az"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SportMaps Baku</title><meta name="robots" content="noindex"><style>${CSS}</style>
<script>
(function () {
  var base = ${JSON.stringify(BASE_PATH)};
  var p = location.pathname.indexOf(base) === 0 ? location.pathname.slice(base.length) : '';
  var m = p.match(/^(az|ru|en|zh)\\/v\\/([^/]+)\\/?$/);
  var lang = (p.match(/^(az|ru|en|zh)(\\/|$)/) || [])[1];
  location.replace(base + (lang ? '?lang=' + lang : '') + (m ? '#/v/' + m[2] : ''));
})();
</script></head><body><main><h1>SportMaps Baku</h1><p>${LANGS.map((l) => esc(W.notFound[l])).join(' · ')}</p><p><a href="${SITE}">SportMaps Baku</a></p></main></body></html>
`,
  );

  fs.writeFileSync(
    path.join(DIST, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap
      .map((s) => `<url><loc>${esc(s.url)}</loc><lastmod>${s.lastmod}</lastmod></url>`)
      .join('\n')}\n</urlset>\n`,
  );
  fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);

  console.log(`seo-pages: ${items.length} places × ${LANGS.length} languages, ${sitemap.length} URLs in sitemap.xml`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
