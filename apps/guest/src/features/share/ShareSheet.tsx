import { useEffect, useRef, useState } from 'react';
import { Button, Dialog } from '@resort3d/ui';
import { track } from '../../app/analytics';
import { useAnnounce } from '../../app/announcer';
import { useI18n } from '../../app/i18n';
import { whatsappHref } from './shareUrl';

/** C2 ShareSheet: the link of the open room (or of the search), WhatsApp and copy. No personal data in the text. */
export function ShareSheet(props: { resortName: string; url: string; room: string | null; variant: 'sheet' | 'popover'; onClose: () => void }) {
  const { t, lang } = useI18n();
  const announce = useAnnounce();
  const field = useRef<HTMLInputElement>(null);
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (copy !== 'copied') return;
    const timer = setTimeout(() => setCopy('idle'), 3000);
    return () => clearTimeout(timer);
  }, [copy]);
  const message = t(props.room ? 'share.message' : 'share.messageSearch', { place: props.resortName });
  const created = (channel: 'whatsapp' | 'copy') => track('share_link_created', lang, { channel });
  const legacyCopy = () => {
    const input = field.current;
    if (!input) return false;
    try {
      input.focus();
      input.select();
      return document.execCommand('copy');
    } catch {
      return false;
    }
  };
  const doCopy = async () => {
    created('copy');
    // Insecure context (http, e.g. CI proxy): no Clipboard API, so use the selected field with execCommand.
    // A rejected writeText (permission denied) is a real failure.
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(props.url);
      else if (!legacyCopy()) throw new Error('copy unavailable');
      setCopy('copied');
      announce(t('share.copied'));
    } catch {
      setCopy('failed');
      field.current?.focus();
      field.current?.select();
    }
  };
  return (
    <Dialog title={t('share.title')} closeLabel={t('roomCard.close')} variant={props.variant} onClose={props.onClose} testId="share-sheet">
      <p>{props.room ? t('share.scopeRoom', { number: props.room }) : t('share.scopeSearch')}</p>
      <label className="r3d-share__label">
        <span>{t('share.linkLabel')}</span>
        <input ref={field} className="r3d-share__field" type="text" readOnly value={props.url} onFocus={(e) => e.currentTarget.select()} data-testid="share-url" />
      </label>
      <div className="r3d-share__actions">
        <a
          className="r3d-btn r3d-btn--primary r3d-btn--md"
          href={whatsappHref(message, props.url)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => created('whatsapp')}
        >
          {t('share.whatsapp')}
        </a>
        <Button variant="secondary" onClick={() => void doCopy()}>{copy === 'copied' ? `✓ ${t('share.copied')}` : t('share.copy')}</Button>
      </div>
      <p role="status" className="r3d-room__note">{copy === 'failed' ? t('share.copyFailed') : ''}</p>
      <p className="r3d-room__note">{t('share.priceNotice')}</p>
    </Dialog>
  );
}
