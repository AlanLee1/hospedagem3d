import { useEffect, useState } from 'react';
import type { RoomDetail } from '@resort3d/api-client';
import { resolveAssetUrl } from '@resort3d/scene';
import { Button, Dialog } from '@resort3d/ui';
import { config } from '../../config';
import { useI18n } from '../../app/i18n';

export interface TourImage {
  readonly url: string;
  readonly alt: string;
}

/** Images that may be loaded: `photos`, else the assets of an available tour. Placeholder refs never become URLs. */
export function tourImages(room: RoomDetail): readonly TourImage[] {
  const images = room.photos?.length
    ? room.photos
    : room.tour?.status === 'available'
      ? room.tour.assets.map((a) => ({ url: a.ref, alt: a.alt }))
      : [];
  return images.map((i) => ({ url: resolveAssetUrl(i.url, config.assetBaseUrl), alt: i.alt }));
}

export const hasTour = (room: RoomDetail): boolean => tourImages(room).length > 0 || !!room.tourUrl;

/**
 * C2 RoomTour: full screen, "Fechar" always visible, no autoplay. The opener pushes a history entry,
 * so the device "back" closes only the tour.
 */
export function RoomTour({ room, onClose }: { room: RoomDetail; onClose: () => void }) {
  const { t } = useI18n();
  const images = tourImages(room);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const image = images[index];
  const go = (step: number) => setIndex((i) => Math.max(0, Math.min(images.length - 1, i + step)));
  useEffect(() => {
    window.addEventListener('popstate', onClose);
    return () => window.removeEventListener('popstate', onClose);
  }, [onClose]);
  return (
    <Dialog
      title={t('tour.title', { number: room.number })}
      closeLabel={t('tour.close')}
      closeText
      variant="full"
      onClose={() => history.back()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1);
        if (e.key === 'ArrowRight') go(1);
      }}
      testId="room-tour"
    >
      {image ? (
        <figure className="r3d-tour">
          {failed === image.url ? (
            <p role="status">{t('tour.imageError')}</p>
          ) : (
            <img
              key={image.url}
              src={image.url}
              alt={image.alt}
              data-loading={loaded !== image.url || undefined}
              onLoad={() => setLoaded(image.url)}
              onError={() => setFailed(image.url)}
            />
          )}
          <figcaption>
            {image.alt} · <span aria-live="polite">{t('tour.position', { position: index + 1, count: images.length })}</span>
          </figcaption>
          <div className="r3d-tour__nav">
            <Button variant="secondary" aria-disabled={index === 0 || undefined} onClick={() => go(-1)}>‹ {t('tour.previous')}</Button>
            <Button variant="secondary" aria-disabled={index === images.length - 1 || undefined} onClick={() => go(1)}>{t('tour.next')} ›</Button>
          </div>
        </figure>
      ) : null}
      {room.tourUrl ? (
        <a className="r3d-btn r3d-btn--primary r3d-tour__360" href={room.tourUrl} target="_blank" rel="noopener noreferrer">
          {t('tour.open360')}
        </a>
      ) : null}
    </Dialog>
  );
}
