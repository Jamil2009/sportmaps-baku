import { useEffect, useRef, useState } from 'react';
import { displayName } from '../core/naming';
import { REPORT_KINDS, sendReport, type ReportKind } from '../core/online';
import { reencode } from '../core/photos';
import type { ListedVenue } from '../core/types';
import { useLang, type Key } from '../i18n';
import { goBack } from '../router';
import { UiIcon } from './bits';
import type { UiIconName } from './uiIcons';

/**
 * "Report a problem" with a place, for visitors: what is wrong, a few words, photos if any. It
 * goes to moderation (and a Telegram message to the owner); nothing on the site changes by itself.
 */
const MAX_PHOTOS = 4;

const KIND: Record<ReportKind, { key: Key; icon: UiIconName }> = {
  closed: { key: 'rk_closed', icon: 'door' },
  phone: { key: 'rk_phone', icon: 'phone' },
  hours: { key: 'rk_hours', icon: 'clock' },
  schedule: { key: 'rk_schedule', icon: 'calendar' },
  location: { key: 'rk_location', icon: 'pin' },
  photos: { key: 'rk_photos', icon: 'camera' },
  other: { key: 'rk_other', icon: 'edit' },
};

interface Shot {
  url: string;
  blob: Blob;
}

export function Report({ venue, preset }: { venue: ListedVenue | undefined; preset?: string | undefined }) {
  const { t, lang } = useLang();
  const ownerPhotos = preset === 'addphotos';
  const [kind, setKind] = useState<ReportKind | undefined>(ownerPhotos ? 'photos' : REPORT_KINDS.find((k) => k === preset));
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [trap, setTrap] = useState(''); // hidden field: only bots fill it in
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => shots.forEach((s) => URL.revokeObjectURL(s.url)), []); // eslint-disable-line

  const back = () => goBack(venue ? `/v/${encodeURIComponent(venue.id)}` : '/');

  if (!venue)
    return (
      <div className="page">
        <p className="muted">{t('nothingFound')}</p>
      </div>
    );
  const name = displayName(venue, lang);

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const added: Shot[] = [];
    for (const f of Array.from(files).slice(0, MAX_PHOTOS - shots.length)) {
      try {
        // Re-encoded here, so location and camera data never leave the phone.
        const { full } = await reencode(f);
        added.push({ blob: full, url: URL.createObjectURL(full) });
      } catch {
        setError(t('photoFailed'));
      }
    }
    setShots((s) => [...s, ...added]);
  };

  const send = async () => {
    setError(undefined);
    if (!kind) return setError(t('reportTitle'));
    if (kind === 'photos' && !shots.length) return setError(t('reportNeedPhoto'));
    if (kind !== 'closed' && kind !== 'photos' && !shots.length && message.trim().length < 3) return setError(t('reportNeedText'));
    if (trap) return setDone(true); // a bot: pretend it worked
    try {
      setBusy(t('reportSending', { done: 0, total: shots.length }));
      await sendReport(
        {
          venueId: venue.id,
          venueName: name,
          kind,
          ...(message.trim() ? { message: message.trim() } : {}),
          ...(contact.trim() ? { contact: contact.trim() } : {}),
          photos: shots.map((s) => s.blob),
        },
        (d, total) => setBusy(t('reportSending', { done: d, total })),
      );
      setDone(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/from you right now/.test(msg) ? t('limitYou') : /waiting for review|right now/.test(msg) ? t('limitAll') : t('suggestFailed', { msg }));
    } finally {
      setBusy(undefined);
    }
  };

  if (done)
    return (
      <div className="page">
        <section className="suggest-done">
          <div className="empty-icon">
            <UiIcon name="thanks" size={44} />
          </div>
          <h2>{t('reportThanks')}</h2>
          <p>{ownerPhotos ? t('ownerAddThanks') : t('reportThanksText')}</p>
          <button className="btn btn--primary" onClick={back}>
            <UiIcon name="back" /> {name}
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
          <button type="button" className="btn btn--ghost" onClick={back}>
            <UiIcon name="back" /> {t('cancel')}
          </button>
          <h2>{ownerPhotos ? t('ownerAddTitle') : t('report')}</h2>
          <span />
        </header>

        <section>
          <p className="report-place">
            <UiIcon name="pin" size={16} /> <strong>{name}</strong>
          </p>
          {ownerPhotos ? (
            <p className="muted">{t('ownerAddIntro')}</p>
          ) : (
            <>
              <h3>{t('reportTitle')}</h3>
              <div className="report-kinds" role="radiogroup" aria-label={t('reportTitle')}>
                {REPORT_KINDS.map((k) => (
                  <button
                    type="button"
                    key={k}
                    role="radio"
                    aria-checked={kind === k}
                    className={`report-kind ${kind === k ? 'on' : ''}`}
                    onClick={() => setKind(k)}
                  >
                    <UiIcon name={KIND[k].icon} size={20} />
                    {t(KIND[k].key)}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="fields">
          <label className="wide">
            {t('reportMessage')}
            <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={ownerPhotos ? t('ownerAddNoteHint') : t('reportHint')} maxLength={1000} />
          </label>
        </section>

        <section>
          <h3>{t('reportPhotos', { max: MAX_PHOTOS })}</h3>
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
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void addPhotos(e.target.files).then(() => (e.target.value = ''))} />
          <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => void addPhotos(e.target.files).then(() => (e.target.value = ''))} />
        </section>

        <section className="fields">
          <label className="wide">
            {t('reportContact')}
            <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder={t('suggestContactHint')} maxLength={150} />
          </label>
          {/* Honeypot: hidden from people, bots fill it in. */}
          <label className="trap" aria-hidden="true">
            Website
            <input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
          </label>
        </section>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {busy && <p className="note">{busy}</p>}
        <button type="submit" className="btn btn--primary btn--wide" disabled={!!busy}>
          <UiIcon name="send" /> {t('reportSend')}
        </button>
      </form>
    </div>
  );
}
