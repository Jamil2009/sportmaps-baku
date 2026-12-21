import { useEffect, useRef, useState } from 'react';
import { displayName } from '../core/data';
import { forgetPhotoUrls } from '../core/photos';
import { clearLocal } from '../core/store';
import { canPublishToRepo, exportDrafts, importDrafts, publishToRepo } from '../core/transfer';
import type { Coach, Venue } from '../core/types';
import { useLang } from '../i18n';
import { goBack } from '../router';
import { UiIcon } from './bits';
import { onlineEnabled } from '../core/online';

interface Props {
  drafts: Venue[];
  coachDrafts: Coach[];
  published: Venue[];
  publishedCoaches: Coach[];
  osmCount: number;
  /** Suggestions waiting for review (only known when logged in as moderator). */
  pending: number;
  onChanged: (reloadData: boolean) => void;
}

export function DataPage({ drafts, coachDrafts, published, publishedCoaches, osmCount, pending, onChanged }: Props) {
  const total = drafts.length + coachDrafts.length;
  const { t, lang } = useLang();
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [canPublish, setCanPublish] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void canPublishToRepo().then(setCanPublish);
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

  const doExport = () =>
    run(async () => {
      const { file, venues, photos } = await exportDrafts();
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: file.name });
          return `✓ ${file.name}`;
        } catch {
          // share cancelled: download instead
        }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      return `✓ ${file.name} (${venues} / ${photos})`;
    });

  const doImport = (file: File) =>
    run(async () => {
      const r = await importDrafts(file, { venues: published, coaches: publishedCoaches });
      onChanged(false);
      return t('imported', { v: r.venues, p: r.photos });
    });

  const doPublish = () =>
    run(async () => {
      const r = await publishToRepo();
      forgetPhotoUrls();
      onChanged(true);
      return t('publishedOk', { n: r.venues }) + (r.skipped.length ? ` (${t('skippedOlder', { n: r.skipped.length })})` : '');
    });

  const doClear = () => {
    if (!confirm(t('confirmClear'))) return;
    void run(async () => {
      await clearLocal();
      forgetPhotoUrls();
      onChanged(false);
      return '✓';
    });
  };

  return (
    <div className="page">
      <header className="form-head">
        <button className="btn btn--ghost" onClick={() => goBack('/')}>
          <UiIcon name="back" /> {t('map')}
        </button>
        <h2>{t('dataTitle')}</h2>
        <span />
      </header>

      <section>
        <p>
          <strong>{t('draftsCount', { n: total })}</strong>
        </p>
        <p className="muted">{t('publishedCount', { n: published.filter((v) => !v.deleted).length, m: osmCount })}</p>
        {total === 0 ? (
          <p className="muted">{t('noDrafts')}</p>
        ) : (
          <ul className="draft-list">
            {drafts.map((v) => (
              <li key={v.id}>
                {v.deleted ? <UiIcon name="trash" size={15} /> : <UiIcon name="edit" size={15} />}{' '}
                <a href={`#/v/${encodeURIComponent(v.id)}`}>{displayName(v, lang, t('unnamed'))}</a>
                {v.photos.length ? (
                  <>
                    {' · '}
                    <UiIcon name="camera" size={14} /> {v.photos.length}
                  </>
                ) : (
                  ''
                )}
              </li>
            ))}
            {coachDrafts.map((c) => (
              <li key={c.id}>
                {c.deleted ? <UiIcon name="trash" size={15} /> : <UiIcon name="user" size={15} />}{' '}
                <a href={`#/coach/${encodeURIComponent(c.id)}`}>{c.name}</a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="data-actions">
        {onlineEnabled && (
          <div>
            <a className="btn btn--primary" href="#/moderate">
              <UiIcon name="moderation" /> {t('moderation')}
              {pending > 0 && <span className="count count--alert">{pending}</span>}
            </a>
            <p className="hint">{t('publishOnlineHint')}</p>
          </div>
        )}
        <div>
          <a className="btn btn--primary" href="#/batch">
            <UiIcon name="camera" /> {t('batchOpen')}
          </a>
          <p className="hint">{t('batchHint')}</p>
        </div>
        <div>
          <a className="btn btn--primary" href="#/check">
            <UiIcon name="done" /> {t('toCheck')}
          </a>
          <p className="hint">{t('toCheckHint')}</p>
        </div>
        <div>
          <button className="btn" disabled={busy || !total} onClick={() => void doExport()}>
            <UiIcon name="upload" /> {t('exportDrafts')}
          </button>
          <p className="hint">{t('exportHint')}</p>
        </div>
        <div>
          <button className="btn" disabled={busy} onClick={() => fileInput.current?.click()}>
            <UiIcon name="download" /> {t('importDrafts')}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void doImport(f);
            }}
          />
        </div>
        <div>
          <button className="btn btn--primary" disabled={busy || !canPublish || !total} onClick={() => void doPublish()}>
            <UiIcon name="publish" /> {t('publish')}
          </button>
          <p className="hint">{canPublish ? t('publishHint') : t('publishOnlyDev')}</p>
        </div>
        {note && <p className="note">{note}</p>}
        {total > 0 && (
          <button className="btn btn--link btn--danger" disabled={busy} onClick={doClear}>
            {t('clearDrafts')}
          </button>
        )}
      </section>

      <section>
        <h3>{t('howItWorks')}</h3>
        <ol className="how">
          <li>{t('how1')}</li>
          <li>{t('how2')}</li>
          <li>{t('how3')}</li>
        </ol>
      </section>
    </div>
  );
}
