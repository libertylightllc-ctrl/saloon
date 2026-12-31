/**
 * Values only the owner has (website brief, 22 Oct 2026), kept in site.json (the website's build reads it too). Every
 * element that uses one is hidden while it is empty: no invented numbers, testimonials or logos — real ones only.
 *
 * - The WhatsApp number and its message are not here: a platform owner sets them in Console → Settings → Contact (owner's
 *   fix list A4; src/features/landing/contact.ts, and the website reads them too)
 * - demoBookingUrl: optional calendar link; if empty, "Book a demo" opens WhatsApp (or nothing without a number)
 * - demoVideoUrl: YouTube, Vimeo or MP4; the video section is hidden while empty
 * - operatorName: who is responsible for Saloqo, named in "Who we are" of the privacy policy (full update, Phase 5);
 *   while empty the policy names the app only. Never a company form, licence or tax number (the owner's rule).
 * - madeIn: e.g. "Dubai, UAE", shown as "· Made in …" after the company line; leave it empty: the website's footer line
 *   already says "Made in Dubai for salons in the UAE, the GCC and around the world" (website fixes of 12 Dec 2026, D,
 *   which ended round 2's A1, "no page says where Saloqo is made")
 * - social: the profiles' addresses; the website shows Instagram and Facebook as icons in its footer and lists every one
 *   set as `sameAs` in its structured data (website fixes of 12 Dec 2026, C). Real profiles only, never guessed
 * - sameAsOnly: more real profiles for `sameAs` only, shown nowhere on the page (YouTube; owner, 1 Jan 2027)
 * - organization: the city and country (ISO code) in the website's Organization data (C1)
 * - googleSiteVerification: Google Search Console's ownership token, put in the website's home pages (Search Console
 *   brief, A1); public by design (Google reads it from the page)
 * - stats: e.g. { "value": "120+", "label": "salons" } — real numbers only
 * - testimonials: real customers only
 */
import { brand } from './brand';
import values from './site.json';

export interface Testimonial {
  quote: string;
  name: string;
  role: string;
  salon: string;
  city: string;
  photoUrl?: string;
}

export const site = {
  ...values,
  supportEmail: brand.supportEmail,
  stats: values.stats as { value: string; label: string }[],
  testimonials: values.testimonials as Testimonial[],
};
