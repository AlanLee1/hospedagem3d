import type { LanguageTag } from '@resort3d/api-client';
import type { Stay } from '@resort3d/domain';

export interface ShareLinkInput {
  slug: string;
  lang: LanguageTag;
  room: string | null;
  stay: Stay | null;
  /** `VITE_API_BASE_URL` (empty: same origin as the app, behind the proxy). */
  apiBaseUrl: string;
  /** Mock build: there is no `/share` endpoint, the link is the app itself. */
  mock: boolean;
  origin: string;
  basePath: string;
}

/**
 * Canonical link (C3 `GET /v1/resorts/{slug}/share`): room, dates, guests and language. Filters, view
 * and compare stay out on purpose: the endpoint drops them and the preview must carry no extra data.
 */
export function shareUrl(input: ShareLinkInput): string {
  const params = new URLSearchParams();
  if (input.stay) {
    params.set('checkIn', input.stay.checkIn);
    params.set('checkOut', input.stay.checkOut);
    params.set('adults', String(input.stay.adults));
    if (input.stay.childrenAges.length) params.set('childrenAges', input.stay.childrenAges.join(','));
  }
  if (input.room) params.set('room', input.room);
  params.set('lang', input.lang);
  const query = params.toString().replace(/%2C/g, ',');
  const base = input.mock
    ? `${input.origin}${input.basePath}${input.slug}`
    : `${input.apiBaseUrl.replace(/\/$/, '') || input.origin}/v1/resorts/${input.slug}/share`;
  return `${base}?${query}`;
}

/** WhatsApp "click to chat" without a recipient: the guest picks the contact. Text = resort name + URL. */
export const whatsappHref = (message: string, url: string): string => `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`;
