import { useEffect, useRef, useState } from 'react';
import { KINDS, SPORTS } from '../core/catalog';
import { distance, findDistrict } from '../core/geo';
import { reverseGeocode } from '../core/nominatim';
import { sendSuggestion } from '../core/online';
import { formatPhone, normalizePhone } from '../core/phone';
import { reencode } from '../core/photos';
import { priceSigns } from '../core/price';
import type { DistrictShape, ListedVenue, SportId, VenueKind } from '../core/types';
import { useLang } from '../i18n';
import { goBack } from '../router';
import { formatDistance, SportLabel, UiIcon } from './bits';
import { LocationPicker, type LatLng } from './LocationPicker';

/**
 * "Suggest a place" for visitors: name, point, sport and at least 4 photos (2 for an outdoor
 * court). It goes to moderation; nothing appears on the site until a moderator approves it.
 */
const MAX_PHOTOS = 8;
export const minPhotos = (kind: VenueKind) => (kind === 'outdoor' ? 2 : 4);

interface Shot {
  url: string;
  blob: Blob;
}

export function Suggest({ venues, districts }: { venues: ListedVenue[]; districts: DistrictShape[] }) {
  const { t, lang } = useLang();
  const [name, setName] = useState('');
  const [sports, setSports] = useState<SportId[]>([]);
  const [kind, setKind] = useState<VenueKind>('indoor');
  const [pos, setPos] = useState<LatLng>();
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [phone, setPhone] = useState('');
  const [instagram, setInstagram] = useState('');
  const [hours, setHours] = useState('');
  const [priceLevel, setPriceLevel] = useState<0 | 1 | 2 | 3>(0);
  const [free, setFree] = useState(false);
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState(''); // hidden field: only bots fill it in
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  // Street from the point, like in the owner's form.
  useEffect(() => {
    if (!pos || !navigator.onLine) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      reverseGeocode(pos.lat, pos.lng, ctl.signal)
        .then((r) => r.address && setAddress((a) => a || r.address!))
        .catch(() => {});
    }, 900);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [pos]);

  useEffect(() => () => shots.forEach((s) => URL.revokeObjectURL(s.url)), []); // eslint-disable-line

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(t('suggestReading'));
    const room = MAX_PHOTOS - shots.length;
    const added: Shot[] = [];
    for (const f of Array.from(files).slice(0, room)) {
      try {
        // Re-encoded here, so location and camera data never leave the phone.
        const { full } = await reencode(f);
        added.push({ blob: full, url: URL.createObjectURL(full) });
      } catch {
        setError(t('photoFailed'));
      }
    }
    setShots((s) => [...s, ...added]);
    setBusy(undefined);
  };

  const nearby = pos
    ? venues
        .map((v) => ({ v, d: distance(pos.lat, pos.lng, v.lat, v.lng) }))
        .filter((x) => x.d < 80 && x.v.name)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3)
    : [];

  const need = minPhotos(kind);
  const send = async () => {
    setError(undefined);
    if (name.trim().length < 2) return setError(t('needName'));
    if (!pos) return setError(t('needLocation'));
    if (!sports.length) return setError(t('needSport'));
    if (shots.length < need) return setError(t('suggestNeedPhotos', { n: need }));
    if (!consent) return setError(t('suggestNeedConsent'));
    if (trap) return setDone(true); // a bot: pretend it worked
    const district = findDistrict(pos.lat, pos.lng, districts);
    const phoneE = normalizePhone(phone);
    const ig = instagram.trim().replace(/^@/, '').replace(/^.*instagram\.com\//i, '').replace(/[/?].*$/, '');
    try {
      setBusy(t('suggestSending', { done: 0, total: shots.length }));
      await sendSuggestion(
        {
          venue: {
            name: name.trim(),
            sports,
            kind,
            lat: Math.round(pos.lat * 1e6) / 1e6,
            lng: Math.round(pos.lng * 1e6) / 1e6,
            features: [],
            ...(district ? { district } : {}),
            ...(address.trim() ? { address: address.trim() } : {}),
            ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
            ...(phoneE ? { phone: phoneE } : {}),
            ...(ig ? { instagram: ig } : {}),
            ...(hours.trim() ? { hours: hours.trim() } : {}),
            ...(free ? { free: true } : priceLevel ? { priceLevel } : {}),
            ...(description.trim() ? { description: description.trim() } : {}),
          },
          photos: shots.map((s) => s.blob),
          ...(contact.trim() ? { contact: contact.trim() } : {}),
        },
        (d, total) => setBusy(t('suggestSending', { done: d, total })),
      );
      setDone(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // The server's spam limits, in the visitor's language.
      setError(
        /from you right now/.test(msg)
          ? t('limitYou')
          : /waiting for review|right now/.test(msg)
            ? t('limitAll')
            : t('suggestFailed', { msg }),
      );
    } finally {
      setBusy(undefined);
    }
  };

  if (done)
    return (
      <div className="page">
        <section className="suggest-done">
          <div className="empty-icon"><UiIcon name="thanks" size={44} /></div>
          <h2>{t('suggestThanks')}</h2>
          <p>{t('suggestThanksText')}</p>
          <button className="btn btn--primary" onClick={() => goBack('/')}>
            {t('map')}
          </button>
        </section>
      </div>
    );

  return (
    <div className="page">
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <header className="form-head">
          <button type="button" className="btn btn--ghost" onClick={() => goBack('/')}>
            <UiIcon name="back" /> {t('cancel')}
          </button>
          <h2>{t('suggestTitle')}</h2>
          <span />
        </header>
        <p className="hint">{t('suggestIntro')}</p>

        <section>
          <h3>
            {t('photos')} <span className="muted">({t('suggestPhotoRule', { n: need, max: MAX_PHOTOS })})</span>
          </h3>
          <div className="photo-row">
            {shots.map((s, i) => (
              <div key={s.url} className="photo-thumb">
                <img src={s.url} alt="" />
                <button
                  type="button"
                  className="photo-remove"
                  aria-label={t('removePhoto')}
                  onClick={() => {
                    URL.revokeObjectURL(s.url);
                    setShots(shots.filter((_, k) => k !== i));
                  }}
                >
                  <UiIcon name="close" />
                </button>
              </div>
            ))}
            {shots.length < MAX_PHOTOS && (
              <>
                <button type="button" className="photo-add" onClick={() => cameraInput.current?.click()}>
                  <UiIcon name="camera" size={26} />
                  <span>{t('takePhoto')}</span>
                </button>
                <button type="button" className="photo-add" onClick={() => fileInput.current?.click()}>
                  <UiIcon name="gallery" size={26} />
                  <span>{t('choosePhotos')}</span>
                </button>
              </>
            )}
          </div>
          <p className="hint">
            {shots.length} / {need}+
          </p>
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void addPhotos(e.target.files).then(() => (e.target.value = ''))} />
          <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => void addPhotos(e.target.files).then(() => (e.target.value = ''))} />
        </section>

        <section className="fields">
          <label className="wide">
            {t('name')} *
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('namePlaceholder')} maxLength={120} required />
          </label>
        </section>

        <section>
          <h3>{t('location')} *</h3>
          <LocationPicker value={pos} onChange={setPos} autoLocate={false} />
          {nearby.length > 0 && (
            <div className="warn">
              {t('suggestMaybeExists')}
              <ul>
                {nearby.map(({ v, d }) => (
                  <li key={v.id}>
                    <a href={`#/v/${encodeURIComponent(v.id)}`} target="_blank" rel="noopener">
                      {v.name}
                    </a>{' '}
                    · {formatDistance(d, t)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section>
          <h3>{t('sports')} *</h3>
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
          <h3>{t('kind')}</h3>
          <div className="segmented">
            {KINDS.map((k) => (
              <button type="button" key={k.id} className={kind === k.id ? 'on' : ''} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
                {k.names[lang]}
              </button>
            ))}
          </div>
        </section>

        <section className="fields">
          <label>
            {t('address')}
            <input value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <label>
            {t('landmark')}
            <input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder={t('landmarkHint')} />
          </label>
          <label>
            {t('phone')}
            <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => normalizePhone(phone) && setPhone(formatPhone(normalizePhone(phone)!))} placeholder="+994 50 123 45 67" />
          </label>
          <label>
            Instagram
            <input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@club.name" autoCapitalize="off" />
          </label>
          <label>
            {t('hours')}
            <input value={hours} onChange={(e) => setHours(e.target.value)} placeholder="Пн-Сб 09:00-22:00" />
          </label>
          <div className="wide">
            <span className="field-label">{t('priceLevel')}</span>
            <div className="segmented price-levels">
              <button type="button" className={free ? 'on' : ''} onClick={() => (setFree(true), setPriceLevel(0))}>
                {t('free')}
              </button>
              {([1, 2, 3] as const).map((l) => (
                <button type="button" key={l} className={!free && priceLevel === l ? 'on' : ''} onClick={() => (setFree(false), setPriceLevel(l))}>
                  {priceSigns(l)} {t(`level${l}` as 'level1')}
                </button>
              ))}
              <button type="button" className={!free && !priceLevel ? 'on' : ''} onClick={() => (setFree(false), setPriceLevel(0))}>
                {t('priceUnknown')}
              </button>
            </div>
          </div>
          <label className="wide">
            {t('suggestAbout')}
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('suggestAboutHint')} maxLength={2000} />
          </label>
          <label className="wide">
            {t('suggestContact')}
            <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder={t('suggestContactHint')} maxLength={150} />
          </label>
          {/* Honeypot: hidden from people, bots fill it in. */}
          <label className="trap" aria-hidden="true">
            Website
            <input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
          </label>
          <label className="check wide">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> {t('suggestConsent')}
          </label>
        </section>

        {error && <p className="error">{error}</p>}
        {busy && <p className="note">{busy}</p>}
        <button type="submit" className="btn btn--primary btn--wide" disabled={!!busy}>
          <UiIcon name="send" /> {t('suggestSend')}
        </button>
      </form>
    </div>
  );
}
