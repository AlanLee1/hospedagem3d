import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { LanguageTag, PublicResort } from '@resort3d/api-client';
import { resolveAssetUrl } from '@resort3d/scene';
import { Button } from '@resort3d/ui';
import { useAnnounce } from '../../app/announcer';
import { useI18n } from '../../app/i18n';
import { track } from '../../app/analytics';
import { clearTop } from '../../app/scrollClearance';
import { config } from '../../config';

const LANG_KEYS = { 'pt-BR': 'language.ptBR', es: 'language.es', en: 'language.en' } as const;
const LANG_CODES = { 'pt-BR': 'PT', es: 'ES', en: 'EN' } as const;

export function AppHeader(props: {
  resort: PublicResort;
  homeHref: string;
  onHome: () => void;
  onLanguage: (lang: LanguageTag) => void;
  onOpenList: () => void;
  demo: boolean;
  /** lg+: search fields in the middle of the header. */
  search?: ReactNode;
}) {
  const { resort } = props;
  const { t } = useI18n();
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <header ref={clearTop} className="r3d-header">
      {/* The resort name is the page's h1 (F1-FE-D04): logo alt or text fallback. */}
      <h1 className="r3d-header__title">
        <a
          className="r3d-header__brand"
          href={props.homeHref}
          onClick={(e) => {
            e.preventDefault();
            props.onHome();
          }}
        >
          {logoFailed ? (
            <span className="r3d-header__name">{resort.theme.logo.alt}</span>
          ) : (
            <img src={resolveAssetUrl(resort.theme.logo.url, config.assetBaseUrl)} alt={resort.theme.logo.alt} height={28} onError={() => setLogoFailed(true)} />
          )}
        </a>
      </h1>
      {props.demo ? <span className="r3d-header__demo">{t('demo.illustrativeValues')}</span> : null}
      {props.search}
      <div className="r3d-header__actions">
        <Button variant="link" className="r3d-only-lg" onClick={props.onOpenList}>{t('list.open')}</Button>
        <LanguageSwitcher languages={resort.languages} onChange={props.onLanguage} />
        <ShareButton />
      </div>
    </header>
  );
}

function ShareButton() {
  const { t, lang } = useI18n();
  const announce = useAnnounce();
  const share = async () => {
    const url = location.href;
    track('share_link_created', lang, { channel: typeof navigator.share === 'function' ? 'native' : 'copy' });
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ url });
        return;
      }
      await navigator.clipboard.writeText(url);
      announce(t('header.linkCopied'));
    } catch {
      // user cancelled the share sheet: nothing to announce
    }
  };
  return (
    <Button variant="icon" aria-label={t('header.share')} onClick={share}>
      <span aria-hidden="true">↗</span>
    </Button>
  );
}

function LanguageSwitcher({ languages, onChange }: { languages: readonly LanguageTag[]; onChange: (l: LanguageTag) => void }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open]);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <div className="r3d-lang">
      <Button
        ref={button}
        variant="icon"
        aria-haspopup="menu"
        aria-expanded={open}
        // WCAG 2.5.3: the name starts with the visible code ("PT, Idioma: Português").
        aria-label={`${LANG_CODES[lang]}, ${t('header.language')}: ${t(LANG_KEYS[lang])}`}
        onClick={() => setOpen((o) => !o)}
      >
        {LANG_CODES[lang]}
      </Button>
      {open ? (
        <ul
          ref={menu}
          role="menu"
          className="r3d-lang__menu"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              // Handled here: the room panel must not close too.
              e.preventDefault();
              close();
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
              const i = items.indexOf(document.activeElement as HTMLElement);
              items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
            }
          }}
        >
          {languages.map((l) => (
            <li key={l} role="none">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={l === lang}
                lang={l}
                tabIndex={-1}
                onClick={() => {
                  onChange(l);
                  close();
                }}
              >
                {t(LANG_KEYS[l])}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
