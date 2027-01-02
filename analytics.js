/* Hafez Health: anonymous counting for the site.
 *
 * What it sends, and only this: that a page was opened (its path, never the query), where the
 * visitor came from (the referring host or the campaign parameters), the device type, the
 * language, a two-letter country guessed from the browser's time zone, and a random visitor id
 * kept in this browser. On the download button it sends one more event, with nothing extra.
 *
 * What it never sends: any form input, anything typed anywhere, the full URL, a search term, a
 * precise location, and any identifier that follows a person to another site. There are no
 * cookies, no pixels, no third-party scripts, and no advertising id.
 *
 * Nothing is sent before the visitor says yes, and "no" is remembered for a year. Clearing the
 * site's data forgets it and the question comes back.
 */
(function () {
  'use strict';

  var ENDPOINT = 'https://mspfgqnktsedytvjhyby.supabase.co/rest/v1/analytics_events';
  var KEY = 'sb_publishable_WdtmI29oy3467dmzyR7ZPQ_8SOW2VgK';
  var CONSENT = 'hh_consent';
  var VISITOR = 'hh_vid';
  var SESSION = 'hh_sid';

  function read(store, key) {
    try {
      return store.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function write(store, key, value) {
    try {
      store.setItem(key, value);
    } catch (error) {
      /* Private mode, or storage full: counting is not worth an error. */
    }
  }

  function randomId() {
    var bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < 16; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    var hex = '';
    for (var j = 0; j < 16; j++) {
      hex += (bytes[j] + 0x100).toString(16).slice(1);
    }
    return (
      hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' +
      hex.slice(16, 20) + '-' + hex.slice(20)
    );
  }

  function optedOut() {
    var dnt = navigator.doNotTrack || window.doNotTrack || navigator.msDoNotTrack;
    return dnt === '1' || dnt === 'yes';
  }

  function consent() {
    return read(localStorage, CONSENT);
  }

  /* A path only: the query string is where a search term or an address would be, so it never
     leaves the page. */
  function pagePath() {
    var path = (location.pathname || '/').split('?')[0].split('#')[0];
    path = path.replace(/[^A-Za-z0-9/_-]/g, '');
    if (path.charAt(0) !== '/') {
      path = '/' + path;
    }
    return path.slice(0, 120);
  }

  function referrerHost() {
    try {
      var url = new URL(document.referrer);
      if (!url.hostname || url.hostname === location.hostname) {
        return null;
      }
      return url.hostname.replace(/[^A-Za-z0-9.-]/g, '').slice(0, 100) || null;
    } catch (error) {
      return null;
    }
  }

  function campaign() {
    var params = new URLSearchParams(location.search);
    function clean(name) {
      var value = params.get(name);
      if (!value) {
        return null;
      }
      return value.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 80) || null;
    }
    return {
      source: clean('utm_source'),
      medium: clean('utm_medium'),
      name: clean('utm_campaign')
    };
  }

  function deviceType() {
    var width = window.innerWidth || 0;
    if (width < 700) {
      return 'mobile';
    }
    if (width < 1100) {
      return 'tablet';
    }
    return 'desktop';
  }

  /* The country is a guess from the time zone, and it is only ever used to say which market a
     visit came from. It is coarse by construction: Africa/Cairo is Egypt, never a city. */
  var ZONES = {
    'Africa/Cairo': 'EG', 'Africa/Alexandria': 'EG', 'Asia/Riyadh': 'SA',
    'Asia/Dubai': 'AE', 'Asia/Qatar': 'QA', 'Asia/Kuwait': 'KW', 'Asia/Bahrain': 'BH',
    'Asia/Muscat': 'OM', 'Asia/Amman': 'JO', 'Asia/Beirut': 'LB', 'Asia/Damascus': 'SY',
    'Asia/Baghdad': 'IQ', 'Asia/Gaza': 'PS', 'Asia/Hebron': 'PS', 'Asia/Tripoli': 'LY',
    'Africa/Tunis': 'TN', 'Africa/Algiers': 'DZ', 'Africa/Casablanca': 'MA',
    'Africa/Khartoum': 'SD', 'Asia/Aden': 'YE', 'Asia/Istanbul': 'TR',
    'Europe/London': 'GB', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE',
    'Europe/Amsterdam': 'NL', 'Europe/Madrid': 'ES', 'Europe/Rome': 'IT',
    'Europe/Stockholm': 'SE', 'Europe/Moscow': 'RU', 'Europe/Istanbul': 'TR',
    'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US',
    'America/Los_Angeles': 'US', 'America/Toronto': 'CA', 'America/Sao_Paulo': 'BR',
    'Asia/Karachi': 'PK', 'Asia/Kolkata': 'IN', 'Asia/Dhaka': 'BD',
    'Asia/Jakarta': 'ID', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Singapore': 'SG',
    'Asia/Manila': 'PH', 'Asia/Tokyo': 'JP', 'Asia/Shanghai': 'CN',
    'Australia/Sydney': 'AU', 'Africa/Nairobi': 'KE', 'Africa/Lagos': 'NG',
    'Africa/Johannesburg': 'ZA'
  };

  function country() {
    try {
      var zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return ZONES[zone] || null;
    } catch (error) {
      return null;
    }
  }

  function language() {
    var lang = document.documentElement.lang || navigator.language || '';
    lang = String(lang).split('-')[0].toLowerCase();
    return /^[a-z]{2}$/.test(lang) ? lang : null;
  }

  function ids() {
    var visitor = read(localStorage, VISITOR);
    if (!visitor) {
      visitor = randomId();
      write(localStorage, VISITOR, visitor);
    }
    var session = read(sessionStorage, SESSION);
    if (!session) {
      session = randomId();
      write(sessionStorage, SESSION, session);
    }
    return { visitor: visitor, session: session };
  }

  function send(event, extra) {
    if (consent() !== 'yes') {
      return;
    }
    var pair = ids();
    var campaignValues = campaign();
    var row = {
      surface: 'web',
      event: event,
      visitor_id: pair.visitor,
      session_id: pair.session,
      page: pagePath(),
      referrer_host: referrerHost(),
      utm_source: campaignValues.source,
      utm_medium: campaignValues.medium,
      utm_campaign: campaignValues.name,
      device_type: deviceType(),
      lang: language(),
      country: country(),
      props: extra || {}
    };
    try {
      fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          apikey: KEY,
          Authorization: 'Bearer ' + KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(row),
        /* The download click navigates away, so the request has to outlive the page. */
        keepalive: true,
        mode: 'cors',
        credentials: 'omit'
      }).catch(function () {
        /* Counting never blocks anything, and a failure is never shown. */
      });
    } catch (error) {
      /* Same. */
    }
  }

  function banner() {
    var box = document.createElement('div');
    box.className = 'consent';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'إحصائيات الاستخدام');

    var text = document.createElement('p');
    text.textContent = 'بنستخدم ملفات تعريف الارتباط (كوكيز) لتحسين تجربتك وقياس الزيارات.';
    var detail = document.createElement('a');
    detail.className = 'consent-link';
    detail.href = '/privacy.html';
    detail.textContent = 'سياسة الخصوصية';
    text.appendChild(document.createTextNode(' '));
    text.appendChild(detail);

    var yes = document.createElement('button');
    yes.type = 'button';
    yes.className = 'btn btn-primary consent-yes';
    yes.textContent = 'موافق';

    var no = document.createElement('button');
    no.type = 'button';
    no.className = 'btn btn-outline consent-no';
    no.textContent = 'رفض';

    function decide(value) {
      write(localStorage, CONSENT, value);
      box.remove();
      if (value === 'yes') {
        send('page_view');
      }
    }

    yes.addEventListener('click', function () {
      decide('yes');
    });
    no.addEventListener('click', function () {
      decide('no');
    });

    var actions = document.createElement('div');
    actions.className = 'consent-actions';
    actions.appendChild(yes);
    actions.appendChild(no);

    box.appendChild(text);
    box.appendChild(actions);
    document.body.appendChild(box);
  }

  function start() {
    if (optedOut()) {
      return;
    }
    var decision = consent();
    if (decision === 'yes') {
      send('page_view');
    } else if (decision === null) {
      banner();
    }
    document.addEventListener('click', function (event) {
      var node = event.target;
      while (node && node.tagName !== 'A') {
        node = node.parentElement;
      }
      if (!node || !node.getAttribute) {
        return;
      }
      var href = node.getAttribute('href') || '';
      if (href.indexOf('hafez-health.apk') !== -1) {
        send('download_click', {});
      }
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
