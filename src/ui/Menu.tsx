import { useEffect, useState } from 'react';
import { onlineEnabled } from '../core/online';
import { setThemePref, themePref, type ThemePref } from '../core/theme';
import type { ListedVenue, MetroStation } from '../core/types';
import { LANGS, useLang } from '../i18n';
import { catalogLink, go } from '../router';
import { UiIcon } from './bits';
import { VenueList } from './Browse';
import type { Near } from './near';
import type { UiIconName } from './uiIcons';

/** Places saved on this device (the heart), nearest first if we know where the user is. */
export function SavedPage({ venues, near, metro, onSelect }: { venues: ListedVenue[]; near: Near | undefined; metro?: MetroStation[] | undefined; onSelect: (id: string) => void }) {
  const { t } = useLang();
  return (
    <div className="page">
      <header className="form-head form-head--big">
        <h1>{t('savedTab')}</h1>
      </header>
      <section className="plain">
        {venues.length ? (
          <VenueList venues={venues} userPos={near} metro={metro} onSelect={onSelect} />
        ) : (
          <div className="empty">
            <UiIcon name="heart" size={40} />
            <h2>{t('savedEmpty')}</h2>
            <p>{t('savedEmptyText')}</p>
            <button className="btn btn--primary" onClick={() => go('/')}>
              {t('map')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}
let installEvent: InstallEvent | undefined;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e as InstallEvent;
});
const installed = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function MenuPage({ owner, badge, coachCount }: { owner: boolean; badge: number; coachCount: number }) {
  const { t, lang, setLang } = useLang();
  const [pref, setPref] = useState<ThemePref>(themePref);
  const [canInstall, setCanInstall] = useState(!!installEvent);
  useEffect(() => {
    const on = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  const Item = ({ icon, label, hint, href, onClick, count }: { icon: UiIconName; label: string; hint?: string; href?: string; onClick?: () => void; count?: number }) => {
    const inner = (
      <>
        <UiIcon name={icon} size={22} />
        <span>
          {label}
          {hint && <small>{hint}</small>}
        </span>
        {!!count && <b className="count">{count}</b>}
        {(href || onClick) && <UiIcon name="chevron" size={18} className="menu-go" />}
      </>
    );
    return <li>{href ? <a href={href}>{inner}</a> : onClick ? <button onClick={onClick}>{inner}</button> : <div>{inner}</div>}</li>;
  };
  return (
    <div className="page">
      <header className="form-head form-head--big">
        <h1>{t('menu')}</h1>
      </header>
      <section className="plain menu">
        <ul className="menu-list">
          {onlineEnabled && Item({ icon: 'plus', label: t('suggestTitle'), hint: t('suggestMenuHint'), href: '#/suggest' })}
          {import.meta.env.PROD && Item({ icon: 'catalog', label: t('catalog'), href: catalogLink(lang) })}
          {(coachCount > 0 || owner) && Item({ icon: 'user', label: t('coaches'), href: '#/coaches' })}
          {Item({ icon: 'info', label: t('about'), href: '#/about' })}
          {!installed() &&
            (canInstall
              ? Item({ icon: 'install', label: t('install'), onClick: () => void installEvent?.prompt() })
              : isIos() && Item({ icon: 'install', label: t('install'), hint: t('installIos') }))}
        </ul>

        <h2>{t('language')}</h2>
        <div className="segmented segmented--even">
          {LANGS.map((l) => (
            <button key={l.id} lang={l.id} className={l.id === lang ? 'on' : ''} aria-pressed={l.id === lang} onClick={() => setLang(l.id)}>
              {{ az: 'Azərbaycan', ru: 'Русский', en: 'English', zh: '中文' }[l.id]}
            </button>
          ))}
        </div>

        <h2>{t('appearance')}</h2>
        <div className="segmented segmented--even">
          {(['auto', 'light', 'dark'] as const).map((p) => (
            <button
              key={p}
              className={p === pref ? 'on' : ''}
              aria-pressed={p === pref}
              onClick={() => {
                setThemePref(p);
                setPref(p);
              }}
            >
              <UiIcon name={p === 'auto' ? 'auto' : p === 'light' ? 'sun' : 'moon'} /> {t(`theme_${p}` as 'theme_auto')}
            </button>
          ))}
        </div>

        <h2>{t('ownerArea')}</h2>
        <ul className="menu-list">
          {owner && Item({ icon: 'folder', label: t('data'), hint: t('ownerHint'), href: '#/data', count: badge })}
          {onlineEnabled && Item({ icon: 'moderation', label: owner ? t('moderation') : t('ownerSignIn'), href: '#/moderate' })}
          {!onlineEnabled && !owner && Item({ icon: 'folder', label: t('data'), href: '#/data' })}
        </ul>
      </section>
    </div>
  );
}
