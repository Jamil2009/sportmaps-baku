# SportMaps Baku

**A map and directory of sports venues in Baku**: football pitches and stadiums, courts, gyms, and boxing, MMA, wrestling, judo and swimming clubs. Each place has its address, nearest metro station, opening hours, price level, phone, classes with their weekly schedule, and a "✓ checked in person" mark with a date.

**Live:** https://jamil2009.github.io/sportmaps-baku/ · Interface in Azerbaijani, Russian, English and Chinese · [Русская версия README](README.ru.md)

![SportMaps Baku on a desktop](docs/screenshots/desktop.jpg)

![On a phone: the map, a place, places near a metro station, the dark theme](docs/screenshots/phones.jpg)

## Why

In Baku it is hard to answer a simple question: *where can I train near me, and when?* Many gyms and pitches are not on online maps, or show outdated phone numbers and hours. Classes are often announced only on Instagram. This project puts the places on one map and keeps them honest:

- every place shows whether it was **checked in person**, and when;
- prices are shown as a **level** (₼ / ₼₼ / ₼₼₼ / free). An exact price appears only when someone reported it, marked "≈" with the month it was noted, and it turns grey after six months.

## What it does

- **Map of 680 places** that stays readable: the places we know most about get a label with their sport and name, no two labels ever touch, and the rest are quiet dots that turn into labels as you zoom in. On a phone a tap opens a **card at the bottom**; swiping goes through the places nearby and the map follows. Light and dark themes (automatic, or chosen in the menu). The base map is a sharp **vector map** whose labels follow the interface language: "Баку", "Bakı" or "巴库".
- **One search box** for everything: a sport, a district, a metro station, a place or a street address. It suggests while you type, works from the keyboard and understands both alphabets, so "Ясамал" finds "Yasamal".
- **"Near me"**: by GPS or around any metro station or address, nearest first, with the distance and the walking time. The chosen point is stored only on the device.
- **Filters**: sport, all 12 districts, distance, kind of place, price, "open now", "training today", "for kids", checked in person, only places with a name. A link such as `?sport=boxing&district=yasamal` opens the app already filtered.
- **Saved places** (the heart) stay on the device and work offline.
- **A place page that helps**: walking time, other places of the same sport nearby, and one-tap buttons to send the hours, phone or photos that are missing.
- **Open now** (always by the clock in Baku): works out "Open until 22:00" or "Closed · opens at 09:00" from opening hours. These can be in OpenStreetMap syntax (`Mo-Sa 08:00-21:30`) or plain Azerbaijani, Russian or English text (`Hər gün 07:00–23:00`, `Пн-Сб 09:00-22:00`).
- **Classes and coaches**: one place can have several classes (gym + boxing + wrestling). Each class has its own price, ages, coach and weekly schedule, and the list shows "● Now: Boxing, until 20:30".
- **Adding places on site**: photo from the camera and GPS, then the district (worked out offline from its borders) and the street.
  - **Smart paste**: paste an Instagram bio or a map link, and the phone, WhatsApp, hours, price, coordinates and schedule fill themselves in.
  - **"Photos from a walk"**: photos taken at the same spot become one place.
- **"Report a problem"** on any place: closed, other phone, hours or schedule, wrong spot on the map, new photos. Reports go to moderation with a Telegram alert. The moderator fixes the place, or adds the photos to it with one button.
- **"Suggest a place"** for visitors (name, location and at least 4 photos). Suggestions go to a **moderation** panel. The moderator gets a Telegram message, keeps or drops each photo, edits the text and approves, and the place appears on the map at once.
- **A page of its own for every named place** (215 places × 4 languages), plus lists such as "Boxing — Yasamal", for search engines and link previews. Shared links show the place's name and photo in WhatsApp and Telegram.
- **Works offline** after the first visit. Drafts and photos are kept on the device.

![Generated pages for search engines and link previews, and the app in Chinese](docs/screenshots/pages.jpg)

## Design

The idea is the court. Until a place has photos, its page opens with a line drawing of its own sport's court: a football pitch, a boxing ring, swimming lanes. The interface itself is neutral, with orange only for the main action. All other colour belongs to the sports: on the map and in lists each place is shown by the thing you play with (a green football, a blue dumbbell, a red glove), and each court is drawn on its own surface: grass, hardwood, clay, water. The 21 sport drawings and the courts were made for this project as plain SVG. The app has one hand-written stylesheet with light and dark tokens and no UI library.

## How it works

| Part | How |
|---|---|
| App | React 19 + TypeScript, Vite. Hash routes. Pages a visit rarely needs load on demand. |
| Map | Leaflet for pins, with a MapLibre GL vector base map from OpenFreeMap underneath. A small layout step (`src/core/pinLayout.ts`) decides which places have room for a label or a tile; the dots are one canvas. Markers are reused between redraws. The map library is fetched in parallel with the data. Without WebGL the map falls back to plain pins. |
| Data | Plain JSON files in the repo: 665 imported OpenStreetMap places (ODbL), checked places, coaches, district borders and metro stations. Places approved online come from Supabase. Layers merge in order: imported → published → online → this device's drafts. "Tombstones" hide places. |
| Online part | Supabase (Postgres, storage, auth). Row-level security decides who can do what:<br>• visitors may only *insert* a suggestion and upload photos into a pending folder;<br>• only moderators can read suggestions and publish.<br>A database trigger sends the Telegram alert; the bot token lives in Supabase Vault. |
| Anti-spam | Limits per sender (3 suggestions per 10 minutes, 15 waiting). The sender is a salted SHA-256 of the IP from Cloudflare's header. The address itself is never stored, and the hash is wiped after review.<br>Upload rules: only `pending/<uuid>/<1-8>.jpg`, at most 8 per suggestion. Photos left behind are cleaned up automatically. |
| Privacy | Every photo is re-encoded in the browser before saving, which removes GPS, time and camera data. No accounts for visitors, no analytics, no trackers. |
| Security | A strict Content-Security-Policy. Everything loaded or imported is validated and cleaned. The local publishing endpoint accepts only localhost or a one-time code. |
| Search pages | `scripts/seo-pages.ts` runs after the build and writes:<br>• static pages (no JavaScript) with JSON-LD (`SportsActivityLocation`), `hreflang` and Open Graph tags;<br>• `sitemap.xml` (1201 URLs) and `robots.txt`;<br>• a `404.html` that sends unknown place links into the app.<br>The site is rebuilt daily so places approved online get pages too. |
| Quality | TypeScript in strict mode, 48 unit tests (opening hours, schedules, prices, search, filters, place names, smart paste). CI checks types and tests before every deploy to GitHub Pages. The code was reviewed separately for bugs, phone performance and accessibility; the review checked contrast, touch targets, labels and reduced motion. |

## Data and licences

- Typeface: [Geologica](https://github.com/googlefonts/geologica) (SIL Open Font License), served from the site itself; it covers Azerbaijani, Cyrillic and the ₼ sign.
- Interface icons: [Tabler Icons](https://tabler.io/icons) (MIT, © Paweł Kuna). The sport drawings were made for this project.
- Imported places: © OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/). The base map: OpenFreeMap, © OpenMapTiles, OpenStreetMap data.
- Places from the internet were added only from text and links shared by hand, or from official lists. Nothing is scraped from Instagram or Google Maps. A place's Google Maps link is stored as a link only.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run phone    # the same over HTTPS on the local network (camera and GPS on a phone)
npm run check    # types + tests
npm run build    # dist/ + the generated pages
npm run osm      # download OpenStreetMap places again
```

Online part (optional): create a Supabase project, run [`supabase/schema.sql`](supabase/schema.sql), [`supabase/reports.sql`](supabase/reports.sql) (and [`supabase/notify-telegram.sql`](supabase/notify-telegram.sql) for Telegram alerts), then put the project URL and the public key in `.env.local` as `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`. Without them the site works from the files in the repo. A step-by-step guide in Russian is in [`docs/supabase-setup.ru.md`](docs/supabase-setup.ru.md).
