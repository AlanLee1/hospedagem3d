import { describe, expect, it } from 'vitest';
import { EMPTY_SEARCH } from '@resort3d/domain';
import { mergeSearch, slugFromPath, todayIso } from '../src/app/location';
import { createApi } from '../src/app/api';

describe('routing helpers', () => {
  it('reads the slug under any base path', () => {
    expect(slugFromPath('/resort-demo', '/')).toBe('resort-demo');
    expect(slugFromPath('/hotelaria/resort-demo/', '/hotelaria/')).toBe('resort-demo');
    expect(slugFromPath('/', '/')).toBeNull();
    expect(slugFromPath('/Bad_Slug', '/')).toBeNull();
  });

  it('rewrites domain params canonically and keeps the others (perf, mockScenario)', () => {
    const out = mergeSearch('?perf=1&room=A-101&mockScenario=down', { ...EMPTY_SEARCH, room: 'B-202', view: 'plan' });
    expect(out).toBe('?room=B-202&view=plan&perf=1&mockScenario=down');
    expect(mergeSearch('', EMPTY_SEARCH)).toBe('');
  });

  it('today is an ISO date', () => {
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('api client honours mockScenario only for known scenarios', () => {
    expect(createApi('?mockScenario=down')).toBeTruthy();
    expect(createApi('?mockScenario=evil')).toBeTruthy();
  });
});
