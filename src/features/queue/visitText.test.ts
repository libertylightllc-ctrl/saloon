import { createInstance, type TFunction } from 'i18next';

import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import { setTwelveHourClock } from '@/lib/clock';
import { formatAt } from '@/lib/dates';

import { visitWhen } from './visitText';

async function tOf(lng: 'en' | 'ar'): Promise<TFunction> {
  const i18n = createInstance();
  await i18n.init({ lng, fallbackLng: false, resources: { [lng]: { translation: { en, ar }[lng] } }, interpolation: { escapeValue: false } });
  return i18n.t;
}

const ZONE = 'Asia/Dubai';
// 15 Dec 2026, 21:30 in Dubai.
const NOW = new Date('2026-12-15T17:30:00Z');
const booked = (at: string) => ({ status: 'booked' as const, scheduled_at: at, checked_in_at: null, started_at: null });

describe('the queue says when a visit is', () => {
  beforeAll(() => setTwelveHourClock(true));
  afterAll(() => setTwelveHourClock(false));

  it('how long somebody waits: in hours and minutes too', async () => {
    const at = (v: Date, z: string, p: string) => formatAt(v, z, p.replace('HH:mm', 'h:mm a'), 'en');
    const waiting = (since: string) => ({ status: 'waiting' as const, scheduled_at: since, checked_in_at: since, started_at: null });
    expect(visitWhen(waiting('2026-12-15T16:38:00Z'), NOW, ZONE, await tOf('en'), at)).toBe('8:38 PM · waiting 52 min');
    expect(visitWhen(waiting('2026-12-15T06:00:00Z'), NOW, ZONE, await tOf('en'), at)).toBe('10:00 AM · waiting 11 h 30 min');
  });

  it('later today: in hours and minutes', async () => {
    const t = await tOf('en');
    const at = (v: Date, z: string, p: string) => formatAt(v, z, p.replace('HH:mm', 'h:mm a'), 'en');
    expect(visitWhen(booked('2026-12-15T19:45:00Z'), NOW, ZONE, t, at)).toBe('11:45 PM · in 2 h 15 min');
    expect(visitWhen(booked('2026-12-15T17:42:00Z'), NOW, ZONE, t, at)).toBe('9:42 PM · in 12 min');
  });

  it('another day: the day and the time, never "in 1110 min"', async () => {
    const t = await tOf('en');
    const at = (v: Date, z: string, p: string) => formatAt(v, z, p.replace('HH:mm', 'h:mm a'), 'en');
    expect(visitWhen(booked('2026-12-16T12:00:00Z'), NOW, ZONE, t, at)).toBe('Tomorrow · 4:00 PM');
    expect(visitWhen(booked('2026-12-17T10:00:00Z'), NOW, ZONE, t, at)).toBe('Thu 17 Dec · 2:00 PM');
  });

  it('late: in hours and minutes', async () => {
    const t = await tOf('en');
    const at = (v: Date, z: string, p: string) => formatAt(v, z, p.replace('HH:mm', 'h:mm a'), 'en');
    expect(visitWhen(booked('2026-12-15T06:30:00Z'), NOW, ZONE, t, at)).toBe('10:30 AM · 11 h late');
  });

  it('in Arabic', async () => {
    const t = await tOf('ar');
    const at = (v: Date, z: string, p: string) => formatAt(v, z, p.replace('HH:mm', 'h:mm a'), 'ar');
    expect(visitWhen(booked('2026-12-16T12:00:00Z'), NOW, ZONE, t, at)).toBe('غدًا · 4:00 م');
    expect(visitWhen(booked('2026-12-15T19:45:00Z'), NOW, ZONE, t, at)).toBe('11:45 م · بعد 2 س 15 د');
  });
});
