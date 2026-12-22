import { useEffect, useMemo, useRef, useState } from 'react';
import { DISTRICTS, FEATURES, KINDS, PITCH_SIZES, SPORTS } from '../core/catalog';
import { displayName } from '../core/naming';
import { today } from '../core/data';
import { distance, findDistrict } from '../core/geo';
import { reverseGeocode } from '../core/nominatim';
import { formatPhone, isMobile, normalizePhone } from '../core/phone';
import { addPhoto, newId } from '../core/photos';
import { priceSigns } from '../core/price';
import { allSports, cleanSections } from '../core/schedule';
import { parsePaste } from '../core/smartPaste';
import { saveLocalVenue } from '../core/store';
import { safeUrl } from '../core/validate';
import type { DistrictId, DistrictShape, FeatureId, ListedCoach, ListedVenue, Section, Source, SportId, Venue, VenueKind } from '../core/types';
import { useLang } from '../i18n';
import { formatDistance, Photo, SportLabel, UiIcon } from './bits';
import { LocationPicker, type LatLng } from './LocationPicker';
import { FEATURE_ICON } from './uiIcons';
import { newSection, SectionsEditor } from './SectionsEditor';

interface Props {
  initial?: ListedVenue | undefined;
  venues: ListedVenue[];
  coaches: ListedCoach[];
  districts: DistrictShape[];
  onSaved: (id: string) => void;
  onCancel: () => void;
}

const isPhone = () => matchMedia('(pointer: coarse)').matches;

export function VenueForm({ initial, venues, coaches, districts, onSaved, onCancel }: Props) {
  const { t, lang } = useLang();
  const [name, setName] = useState(initial?.name ?? '');
  const [sports, setSports] = useState<SportId[]>(initial?.sports ?? []);
  const [kind, setKind] = useState<VenueKind>(initial?.kind ?? 'outdoor');
  const [pos, setPos] = useState<LatLng | undefined>(initial ? { lat: initial.lat, lng: initial.lng } : undefined);
  const [district, setDistrict] = useState<DistrictId | ''>(initial?.district ?? '');
  const [settlement, setSettlement] = useState(initial?.settlement ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [addressAuto, setAddressAuto] = useState(false);
  const [landmark, setLandmark] = useState(initial?.landmark ?? '');
  const [photos, setPhotos] = useState<string[]>(initial?.photos ?? []);
  const [photoGps, setPhotoGps] = useState<LatLng>();
  const [phone, setPhone] = useState(initial?.phone ? formatPhone(initial.phone) : '');
  const [whatsapp, setWhatsapp] = useState(initial?.whatsapp ? formatPhone(initial.whatsapp) : '');
  const [instagram, setInstagram] = useState(initial?.instagram ?? '');
  const [website, setWebsite] = useState(initial?.website ?? '');
  const [hours, setHours] = useState(initial?.hours ?? '');
  const [free, setFree] = useState(initial?.free ?? false);
  const [price, setPrice] = useState(initial?.price ?? '');
  const [priceLevel, setPriceLevel] = useState<0 | 1 | 2 | 3>(initial?.priceLevel ?? 0);
  const [pitchSize, setPitchSize] = useState(initial?.pitchSize ?? '');
  const [surface, setSurface] = useState(initial?.surface ?? '');
  const [features, setFeatures] = useState<FeatureId[]>(initial?.features ?? []);
  const [sections, setSections] = useState<Section[]>(initial?.sections ?? []);
  const [description, setDescription] = useState(initial?.description ?? '');
  const [source, setSource] = useState<Source>(initial?.source ?? 'visit');
  const [verifiedToday, setVerifiedToday] = useState(!initial);
  const [paste, setPaste] = useState('');
  const [pasteNote, setPasteNote] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const districtTouched = useRef(!!initial?.district);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);

  // District from the boundaries (offline), street address from Nominatim (online).
  useEffect(() => {
    if (!pos) return;
    if (!districtTouched.current) setDistrict(findDistrict(pos.lat, pos.lng, districts) ?? '');
    if ((address && !addressAuto) || !navigator.onLine) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      reverseGeocode(pos.lat, pos.lng, ctl.signal)
        .then((r) => {
          if (r.address) {
            setAddress(r.address);
            setAddressAuto(true);
          }
          if (r.settlement) setSettlement((s) => s || r.settlement!);
        })
        .catch(() => {});
    }, 900);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
    // Only a new point should trigger a lookup.
  }, [pos]); // eslint-disable-line

  const nearby = useMemo(
    () =>
      pos
        ? venues
            .filter((v) => v.id !== initial?.id)
            .map((v) => ({ v, d: distance(pos.lat, pos.lng, v.lat, v.lng) }))
            .filter((x) => x.d < 70)
            .sort((a, b) => a.d - b.d)
            .slice(0, 3)
        : [],
    [pos, venues, initial?.id],
  );

  const onPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setPhotoBusy(true);
    try {
      for (const file of Array.from(files)) {
        try {
          const p = await addPhoto(file);
          setPhotos((list) => [...list, p.id]);
          if (p.gps) {
            setPhotoGps(p.gps);
            setPos((cur) => cur ?? p.gps);
          }
        } catch {
          setError(t('photoFailed'));
        }
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const applyPaste = () => {
    const r = parsePaste(paste);
    const found: string[] = [];
    if (r.name && !name) (setName(r.name), found.push(t('name')));
    if (r.phones[0] && !phone) (setPhone(formatPhone(r.phones[0])), found.push(t('phone')));
    const wa = r.whatsapp ?? (r.phones[0] && isMobile(r.phones[0]) && /whats|wa\.me|вотсап|ватсап/i.test(paste) ? r.phones[0] : undefined);
    if (wa && !whatsapp) (setWhatsapp(formatPhone(wa)), found.push('WhatsApp'));
    if (r.instagram && !instagram) (setInstagram(r.instagram), found.push('Instagram'));
    if (r.website && !website) (setWebsite(r.website), found.push(t('website')));
    if (r.hours && !hours) (setHours(r.hours), found.push(t('hours')));
    if (r.price && !price) (setPrice(r.price), found.push(t('price')));
    if (r.free) (setFree(true), found.push(t('free')));
    if (r.lat !== undefined && r.lng !== undefined) (setPos({ lat: r.lat, lng: r.lng }), found.push(t('location')));
    const newSports = r.sports.filter((s) => !sports.includes(s));
    if (newSports.length) (setSports([...sports, ...newSports]), found.push(t('sports')));
    // Training times go into the section of the pasted sport (created if needed).
    if (r.sessions.length) {
      const sport = r.sports[0] ?? sports[0] ?? 'boxing';
      const i = sections.findIndex((x) => x.sport === sport);
      if (i >= 0) {
        const cur = sections[i]!;
        const kept = cur.sessions.filter((x) => x.days.length);
        setSections(sections.map((x, k) => (k === i ? { ...cur, sessions: [...kept, ...r.sessions] } : x)));
      } else setSections([...sections, { ...newSection(sport), sessions: r.sessions }]);
      found.push(t('scheduleFound'));
    }
    const notes = [found.length ? t('smartFound', { list: found.join(', ') }) : t('smartNothing')];
    if (r.shortMapLink) notes.push(t('shortLinkHint'));
    setPasteNote(notes.join(' '));
  };

  const save = async () => {
    setError(undefined);
    if (!pos) return setError(t('needLocation'));
    const cleanedSections = cleanSections(sections);
    const venueSports = allSports(sports, cleanedSections);
    if (!venueSports.length) return setError(t('needSport'));
    setBusy(true);
    const now = new Date().toISOString();
    const phoneE = normalizePhone(phone);
    const waE = normalizePhone(whatsapp);
    const ig = instagram.trim().replace(/^@/, '').replace(/^.*instagram\.com\//i, '').replace(/[/?].*$/, '');
    const site = website.trim();
    const verifiedAt = verifiedToday ? today() : initial?.verifiedAt;
    const sectionPrices = (list: Section[] | undefined) => (list ?? []).map((x) => x.price ?? '').join('|');
    const hasPrice = (!free && !!price.trim()) || cleanedSections.some((x) => x.price);
    const pricesChanged =
      hasPrice && (price.trim() !== (initial?.price ?? '') || sectionPrices(cleanedSections) !== sectionPrices(initial?.sections));
    const optional: { [K in keyof Venue]?: Venue[K] | undefined } = {
      district: district || undefined,
      settlement: settlement.trim(),
      address: address.trim(),
      landmark: landmark.trim(),
      phone: phoneE ?? (phone.trim() || undefined),
      whatsapp: waE,
      instagram: ig,
      website: safeUrl(site),
      hours: hours.trim(),
      free: free || undefined,
      priceLevel: free || !priceLevel ? undefined : priceLevel,
      price: free ? undefined : price.trim(),
      // A price written down now gets today's date, so visitors see how fresh it is.
      priceCheckedAt: pricesChanged ? today() : hasPrice ? initial?.priceCheckedAt : undefined,
      pitchSize: sports.includes('football') ? pitchSize : undefined,
      surface: surface.trim(),
      description: description.trim(),
      verifiedAt,
      osmId: initial?.osmId,
      sections: cleanedSections.length ? cleanedSections : undefined,
    };
    const v = {
      id: initial?.id ?? newId('v_'),
      name: name.trim(),
      sports: venueSports,
      kind,
      lat: Math.round(pos.lat * 1e6) / 1e6,
      lng: Math.round(pos.lng * 1e6) / 1e6,
      photos,
      features,
      source: verifiedToday && source === 'osm' ? 'visit' : source,
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
    } as Venue;
    for (const [k, val] of Object.entries(optional)) if (val !== undefined && val !== '') (v as unknown as Record<string, unknown>)[k] = val;
    try {
      await saveLocalVenue(v);
      dirty.current = false;
      onSaved(v.id);
    } catch (e) {
      setError(t('error', { msg: String(e) }));
      setBusy(false);
    }
  };

  // Unsaved changes: warn before the tab is closed or the form is cancelled.
  const dirty = useRef(false);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const cancel = () => {
    if (!dirty.current || confirm(t('discardChanges'))) onCancel();
  };

  const toggle = <X,>(list: X[], x: X) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  return (
    <form
      className="form"
      onChangeCapture={() => (dirty.current = true)}
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest('.chips, .segmented, .days, .photo-add, .sections-editor')) dirty.current = true;
      }}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <header className="form-head">
        <button type="button" className="btn btn--ghost" onClick={cancel}>
          <UiIcon name="back" /> {t('cancel')}
        </button>
        <h2>{initial ? t('editTitle') : t('addTitle')}</h2>
        <button type="submit" className="btn btn--primary" disabled={busy || photoBusy}>
          {busy ? t('saving') : t('save')}
        </button>
      </header>

      <section>
        <h3>{t('photos')}</h3>
        <div className="photo-row">
          {photos.map((id, i) => (
            <div key={id} className="photo-thumb">
              <Photo id={id} thumb alt="" />
              {i === 0 && <span className="photo-cover">{t('coverPhoto')}</span>}
              <button type="button" className="photo-remove" aria-label={t('removePhoto')} onClick={() => setPhotos(photos.filter((p) => p !== id))}>
                <UiIcon name="close" />
              </button>
            </div>
          ))}
          <button type="button" className="photo-add" onClick={() => cameraInput.current?.click()} disabled={photoBusy}>
            <UiIcon name="camera" size={26} />
            <span>{t('takePhoto')}</span>
          </button>
          <button type="button" className="photo-add" onClick={() => galleryInput.current?.click()} disabled={photoBusy}>
            <UiIcon name="gallery" size={26} />
            <span>{t('choosePhotos')}</span>
          </button>
        </div>
        {photoGps && <p className="hint"><UiIcon name="check" size={14} /> {t('photoGpsUsed')}</p>}
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onPhotos(e.target.files).then(() => (e.target.value = ''))} />
        <input ref={galleryInput} type="file" accept="image/*" multiple hidden onChange={(e) => void onPhotos(e.target.files).then(() => (e.target.value = ''))} />
      </section>

      <section>
        <h3>{t('location')}</h3>
        <LocationPicker value={pos} onChange={setPos} photoGps={photoGps} autoLocate={!initial && isPhone()} />
        {nearby.length > 0 && (
          <div className="warn">
            {t('duplicates')}
            <ul>
              {nearby.map(({ v, d }) => (
                <li key={v.id}>
                  {displayName(v, lang)} · {formatDistance(d, t)}{' '}
                  {/* New tab: the form and its photos stay as they are. */}
                  <a className="btn btn--link" href={`#/v/${encodeURIComponent(v.id)}`} target="_blank" rel="noopener">
                    {t('openIt')}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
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
              onClick={() => setSports(toggle(sports, s.id))}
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

      <section>
        <h3>{t('sections')}</h3>
        <SectionsEditor sections={sections} sports={sports} coaches={coaches} onChange={setSections} />
      </section>

      <section>
        <details className="smart">
          <summary><UiIcon name="magic" size={18} /> {t('smartPaste')}</summary>
          <p className="hint">{t('smartPasteHint')}</p>
          <textarea rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} />
          <button type="button" className="btn" onClick={applyPaste} disabled={!paste.trim()}>
            {t('smartPasteButton')}
          </button>
          {pasteNote && <p className="hint">{pasteNote}</p>}
        </details>
      </section>

      <section className="fields">
        <label>
          {t('name')}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('namePlaceholder')} />
        </label>
        <label>
          {t('district')}
          <select
            value={district}
            onChange={(e) => {
              districtTouched.current = true;
              setDistrict(e.target.value as DistrictId | '');
            }}
          >
            <option value="">—</option>
            {DISTRICTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.names[lang]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('settlement')}
          <input value={settlement} onChange={(e) => setSettlement(e.target.value)} />
        </label>
        <label>
          {t('address')}
          <input
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setAddressAuto(false);
            }}
          />
          {addressAuto && <small className="hint">{t('autoAddress')}</small>}
        </label>
        <label className="wide">
          {t('landmark')}
          <input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder={t('landmarkHint')} />
        </label>
      </section>

      <section className="fields">
        <h3 className="wide">{t('contacts')}</h3>
        <label>
          {t('phone')}
          <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+994 50 123 45 67" />
        </label>
        <label>
          WhatsApp
          <input type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+994 50 123 45 67" />
        </label>
        <label>
          Instagram
          <input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@club.name" autoCapitalize="off" />
        </label>
        <label>
          {t('website')}
          <input type="url" inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} autoCapitalize="off" />
        </label>
      </section>

      <section className="fields">
        <label>
          {t('hours')}
          <input value={hours} onChange={(e) => setHours(e.target.value)} placeholder="09:00–23:00" />
        </label>
        <div className="wide">
          <span className="field-label">{t('priceLevel')}</span>
          <div className="segmented price-levels">
            <button type="button" className={free ? 'on' : ''} aria-pressed={free} onClick={() => (setFree(true), setPriceLevel(0))}>
              {t('free')}
            </button>
            {([1, 2, 3] as const).map((l) => (
              <button
                type="button"
                key={l}
                className={!free && priceLevel === l ? 'on' : ''}
                aria-pressed={!free && priceLevel === l}
                onClick={() => (setFree(false), setPriceLevel(l))}
              >
                {priceSigns(l)} {t(`level${l}` as 'level1')}
              </button>
            ))}
            <button type="button" className={!free && !priceLevel ? 'on' : ''} onClick={() => (setFree(false), setPriceLevel(0))}>
              {t('priceUnknown')}
            </button>
          </div>
        </div>
        <label>
          {t('exactPrice')}
          <input value={free ? '' : price} disabled={free} onChange={(e) => setPrice(e.target.value)} placeholder="40 AZN / saat" />
          <small className="hint">{t('exactPriceHint')}</small>
        </label>
        {sports.includes('football') && (
          <label>
            {t('pitchSize')}
            <select value={pitchSize} onChange={(e) => setPitchSize(e.target.value)}>
              <option value="">—</option>
              {PITCH_SIZES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t('surface')}
          <input value={surface} onChange={(e) => setSurface(e.target.value)} />
        </label>
        <div className="wide">
          <h3>{t('features')}</h3>
          <div className="chips">
            {FEATURES.map((f) => (
              <button
                type="button"
                key={f.id}
                className={`chip ${features.includes(f.id) ? 'chip--on' : ''}`}
                aria-pressed={features.includes(f.id)}
                onClick={() => setFeatures(toggle(features, f.id))}
              >
                <UiIcon name={FEATURE_ICON[f.id] ?? 'check'} size={16} /> {f.names[lang]}
              </button>
            ))}
          </div>
        </div>
        <label className="wide">
          {t('description')}
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
      </section>

      <section className="fields">
        <label>
          {t('source')}
          <select value={source} onChange={(e) => setSource(e.target.value as Source)}>
            <option value="visit">{t('sourceVisit')}</option>
            <option value="internet">{t('sourceInternet')}</option>
            {initial?.source === 'osm' && <option value="osm">{t('sourceOsm')}</option>}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={verifiedToday} onChange={(e) => setVerifiedToday(e.target.checked)} /> <UiIcon name="done" size={16} /> {t('verifiedToday')}
        </label>
      </section>

      {error && <p className="error">{error}</p>}
      <button type="submit" className="btn btn--primary btn--wide" disabled={busy || photoBusy}>
        {busy ? t('saving') : t('save')}
      </button>
    </form>
  );
}
