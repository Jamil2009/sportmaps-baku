import { SPORT_BY_ID, SPORTS } from '../core/catalog';
import { newId } from '../core/photos';
import { dayNames } from '../core/schedule';
import type { Audience, ListedCoach, Section, Session, SportId } from '../core/types';
import { UiIcon } from './bits';
import { useLang, type Key } from '../i18n';

const AUDIENCES: [Audience, Key][] = [
  ['kids', 'audKids'],
  ['adults', 'audAdults'],
  ['women', 'audWomen'],
];

export function newSection(sport: SportId): Section {
  return { id: newId('s_'), sport, audience: [], sessions: [{ days: [], start: '19:00', end: '20:30' }] };
}

interface Props {
  sections: Section[];
  /** Sports already ticked for the venue: the first one without a section is offered first. */
  sports: SportId[];
  coaches: ListedCoach[];
  onChange: (s: Section[]) => void;
}

export function SectionsEditor({ sections, sports, coaches, onChange }: Props) {
  const { t, lang } = useLang();
  const days = dayNames(lang);
  const update = (i: number, patch: Partial<Section>) =>
    onChange(sections.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const updateSession = (i: number, j: number, patch: Partial<Session>) =>
    update(i, { sessions: sections[i]!.sessions.map((x, k) => (k === j ? { ...x, ...patch } : x)) });

  const add = () => {
    const sport = sports.find((s) => !sections.some((x) => x.sport === s)) ?? sports[0] ?? 'boxing';
    onChange([...sections, newSection(sport)]);
  };

  return (
    <div className="sections-editor">
      <datalist id="coach-names">
        {coaches.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>
      <p className="hint">{t('sectionsHint')}</p>
      {sections.map((s, i) => (
        <fieldset key={s.id} className="section-edit" style={{ '--c': SPORT_BY_ID[s.sport].color } as React.CSSProperties}>
          <div className="section-edit-head">
            <select value={s.sport} aria-label={t('sports')} onChange={(e) => update(i, { sport: e.target.value as SportId })}>
              {SPORTS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.names[lang]}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn--ghost btn--small btn--danger" onClick={() => onChange(sections.filter((_, k) => k !== i))}>
              {t('removeSection')}
            </button>
          </div>
          <div className="fields">
            <label>
              {t('sectionPrice')}
              <input value={s.price ?? ''} onChange={(e) => update(i, { price: e.target.value })} placeholder={t('pricePlaceholder')} />
            </label>
            <label>
              {t('ages')}
              <input value={s.ages ?? ''} onChange={(e) => update(i, { ages: e.target.value })} placeholder={t('agesPlaceholder')} />
            </label>
            <label>
              {t('coach')}
              <input
                value={s.coach ?? ''}
                list="coach-names"
                autoComplete="off"
                placeholder={t('coachPlaceholder')}
                onChange={(e) => {
                  // Typing or picking an existing coach's exact name links their page.
                  const name = e.target.value;
                  const match = coaches.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());
                  const { coachId: _old, ...rest } = s;
                  onChange(sections.map((x, k) => (k === i ? { ...rest, coach: name, ...(match ? { coachId: match.id } : {}) } : x)));
                }}
              />
              {s.coachId ? (
                <small className="hint"><UiIcon name="check" size={14} /> {t('coachLinked')}</small>
              ) : coaches.length > 0 ? (
                <small className="hint">{t('coachLinkHint')}</small>
              ) : null}
            </label>
            <div>
              <span className="field-label">{t('audience')}</span>
              <div className="chips">
                {AUDIENCES.map(([a, key]) => (
                  <button
                    type="button"
                    key={a}
                    className={`chip ${s.audience.includes(a) ? 'chip--on' : ''}`}
                    aria-pressed={s.audience.includes(a)}
                    onClick={() =>
                      update(i, { audience: s.audience.includes(a) ? s.audience.filter((x) => x !== a) : [...s.audience, a] })
                    }
                  >
                    {t(key)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <span className="field-label">{t('schedule')}</span>
          {s.sessions.map((x, j) => (
            <div key={j} className="session-edit">
              <div className="days" role="group" aria-label={t('schedule')}>
                {days.map((name, d) => (
                  <button
                    type="button"
                    key={d}
                    className={x.days.includes(d + 1) ? 'on' : ''}
                    aria-pressed={x.days.includes(d + 1)}
                    onClick={() =>
                      updateSession(i, j, { days: x.days.includes(d + 1) ? x.days.filter((y) => y !== d + 1) : [...x.days, d + 1] })
                    }
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="session-times">
                <input type="time" aria-label={t('from')} value={x.start} onChange={(e) => updateSession(i, j, { start: e.target.value })} />
                <span>–</span>
                <input type="time" aria-label={t('to')} value={x.end ?? ''} onChange={(e) => updateSession(i, j, { end: e.target.value })} />
                <input
                  className="session-group"
                  value={x.group ?? ''}
                  aria-label={t('group')}
                  placeholder={t('groupPlaceholder')}
                  onChange={(e) => updateSession(i, j, { group: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  aria-label={t('removeTime')}
                  title={t('removeTime')}
                  onClick={() => update(i, { sessions: s.sessions.filter((_, k) => k !== j) })}
                >
                  <UiIcon name="close" />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="btn btn--link"
            onClick={() => {
              const last = s.sessions[s.sessions.length - 1];
              update(i, { sessions: [...s.sessions, { days: [], start: last?.start ?? '19:00', ...(last?.end ? { end: last.end } : {}) }] });
            }}
          >
            {t('addTime')}
          </button>
          <label className="section-note">
            <span className="field-label">{t('note')}</span>
            <input value={s.note ?? ''} onChange={(e) => update(i, { note: e.target.value })} />
          </label>
        </fieldset>
      ))}
      <button type="button" className="btn" onClick={add}>
        {t('addSection')}
      </button>
    </div>
  );
}
