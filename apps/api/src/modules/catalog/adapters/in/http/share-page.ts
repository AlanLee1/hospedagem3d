import type { Language } from '../../../../../shared/kernel/index.js';
import type { SharePreviewDto } from '../../../application/get-share-preview.js';

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const LOCALE: Record<Language, string> = { 'pt-BR': 'pt_BR', es: 'es_ES', en: 'en_US' };

const TEXT: Record<Language, { room: (number: string, category: string) => string; description: (place: string) => string; open: string; redirecting: string }> = {
  'pt-BR': {
    room: (n, c) => `Quarto ${n} · ${c}`,
    description: (place) => `Escolha seu quarto navegando pelo resort em 3D. ${place}.`,
    open: 'Abrir o resort',
    redirecting: 'Abrindo o resort…',
  },
  es: {
    room: (n, c) => `Habitación ${n} · ${c}`,
    description: (place) => `Elija su habitación recorriendo el resort en 3D. ${place}.`,
    open: 'Abrir el resort',
    redirecting: 'Abriendo el resort…',
  },
  en: {
    room: (n, c) => `Room ${n} · ${c}`,
    description: (place) => `Pick your room by exploring the resort in 3D. ${place}.`,
    open: 'Open the resort',
    redirecting: 'Opening the resort…',
  },
};

/**
 * Minimal HTML for link-preview crawlers (WhatsApp, Slack…) and for people: Open Graph tags plus
 * a meta refresh to the app. No script and no external resource, so it works under a locked CSP.
 * Every dynamic value is escaped. `pageUrl` (og:url, canonical) names the resort or the room and carries
 * no stay data (dates, ages); only `appUrl` (refresh + link) carries the validated search. Both are built
 * by the caller from validated parts only.
 */
export function renderSharePage(preview: SharePreviewDto, pageUrl: string, appUrl: string): string {
  const t = TEXT[preview.language];
  const place = [preview.location.city, preview.location.state].join(', ');
  const title = preview.room ? `${preview.resortName} · ${t.room(preview.room.number, preview.room.categoryName)}` : preview.resortName;
  const description = t.description(place);
  const e = escapeHtml;
  return `<!doctype html>
<html lang="${e(preview.language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${e(preview.resortName)}">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(description)}">
<meta property="og:url" content="${e(pageUrl)}">
<meta property="og:locale" content="${LOCALE[preview.language]}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${e(title)}">
<meta name="twitter:description" content="${e(description)}">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${e(appUrl)}">
<link rel="canonical" href="${e(pageUrl)}">
</head>
<body>
<p>${e(t.redirecting)} <a href="${e(appUrl)}">${e(t.open)}</a></p>
</body>
</html>
`;
}
