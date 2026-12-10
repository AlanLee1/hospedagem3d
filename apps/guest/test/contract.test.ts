import { describe, expect, it } from 'vitest';
import { createContractValidator } from '@resort3d/api-client/testing';
import recording from '../src/mocks/fixtures/api-recording.json';
import { rooms } from '../src/mocks/fixtures/api-recording.rooms.json';
import { searches } from '../src/mocks/fixtures/api-recording.searches.json';
import { track } from '../src/app/analytics';

const v = createContractValidator();

describe('mock fixtures follow the contracts (C3/C5)', () => {
  it('recorded resorts, manifests, searches and problems validate', () => {
    for (const byLang of Object.values(recording.resorts)) for (const r of Object.values(byLang)) expect(v.component('PublicResort', r)).toEqual([]);
    for (const m of Object.values(recording.manifests)) expect(v.sceneManifest(m)).toEqual([]);
    for (const s of searches) {
      expect(v.component('StaySearch', s.request)).toEqual([]);
      expect(v.component('AvailabilitySearchResult', s.body)).toEqual([]);
    }
    for (const byId of Object.values(rooms)) for (const r of Object.values(byId)) expect(v.component('RoomDetail', r)).toEqual([]);
    expect(v.problem(recording.problems.notFound)).toEqual([]);
    expect(v.problem(recording.problems.roomNotFound)).toEqual([]);
    for (const p of [recording.problems.engineDown, recording.problems.engineTimeout, recording.problems.engineInvalid]) expect(v.problem(p.body)).toEqual([]);
    expect(searches.filter((s) => s.scenario === 'stale').every((s) => s.body.stale)).toBe(true);
  });
});

describe('analytics events follow C9', () => {
  it('events built by track() validate as a batch', () => {
    const events = [
      track('webgl_unavailable', 'pt-BR', { reason: 'unsupported' }, false),
      track('scene_loaded', 'es', { durationMs: 1200, quality: 'low', mode: '3d' }, true),
      track('fallback_list_opened', 'en', { reason: 'user' }),
      track('poi_focused', 'pt-BR', { poiId: 'water-park' }),
      track('room_viewed', 'pt-BR', { roomId: '603e98d1-6472-54ab-bf19-793bf62ea409', source: '2d' }),
      track('share_link_created', 'pt-BR', { channel: 'copy' }),
    ];
    expect(v.analyticsBatch({ schemaVersion: '0.1.0', resortSlug: 'resort-demo', events })).toEqual([]);
  });
});
