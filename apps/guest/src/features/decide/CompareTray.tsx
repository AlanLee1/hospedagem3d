import { useRef, type Ref } from 'react';
import type { SceneManifestRoom } from '@resort3d/api-client';
import { Button } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';

/** C2 CompareTray: up to three rooms waiting to be compared; hidden when empty. */
export function CompareTray(props: {
  rooms: readonly SceneManifestRoom[];
  onRemove: (roomId: string) => void;
  onOpen: () => void;
  /** lg+: the tray is the bar stuck to the bottom. */
  ref?: Ref<HTMLDivElement>;
}) {
  const { t } = useI18n();
  const list = useRef<HTMLUListElement>(null);
  const one = props.rooms.length < 2;
  const remove = (roomId: string, index: number) => {
    props.onRemove(roomId);
    // After React drops the item: focus goes to the next one.
    setTimeout(() => {
      const buttons = list.current?.querySelectorAll('button');
      buttons?.[Math.min(index, buttons.length - 1)]?.focus();
    });
  };
  return (
    <div ref={props.ref} className="r3d-tray" role="region" aria-label={t('compare.title')} data-testid="compare-tray">
      <ul ref={list}>
        {props.rooms.map((room, i) => (
          <li key={room.roomId}>
            <span className="r3d-legend__mark r3d-legend__mark--compared" aria-hidden="true">{i + 1}</span>
            {room.number}
            <button type="button" className="r3d-btn r3d-btn--icon" aria-label={t('compare.removeA11y', { number: room.number })} onClick={() => remove(room.roomId, i)}>
              <span aria-hidden="true">×</span>
            </button>
          </li>
        ))}
      </ul>
      <p role="status">{t('compare.count', { count: props.rooms.length })}</p>
      <Button size="sm" aria-disabled={one || undefined} aria-describedby={one ? 'r3d-need-two' : undefined} onClick={() => (one ? undefined : props.onOpen())}>
        {t('compare.open')}
      </Button>
      {one ? <span id="r3d-need-two" className="r3d-tray__hint">{t('compare.needTwo')}</span> : null}
    </div>
  );
}
