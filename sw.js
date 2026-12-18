(function () {
  'use strict';

  /* ================= تنظیمات اصلی ================= */
  var APP_VERSION = '2.1.0';
  var PROXY_URL = 'https://flat-math-35b6.mahmoodgh20471.workers.dev';
  var REQUEST_TIMEOUT_MS = 55000;
  var HEALTH_TIMEOUT_MS = 10000;
  var RETRY_DELAY_MS = 700;
  var MAX_STORED = 100;
  var MAX_SENT = 30;
  var MAX_CHARS = 8000;
  var KEY_PATTERN = /^sk-or-v1-[A-Za-z0-9._\-]{20,256}$/;

  var LS = {
    hist: 'hub_history_v2',
    theme: 'hub_theme',
    key: 'openrouter_user_key',
    city: 'hub_last_city'
  };

  /* ================= ابزارها ================= */
  function $(id) {
    return document.getElementById(id);
  }

  var root = document.documentElement;

  function lsGet(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }

  function lsSet(k, v) {
    try {
      localStorage.setItem(k, v);
      return true;
    } catch (e) {
      return false;
    }
  }

  function lsDel(k) {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c];
    });
  }

  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

  function toFa(v) {
    return String(v).replace(/\d/g, function (d) {
      return FA_DIGITS[+d];
    });
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }

  function fmtTime(ts) {
    var d = new Date(ts);
    return toFa(pad2(d.getHours()) + ':' + pad2(d.getMinutes()));
  }

  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  }

  function fmtDay(ts) {
    var now = Date.now();

    if (dayKey(ts) === dayKey(now)) return 'امروز';
    if (dayKey(ts) === dayKey(now - 86400000)) return 'دیروز';

    try {
      return new Intl.DateTimeFormat('fa-IR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(new Date(ts));
    } catch (e) {
      return new Date(ts).toLocaleDateString();
    }
  }

  /* ---------- پاک‌سازی نسخه‌های قبلی ---------- */
  try {
    ['key_anthropic', 'key_openai', 'key_google', 'lastProvider'].forEach(lsDel);

    if ('serviceWorker' in navigator &&
        navigator.serviceWorker.getRegistrations) {

      navigator.serviceWorker.getRegistrations()
        .then(function (regs) {
          regs.forEach(function (r) {
            r.unregister();
          });
        })
        .catch(function () {});
    }

    if (window.caches && caches.keys) {
      caches.keys()
        .then(function (ks) {
          ks.forEach(function (k) {
            caches.delete(k);
          });
        })
        .catch(function () {});
    }
  } catch (e) {}

  /* ================= المان‌ها ================= */
  var chat = $('chat');
  var input = $('input');
  var sendBtn = $('send');
  var statusEl = $('status');

  var toBottom = $('toBottom');
  var notice = $('notice');
  var noticeText = $('noticeText');

  var weatherSheet = $('weatherSheet');
  var settingsSheet = $('settingsSheet');

  var cityInput = $('cityInput');
  var wResult = $('wResult');

  var keyInput = $('keyInput');
  var keyState = $('keyState');
  var checkOut = $('checkOut');

  var clearBtn = $('clearBtn');
  var toast = $('toast');
  var metaTheme = $('metaTheme');

  var ICON_COPY =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="9" y="9" width="11" height="11" rx="2"/>' +
    '<path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';

  /* ================= تم ================= */
  var mq = window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

  function getThemePref() {
    var t = lsGet(LS.theme);
    return t === 'light' || t === 'dark' ? t : 'auto';
  }

  function applyTheme() {
    var pref = getThemePref();

    var dark =
      pref === 'dark' ||
      (pref === 'auto' && !!mq && mq.matches);

    root.setAttribute('data-theme', dark ? 'dark' : 'light');

    metaTheme.setAttribute(
      'content',
      dark ? '#17212b' : '#ffffff'
    );

    var btns = document.querySelectorAll('#themeSeg button');

    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute(
        'aria-pressed',
        btns[i].getAttribute('data-theme-value') === pref
          ? 'true'
          : 'false'
      );
    }
  }

  if (mq) {
    if (mq.addEventListener) {
      mq.addEventListener('change', applyTheme);
    } else if (mq.addListener) {
      mq.addListener(applyTheme);
    }
  }

  /* ================= مارک‌داون امن ================= */
  function renderMarkdown(src) {
    var stash = [];

    function put(html, block) {
      stash.push(html);
      return '\uE000' + (stash.length - 1) +
        (block ? '\uE002' : '\uE001');
    }

    var s = String(src)
      .replace(/[\uE000\uE001\uE002]/g, '')
      .replace(/\r\n?/g, '\n');

    s = s.replace(
      /```([\w+#.\-]*)[ \t]*\n?([\s\S]*?)```[ \t]*\n?/g,
      function (m, lang, code) {
        return put(
          '<pre dir="ltr"><code>' +
          escapeHtml(code.replace(/\n$/, '')) +
          '</code></pre>',
          true
        );
      }
    );

    s = s.replace(/`([^`\n]+)`/g, function (m, c) {
      return put('<code>' + escapeHtml(c) + '</code>', false);
    });

    s = escapeHtml(s);

    s = s.replace(
      /(^|\n|\uE002)#{1,6}[ \t]+([^\n]+)/g,
      '$1<strong>$2</strong>'
    );

    s = s.replace(
      /(^|\n|\uE002)[ \t]*[*\-][ \t]+/g,
      '$1• '
    );

    s = s.replace(
      /\*\*([^*\n]+?)\*\*/g,
      '<strong>$1</strong>'
    );

    s = s.replace(
      /\bhttps?:\/\/(?:(?!&quot;|&#39;|&lt;|&gt;)[^\s<])+/g,
      function (u) {
        var m = u.match(/[.,;:!?)\]]+$/);
        var tail = m ? m[0] : '';
        var url = tail ? u.slice(0, -tail.length) : u;

        return '<a href="' + url +
          '" target="_blank" rel="noopener noreferrer">' +
          url + '</a>' + tail;
      }
    );

    s = s.replace(
      /\uE000(\d+)[\uE001\uE002]/g,
      function (m, i) {
        return stash[+i] || '';
      }
    );

    return s;
  }

  /* ================= وضعیت و ذخیره‌سازی ================= */
  var history = loadHistory();
  var busy = false;
  var typing = false;
  var chatGen = 0;

  function loadHistory() {
    try {
      var raw = lsGet(LS.hist);
      if (!raw) return [];

      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];

      return arr.filter(function (m) {
        return m &&
          (m.r === 'u' || m.r === 'a') &&
          typeof m.c === 'string' &&
          m.c.length > 0 &&
          m.c.length <= 20000 &&
          isFinite(m.t);
      }).slice(-MAX_STORED);

    } catch (e) {
      return [];
    }
  }

  function saveHistory() {
    lsSet(
      LS.hist,
      JSON.stringify(history.slice(-MAX_STORED))
    );
  }

  function buildContents() {
    var out = [];

    history.slice(-MAX_SENT).forEach(function (m) {
      var role = m.r === 'u' ? 'user' : 'model';

      if (out.length === 0 && role !== 'user') return;

      var last = out[out.length - 1];

      if (last && last.role === role) {
        last.parts[0].text += '\n\n' + m.c;
      } else {
        out.push({
          role: role,
          parts: [{ text: m.c }]
        });
      }
    });

    return out;
  }

  /* ================= نمایش گفتگو ================= */
  function scrollToBottom() {
    chat.scrollTop = chat.scrollHeight;
  }

  function updateFab() {
    toBottom.hidden =
      chat.scrollHeight - chat.scrollTop - chat.clientHeight < 160;
  }

  function setTyping(v) {
    typing = v;
    statusEl.textContent = v ? 'در حال نوشتن…' : 'آنلاین';
  }

  function introEl() {
    var d = document.createElement('div');
    d.className = 'intro';

    d.innerHTML =
      '<div class="big" aria-hidden="true">✦</div>' +
      '<h2>سلام! من AI Hub هستم</h2>' +
      '<p>هر سوالی داری بپرس. می‌تونی با دکمه‌ی ابر بالای صفحه، آب‌وهوای هر شهری رو هم ببینی.</p>' +
      '<div class="sugg">' +
      '<button data-sugg="یه داستان کوتاه و جذاب برام بگو">یه داستان کوتاه بگو</button>' +
      '<button data-sugg="مزایا و معایب یادگرفتن برنامه‌نویسی رو توضیح بده">مزایا و معایب برنامه‌نویسی</button>' +
      '<button data-sugg="برای یک روز در تهران چه برنامه‌ای پیشنهاد می‌کنی؟">برنامه‌ی یک روز در تهران</button>' +
      '</div>';

    return d;
  }

  function msgEl(m, i) {
    var prev = history[i - 1];
    var next = history[i + 1];

    var el = document.createElement('div');

    el.className =
      'msg ' +
      (m.r === 'u' ? 'out' : 'in') +
      (!next || next.r !== m.r ? ' tail' : '') +
      (!prev || prev.r !== m.r ? ' first' : '');

    var text = document.createElement('div');
    text.className = 'text';
    text.setAttribute('dir', 'auto');

    if (m.r === 'u') {
      text.textContent = m.c;
    } else {
      text.innerHTML = renderMarkdown(m.c);
    }

    el.appendChild(text);

    var meta = document.createElement('div');
    meta.className = 'meta';

    if (m.r === 'a') {
      var cp = document.createElement('button');
      cp.className = 'copy';
      cp.setAttribute('data-copy', String(i));
      cp.setAttribute('aria-label', 'کپی پیام');
      cp.innerHTML = ICON_COPY;
      meta.appendChild(cp);
    }

    var time = document.createElement('span');
    time.textContent = fmtTime(m.t);
    meta.appendChild(time);

    if (m.r === 'u') {
      var ticks = document.createElement('span');
      ticks.className = 'ticks';
      ticks.textContent =
        next && next.r === 'a' ? '✓✓' : '✓';

      meta.appendChild(ticks);
    }

    el.appendChild(meta);
    return el;
  }

  function render() {
    chat.textContent = '';

    if (history.length === 0 && !typing) {
      chat.appendChild(introEl());
      updateFab();
      return;
    }

    var lastDay = '';

    history.forEach(function (m, i) {
      var dk = dayKey(m.t);

      if (dk !== lastDay) {
        var chip = document.createElement('div');
        chip.className = 'day';
        chip.textContent = fmtDay(m.t);
        chat.appendChild(chip);
        lastDay = dk;
      }

      chat.appendChild(msgEl(m, i));
    });

    if (typing) {
      var t = document.createElement('div');
      t.className = 'msg in tail first';
      t.setAttribute(
        'aria-label',
        'هوش مصنوعی در حال نوشتن است'
      );

      t.innerHTML =
        '<div class="dots"><i></i><i></i><i></i></div>';

      chat.appendChild(t);
    }

    scrollToBottom();
    updateFab();
  }

  /* ================= اعلان و پیام کوتاه ================= */
  var noticeTimer = null;
  var toastTimer = null;

  function showNotice(msg) {
    noticeText.textContent = msg;
    notice.hidden = false;

    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(hideNotice, 15000);
  }

  function hideNotice() {
    notice.hidden = true;
    clearTimeout(noticeTimer);
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(function () {
      toast.classList.remove('show');
    }, 1800);
  }

  /* ================= ارتباط با سرور ================= */
  function getUserKey() {
    return (lsGet(LS.key) || '').trim();
  }

  async function postOnce(route, body) {
    var ctrl = new AbortController();

    var timer = setTimeout(function () {
      ctrl.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      var res;

      try {
        res = await fetch(
          PROXY_URL + '/proxy/' + route,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(body),
            signal: ctrl.signal
          }
        );

      } catch (e) {
        var aborted =
          !!e && e.name === 'AbortError';

        var err = new Error(
          aborted
            ? 'سرور دیر جواب داد. دوباره امتحان کن.'
            : 'اتصال به سرور برقرار نشد. اینترنت (یا فیلترشکن) رو چک کن.'
        );

        err.network = !aborted;
        throw err;
      }

      var data = null;

      try {
        data = await res.json();
      } catch (e) {}

      if (!res.ok) {
        var d = data && data.error;

        if (d && typeof d === 'object') {
          d = d.message || '';
        }

        throw new Error(
          d || ('خطای سرور (' + res.status + ')')
        );
      }

      if (!data) {
        throw new Error('جواب سرور قابل خوندن نبود.');
      }

      return data;

    } finally {
      clearTimeout(timer);
    }
  }

  async function callProxy(route, payload) {
    var body = {
      payload: payload
    };

    if (route === 'openrouter') {
      var k = getUserKey();
      if (k) body.userKey = k;
    }

    var lastErr;

    for (var attempt = 0; attempt < 2; attempt++) {
      try {
        return await postOnce(route, body);

      } catch (e) {
        if (!e.network) throw e;

        lastErr = e;

        if (attempt === 0) {
          await sleep(RETRY_DELAY_MS);
        }
      }
    }

    throw lastErr;
  }

  function pickReply(data) {
    if (
      data &&
      typeof data.reply === 'string' &&
      data.reply
    ) {
      return data.reply;
    }

    var c = data && data.candidates && data.candidates[0];
    var parts = c && c.content && c.content.parts;

    if (parts && parts.length) {
      var t = parts.map(function (p) {
        return (p && p.text) || '';
      }).join('');

      if (t) return t;
    }

    throw new Error(
      'مدل هوش مصنوعی پاسخ متنی برنگرداند.'
    );
  }

  /* ================= ارسال پیام ================= */
  function autosize() {
    input.style.height = 'auto';

    input.style.height =
      Math.min(input.scrollHeight, 140) + 'px';
  }

  function updateSendBtn() {
    sendBtn.disabled =
      busy || !input.value.trim();
  }

  async function send() {
    if (busy) return;

    var text = input.value.trim();

    if (!text) return;

    if (text.length > MAX_CHARS) {
      showNotice(
        'پیام خیلی بلنده (حداکثر ' +
        toFa(MAX_CHARS) +
        ' کاراکتر).'
      );
      return;
    }

    hideNotice();

    busy = true;
    var gen = chatGen;

    var userMsg = {
      r: 'u',
      c: text,
      t: Date.now()
    };

    history.push(userMsg);

    input.value = '';
    autosize();

    setTyping(true);
    updateSendBtn();
    render();

    try {
      var data = await callProxy(
        'openrouter',
        {
          contents: buildContents()
        }
      );

      var reply = pickReply(data);

      if (gen === chatGen) {
        history.push({
          r: 'a',
          c: reply,
          t: Date.now()
        });

        saveHistory();
      }

    } catch (err) {
      if (gen === chatGen) {
        var idx = history.lastIndexOf(userMsg);

        if (idx >= 0) {
          history.splice(idx, 1);
        }

        input.value = input.value
          ? text + '\n' + input.value
          : text;

        autosize();
        showNotice(err.message);
      }

    } finally {
      busy = false;
      setTyping(false);
      updateSendBtn();
      render();
    }
  }

  sendBtn.addEventListener('click', send);

  var coarse = !!(
    window.matchMedia &&
    window.matchMedia('(pointer: coarse)').matches
  );

  input.addEventListener('keydown', function (e) {
    if (
      e.key === 'Enter' &&
      !e.shiftKey &&
      !e.isComposing &&
      !coarse
    ) {
      e.preventDefault();
      send();
    }
  });

  input.addEventListener('input', function () {
    autosize();
    updateSendBtn();
  });

  chat.addEventListener('scroll', updateFab);
  toBottom.addEventListener('click', scrollToBottom);

  $('noticeClose').addEventListener('click', hideNotice);

  chat.addEventListener('click', function (e) {
    var cp = e.target.closest
      ? e.target.closest('.copy')
      : null;

    if (cp) {
      var m = history[
        +cp.getAttribute('data-copy')
      ];

      if (m) {
        copyText(m.c).then(function (ok) {
          showToast(ok ? 'کپی شد' : 'کپی نشد');
        });
      }

      return;
    }

    var sg = e.target.closest
      ? e.target.closest('[data-sugg]')
      : null;

    if (sg) {
      input.value = sg.getAttribute('data-sugg');
      autosize();
      updateSendBtn();
      input.focus();
    }
  });

  async function copyText(text) {
    try {
      if (
        navigator.clipboard &&
        navigator.clipboard.writeText
      ) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {}

    try {
      var ta = document.createElement('textarea');

      ta.value = text;
      ta.setAttribute('readonly', '');

      ta.style.cssText =
        'position:fixed;opacity:0;top:0;left:0';

      document.body.appendChild(ta);
      ta.select();

      var ok = document.execCommand('copy');

      ta.remove();
      return ok;

    } catch (e) {
      return false;
    }
  }

  /* ================= پنل‌های کشویی ================= */
  function openSheet(sheet) {
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
  }

  function closeSheet(sheet) {
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
  }

  [weatherSheet, settingsSheet].forEach(function (s) {
    s.addEventListener('click', function (e) {
      if (e.target === s) {
        closeSheet(s);
      }
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeSheet(weatherSheet);
      closeSheet(settingsSheet);
    }
  });

  $('weatherClose').addEventListener('click', function () {
    closeSheet(weatherSheet);
  });

  $('settingsClose').addEventListener('click', function () {
    closeSheet(settingsSheet);
  });

  /* ================= آب‌وهوا ================= */
  var WEATHER_CODES = {
    0: ['آسمان صاف', '☀️', '🌙'],
    1: ['تقریباً صاف', '🌤️', '🌙'],
    2: ['نیمه‌ابری', '⛅', '☁️'],
    3: ['ابری', '☁️', '☁️'],
    45: ['مه', '🌫️', '🌫️'],
    48: ['مه یخ‌زده', '🌫️', '🌫️'],
    51: ['نم‌نم باران', '🌦️', '🌧️'],
    53: ['نم‌نم باران', '🌦️', '🌧️'],
    55: ['نم‌نم شدید', '🌧️', '🌧️'],
    56: ['نم‌نم یخ‌زده', '🌧️', '🌧️'],
    57: ['نم‌نم یخ‌زده', '🌧️', '🌧️'],
    61: ['باران سبک', '🌦️', '🌧️'],
    63: ['باران', '🌧️', '🌧️'],
    65: ['باران شدید', '🌧️', '🌧️'],
    66: ['باران یخ‌زده', '🌧️', '🌧️'],
    67: ['باران یخ‌زده شدید', '🌧️', '🌧️'],
    71: ['برف سبک', '🌨️', '🌨️'],
    73: ['برف', '❄️', '❄️'],
    75: ['برف شدید', '❄️', '❄️'],
    77: ['دانه‌های برف', '🌨️', '🌨️'],
    80: ['رگبار سبک', '🌦️', '🌧️'],
    81: ['رگبار', '🌧️', '🌧️'],
    82: ['رگبار شدید', '⛈️', '⛈️'],
    85: ['بارش برف', '🌨️', '🌨️'],
    86: ['بارش برف شدید', '❄️', '❄️'],
    95: ['رعدوبرق', '⛈️', '⛈️'],
    96: ['رعدوبرق با تگرگ', '⛈️', '⛈️'],
    99: ['رعدوبرق شدید با تگرگ', '⛈️', '⛈️']
  };

  function describeWeather(code, isDay) {
    var e = WEATHER_CODES[code] ||
      ['نامشخص', '🌡️', '🌡️'];

    return {
      label: e[0],
      icon: isDay ? e[1] : e[2]
    };
  }

  function num(v) {
    return typeof v === 'number' && isFinite(v)
      ? toFa(Math.round(v))
      : '—';
  }

  function renderWeather(d) {
    var c = d && d.current;

    if (
      !c ||
      typeof c.temperature_2m !== 'number' ||
      !isFinite(c.temperature_2m)
    ) {
      throw new Error('اطلاعات آب‌وهوا کامل نبود.');
    }

    var info = describeWeather(
      c.weather_code,
      c.is_day === 1
    );

    var p = d.place || {};

    var name = [
      p.name,
      p.admin1,
      p.country
    ].filter(Boolean).join('، ');

    var hasRange =
      typeof d.max === 'number' &&
      typeof d.min === 'number';

    wResult.innerHTML =
      '<div class="w-card">' +
        '<div class="w-city">' +
          escapeHtml(name) +
        '</div>' +

        '<div class="w-icon" aria-hidden="true">' +
          info.icon +
        '</div>' +

        '<div class="w-temp">' +
          num(c.temperature_2m) +
          '°C</div>' +

        '<div class="w-cond">' +
          escapeHtml(info.label) +
        '</div>' +

        (
          hasRange
            ? '<div class="w-range">↑ ' +
              num(d.max) +
              '°  ↓ ' +
              num(d.min) +
              '°</div>'
            : ''
        ) +

        '<div class="w-meta">' +
          '<span>💧 رطوبت ' +
          num(c.relative_humidity_2m) +
          '٪</span>' +

          '<span>💨 باد ' +
          num(c.wind_speed_10m) +
          ' km/h</span>' +
        '</div>' +
      '</div>';
  }

  var weatherSeq = 0;

  async function loadWeather(city) {
    city = String(city || '').trim();

    if (!city) return;

    var my = ++weatherSeq;

    wResult.innerHTML =
      '<div class="w-state">در حال دریافت…</div>';

    try {
      var data = await callProxy(
        'weather',
        { city: city }
      );

      if (my !== weatherSeq) return;

      renderWeather(data);
      lsSet(LS.city, city);

    } catch (err) {
      if (my !== weatherSeq) return;

      wResult.innerHTML =
        '<div class="w-state err">' +
        escapeHtml(err.message) +
        '</div>';
    }
  }

  $('weatherBtn').addEventListener('click', function () {
    openSheet(weatherSheet);

    var last = lsGet(LS.city);

    if (last && !wResult.firstChild) {
      cityInput.value = last;
      loadWeather(last);
    }
  });

  $('chips').addEventListener('click', function (e) {
    var chip = e.target.closest
      ? e.target.closest('.chip')
      : null;

    if (!chip) return;

    var city = chip.getAttribute('data-city');

    cityInput.value = city;
    loadWeather(city);
  });

  $('cityForm').addEventListener('submit', function (e) {
    e.preventDefault();
    loadWeather(cityInput.value);
  });

  /* ================= تنظیمات ================= */
  function updateKeyState(extra) {
    var k = getUserKey();

    keyState.className =
      'state' +
      (
        extra && extra.err
          ? ' err'
          : (k ? ' ok' : '')
      );

    keyState.textContent =
      extra && extra.msg
        ? extra.msg
        : (
          k
            ? 'کلید OpenRouter فعاله (••••' +
              k.slice(-4) + ')'
            : 'در صورت تنظیم Secret روی Worker، از کلید سرور استفاده می‌شود.'
        );
  }

  $('menuBtn').addEventListener('click', function () {
    keyInput.value = '';
    checkOut.textContent = '';

    resetClear();
    updateKeyState();
    applyTheme();

    openSheet(settingsSheet);
  });

  $('keySave').addEventListener('click', function () {
    var k = keyInput.value.trim();

    if (!k) {
      updateKeyState({
        err: true,
        msg: 'اول کلید رو وارد کن.'
      });
      return;
    }

    if (!KEY_PATTERN.test(k)) {
      updateKeyState({
        err: true,
        msg: 'فرمت کلید OpenRouter درست نیست؛ کلید باید با sk-or-v1- شروع شود.'
      });
      return;
    }

    if (!lsSet(LS.key, k)) {
      updateKeyState({
        err: true,
        msg: 'ذخیره‌ی کلید توی این مرورگر ممکن نشد.'
      });
      return;
    }

    keyInput.value = '';
    updateKeyState();
    showToast('کلید ذخیره شد');
  });

  $('keyRemove').addEventListener('click', function () {
    lsDel(LS.key);
    keyInput.value = '';
    updateKeyState();
  });

  $('themeSeg').addEventListener('click', function (e) {
    var b = e.target.closest
      ? e.target.closest('button')
      : null;

    if (!b) return;

    lsSet(
      LS.theme,
      b.getAttribute('data-theme-value')
    );

    applyTheme();
  });

  async function checkServer() {
    checkOut.className = 'state';
    checkOut.textContent = 'در حال بررسی…';

    var ctrl = new AbortController();

    var timer = setTimeout(function () {
      ctrl.abort();
    }, HEALTH_TIMEOUT_MS);

    try {
      var res = await fetch(
        PROXY_URL + '/health',
        { signal: ctrl.signal }
      );

      if (res.status === 405) {
        checkOut.className = 'state err';

        checkOut.textContent =
          'سرور جواب می‌ده ولی Worker هنوز نسخه‌ی قدیمیه. کد جدید cloudflare-worker.js رو Deploy کن.';

        return;
      }

      var d = null;

      try {
        d = await res.json();
      } catch (e) {}

      if (res.ok && d && d.ok) {
        var configured =
          d.openRouterConfigured === true;

        checkOut.className =
          configured ? 'state ok' : 'state';

        checkOut.textContent =
          'سرور وصله ✓ (نسخه‌ی Worker: ' +
          d.version + ')' +
          (
            configured
              ? ' · کلید OpenRouter روی سرور تنظیم است.'
              : ' · کلید سرور تنظیم نیست؛ کلید شخصی را در همین تنظیمات وارد کن.'
          );

      } else {
        checkOut.className = 'state err';

        checkOut.textContent =
          'جواب غیرمنتظره از سرور (' +
          res.status + ').';
      }

    } catch (e) {
      checkOut.className = 'state err';

      checkOut.textContent =
        e && e.name === 'AbortError'
          ? 'سرور جواب نداد (تایم‌اوت). فیلترشکن یا اینترنت رو چک کن.'
          : 'به سرور وصل نشد. فیلترشکن یا اینترنت رو چک کن.';

    } finally {
      clearTimeout(timer);
    }
  }

  $('checkBtn').addEventListener('click', checkServer);

  var clearArmed = false;
  var clearTimer = null;

  function resetClear() {
    clearArmed = false;
    clearTimeout(clearTimer);
    clearBtn.textContent = 'پاک کردن گفتگو';
  }

  clearBtn.addEventListener('click', function () {
    if (!clearArmed) {
      clearArmed = true;

      clearBtn.textContent =
        'مطمئنی؟ یک بار دیگه بزن';

      clearTimer = setTimeout(resetClear, 4000);
      return;
    }

    resetClear();

    chatGen++;
    history = [];

    lsDel(LS.hist);
    render();

    closeSheet(settingsSheet);
    showToast('گفتگو پاک شد');
  });

  $('verLabel').textContent = 'v' + APP_VERSION;

  /* ================= iOS: هم‌اندازه شدن با کیبورد ================= */
  if (window.visualViewport) {
    var appEl = $('app');

    var fit = function () {
      appEl.style.height =
        window.visualViewport.height + 'px';

      window.scrollTo(0, 0);

      if (document.activeElement === input) {
        scrollToBottom();
      }
    };

    window.visualViewport.addEventListener('resize', fit);

    window.visualViewport.addEventListener(
      'scroll',
      function () {
        window.scrollTo(0, 0);
      }
    );
  }

  /* ================= شروع ================= */
  applyTheme();
  setTyping(false);
  render();
  updateSendBtn();

})();
