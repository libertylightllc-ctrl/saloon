/**
 * The instant first screen (speed project, 13 Dec 2026). On a phone the app's code takes seconds to arrive and run, and
 * until then the page was blank. A small script at the top of the app's page (dist/spa.html) now draws the top of two
 * screens at once, from the page itself:
 *
 * - the sign-in page: the navy band with the logo, "Welcome back" and the line under it, and the white card below it
 *   (empty: the form fills it once the app is on);
 * - a booking link (/b/<slug>): the band in the salon type's colour with the salon's name, its address (or "Book an
 *   appointment") and the language button. They come from the booking link's function (api/booking-preview.ts), which
 *   puts them in a <meta name="saloqo:salon"> tag.
 *
 * It copies the app's own sizes, colours and fonts (src/features/auth/AuthShell.tsx, src/features/booking/SalonBand.tsx), in the
 * language the app will pick (the saved choice, else the phone's language; when neither is one of the app's, it draws
 * nothing rather than guess). In Latin-script languages its words wait for the app's own font, which is small and
 * arrives at once (shown first in the phone's font, they come out smaller than the app's, and Lighthouse then times
 * the page by the app's later, larger heading). Hindi, Arabic and Urdu show at once in the phone's font: their fonts
 * are big, and waiting for them held the heading back by seconds. It covers the page
 * until the app's own screen has drawn underneath, and the app removes
 * it then (src/lib/bootShell.ts). Phones only: wider screens lay these pages out differently. e2e/81 checks that the
 * copy and the app line up.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LANGUAGES, translator } from './text.mjs';

const WEIGHTS = { light: '300Light', regular: '400Regular', bold: '700Bold' };
const FAMILIES = ['Inter', 'NotoSansDevanagari', 'IBMPlexSansArabic'];

/** Every file under `dir`, as paths relative to it. */
function walk(dir, base = '') {
  return readdirSync(join(dir, base), { withFileTypes: true }).flatMap((entry) => {
    const path = base ? `${base}/${entry.name}` : entry.name;
    return entry.isDirectory() ? walk(dir, path) : [path];
  });
}

/** The built addresses of the fonts and the logo the copies use (Metro adds a fingerprint to each file name). */
export function shellAssets(dist) {
  const files = walk(join(dist, 'assets'));
  const find = (name, ext) => {
    const hit = files.find((f) => new RegExp(`(^|/)${name}\\.[0-9a-f]{32}\\.${ext}$`).test(f));
    if (!hit) throw new Error(`Instant first screen: no ${name}.${ext} in ${join(dist, 'assets')}.`);
    return `/assets/${hit}`;
  };
  const fonts = {};
  for (const family of FAMILIES) for (const suffix of Object.values(WEIGHTS)) fonts[`${family}_${suffix}`] = find(`${family}_${suffix}`, 'ttf');
  return { fonts, logo: find('logo-light', 'png'), chunks: routeChunks(dist) };
}

/**
 * The app's screen files the page will ask for as soon as its code runs: every section's layout (expo-router reads them
 * all at start), and the sign-in and booking screens. Asking for them at the top of the page saves two trips to the
 * server later, when the phone would otherwise wait for each in turn. They are asked for just after the first frame:
 * asked for before it, they share the line with the instant screen's font and logo and hold its words back.
 */
function routeChunks(dist) {
  const dir = join(dist, '_expo', 'static', 'js', 'web');
  const names = existsSync(dir) ? readdirSync(dir) : [];
  const one = (re) => names.filter((n) => re.test(n)).map((n) => `/_expo/static/js/web/${n}`)[0] ?? null;
  return {
    layouts: names.filter((n) => /^_layout-[0-9a-f]{32}\.js$/.test(n)).map((n) => `/_expo/static/js/web/${n}`),
    signIn: one(/^sign-in-[0-9a-f]{32}\.js$/),
    booking: one(/^\[slug\]-[0-9a-f]{32}\.js$/),
  };
}

/** The words the copies show, in every language. */
export function shellWords(root) {
  return Object.fromEntries(
    LANGUAGES.map(({ code }) => {
      const t = translator(root, code);
      return [code, { title: t('auth.signIn.title'), subtitle: t('auth.signIn.subtitle'), book: t('booking.title') }];
    }),
  );
}

/** The booking band's colour and the colour of its small words, for each salon type (src/theme/salonLook.ts; midnight.json). */
function looks() {
  const m = JSON.parse(readFileSync(new URL('../../src/theme/midnight.json', import.meta.url), 'utf8'));
  return Object.fromEntries(['gents', 'ladies', 'unisex', 'wellness', 'pets'].map((type) => [type, [m[`${type}-accent`], type === 'gents' ? m['nav-on-dark'] : m[`${type}-tint`]]]));
}

/** The sign-in band's glow and crosshair grid (NavyBackdrop in src/features/landing/parts.tsx, glow at 50% 20%). */
function backdrop() {
  return (
    '<svg class="bs-fill"><defs>' +
    '<radialGradient id="bs-glow" cx="50%" cy="20%" rx="45%" ry="55%"><stop offset="0" stop-color="#12343A" stop-opacity="1"/><stop offset="1" stop-color="#0B1220" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="bs-mint" cx="8%" cy="95%" rx="35%" ry="40%"><stop offset="0" stop-color="#8FE3D4" stop-opacity="0.12"/><stop offset="1" stop-color="#0B1220" stop-opacity="0"/></radialGradient>' +
    '<pattern id="bs-grid" width="96" height="96" patternUnits="userSpaceOnUse"><path d="M48 42v12M42 48h12" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="1.2"/></pattern>' +
    '</defs><rect width="100%" height="100%" fill="url(#bs-glow)"/><rect width="100%" height="100%" fill="url(#bs-mint)"/><rect width="100%" height="100%" fill="url(#bs-grid)"/></svg>'
  );
}

/** Layout shared by both copies; the text sizes and fonts are set per language by the script. */
const CSS = [
  '#boot{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9000;background:#F6F7F8;overflow:hidden}',
  '#boot div{box-sizing:border-box;display:flex;flex-direction:column;position:relative;min-width:0;min-height:0}',
  '#boot .bs-fill{position:absolute;top:0;left:0;width:100%;height:100%}',
  '#boot .bs-text{display:block;margin:0;white-space:pre-wrap;overflow-wrap:break-word;text-align:center}',
  '#boot .bs-navy{background:#0B1220;overflow:hidden}',
  '#boot .bs-in{width:100%;max-width:1180px;align-self:center;padding:16px 20px 72px;gap:24px}',
  '#boot .bs-top{flex-direction:row;align-items:center;height:36px}',
  '#boot .bs-top img{display:block;width:137px;height:36px;object-fit:cover}',
  '#boot .bs-words{gap:4px}',
  // The card's place and shape (AuthShell's narrowCard and card); about the owner form's height in English.
  '#boot .bs-wrap{width:100%;max-width:520px;align-self:center;padding:0 16px}',
  '#boot .bs-card{width:100%;max-width:480px;height:540px;margin-top:-32px;border-radius:28px;background:#FFFFFF;box-shadow:0px 1px 3px rgba(11,18,32,0.08)}',
  // The booking page's header bar (src/features/booking/SalonBand.tsx): the logo or the name's circle, name and address, language.
  '#boot .bs-band{overflow:hidden;padding:4px 20px 16px;border-bottom-left-radius:24px;border-bottom-right-radius:24px}',
  '#boot .bs-row{flex-direction:row;flex-wrap:wrap;align-items:center;gap:12px}',
  '#boot .bs-mark{width:56px;height:56px;flex-shrink:0;border-radius:28px;background:#FFFFFF}',
  '#boot .bs-logo{border-radius:12px}',
  '#boot .bs-who{flex:1 1 0%;min-width:140px;gap:2px}',
  '#boot .bs-who .bs-text{text-align:start}',
  '#boot .bs-lang{flex-direction:row;flex-shrink:0;align-items:center;gap:4px;height:36px;padding:0 12px;border:1px solid #FFFFFF;border-radius:16px}',
  '#boot .bs-icon{width:16px;height:16px}',
].join('');

/**
 * The script for the top of the app's page. `assets` from shellAssets, `words` from shellWords. Everything it needs is
 * inside it; it never throws, and draws nothing when it is not sure what the app will show.
 */
export function bootShellScript({ fonts, logo, chunks = { layouts: [] } }, words) {
  // "<" written as \u003c, so nothing in the data can close the script early.
  const data = JSON.stringify({ fonts, logo, chunks, words, looks: looks(), rtl: LANGUAGES.filter((l) => l.rtl).map((l) => l.code), css: CSS, backdrop: backdrop() }).replace(/</g, '\\u003c');
  // Kept in plain old JavaScript: it runs before anything else, in every browser that opens the page.
  const code = `(function(D){try{
var path=location.pathname.replace(/\\/+$/,'')||'/',w=window.innerWidth,m=document.querySelector('meta[name="saloqo:salon"]');
var early=D.chunks.layouts.concat(path==='/sign-in'&&D.chunks.signIn?[D.chunks.signIn]:/^\\/b\\/[^\\/]+$/.test(path)&&D.chunks.booking?[D.chunks.booking]:[]);
function ask(){for(var k=0;k<early.length;k++){var l=document.createElement('link');l.rel='preload';l.as='script';l.href=early[k];document.head.appendChild(l)}}
if(window.requestAnimationFrame)requestAnimationFrame(function(){setTimeout(ask,0)});else ask();
var kind=path==='/sign-in'&&w<980?'signIn':/^\\/b\\/[^\\/]+$/.test(path)&&m&&m.content&&w<768?'booking':null;
if(!kind)return;
function has(x){return Object.prototype.hasOwnProperty.call(D.words,x)}
var lang=null,s=null;try{s=localStorage.getItem('settings.language')}catch(e){}
if(has(s))lang=s;else{var d=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''];
for(var i=0;i<d.length&&!lang;i++){var c=String(d[i]).toLowerCase().split(/[-_]/)[0];if(has(c))lang=c}}
if(!lang)return;
var rtl=D.rtl.indexOf(lang)>=0,W=D.words[lang],used={};
function fam(weight){var n=['Inter_'+weight,'NotoSansDevanagari_'+weight,'IBMPlexSansArabic_'+weight];if(rtl)n.unshift(n.pop());
used[n[0]]=1;if(lang==='hi')used[n[1]]=1;return n.join(', ')+', sans-serif'}
function lh(size,base){return rtl?Math.max(base,Math.ceil(size*1.55)):lang==='hi'?Math.max(base,Math.ceil(size*1.5)):base}
function font(weight,size,base){return 'font-family:'+fam(weight)+';font-size:'+size+'px;line-height:'+lh(size,base)+'px'}
function esc(t){return String(t).replace(/[&<>"]/g,function(x){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]})}
var body;
if(kind==='signIn')body='<div class="bs-navy">'+D.backdrop+'<div class="bs-in"><div class="bs-top"><img src="'+D.logo+'" alt=""></div><div class="bs-words">'
+'<p class="bs-text" style="color:#FFFFFF;'+font('300Light',30,40)+'">'+esc(W.title)+'</p>'
+'<p class="bs-text" style="color:#B8C4D0;'+font('400Regular',15,22)+'">'+esc(W.subtitle)+'</p></div></div></div><div class="bs-wrap"><div class="bs-card"></div></div>';
else{var I=m.dataset,L=Object.prototype.hasOwnProperty.call(D.looks,I.type)?D.looks[I.type]:D.looks.gents;
body='<div class="bs-band" style="background:'+L[0]+'"><div class="bs-row"><div class="bs-mark'+(I.logo?' bs-logo':'')+'"></div><div class="bs-who">'
+'<p class="bs-text" style="color:#FFFFFF;'+font('700Bold',18,26)+'">'+esc(m.content)+'</p>'
+'<p class="bs-text" style="color:'+L[1]+';'+font('400Regular',13,18)+'">'+esc(I.address||W.book)+'</p></div>'
+'<div class="bs-lang"><div class="bs-icon"></div><p class="bs-text" style="color:#FFFFFF;'+font('700Bold',15,22)+'">'+lang.toUpperCase()+'</p></div></div></div>'}
var faces='',head='';
for(var f in used){faces+='@font-face{font-family:"'+f+'";src:url("'+D.fonts[f]+'");font-display:'+(rtl||lang==='hi'?'swap':'block')+'}';
head+='<link rel="preload" as="font" type="font/ttf" crossorigin href="'+D.fonts[f]+'">'}
document.head.insertAdjacentHTML('beforeend',head);
document.body.insertAdjacentHTML('afterbegin','<div id="boot" aria-hidden="true" data-path="'+esc(path)+'" dir="'+(rtl?'rtl':'ltr')+'" lang="'+lang+'"'+(kind==='booking'?' style="background:#F3F6F8"':'')+'><style>'+faces+D.css+'</style>'+body+'</div>');
}catch(e){}})(${data});`;
  return `<script id="boot-shell">${code}</script>`;
}

/** The app's page with the script at the top of its body (once; a second build replaces it). */
export function withBootShell(spa, script) {
  const page = spa.replace(/<script id="boot-shell">[\s\S]*?<\/script>/, '');
  if (!/<body[^>]*>/i.test(page)) throw new Error('Instant first screen: the app page has no <body>.');
  // A function, so a "$" in the words is never read as a replacement pattern.
  return page.replace(/<body[^>]*>/i, (tag) => `${tag}${script}`);
}
