import { SPORT_BY_ID } from '../core/catalog';
import { bakuNow } from '../core/hours';
import { isPriceStale } from '../core/price';
import { formatDays, formatTime, todayStatus, weekday } from '../core/schedule';
import type { Audience, ListedCoach, Section } from '../core/types';
import { SportLabel, UiIcon } from './bits';
import { useLang, type Key } from '../i18n';

const AUD_KEY: Record<Audience, Key> = { kids: 'audKids', adults: 'audAdults', women: 'audWomen' };

/** The sections of a venue as cards: sport, price, who it is for, schedule, coach. */
export function SectionsView({
  sections,
  coaches = [],
  priceCheckedAt,
}: {
  sections: Section[];
  coaches?: ListedCoach[];
  priceCheckedAt?: string | undefined;
}) {
  const stale = isPriceStale(priceCheckedAt, new Date());
  const { t, lang } = useLang();
  const today = weekday(bakuNow());
  return (
    <section className="sections">
      <h3>{t('sections')}</h3>
      {sections.map((s) => {
        const sport = SPORT_BY_ID[s.sport];
        return (
          <div key={s.id} className="section-card" style={{ '--c': sport.color } as React.CSSProperties}>
            <div className="section-head">
              <strong>
                <SportLabel id={s.sport} />
              </strong>
              {s.price && <span className={`section-price ${stale ? 'price-stale' : ''}`}>≈ {s.price}</span>}
            </div>
            {(s.audience.length > 0 || s.ages) && (
              <div className="section-tags">
                {s.audience.map((a) => (
                  <span key={a} className="badge badge--muted">
                    {t(AUD_KEY[a])}
                  </span>
                ))}
                {s.ages && (
                  <span className="badge badge--muted">
                    {t('ages')}: {s.ages}
                  </span>
                )}
              </div>
            )}
            {s.sessions.length > 0 && (
              <ul className="sessions">
                {s.sessions.map((x, i) => (
                  <li key={i} className={x.days.includes(today) ? 'is-today' : ''}>
                    <span>{formatDays(x.days, lang, t('everyDay'))}</span>
                    <span className="session-time">{formatTime(x)}</span>
                    {x.group && <span className="muted">{x.group}</span>}
                    {x.days.includes(today) && <span className="today-tag">{t('today')}</span>}
                  </li>
                ))}
              </ul>
            )}
            {(() => {
              const linked = s.coachId ? coaches.find((c) => c.id === s.coachId) : undefined;
              if (linked)
                return (
                  <div className="section-coach">
                    <UiIcon name="user" size={15} /> {t('coach')}: <a href={`#/coach/${encodeURIComponent(linked.id)}`}>{linked.name}</a>
                  </div>
                );
              return s.coach ? (
                <div className="section-coach">
                  <UiIcon name="user" size={15} /> {t('coach')}: {s.coach}
                </div>
              ) : null;
            })()}
            {s.note && <div className="muted">{s.note}</div>}
          </div>
        );
      })}
    </section>
  );
}

/** One line for lists: "Now: Boxing, until 20:30" or "Today 19:00 · Boxing". */
export function TodayLine({ sections }: { sections: Section[] | undefined }) {
  const { t, lang } = useLang();
  const status = todayStatus(sections, bakuNow());
  if (!status) return null;
  const name = (sport: keyof typeof SPORT_BY_ID) => SPORT_BY_ID[sport].names[lang];
  if (status.running) {
    const r = status.running;
    return (
      <span className="today-line today-line--now">
        ● {t('nowRunning', { what: name(r.sport), end: r.session.end ?? '…' })}
      </span>
    );
  }
  const n = status.next!;
  return <span className="today-line">
      <UiIcon name="clock" size={14} /> {t('nextToday', { time: n.session.start, what: name(n.sport) })}</span>;
}
