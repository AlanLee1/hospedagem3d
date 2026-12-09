// k6: busca de disponibilidade (docs/qa/estrategia.md 6.2; F2-GATE-D07).
// 1 min de aquecimento e 5 min a 20 req/s, 30 buscas distintas (cache quente com algumas faltas).
// Meta: p95 < 800 ms e menos de 1 % de erro, com FAKE_ENGINE_LATENCY_MS=300.
// Uso: k6 run -e BASE_URL=http://localhost:8080 tests/e2e/load/availability.js
/* global __ENV */
import http from 'k6/http';
import { check } from 'k6';
import exec from 'k6/execution';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const RATE = Number(__ENV.RATE || 20);
const WARMUP = __ENV.WARMUP || '1m';
const DURATION = __ENV.DURATION || '5m';

// Datas relativas ao dia da execução: o motor recusa check-in no passado.
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

const PARTIES = [
  { adults: 2, childrenAges: [] }, // DS-01
  { adults: 2, childrenAges: [4, 9] }, // DS-02
  { adults: 2, childrenAges: [0, 17] }, // DS-03
  { adults: 6, childrenAges: [3, 5, 8, 11] }, // DS-06
  { adults: 1, childrenAges: [] },
];
const FILTERS = [
  null,
  { accessible: true, floors: [0] }, // DS-07
  { petFriendly: true, views: ['lake'] }, // DS-08
];
// 5 grupos x 3 filtros x 2 períodos = 30 buscas.
const SEARCHES = [];
for (const occupancy of PARTIES) {
  for (const filters of FILTERS) {
    for (const [from, nights] of [[30, 4], [45, 2]]) {
      SEARCHES.push(JSON.stringify({ checkIn: day(from), checkOut: day(from + nights), occupancy, ...(filters ? { filters } : {}) }));
    }
  }
}

const load = { executor: 'constant-arrival-rate', rate: RATE, timeUnit: '1s', preAllocatedVUs: 30, maxVUs: 100 };

export const options = {
  scenarios: {
    warmup: { ...load, duration: WARMUP, tags: { phase: 'warmup' } },
    steady: { ...load, duration: DURATION, startTime: WARMUP, tags: { phase: 'steady' } },
  },
  thresholds: {
    'http_req_duration{name:availability,phase:steady}': ['p(95)<800'],
    'http_req_failed{phase:steady}': ['rate<0.01'],
    checks: ['rate>0.99'],
    dropped_iterations: ['count<60'],
  },
};

export default function () {
  const body = SEARCHES[exec.scenario.iterationInTest % SEARCHES.length];
  const res = http.post(`${BASE_URL}/v1/resorts/resort-demo/availability-search`, body, {
    headers: { 'Content-Type': 'application/json' },
    tags: { name: 'availability' },
  });
  check(res, {
    'status 200': (r) => r.status === 200,
    'categorias com preço em BRL ou indisponíveis': (r) =>
      r.status === 200 &&
      r.json('currency') === 'BRL' &&
      r.json('categories').every((c) => (c.available ? c.offers.length === 0 || c.fromNightly === null || c.fromNightly.amount > 0 : c.fromNightly === null)),
  });
}
