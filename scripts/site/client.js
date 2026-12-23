/* The home page's small script (website brief 4.1; full update brief): whether the visitor is in the UAE (for the
   pilot only; prices are USD for everyone), the price calculator, the menus, the "7 languages" list, sideways rows,
   the phone's "show more" buttons, the video, the tour, and the hand-over to the app (salon type and language, as the
   app stores them).
   window.SQ is written by page.mjs. Everything here is optional: the page works without it. */
(function () {
  var SQ = window.SQ;
  var doc = document.documentElement;
  var store = null;
  try {
    store = window.localStorage;
  } catch (e) {}
  var track = function (name, data) {
    if (window.va) window.va('event', data ? { name: name, data: data } : { name: name });
  };
  var keepLanguage = function (code) {
    try {
      if (store) store.setItem('settings.language', code || SQ.lang);
    } catch (e) {}
  };

  // The two price lists of the new plans (plans.mjs): html[data-lower] shows the lower one (site.css).
  var standardAsked = /[?&]prices=standard(&|$)/.test(location.search);
  var showLower = function (on) {
    if (on) doc.setAttribute('data-lower', '1');
    else doc.removeAttribute('data-lower');
    if (form) recalc();
  };
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-standard]');
    if (!a) return;
    e.preventDefault();
    standardAsked = true;
    showLower(false);
    document.getElementById('pricing').scrollIntoView();
  });

  // Whether the visitor is in the UAE, by country (Vercel's /api/geo), else the time zone guess already made in <head>:
  // only the pilot and the emirates line depend on it (global pricing brief of 12 Dec 2026, A1.9).
  if (window.fetch && window.AbortController) {
    var stop = new AbortController();
    setTimeout(function () { stop.abort(); }, 1500);
    fetch('/api/geo', { signal: stop.signal })
      .then(function (r) { return r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : null; })
      .then(function (g) {
        if (!g || !/^[A-Z]{2}$/.test(g.country || '')) return;
        doc.setAttribute('data-uae', g.country === 'AE' ? '1' : '0');
        // A visitor in a lower-price country sees those prices first (22 Dec 2026), unless they asked for the standard.
        if (SQ.plans && !standardAsked && SQ.plans.countries.indexOf(g.country) >= 0) showLower(true);
      })
      .catch(function () {});
  }

  // The price calculator (full update brief, Phase 2; one row per branch since Release 3.1, G): each branch's price for
  // up to N people + each extra login, added up, from the price list for the billing length picked (Part 2.1), in USD.
  var price = function (minor, currency) {
    var whole = minor % 100 === 0;
    return currency + '\u00a0' + (minor / 100).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
  };
  var fill = function (template, value) {
    return template.replace(/\{\{\s*price\s*\}\}/, SQ.rtl ? '\u2068' + value + '\u2069' : value);
  };
  var form = document.querySelector('[data-calc-form]');
  function calc() {
    if (!form || !SQ.set) return;
    var set = SQ.set;
    // One branch while salons have one (no branch count on the page).
    var count = form.querySelector('[data-calc="branches"]');
    var branches = count ? Number(count.value) : 1;
    var months = Number(form.querySelector('[data-calc="months"]').value);
    var length = set.lengths[months] || set.lengths[SQ.lengths[0].months];
    var isolate = function (v) { return SQ.rtl ? '\u2068' + v + '\u2069' : v; };
    var total = 0;
    form.toggleAttribute('data-multi', branches > 1);
    form.querySelectorAll('[data-branch-row]').forEach(function (row, i) {
      var on = i < branches;
      row.hidden = !on;
      // Each row's name and price only when there are several branches.
      row.querySelector('[data-branch-name]').hidden = branches < 2;
      if (!on) return;
      var people = Number(row.querySelector('select').value);
      var each = length.branch + Math.max(0, people - SQ.people) * length.login;
      total += each;
      row.querySelector('[data-branch-price]').textContent = branches > 1 ? isolate(price(each, set.currency)) : '';
    });
    form.querySelector('[data-calc-total]').textContent = fill(SQ.texts.total, price(total, set.currency));
    form.querySelector('[data-calc-each]').textContent =
      branches === 1 ? fill(SQ.texts.perBranch, price(Math.round(total / months), set.currency)) : '';
  }
  // The same with Starter, Advanced and Team, as the database prices it (plan_total): the whole salon is on the plan in the
  // box. Starter: each person above 5 is extra. Advanced stops at 5 people a branch, so a bigger one moves the box to Team
  // (and back, when it fits again). Team: a branch of up to 5 pays the Advanced price, but the biggest always pays Team's;
  // each person above 10 is extra.
  var movedToTeam = false;
  function planCalc(e) {
    var P = SQ.plans;
    var set = doc.getAttribute('data-lower') === '1' ? P.lower : P.standard;
    var isolate = function (v) { return SQ.rtl ? '\u2068' + v + '\u2069' : v; };
    var box = form.querySelector('[data-calc="plan"]');
    if (e && e.target === box) movedToTeam = false;
    var branches = Number(form.querySelector('[data-calc="branches"]').value);
    var months = Number(form.querySelector('[data-calc="months"]').value);
    var rows = [].slice.call(form.querySelectorAll('[data-branch-row]'));
    var people = rows.slice(0, branches).map(function (row) { return Number(row.querySelector('select').value); });
    var most = Math.max.apply(null, people);
    if (box.value === 'advanced' && most > P.small) { box.value = 'team'; movedToTeam = true; }
    else if (movedToTeam && most <= P.small) { box.value = 'advanced'; movedToTeam = false; }
    var plan = box.value;
    var biggest = people.indexOf(most);
    var total = 0;
    form.toggleAttribute('data-multi', branches > 1);
    form.querySelector('[data-calc-team]').hidden = !movedToTeam;
    form.querySelector('[data-calc-small]').hidden = plan !== 'team' || branches < 2;
    rows.forEach(function (row, i) {
      var on = i < branches;
      row.hidden = !on;
      row.querySelector('[data-branch-name]').hidden = branches < 2;
      if (!on) return;
      var small = plan === 'team' && people[i] <= P.small && i !== biggest;
      var p = set[small ? 'advanced' : plan][months];
      var each = p.branch + Math.max(0, people[i] - (plan === 'team' && !small ? P.team : P.small)) * p.person;
      total += each;
      row.querySelector('[data-branch-price]').textContent = branches > 1 ? isolate(price(each, 'USD')) : '';
    });
    form.querySelector('[data-calc-total]').textContent = fill(SQ.texts.total, price(total, 'USD'));
    form.querySelector('[data-calc-each]').textContent = fill(P.month, price(Math.round(total / months), 'USD'));
  }
  function recalc(e) { (SQ.plans ? planCalc : calc)(e); }
  if (form) {
    form.addEventListener('change', recalc);
    form.querySelectorAll('[data-calc-people]').forEach(function (s) { s.value = String(SQ.people); });
    recalc();
  }

  // "7 languages" under the hero (A4.4): hovering shows the list (site.css); a tap opens and closes it, and a tap
  // anywhere else or Esc closes it.
  var pops = document.querySelectorAll('.fact-pop');
  var closePops = function (except) {
    pops.forEach(function (b) { if (b !== except) b.setAttribute('aria-expanded', 'false'); });
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.fact-pop');
    if (b) b.setAttribute('aria-expanded', String(b.getAttribute('aria-expanded') !== 'true'));
    closePops(b);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closePops(null);
  });

  // The database's public functions (the public key, as the app's own page has it).
  var api = SQ && SQ.api;
  var call = function (fn, body) {
    return fetch(api.url + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: api.key, Authorization: 'Bearer ' + api.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.ok ? r.json() : null; });
  };

  // WhatsApp (owner's fix list A4): the number and message saved in Console → Settings → Contact. Every WhatsApp link
  // is in the page; html[data-wa] shows them (site.css), and here they get today's number without a new build.
  if (api && window.fetch) {
    call('site_contact', {}).then(function (s) {
      if (!s) return;
      var digits = String(s.whatsapp_number || '').replace(/\D/g, '');
      if (digits.length < 8) return doc.removeAttribute('data-wa');
      document.querySelectorAll('a[data-wa-link]').forEach(function (a) {
        var text = a.getAttribute('data-wa-text') || s.whatsapp_message || '';
        a.href = 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text);
      });
      doc.setAttribute('data-wa', '');
    }).catch(function () {});
  }

  // The company line in the footer (still-open brief of 29 Nov 2026, Part 1.2; sections-end.mjs companyLine): today's
  // name from Console → Settings → Company, the Arabic one on the Arabic page; "© 2026 Saloqo" while there is none.
  // Its support email replaces the footer's address once one is set.
  var co = SQ && SQ.company;
  if (api && co && window.fetch) {
    call('site_company', {}).then(function (s) {
      if (!s) return;
      var iso = function (v) { return SQ.rtl ? '\u2068' + v + '\u2069' : String(v); };
      var name = String((SQ.lang === 'ar' && s.company_name_ar) || s.company_name || '').trim();
      var zone = String(s.company_authority || '').trim();
      var fill = function (tpl, values) {
        return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, function (_, k) { return values[k] == null ? '' : iso(values[k]); });
      };
      var line = name
        ? '\u00a9 ' + co.year + ' ' + iso(name) + ' \u00b7 ' + fill(zone ? co.productOf : co.productOfNoZone, { app: co.app, company: name, zone: zone })
        : '\u00a9 ' + co.year + ' ' + co.app;
      document.querySelectorAll('[data-company-line]').forEach(function (el) { el.textContent = line; });
      // The support email from the same form, once one is set (the build's address until then).
      var email = String(s.support_email || '').trim();
      if (email) {
        document.querySelectorAll('[data-support-email]').forEach(function (el) {
          el.setAttribute('href', 'mailto:' + email);
          el.textContent = fill(co.contact, { email: email });
        });
      }
    }).catch(function () {});
  }

  // The pilot (full update, Phase 6; pilot.mjs): the places left from the database, and the application form.
  var pilot = SQ && SQ.pilot;
  if (api && pilot && window.fetch) {
    call('pilot_status', {}).then(function (s) {
      if (!s) return;
      var left = Number(s.places_left);
      document.querySelectorAll('[data-pilot-places]').forEach(function (el) {
        var form = window.Intl && Intl.PluralRules ? new Intl.PluralRules(SQ.lang).select(left) : left === 1 ? 'one' : 'other';
        var text = pilot.texts.places[form] || pilot.texts.places.other;
        el.textContent = text.replace(/\{\{\s*count\s*\}\}/, String(left));
      });
      document.querySelectorAll('[data-pilot-open]').forEach(function (el) { el.hidden = left <= 0; });
      document.querySelectorAll('[data-pilot-full]').forEach(function (el) { el.hidden = left > 0; });
    }).catch(function () {});
  }
  // A UAE number typed the local way (050…, 50…) gets +971; 00 becomes +.
  var phone = function (v) {
    var d = String(v || '').replace(/[^\d+]/g, '');
    if (/^00/.test(d)) return '+' + d.slice(2);
    if (/^0/.test(d)) return '+971' + d.slice(1);
    return d.charAt(0) === '+' ? d : '+971' + d;
  };
  // Each wrong field says what it needs under it (the database takes +971 50 123 4567 as +971501234567).
  var problem = function (el) {
    if (el.name === 'whatsapp') return /^\+[1-9]\d{6,14}$/.test(phone(el.value)) ? '' : pilot.texts.invalid.whatsapp;
    if (el.name === 'whatsapp_ok') return el.checked ? '' : pilot.texts.invalid.whatsapp_ok;
    // Two spaces pass the browser's "at least 2"; the database counts letters without the spaces around them.
    if (el.name === 'name' || el.name === 'salon_name') return el.value.trim().length >= 2 ? '' : pilot.texts.invalid[el.name];
    return el.checkValidity() ? '' : pilot.texts.invalid[el.name] || '';
  };
  var mark = function (form, el) {
    var message = problem(el);
    var slot = form.querySelector('[data-error-for="' + el.name + '"]');
    if (slot) { slot.textContent = message; slot.hidden = !message; }
    if (message) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    return !message;
  };
  var CHECKED = ['name', 'salon_name', 'staff_count', 'whatsapp', 'whatsapp_ok'];
  document.querySelectorAll('[data-pilot-form]').forEach(function (form) {
    var out = form.querySelector('[data-pilot-out]');
    var tried = false;
    // After the first try, a message goes away as soon as its field is right.
    form.addEventListener('input', function (e) { if (tried && CHECKED.indexOf(e.target.name) >= 0) mark(form, e.target); });
    form.addEventListener('change', function (e) { if (tried && CHECKED.indexOf(e.target.name) >= 0) mark(form, e.target); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!pilot) return;
      tried = true;
      var wrong = CHECKED.map(function (n) { return form.elements[n]; }).filter(function (el) { return !mark(form, el); });
      if (wrong.length) { out.textContent = ''; wrong[0].focus(); return; }
      var f = form.elements;
      var button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      call('apply_for_pilot', { p: {
        name: f.name.value.trim(), salon_name: f.salon_name.value.trim(), emirate: f.emirate.value, area: f.area.value.trim(),
        salon_type: f.salon_type.value, staff_count: Number(f.staff_count.value), whatsapp: phone(f.whatsapp.value),
        language: f.language.value, whatsapp_ok: f.whatsapp_ok.checked, website: f.website.value
      } }).then(function (r) {
        if (r && r.ok) {
          out.textContent = pilot.texts.thanks;
          form.querySelectorAll('input, select, button').forEach(function (el) { el.disabled = true; });
          track('pilot_apply');
        } else {
          out.textContent = r && r.reason === 'too_many' ? pilot.texts.tooMany : pilot.texts.error;
          button.disabled = false;
        }
      }).catch(function () {
        out.textContent = pilot.texts.error;
        button.disabled = false;
      });
    });
  });

  // "See how it works": three steps in a dialog (shots.mjs). Without <dialog> the link goes to the features.
  var tour = document.getElementById('tour');
  if (tour && tour.showModal) {
    var steps = tour.querySelectorAll('.tour-step');
    var back = tour.querySelector('[data-tour-back]');
    var next = tour.querySelector('[data-tour-next]');
    var start = tour.querySelector('[data-start="tour"]');
    var at = 0;
    var opener = null;
    var show = function (n, focus) {
      at = Math.max(0, Math.min(steps.length - 1, n));
      var last = at === steps.length - 1;
      steps.forEach(function (s, i) { s.hidden = i !== at; });
      tour.querySelectorAll('.tour-dots i').forEach(function (d, i) { d.className = i === at ? 'on' : ''; });
      back.disabled = at === 0;
      next.hidden = last;
      start.hidden = !last;
      if (focus) (last ? start : next).focus();
    };
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-tour],[data-tour-next],[data-tour-back],[data-tour-close],#tour a[href^="#"]');
      if (!a) return;
      if (a.hasAttribute('data-tour')) {
        e.preventDefault();
        opener = a;
        // All three steps' pictures, so the next step shows at once.
        tour.querySelectorAll('img').forEach(function (img) { img.loading = 'eager'; });
        show(0);
        tour.showModal();
        next.focus();
        track('tour_open');
      } else if (a.hasAttribute('data-tour-next')) show(at + 1, true);
      else if (a.hasAttribute('data-tour-back')) show(at - 1, true);
      else tour.close();
    });
    tour.addEventListener('keydown', function (e) {
      var ahead = doc.getAttribute('dir') === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
      var behind = ahead === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === ahead) show(at + 1, true);
      else if (e.key === behind) show(at - 1, true);
    });
    // A tap on the dimmed page around it closes it too (Esc is the dialog's own).
    tour.addEventListener('click', function (e) { if (e.target === tour) tour.close(); });
    tour.addEventListener('close', function () { if (opener) opener.focus(); });
  }

  // Someone who already picked a salon type on this device goes straight to the sign-up (as the app's home page).
  var type = store && store.getItem('device.salonType');
  if (['gents', 'ladies', 'unisex', 'wellness', 'pets'].indexOf(type) >= 0) {
    document.querySelectorAll('[data-start]').forEach(function (a) { a.setAttribute('href', '/sign-up'); });
  }

  // The salon type tapped: a navy border and a mint tick (premium redesign, 3.6). No card looks chosen until it is
  // tapped, even when this device already has a type (Arafath, 14 Dec 2026).
  function markType(mode) {
    document.querySelectorAll('.type-card[data-type]').forEach(function (card) {
      var on = card.getAttribute('data-type') === mode;
      card.classList.toggle('on', on);
      if (on) card.setAttribute('aria-current', 'true');
      else card.removeAttribute('aria-current');
    });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a,button');
    if (!a) return;
    if (a.hasAttribute('data-start')) {
      track('cta_start_free', { position: a.getAttribute('data-start') });
      keepLanguage();
    }
    if (a.hasAttribute('data-event')) track(a.getAttribute('data-event'));
    if (a.hasAttribute('data-type')) {
      try {
        if (store) store.setItem('device.salonType', a.getAttribute('data-type'));
      } catch (err) {}
      markType(a.getAttribute('data-type'));
      keepLanguage();
    }
    if (a.hasAttribute('data-keep-lang')) keepLanguage();
    if (a.hasAttribute('data-lang')) keepLanguage(a.getAttribute('data-lang'));
    if (a.hasAttribute('data-video')) {
      var frame = document.createElement(a.getAttribute('data-kind') === 'file' ? 'video' : 'iframe');
      frame.src = a.getAttribute('data-video');
      if (frame.tagName === 'VIDEO') {
        frame.controls = true;
        frame.autoplay = true;
        frame.playsInline = true;
      } else {
        frame.title = a.getAttribute('data-title');
        frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        frame.allowFullscreen = true;
      }
      a.replaceWith(frame);
      track('video_play');
    }
  });

  document.querySelectorAll('details[data-faq]').forEach(function (d) {
    d.addEventListener('toggle', function () { if (d.open) track('faq_open', { question: d.getAttribute('data-faq') }); });
  });
  // The language menu and the header's menu close when tapping elsewhere, and the menu after following a link.
  document.addEventListener('click', function (e) {
    document.querySelectorAll('details.lang[open], details.menu[open]').forEach(function (d) {
      if (!d.contains(e.target) || (e.target.closest && e.target.closest('details.menu a'))) d.open = false;
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') document.querySelectorAll('details.lang[open], details.menu[open]').forEach(function (d) { d.open = false; });
  });

  // "See everything included", "Compare all", "More questions" on a phone (owner's fix list round 2, B2–B4): the button
  // shows the rest and then offers "Show less", which keeps the button on screen as the box closes.
  document.querySelectorAll('[data-more]').forEach(function (box) {
    var button = box.querySelector('[data-more-btn]');
    if (!button) return;
    var more = button.textContent;
    button.addEventListener('click', function () {
      var open = box.classList.toggle('open');
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? button.getAttribute('data-less') : more;
      if (open) track('more_open', { part: button.getAttribute('data-more-btn') });
      else button.scrollIntoView({ block: 'center' });
    });
  });

})();
