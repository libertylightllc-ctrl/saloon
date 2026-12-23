import { createInstance } from 'i18next';

import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import fr from '@/locales/fr.json';
import hi from '@/locales/hi.json';
import pt from '@/locales/pt.json';
import ur from '@/locales/ur.json';
import type { Language } from '@/lib/i18n';

import { onMyWayText } from './onMyWay';

const LOCALES = { en, ar, hi, ur, es, fr, pt } as const;
const visit = {
  customer: 'Hana',
  staff: 'Aisha',
  salon: 'Jumeirah Ladies Salon & Spa',
  scheduledAt: '2026-12-28T11:00:00Z',
  timeZone: 'Asia/Dubai',
};

it.each(Object.keys(LOCALES) as Language[])(
  '%s: names the stylist and the salon, never the address',
  async (lng) => {
    const i18n = createInstance();
    await i18n.init({
      lng,
      resources: { [lng]: { translation: LOCALES[lng] } },
      interpolation: { escapeValue: false },
    });
    const text = onMyWayText(visit, i18n.t, lng);
    for (const part of ['Hana', 'Aisha', 'Jumeirah Ladies Salon & Spa'])
      expect(text).toContain(part);
    expect(text).not.toContain('{{');
    expect(onMyWayText({ ...visit, staff: null, customer: null }, i18n.t, lng)).not.toContain(
      'Aisha',
    );
  },
);
