import { useRef, useState } from 'react';
import { SPORT_BY_ID, SPORTS } from '../core/catalog';
import { displayName } from '../core/naming';
import { formatPhone, normalizePhone, whatsappLink } from '../core/phone';
import { addPhoto, newId } from '../core/photos';
import { formatDays, formatTime } from '../core/schedule';
import { matches } from '../core/search';
import { saveLocalCoach } from '../core/store';
import type { Coach, ListedCoach, ListedVenue, SportId } from '../core/types';
import { useLang } from '../i18n';
import { go, goBack } from '../router';
import { Photo, SportChip, SportIcon, SportLabel, UiIcon } from './bits';

const coachPath = (id: string) => `/coach/${encodeURIComponent(id)}`;

function Avatar({ coach, size }: { coach: Coach; size: 'small' | 'big' }) {
  const sport = SPORT_BY_ID[coach.sports[0] ?? 'other'];
  return coach.photo ? (
    <Photo id={coach.photo} thumb={size === 'small'} alt={coach.name} className={`avatar avatar--${size}`} />
  ) : (
    <div className={`avatar avatar--${size} avatar--empty`} style={{ '--c': sport.color } as React.CSSProperties}>
      {coach.name.trim().charAt(0).toUpperCase() || <UiIcon name="user" size={28} />}
    </div>
  );
}

/** Where a coach teaches: every section that links to them. */
export function coachVenues(coachId: string, venues: ListedVenue[]) {
  return venues.flatMap((v) => (v.sections ?? []).filter((s) => s.coachId === coachId).map((s) => ({ v, s })));
}

export function CoachList({ coaches, venues }: { coaches: ListedCoach[]; venues: ListedVenue[] }) {
  const { t, lang } = useLang();
  const [q, setQ] = useState('');
  const [sport, setSport] = useState<SportId | ''>('');
  const usedSports = SPORTS.filter((s) => coaches.some((c) => c.sports.includes(s.id)));
  const shown = coaches.filter((c) => (!sport || c.sports.includes(sport)) && (!q.trim() || matches(c.haystack, q)));
  return (
    <div className="page">
      <header className="form-head">
        <button className="btn btn--ghost" onClick={() => go('/')}>
          <UiIcon name="back" /> {t('map')}
        </button>
        <h2>{t('coaches')}</h2>
        <button className="btn btn--primary" onClick={() => go('/coaches/add')} aria-label={t('addCoach')} title={t('addCoach')}>
          <UiIcon name="plus" />
        </button>
      </header>
      <section>
        <input type="search" className="search search--wide" placeholder={t('coachSearch')} aria-label={t('coachSearch')} value={q} onChange={(e) => setQ(e.target.value)} />
        {usedSports.length > 1 && (
          <div className="chips">
            {usedSports.map((s) => (
              <button
                key={s.id}
                className={`chip ${sport === s.id ? 'chip--on' : ''}`}
                style={{ '--c': s.color } as React.CSSProperties}
                aria-pressed={sport === s.id}
                onClick={() => setSport(sport === s.id ? '' : s.id)}
              >
                <SportLabel id={s.id} />
              </button>
            ))}
          </div>
        )}
        <div className="list-count">{t('coachCount', { n: shown.length })}</div>
        {!coaches.length && <p className="muted">{t('noCoaches')}</p>}
        <div className="coach-grid">
          {shown.map((c) => {
            const places = new Set(coachVenues(c.id, venues).map((x) => x.v.id)).size;
            return (
              <button key={c.id} className="card coach-card" onClick={() => go(coachPath(c.id))}>
                <Avatar coach={c} size="small" />
                <div className="card-body">
                  <div className="card-title">
                    <span>{c.name}</span>
                  </div>
                  <div className="card-meta">
                    {c.sports.map((s, i) => (
                      <span key={s} className="inline-sport">
                        {i > 0 && ' · '}
                        <SportIcon id={s} size={18} /> {SPORT_BY_ID[s].names[lang]}
                      </span>
                    ))}
                  </div>
                  <div className="card-meta">
                    {c.experience ? `${t('experience')}: ${c.experience}` : ''}
                    {places ? (
                      <>
                        {c.experience ? ' · ' : ''}
                        <UiIcon name="pin" size={14} /> {places}
                      </>
                    ) : (
                      ''
                    )}
                  </div>
                  {c.status === 'draft' && <span className="badge badge--draft"><UiIcon name="edit" size={14} /> {t('draft')}</span>}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function CoachPage({
  coach: c,
  venues,
  onDelete,
  onShare,
}: {
  coach: ListedCoach;
  venues: ListedVenue[];
  onDelete: (c: ListedCoach) => void;
  onShare: (url: string) => void;
}) {
  const { t, lang } = useLang();
  const places = coachVenues(c.id, venues);
  return (
    <div className="page">
      <header className="form-head">
        <button className="btn btn--ghost" onClick={() => goBack('/coaches')}>
          <UiIcon name="back" /> {t('coaches')}
        </button>
        <span />
        <button className="btn btn--ghost" onClick={() => go(`${coachPath(c.id)}/edit`)}>
          <UiIcon name="edit" /> {t('edit')}
        </button>
      </header>
      <section className="coach-page">
        <div className="coach-hero">
          <Avatar coach={c} size="big" />
          <div>
            <h2 className="detail-title">{c.name}</h2>
            <div className="chips">
              {c.sports.map((s) => (
                <SportChip key={s} id={s} />
              ))}
            </div>
            {c.experience && (
              <div>
                {t('experience')}: <strong>{c.experience}</strong>
              </div>
            )}
            {c.status === 'draft' && <span className="badge badge--draft"><UiIcon name="edit" size={14} /> {t('draft')}</span>}
          </div>
        </div>

        <div className="actions">
          {c.phone && (
            <a className="btn" href={`tel:${c.phone}`}>
              <UiIcon name="phone" /> {formatPhone(c.phone)}
            </a>
          )}
          {c.whatsapp && (
            <a className="btn" href={whatsappLink(c.whatsapp)} target="_blank" rel="noopener noreferrer">
              <UiIcon name="whatsapp" /> {t('whatsapp')}
            </a>
          )}
          {c.instagram && (
            <a className="btn" href={`https://instagram.com/${c.instagram}`} target="_blank" rel="noopener noreferrer">
              <UiIcon name="instagram" /> @{c.instagram}
            </a>
          )}
        </div>

        {c.achievements && (
          <>
            <h3><UiIcon name="trophy" size={20} /> {t('achievements')}</h3>
            <p className="description">{c.achievements}</p>
          </>
        )}
        {c.bio && (
          <>
            <h3>{t('bio')}</h3>
            <p className="description">{c.bio}</p>
          </>
        )}

        <h3><UiIcon name="pin" size={20} /> {t('whereTeaches')}</h3>
        {places.length === 0 && <p className="muted">{t('noVenuesYet')}</p>}
        {places.map(({ v, s }) => (
          <a key={v.id + s.id} className="card coach-place" href={`#/v/${encodeURIComponent(v.id)}`}>
            <div className="card-body">
              <div className="card-title">
                <span>{displayName(v, lang)}</span>
              </div>
              <div className="card-meta">
                <SportIcon id={s.sport} size={18} /> {SPORT_BY_ID[s.sport].names[lang]}
                {s.price ? ` · ${s.price}` : ''}
              </div>
              {s.sessions.map((x, i) => (
                <div key={i} className="card-meta">
                  {formatDays(x.days, lang, t('everyDay'))} {formatTime(x)}
                  {x.group ? ` · ${x.group}` : ''}
                </div>
              ))}
            </div>
          </a>
        ))}

        <div className="detail-foot">
          <button className="btn btn--link" onClick={() => onShare(`${location.origin}${location.pathname}#${coachPath(c.id)}`)}>
            <UiIcon name="share" /> {t('share')}
          </button>
          <button className="btn btn--link btn--danger" onClick={() => onDelete(c)}>
            {t('delete')}
          </button>
        </div>
      </section>
    </div>
  );
}

export function CoachForm({ initial, onSaved }: { initial?: ListedCoach | undefined; onSaved: (id: string) => void }) {
  const { t } = useLang();
  const [name, setName] = useState(initial?.name ?? '');
  const [sports, setSports] = useState<SportId[]>(initial?.sports ?? []);
  const [photo, setPhoto] = useState(initial?.photo);
  const [experience, setExperience] = useState(initial?.experience ?? '');
  const [achievements, setAchievements] = useState(initial?.achievements ?? '');
  const [bio, setBio] = useState(initial?.bio ?? '');
  const [phone, setPhone] = useState(initial?.phone ? formatPhone(initial.phone) : '');
  const [whatsapp, setWhatsapp] = useState(initial?.whatsapp ? formatPhone(initial.whatsapp) : '');
  const [instagram, setInstagram] = useState(initial?.instagram ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const save = async () => {
    if (!name.trim()) return setError(t('needName'));
    setBusy(true);
    const now = new Date().toISOString();
    const c: Coach = {
      id: initial?.id ?? newId('c_'),
      name: name.trim(),
      sports,
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
    };
    const phoneE = normalizePhone(phone);
    const waE = normalizePhone(whatsapp);
    const ig = instagram.trim().replace(/^@/, '').replace(/^.*instagram\.com\//i, '').replace(/[/?].*$/, '');
    if (photo) c.photo = photo;
    if (experience.trim()) c.experience = experience.trim();
    if (achievements.trim()) c.achievements = achievements.trim();
    if (bio.trim()) c.bio = bio.trim();
    if (phoneE) c.phone = phoneE;
    if (waE) c.whatsapp = waE;
    if (ig) c.instagram = ig;
    try {
      await saveLocalCoach(c);
      onSaved(c.id);
    } catch (e) {
      setError(t('error', { msg: String(e) }));
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <header className="form-head">
          <button type="button" className="btn btn--ghost" onClick={() => goBack('/coaches')}>
            <UiIcon name="back" /> {t('cancel')}
          </button>
          <h2>{initial ? t('editCoach') : t('newCoach')}</h2>
          <button type="submit" className="btn btn--primary" disabled={busy || photoBusy}>
            {busy ? t('saving') : t('save')}
          </button>
        </header>

        <section className="coach-form-top">
          <button type="button" className="photo-add photo-add--round" onClick={() => fileInput.current?.click()} aria-label={t('coachPhoto')}>
            {photo ? <Photo id={photo} thumb alt="" /> : <>
                <UiIcon name="camera" size={28} />
                <span>{t('coachPhoto')}</span>
              </>}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setPhotoBusy(true);
              void addPhoto(f)
                .then((p) => setPhoto(p.id), () => setError(t('photoFailed')))
                .finally(() => setPhotoBusy(false));
            }}
          />
          <label className="grow">
            <span className="field-label">{t('coachName')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </label>
        </section>

        <section>
          <h3>{t('sports')}</h3>
          <div className="chips">
            {SPORTS.map((s) => (
              <button
                type="button"
                key={s.id}
                className={`chip ${sports.includes(s.id) ? 'chip--on' : ''}`}
                style={{ '--c': s.color } as React.CSSProperties}
                aria-pressed={sports.includes(s.id)}
                onClick={() => setSports(sports.includes(s.id) ? sports.filter((x) => x !== s.id) : [...sports, s.id])}
              >
                <SportLabel id={s.id} />
              </button>
            ))}
          </div>
        </section>

        <section className="fields">
          <label>
            {t('experience')}
            <input value={experience} onChange={(e) => setExperience(e.target.value)} placeholder={t('experiencePlaceholder')} />
          </label>
          <label>
            Instagram
            <input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@coach.name" autoCapitalize="off" />
          </label>
          <label>
            {t('phone')}
            <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+994 50 123 45 67" />
          </label>
          <label>
            WhatsApp
            <input type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+994 50 123 45 67" />
          </label>
          <label className="wide">
            {t('achievements')}
            <textarea rows={3} value={achievements} onChange={(e) => setAchievements(e.target.value)} placeholder={t('achievementsPlaceholder')} />
          </label>
          <label className="wide">
            {t('bio')}
            <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
          </label>
        </section>

        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn btn--primary btn--wide" disabled={busy || photoBusy}>
          {busy ? t('saving') : t('save')}
        </button>
      </form>
    </div>
  );
}
