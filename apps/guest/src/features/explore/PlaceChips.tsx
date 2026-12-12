import type { LanguageTag, SceneManifest } from '@resort3d/api-client';
import { useI18n } from '../../app/i18n';

export type Place = { kind: 'home' } | { kind: 'building'; id: string } | { kind: 'poi'; id: string };

export function poiLabel(manifest: SceneManifest, poiId: string, lang: LanguageTag): string {
  const poi = manifest.pois.find((p) => p.id === poiId);
  return poi ? (poi.label[lang] ?? poi.label['pt-BR']) : poiId;
}

/** C2 PlaceChips: guided navigation (home, blocks, POIs); POI chips carry data-testid="poi-<id>". */
export function PlaceChips(props: { manifest: SceneManifest; active: Place; onSelect: (p: Place) => void; onScene: boolean }) {
  const { t, lang } = useI18n();
  const isActive = (p: Place) => p.kind === props.active.kind && ('id' in p ? p.id === (props.active as { id?: string }).id : true);
  const chip = (p: Place, text: string, testId?: string) => (
    <button
      key={`${p.kind}-${'id' in p ? p.id : ''}`}
      type="button"
      className="r3d-chip"
      aria-pressed={isActive(p)}
      aria-label={text.length > 22 ? text : undefined}
      data-testid={testId}
      onFocus={(e) => e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' })}
      onClick={() => props.onSelect(p)}
    >
      {p.kind === 'home' ? <span aria-hidden="true">⌂ </span> : null}
      {text.length > 22 ? `${text.slice(0, 21)}…` : text}
    </button>
  );
  return (
    <nav aria-label={t('place.navLabel')} className={`r3d-chips${props.onScene ? ' r3d-chips--scene' : ''}`}>
      {chip({ kind: 'home' }, t('place.home'))}
      {props.manifest.buildings.map((b) => chip({ kind: 'building', id: b.id }, b.label, `building-${b.id}`))}
      {props.manifest.pois.map((p) => chip({ kind: 'poi', id: p.id }, p.label[lang] ?? p.label['pt-BR'], `poi-${p.id}`))}
    </nav>
  );
}
