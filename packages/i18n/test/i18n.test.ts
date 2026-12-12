import { describe, expect, it } from 'vitest';
import {
  createTranslator, formatDateRange, formatDateRangeLong, formatList, formatMoney, messages, resolveLanguage, splitBold, SUPPORTED_LANGUAGES,
} from '../src';

const brl = (amount: number) => ({ amount, currency: 'BRL' });
const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('messages', () => {
  it('every language has the same keys (generated from i18n-s1.md)', () => {
    const keys = Object.keys(messages['pt-BR']).sort();
    expect(keys.length).toBeGreaterThan(100);
    for (const lang of SUPPORTED_LANGUAGES) expect(Object.keys(messages[lang]).sort()).toEqual(keys);
  });

  it('every message compiles and formats in every language', () => {
    const values = { n: 1, nights: 2, adults: 2, count: 1, ages: '4', age: 4, rooms: 3, categories: 2, floor: 0, level: 2, percent: 40,
      price: 'R$ 1', total: 'R$ 2', dates: 'x', datesLong: 'x', guestsLong: 'x', guests: 'x', number: 'A-1', category: 'c', position: 1,
      place: 'p', poi: 'p', minutes: 2, building: 'b', view: 'v', code: 'c', children: 'c',
      ratio: 4.6, effective: 'a cor de texto', status: 'Texto legível.', version: 3, max: '200 MB', pct: 40, name: 'hotel.glb', found: 3,
      done: 2, block: 'Bloco A', id: 'A1', rest: 2, other: 'B-2', text: 'texto', date: '12/12/2026' };
    for (const lang of SUPPORTED_LANGUAGES) {
      const t = createTranslator(lang);
      for (const key of Object.keys(messages[lang]) as (keyof (typeof messages)['pt-BR'])[]) expect(t(key, values)).not.toMatch(/[{}]/);
    }
  });

  it('plural and select follow ICU', () => {
    const pt = createTranslator('pt-BR');
    expect(pt('search.summary.dates', { dates: '12–15 mar', nights: 1 })).toBe('12–15 mar · 1 noite');
    expect(pt('search.summary.dates', { dates: '12–15 mar', nights: 3 })).toBe('12–15 mar · 3 noites');
    expect(pt('list.attrFloor', { floor: 0 })).toBe('térreo');
    expect(pt('list.attrFloor', { floor: 2 })).toBe('2º andar');
    expect(createTranslator('en')('list.roomsFree', { count: 1 })).toBe('1 room free');
    expect(createTranslator('es')('view.3dLoading', { percent: 40 })).toBe('Cargando 3D, 40 %');
  });
});

describe('money (D01)', () => {
  it('BRL narrow symbol, no cents, separators of the guest language', () => {
    expect(nbsp(formatMoney(brl(123_400), 'pt-BR'))).toBe('R$ 1.234');
    expect(formatMoney(brl(123_400), 'en')).toBe('R$1,234');
    const es = nbsp(formatMoney(brl(1_234_500), 'es'));
    expect(es).toContain('R$');
    expect(es).toContain('12.345');
    expect(nbsp(formatMoney(brl(186_049), 'pt-BR'))).toBe('R$ 1.860');
  });
});

describe('dates', () => {
  it('formats ranges in UTC (no day shift) per language', () => {
    expect(formatDateRange('2027-03-12', '2027-03-15', 'en')).toMatch(/Mar 12\s*–\s*15/);
    expect(formatDateRange('2027-03-12', '2027-03-15', 'pt-BR')).toMatch(/12/);
    expect(formatDateRangeLong('2027-03-12', '2027-03-15', 'es')).toMatch(/marzo/);
    expect(formatList([4, 9], 'pt-BR')).toBe('4 e 9');
  });
});

describe('language resolution', () => {
  it('URL > browser > resort default, limited to the resort languages', () => {
    expect(resolveLanguage({ urlLang: 'es' })).toBe('es');
    expect(resolveLanguage({ urlLang: 'fr', browserLanguages: ['en-US'] })).toBe('en');
    expect(resolveLanguage({ browserLanguages: ['es-AR'] })).toBe('es');
    expect(resolveLanguage({ browserLanguages: ['pt-PT'] })).toBe('pt-BR');
    expect(resolveLanguage({ browserLanguages: ['de'], resortDefault: 'en' })).toBe('en');
    expect(resolveLanguage({ urlLang: 'en', resortLanguages: ['pt-BR'] })).toBe('pt-BR');
    expect(resolveLanguage({})).toBe('pt-BR');
  });

  it('splits bold markers', () => {
    expect(splitBold('**Conexão lenta.** A planta.')).toEqual([{ text: 'Conexão lenta.', bold: true }, { text: ' A planta.', bold: false }]);
  });
});
