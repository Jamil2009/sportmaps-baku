import { useEffect, useState } from 'react';
import { KINDS, SPORT_BY_ID, SPORTS } from '../core/catalog';
import { distance } from '../core/geo';
import {
  approveSubmission,
  cleanAbandonedUploads,
  currentModerator,
  listSubmissions,
  publishDraftsOnline,
  rejectSubmission,
  signIn,
  signOut,
  submissionPhotoUrls,
  type Submission,
} from '../core/online';
import { newId } from '../core/photos';
import type { ListedVenue, SportId, Venue, VenueKind } from '../core/types';
import { cleanVenue } from '../core/validate';
import { useLang } from '../i18n';
import { goBack } from '../router';
import { formatDistance, SportLabel, UiIcon } from './bits';

/**
 * Moderation: suggestions from visitors wait here. The moderator sees the photos, nearby places
 * (possible duplicates) and the visitor's contact, fixes the text, picks the photos to keep, and
 * approves (published at once) or rejects. The owner's own drafts can be published from here too.
 */
export function Moderate({ venues, drafts, onChanged }: { venues: ListedVenue[]; drafts: number; onChanged: () => void }) {
  const { t } = useLang();
  const [who, setWho] = useState<string | null>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [list, setList] = useState<Submission[]>();
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const me = await currentModerator().catch(() => undefined);
    setWho(me ?? null);
    if (me) {
      setList(await listSubmissions().catch((e) => (setNote(String(e)), [])));
      // Housekeeping in the background: photos of suggestions that never arrived.
      void cleanAbandonedUploads().catch(() => {});
    }
  };
  useEffect(() => {
    void refresh();
  }, []);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNote(undefined);
    try {
      setNote(await fn());
    } catch (e) {
      setNote(t('error', { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <header className="form-head">
        <button className="btn btn--ghost" onClick={() => goBack('/data')}>
          <UiIcon name="back" /> {t('data')}
        </button>
        <h2><UiIcon name="moderation" size={22} /> {t('moderation')}</h2>
        {who ? (
          <button className="btn btn--ghost btn--small" onClick={() => void signOut().then(refresh)}>
            {t('signOut')}
          </button>
        ) : (
          <span />
        )}
      </header>

      {who === undefined && <p className="loading">{t('loading')}</p>}

      {who === null && (
        <section>
          <form
            className="login"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await signIn(email, password);
                setPassword('');
                await refresh();
                return '✓';
              });
            }}
          >
            <p className="hint">{t('moderatorOnly')}</p>
            <input type="email" autoComplete="username" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input type="password" autoComplete="current-password" placeholder={t('password')} value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="btn btn--primary" disabled={busy || !email || !password}>
              {t('signIn')}
            </button>
          </form>
        </section>
      )}

      {who && (
        <>
          <section className="data-actions">
            <div>
              <p className="muted">
                {t('signedInAs', { email: who })} · {t('pendingCount', { n: list?.length ?? 0 })}
              </p>
              <button
                className="btn"
                disabled={busy || !drafts}
                onClick={() =>
                  void run(async () => {
                    const n = await publishDraftsOnline();
                    onChanged();
                    return t('publishedOnline', { n });
                  })
                }
              >
                <UiIcon name="publish" /> {t('publishOnline', { n: drafts })}
              </button>
              <p className="hint">{t('publishOnlineHint')}</p>
            </div>
            {note && <p className="note">{note}</p>}
          </section>
          {list?.length === 0 && (
            <section className="empty">
              <div className="empty-icon"><UiIcon name="done" size={40} /></div>
              <p>{t('noPending')}</p>
            </section>
          )}
          {list?.map((s) => (
            <ReviewCard
              key={s.id}
              sub={s}
              venues={venues}
              busy={busy}
              onApprove={(venue, keep) =>
                void run(async () => {
                  await approveSubmission(s, venue, keep);
                  setList((l) => l?.filter((x) => x.id !== s.id));
                  onChanged();
                  return t('approvedOk', { name: venue.name });
                })
              }
              onReject={(reason) =>
                void run(async () => {
                  await rejectSubmission(s, reason);
                  setList((l) => l?.filter((x) => x.id !== s.id));
                  return t('rejectedOk');
                })
              }
            />
          ))}
        </>
      )}
    </div>
  );
}

function ReviewCard({
  sub,
  venues,
  busy,
  onApprove,
  onReject,
}: {
  sub: Submission;
  venues: ListedVenue[];
  busy: boolean;
  onApprove: (v: Venue, keepPhotos: string[]) => void;
  onReject: (reason: string) => void;
}) {
  const { t, lang } = useLang();
  const d = sub.data;
  const [name, setName] = useState(String(d['name'] ?? ''));
  const [sports, setSports] = useState<SportId[]>(Array.isArray(d['sports']) ? (d['sports'] as SportId[]).filter((x) => x in SPORT_BY_ID) : []);
  const [kind, setKind] = useState<VenueKind>((d['kind'] as VenueKind) ?? 'indoor');
  const [address, setAddress] = useState(String(d['address'] ?? ''));
  const [description, setDescription] = useState(String(d['description'] ?? ''));
  const [keep, setKeep] = useState<string[]>(sub.photos);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    void submissionPhotoUrls(sub.photos).then(setUrls, () => {});
  }, [sub.photos]);

  const lat = Number(d['lat']);
  const lng = Number(d['lng']);
  const near = venues
    .map((v) => ({ v, d: distance(lat, lng, v.lat, v.lng) }))
    .filter((x) => x.d < 100)
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);

  const approve = () => {
    const now = new Date().toISOString();
    const venue = cleanVenue({
      ...d,
      id: newId('v_'),
      name: name.trim(),
      sports,
      kind,
      address: address.trim(),
      description: description.trim(),
      photos: [],
      features: [],
      source: 'community',
      createdAt: now,
      updatedAt: now,
    });
    if (!venue || !venue.name || !sports.length) return;
    onApprove(venue, keep);
  };

  return (
    <section className="review">
      <div className="batch-head">
        <strong>{name || '—'}</strong>
        <span className="muted">
          {new Date(sub.created_at).toLocaleString(lang === 'zh' ? 'zh-CN' : lang)} ·{' '}
          <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`} target="_blank" rel="noopener noreferrer">
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </a>
        </span>
      </div>
      <div className="review-photos">
        {sub.photos.map((p) => (
          <label key={p} className={`review-photo ${keep.includes(p) ? 'on' : ''}`}>
            {urls[p] ? <img src={urls[p]} alt="" loading="lazy" /> : <div className="photo-skeleton" />}
            <input
              type="checkbox"
              aria-label={`${t('photos')} ${sub.photos.indexOf(p) + 1}`}
              checked={keep.includes(p)}
              onChange={() => setKeep(keep.includes(p) ? keep.filter((x) => x !== p) : [...keep, p])} />
          </label>
        ))}
      </div>
      {near.length > 0 && (
        <div className="warn">
          {t('duplicates')}
          <ul>
            {near.map(({ v, d: m }) => (
              <li key={v.id}>
                <a href={`#/v/${encodeURIComponent(v.id)}`} target="_blank" rel="noopener">
                  {v.name || SPORT_BY_ID[v.sports[0] ?? 'other'].names[lang]}
                </a>{' '}
                · {formatDistance(m, t)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="fields">
        <label className="wide">
          {t('name')}
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t('address')}
          <input value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <label>
          {t('kind')}
          <select value={kind} onChange={(e) => setKind(e.target.value as VenueKind)}>
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.names[lang]}
              </option>
            ))}
          </select>
        </label>
        <div className="wide chips">
          {SPORTS.map((s) => (
            <button
              type="button"
              key={s.id}
              className={`chip ${sports.includes(s.id) ? 'chip--on' : ''}`}
              style={{ '--c': s.color } as React.CSSProperties}
              onClick={() => setSports(sports.includes(s.id) ? sports.filter((x) => x !== s.id) : [...sports, s.id])}
            >
              <SportLabel id={s.id} />
            </button>
          ))}
        </div>
        <label className="wide">
          {t('description')}
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
      </div>
      <dl className="facts">
        {(['phone', 'instagram', 'hours', 'landmark'] as const).map((k) =>
          d[k] ? (
            <div key={k} className="fact">
              <dt>{k === 'instagram' ? 'Instagram' : t(k)}</dt>
              <dd>{String(d[k])}</dd>
            </div>
          ) : null,
        )}
        {sub.contact && (
          <div className="fact">
            <dt>{t('suggestContact')}</dt>
            <dd>{sub.contact}</dd>
          </div>
        )}
      </dl>
      <div className="check-actions">
        <button className="btn btn--primary" disabled={busy || !name.trim() || !sports.length} onClick={approve}>
          <UiIcon name="check" /> {t('approve')} ({keep.length} <UiIcon name="camera" size={15} />)
        </button>
        <button
          className="btn btn--ghost btn--danger"
          disabled={busy}
          onClick={() => {
            const reason = prompt(t('rejectReason'));
            if (reason !== null) onReject(reason);
          }}
        >
          <UiIcon name="close" /> {t('reject')}
        </button>
      </div>
    </section>
  );
}
