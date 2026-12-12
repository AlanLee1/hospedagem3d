import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { AvailabilitySearchResult, PublicResort, SceneManifest, StaySearch } from '../src';
import { contractsDir, createContractValidator } from '../src/testing';

const v = createContractValidator();
const openapi = parse(readFileSync(resolve(contractsDir, 'api/guest.openapi.yaml'), 'utf8')) as {
  components: { examples: Record<string, { value: unknown }> };
};
const example = <T>(name: string) => openapi.components.examples[name]!.value as T;

describe('C3/C5 contract', () => {
  it('scene manifest examples validate against C5', () => {
    for (const file of ['resort-demo.manifest.json', 'resort-teste.manifest.json']) {
      const manifest = JSON.parse(readFileSync(resolve(contractsDir, 'scene/examples', file), 'utf8')) as SceneManifest;
      expect(v.sceneManifest(manifest), file).toEqual([]);
      expect(manifest.rooms.length).toBeGreaterThan(0);
    }
  });

  it('C5 conformance examples: the consumer rejects every invalid manifest (F2-GATE-D06)', () => {
    const dir = resolve(contractsDir, 'scene/examples/conformance');
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    expect(files.some((f) => f.includes('.invalid.'))).toBe(true);
    for (const file of files) {
      const errors = v.sceneManifest(JSON.parse(readFileSync(resolve(dir, file), 'utf8')));
      if (file.includes('.invalid.')) expect(errors, file).not.toEqual([]);
      else expect(errors, file).toEqual([]);
    }
  });

  it('OpenAPI examples validate against their component schemas (the generated types describe them)', () => {
    expect(v.component('PublicResort', example<PublicResort>('PublicResortDemo'))).toEqual([]);
    expect(v.component('RoomDetail', example('RoomDetailPlaceholderTour'))).toEqual([]);
    expect(v.component('StaySearch', example<StaySearch>('StaySearchFamily'))).toEqual([]);
    expect(v.component('AvailabilitySearchResult', example<AvailabilitySearchResult>('AvailabilitySearchResultFamily'))).toEqual([]);
    expect(v.component('HandoffRequest', example('HandoffRequestExactRoom'))).toEqual([]);
    expect(v.component('CheckoutLink', example('CheckoutLinkOk'))).toEqual([]);
    expect(v.component('Problem', example('ProblemSelectionUnavailable'))).toEqual([]);
  });

  it('rejects an invalid payload (validator is not a no-op)', () => {
    expect(v.component('StaySearch', { checkIn: '2027-01-10' })).not.toEqual([]);
  });
});
