import { createInstance, type TFunction } from 'i18next';

import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import hi from '@/locales/hi.json';
import pt from '@/locales/pt.json';
import ur from '@/locales/ur.json';

import { COUNTRIES } from './countries';
import list from './zoneList.json';
import { currentZone, searchZones, ZONES, zoneCity, zoneLabel, zoneOffset } from './zoneNames';

const i18n = createInstance();
const ready = i18n.init({
  lng: 'en',
  fallbackLng: 'en',
  resources: { en: { translation: en }, ar: { translation: ar }, hi: { translation: hi }, ur: { translation: ur }, fr: { translation: fr }, pt: { translation: pt } },
  interpolation: { escapeValue: false },
});
const tIn = (lang: string) => i18n.getFixedT(lang) as unknown as TFunction;
const january = new Date('2027-01-15T12:00:00Z');
const july = new Date('2027-07-15T12:00:00Z');

beforeAll(() => ready);

describe('time zones as city names (Batch 2, item 11)', () => {
  it('has a city for every time zone the countries offer, in all 7 languages', () => {
    const offered = new Set(COUNTRIES.flatMap((c) => c.timezones));
    for (const zone of offered) {
      expect(ZONES).toContain(zone);
      for (const lang of ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt']) {
        expect(zoneCity(zone, tIn(lang))).not.toMatch(/[/_]/);
      }
    }
    expect(list.source).toMatch(/^Unicode CLDR \d+/);
  });

  it('writes the city in the language and the time difference, never the code', () => {
    expect(zoneLabel('America/Los_Angeles', tIn('en'), january)).toBe('Los Angeles (GMT−8)');
    expect(zoneLabel('America/Los_Angeles', tIn('en'), july)).toBe('Los Angeles (GMT−7)');
    expect(zoneLabel('Asia/Dubai', tIn('ar'), january)).toBe('دبي (غرينتش+4)');
    expect(zoneLabel('Asia/Kolkata', tIn('hi'), january)).toBe('कोलकाता (GMT+5:30)');
    expect(zoneLabel('America/New_York', tIn('fr'), january)).toBe('New York (UTC−5)');
    expect(zoneLabel('Europe/London', tIn('en'), january)).toBe('London (GMT)');
    expect(zoneLabel('UTC', tIn('en'), january)).toBe('GMT');
    expect(zoneLabel('UTC', tIn('fr'), january)).toBe('UTC');
  });

  it('reads the older names some phones report, and copes with an unknown one', () => {
    expect(currentZone('Asia/Calcutta')).toBe('Asia/Kolkata');
    expect(zoneCity('Asia/Calcutta', tIn('en'))).toBe('Kolkata');
    expect(zoneOffset('Nowhere/Made_Up')).toBeNull();
    expect(zoneLabel('Nowhere/Made_Up', tIn('en'))).toBe('Made Up');
  });

  it('finds a city by its name in the language or in English, without accents', () => {
    const en = tIn('en');
    expect(searchZones('sao', tIn('pt'), en)).toContain('America/Sao_Paulo');
    expect(searchZones('دبي', tIn('ar'), en)).toContain('Asia/Dubai');
    expect(searchZones('dubai', tIn('ar'), en)).toContain('Asia/Dubai');
    expect(searchZones('york', en, en)).toContain('America/New_York');
    expect(searchZones('', en, en)).toEqual([]);
    expect(searchZones('a', en, en)).toHaveLength(8);
  });
});
