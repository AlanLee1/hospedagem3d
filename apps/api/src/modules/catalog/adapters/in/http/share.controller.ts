import { Controller, Get, Headers, Inject, Param, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { negotiateLanguage } from '../../../../../shared/http/language.js';
import { LANGUAGES, type Language } from '../../../../../shared/kernel/index.js';
import { GetSharePreview } from '../../../application/get-share-preview.js';
import { renderSharePage } from './share-page.js';

export const SHARE_APP_ORIGIN = Symbol('SHARE_APP_ORIGIN');

const ROOM_NUMBER = /^[A-Z0-9]{1,8}-[0-9]{1,6}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HOST = /^[a-z0-9.-]{1,253}(?::\d{1,5})?$/i;

type Query1 = string | undefined;
const one = (v: unknown): Query1 => (typeof v === 'string' ? v : undefined);

/** Only these parts of the link reach the app, each validated. Anything else in the query is dropped. */
function appQuery(q: Record<string, unknown>, language: Language | null): URLSearchParams {
  const out = new URLSearchParams();
  const checkIn = one(q.checkIn);
  const checkOut = one(q.checkOut);
  if (checkIn && checkOut && ISO_DATE.test(checkIn) && ISO_DATE.test(checkOut)) {
    out.set('checkIn', checkIn);
    out.set('checkOut', checkOut);
    const adults = one(q.adults);
    if (adults && /^(?:[1-9]|10)$/.test(adults)) out.set('adults', adults);
    const ages = one(q.childrenAges);
    if (ages && /^(?:\d|1[0-7])(?:,(?:\d|1[0-7])){0,5}$/.test(ages)) out.set('childrenAges', ages);
  }
  const room = one(q.room);
  if (room && ROOM_NUMBER.test(room)) out.set('room', room);
  if (language) out.set('lang', language);
  return out;
}

/**
 * GET /v1/resorts/:slug/share: Open Graph card + redirect to the app. Public, anonymous and
 * cacheable; the query carries no personal data (dates, headcount, room number, language).
 */
@Controller('v1/resorts')
export class ShareController {
  constructor(
    @Inject(GetSharePreview) private readonly getSharePreview: GetSharePreview,
    @Inject(SHARE_APP_ORIGIN) private readonly configuredOrigin: string | null,
  ) {}

  @Get(':slug/share')
  async share(
    @Param('slug') slug: string,
    @Query() query: Record<string, unknown>,
    @Headers('accept-language') acceptLanguage: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const asked = one(query.lang);
    const explicit = asked && (LANGUAGES as readonly string[]).includes(asked) ? (asked as Language) : null;
    const room = one(query.room);
    const preview = await this.getSharePreview.execute(slug, explicit ?? negotiateLanguage(acceptLanguage), room && ROOM_NUMBER.test(room) ? room : null);
    const params = appQuery(query, explicit);
    const qs = params.toString();
    const base = `${this.origin(req)}/${encodeURIComponent(preview.slug)}`;
    const appUrl = `${base}${qs ? `?${qs}` : ''}`;
    // Canonical/og:url: the resort, or the room when it exists in THIS resort; never the stay (dates, ages).
    const pageUrl = preview.room ? `${base}?room=${encodeURIComponent(preview.room.number)}` : base;
    res
      .status(200)
      .type('text/html; charset=utf-8')
      .set({
        'Content-Language': preview.language,
        Vary: 'Accept-Language',
        'Cache-Control': 'public, max-age=300',
        'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'none'",
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      })
      .send(renderSharePage(preview, pageUrl, appUrl));
  }

  /** APP_PUBLIC_URL when set; otherwise the request's own origin (API and app share one in the compose). */
  private origin(req: Request): string {
    if (this.configuredOrigin) return this.configuredOrigin;
    const host = req.get('host');
    return host && HOST.test(host) ? `${req.protocol}://${host}` : '';
  }
}
