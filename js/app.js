/* ==========================================================================
   عالمنا الخاص · Lovely — app.js
   البوابة، المقدمة (الكتابة)، الظهور مع السكرول، العدّاد، الألبوم والعارض،
   الجواب، رسالة القلب، الخريطة الزمنية، الخاتمة، والقفل
   ========================================================================== */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  /* ======================================================================
     ⚙️ الإعدادات السريعة — عدّلي من هنا
     ====================================================================== */

  /* كلمة السر (الحروف الصغيرة والكبيرة مش بتفرق) */
  var PASSWORD = 'love';

  /* مفتاح الجلسة: عشان لو عملتي ريفريش الصفحة تفضل مفتوحة لحد ما تقفلي التاب */
  var LOCK_KEY = 'lovely-unlocked-v1';

  /* نص رسالة الترحيب اللي بتتكتب لوحدها (لو غيّرتيها من الـ HTML مش مهم — ده اللي بيتكتب) */
  var FULL_TEXT = [
    'زوزتي وحبيبتي وخطيبتي وقلبي وروحي وعمري وحياتي وكل دنيتي 💓',
    'حبيت أبدأ معاكي السنة الجديدة بهدية جديدة، تكون شاهدة على كل لحظة حلوة عشناها، وعلى كل ذكرى جميلة ما بينا، وعلى كل تفصيلة عدّت علينا ❣️',
    'عايز أقولك قبل ما ندخل في ذكرياتنا، أفكّرك إن وجودك في حياتي هو أحلى وأجمل حاجة حصلت لي ❣️',
    'وبعتذر ليكي وبأتأسف لو في يوم ضايقتك أو قصرت في حقك، إحنا النهاردة بنبدأ بداية جديدة سوا ننسى فيها أي زعل ونفتكر بس الذكريات اللي بتفرحنا ❣️',
    'ربنا يخليكي ليا يا روح قلبي يا زوزتي وميحرمنيش منك أبدًا ❣️',
    'تعالي نلف لفة في ذكرياتنا 💘',
    'بحبك يا زوزتي 💘'
  ].join('\n\n');

  /* ====================================================================== */

  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var FX = window.LovelyFX || { burst: function () {}, hearts: function () {}, heartRain: function () {}, setAmbient: function () {}, clear: function () {} };
  var PL = window.LovelyPlayer || null;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }

  /* رجوع فوري لأول الصفحة (من غير أنيميشن السكرول) */
  function jumpTop() {
    var root = document.documentElement;
    var prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    root.style.scrollBehavior = prev;
  }

  /* ذاكرة مؤقتة للجلسة (لو sessionStorage مقفولة في المعاينة) */
  var memStore = {};
  function storeGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return memStore[k] || null; } }
  function storeSet(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) { memStore[k] = v; } }
  function storeDel(k) { try { window.sessionStorage.removeItem(k); } catch (e) { delete memStore[k]; } }

  /* ---------- عناصر أساسية ---------- */
  var body = document.body;
  var gate = $('#gate');
  var gateCard = $('#gateCard');
  var gateForm = $('#gateForm');
  var pass = $('#gatePass');
  var gateEye = $('#gateEye');
  var gateError = $('#gateError');
  var gateHintBtn = $('#gateHintBtn');
  var gateHint = $('#gateHint');
  var site = $('#site');
  var topbar = $('#topbar');
  var scrollBar = $('#scrollBar');
  var musicToggle = $('#musicToggle');
  var lockBtn = $('#lockBtn');
  var playerEl = $('#player');

  var unlocked = false;

  /* ======================================================================
     ١) صور بـ fallback تلقائي (لو الصورة الأساسية مش موجودة)
     ====================================================================== */
  function wireFallback(img) {
    if (!img || !img.dataset || !img.dataset.fallback) return;
    var fb = img.dataset.fallback;
    function swap() {
      if (img.dataset.fbUsed === '1') return;
      img.dataset.fbUsed = '1';
      img.src = fb;
    }
    img.addEventListener('error', swap);
    img.addEventListener('load', function () { img.dataset.fbLoaded = '1'; });
    /* لو فشلت قبل ما نربط الليسنر */
    if (img.complete && img.naturalWidth === 0 && !img.dataset.fbLoaded) swap();
  }
  $$('img[data-fallback]').forEach(wireFallback);

  /* ======================================================================
     ٢) البوابة
     ====================================================================== */
  /* ---------- التحية حسب الساعة الحقيقية للجهاز ----------
     من ٥ الصبح لـ ١٢ الضهر = صباح، وأي وقت تاني = مساء */
  var GREET_MORNING = 'صباح الجمال يا كل دنيتي، مفيش صباح بيعدي عليا غير وإنتي أول فكرة في بالي.. ربنا يخليكي ليا';
  var GREET_NIGHT = 'مساء الحب لأغلى إنسانة في حياتي، اليوم كله كوم ولحظة كلامي معاكي بالليل كوم تاني خالص';
  var gateMoment = $('#gateMoment');
  var gateMomentIc = $('#gateMomentIc');
  var gateMomentLabel = $('#gateMomentLabel');
  var gateTime = $('#gateTime');

  function setGreeting() {
    var now = new Date();
    var h = now.getHours();
    var isMorning = h >= 5 && h < 12;

    var greet = $('#gateGreet');
    if (greet) greet.textContent = isMorning ? GREET_MORNING : GREET_NIGHT;

    if (gateMoment) gateMoment.classList.toggle('is-night', !isMorning);
    if (gateMomentIc) gateMomentIc.textContent = isMorning ? '☀️' : '🌙';
    if (gateMomentLabel) gateMomentLabel.textContent = isMorning ? 'صباح الجمال' : 'مساء الحب';
    if (gateTime) {
      var tt = '';
      try { tt = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); } catch (e) { tt = ''; }
      if (!tt) tt = pad2(h) + ':' + pad2(now.getMinutes());
      if (gateTime.textContent !== tt) gateTime.textContent = tt;
    }
  }
  setGreeting();
  /* عشان السكريبت التاني يحدّث التحية كل شوية لو الصفحة فضلت مفتوحة */
  window.LovelyGreeting = setGreeting;

  function showGateError(msg) {
    if (!gateError) return;
    gateError.textContent = msg || '';
    if (pass) {
      if (msg) pass.setAttribute('aria-invalid', 'true');
      else pass.removeAttribute('aria-invalid');
    }
  }

  function shakeCard() {
    if (!gateCard || reduce) return;
    gateCard.classList.remove('is-shake');
    void gateCard.offsetWidth;
    gateCard.classList.add('is-shake');
    setTimeout(function () { gateCard.classList.remove('is-shake'); }, 650);
  }

  if (gateEye && pass) {
    gateEye.addEventListener('click', function () {
      var show = pass.type === 'password';
      pass.type = show ? 'text' : 'password';
      gateEye.classList.toggle('is-on', show);
      gateEye.setAttribute('aria-pressed', String(show));
      gateEye.setAttribute('aria-label', show ? 'إخفاء كلمة السر' : 'إظهار كلمة السر');
      pass.focus();
      try { pass.setSelectionRange(pass.value.length, pass.value.length); } catch (e) {}
    });
  }

  if (gateHintBtn && gateHint) {
    var HINT_ASK = 'نسيتي كلمة السر؟ 🤍';
    var HINT_GOT = 'خلاص افتكرتها 🤍';
    gateHintBtn.addEventListener('click', function () {
      var show = gateHint.hidden;
      gateHint.hidden = !show;
      gateHintBtn.setAttribute('aria-expanded', String(show));
      gateHintBtn.textContent = show ? HINT_GOT : HINT_ASK;
    });
  }

  if (pass) {
    pass.addEventListener('input', function () {
      if (pass.getAttribute('aria-invalid') === 'true') showGateError('');
    });
  }

  if (gateForm) {
    gateForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var val = (pass.value || '').trim().toLowerCase();
      if (!val) {
        showGateError('اكتبي كلمة السر الأول 🤍');
        shakeCard();
        pass.focus();
        return;
      }
      if (val !== PASSWORD.toLowerCase()) {
        showGateError('كلمة السر هي Love ❤️');
        shakeCard();
        pass.value = '';
        pass.focus();
        return;
      }
      showGateError('');
      unlock(false);
    });
  }

  /* ======================================================================
     ٣) فتح الموقع + القفل
     ====================================================================== */
  function unlock(instant) {
    if (unlocked) return;
    unlocked = true;
    storeSet(LOCK_KEY, '1');
    if (pass) pass.value = '';

    if (instant) {
      gate.classList.remove('is-leaving');
      gate.hidden = true;
    } else {
      if (!reduce && gateCard) {
        var r = gateCard.getBoundingClientRect();
        FX.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 54, power: 12, life: 95, hearts: 0.55 });
        FX.heartRain(18);
      }
      gate.classList.add('is-leaving');
      setTimeout(function () { gate.hidden = true; }, 760);
    }

    body.classList.remove('is-locked');
    site.hidden = false;
    try { site.inert = false; } catch (e) {}
    jumpTop();

    /* الموسيقى تبدأ مع الفتح (لو المتصفح سمح) + مطر القلوب الخفيف */
    if (PL) { try { PL.play(); } catch (e) {} }
    FX.setAmbient(true);

    startIntro(instant ? 500 : 700);
    syncScroll();
    document.dispatchEvent(new CustomEvent('lovely:unlock'));
  }

  function lock() {
    if (!unlocked) return;
    unlocked = false;
    storeDel(LOCK_KEY);
    closeLightbox(true);
    closeLockModal(true);
    document.dispatchEvent(new CustomEvent('lovely:lock'));
    if (PL) { try { PL.pause(); } catch (e) {} }
    var v = $('#memoryVideo');
    if (v && !v.paused) { try { v.pause(); } catch (e) {} }
    clearTimeout(introTimer);
    FX.setAmbient(false);
    FX.clear();

    site.hidden = true;
    try { site.inert = true; } catch (e) {}
    gate.hidden = false;
    void gate.offsetWidth;
    gate.classList.remove('is-leaving');
    body.classList.add('is-locked');
    jumpTop();
    if (pass) { pass.value = ''; pass.type = 'password'; }
    if (gateEye) { gateEye.classList.remove('is-on'); gateEye.setAttribute('aria-pressed', 'false'); gateEye.setAttribute('aria-label', 'إظهار كلمة السر'); }
    showGateError('');
    setGreeting();
    setTimeout(function () { try { pass.focus({ preventScroll: true }); } catch (e) { pass.focus(); } }, 90);
  }

  if (lockBtn) lockBtn.addEventListener('click', lock);

  /* ======================================================================
     ٤) المقدمة: الكتابة الحية
     ====================================================================== */
  var typeEl = $('#typeText');
  var skipBtn = $('#skipType');
  var enterBtn = $('#enterBtn');
  var introTimer = 0;
  var typing = false;
  var introDone = false;
  var chars = [];
  var typed = 0;

  function resetTyping() {
    clearTimeout(introTimer);
    typing = false;
    introDone = false;
    typed = 0;
    chars = Array.from(FULL_TEXT);
    if (typeEl) {
      typeEl.textContent = '';
      typeEl.classList.remove('is-done');
      typeEl.classList.add('is-typing');
    }
    if (skipBtn) skipBtn.hidden = false;
    if (enterBtn) enterBtn.hidden = true;
  }

  function finishTyping() {
    clearTimeout(introTimer);
    typing = false;
    introDone = true;
    typed = chars.length;
    if (typeEl) {
      typeEl.textContent = FULL_TEXT;
      typeEl.classList.remove('is-typing');
      typeEl.classList.add('is-done');
    }
    if (skipBtn) skipBtn.hidden = true;
    if (enterBtn) enterBtn.hidden = false;
  }

  function typeStep() {
    if (introDone) return;
    if (typed >= chars.length) { finishTyping(); return; }
    typed++;
    if (typeEl) typeEl.textContent = chars.slice(0, typed).join('');
    var ch = chars[typed - 1];
    var delay = 24 + Math.random() * 22;
    if (ch === '\n') delay = 260;
    else if (ch === '.' || ch === '،' || ch === '…' || ch === '!' || ch === '؟') delay = 170;
    else if (ch === ' ') delay = 34 + Math.random() * 18;
    introTimer = setTimeout(typeStep, delay);
  }

  function startIntro(delay) {
    resetTyping();
    if (!typeEl) return;
    if (reduce) { finishTyping(); return; }
    typing = true;
    introTimer = setTimeout(typeStep, delay == null ? 500 : delay);
  }

  if (skipBtn) {
    skipBtn.addEventListener('click', function () {
      if (typing || !introDone) finishTyping();
    });
  }

  if (enterBtn) {
    enterBtn.addEventListener('click', function () {
      var r = enterBtn.getBoundingClientRect();
      if (!reduce) FX.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 30, power: 9, life: 75, hearts: 0.6 });
      skipBtn && (skipBtn.hidden = true);
      enterBtn.hidden = true;
      /* أول ما تدوسي «افتحي ذكرياتنا» ننزل على طول على أول محطة في السكة */
      var journeyStart = $('#journeySpace') || $('#gallery') || $('#hero');
      if (journeyStart) {
        try { journeyStart.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }
        catch (e) { journeyStart.scrollIntoView(); }
      }
    });
  }

  /* ======================================================================
     ٥) الظهور مع السكرول
     ====================================================================== */
  var revealEls = $$('.reveal');
  var tlItems = $$('.tl__item');

  function showAll() {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
    tlItems.forEach(function (el) { el.classList.add('is-in'); });
  }

  if ('IntersectionObserver' in window && !reduce) {
    var ioReveal = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          ioReveal.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.08 });
    revealEls.forEach(function (el) { ioReveal.observe(el); });

    var ioTl = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          ioTl.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.15 });
    tlItems.forEach(function (el) { ioTl.observe(el); });
  } else {
    showAll();
  }

  /* ======================================================================
     ٦) الشريط العلوي + شريط التقدم + الخريطة الزمنية + اللينكات النشطة
     ====================================================================== */
  var tl = $('#tl');
  var tlFill = $('#tlFill');
  var navLinks = $$('.topnav__link');
  var navSections = navLinks.map(function (a) {
    return { link: a, el: document.getElementById(a.getAttribute('href').slice(1)) };
  });
  var ticking = false;

  function syncScroll() {
    ticking = false;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    var docEl = document.documentElement;
    var max = Math.max(1, docEl.scrollHeight - window.innerHeight);
    if (scrollBar) scrollBar.style.width = (clamp(y / max, 0, 1) * 100).toFixed(2) + '%';
    if (topbar) topbar.classList.toggle('is-scrolled', y > 30);

    if (tl && tlFill) {
      var r = tl.getBoundingClientRect();
      var vh = window.innerHeight || docEl.clientHeight;
      var progress = (vh * 0.58 - r.top) / Math.max(1, r.height);
      tlFill.style.height = (clamp(progress, 0, 1) * 100).toFixed(2) + '%';
    }

    var activeId = '';
    for (var i = 0; i < navSections.length; i++) {
      var s = navSections[i];
      if (s.el && s.el.getBoundingClientRect().top <= 140) activeId = s.el.id;
    }
    navLinks.forEach(function (a) {
      a.classList.toggle('is-active', a.getAttribute('href') === '#' + activeId);
    });
  }

  function requestSync() {
    if (ticking) return;
    ticking = true;
    if (window.requestAnimationFrame) requestAnimationFrame(syncScroll);
    else setTimeout(syncScroll, 16);
  }

  window.addEventListener('scroll', requestSync, { passive: true });
  window.addEventListener('resize', requestSync);

  /* ======================================================================
     ٧) العدّاد
     ====================================================================== */
  function parseLocalDate(str) {
    var p = String(str || '').split('-');
    var y = parseInt(p[0], 10), m = parseInt(p[1], 10) || 1, d = parseInt(p[2], 10) || 1;
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }

  var sinceBox = $('[data-since]');
  var sinceDate = sinceBox ? parseLocalDate(sinceBox.getAttribute('data-since')) : null;
  var unitEls = {
    d: $('[data-unit="d"]'),
    h: $('[data-unit="h"]'),
    m: $('[data-unit="m"]'),
    s: $('[data-unit="s"]')
  };
  var totalDaysEls = $$('[data-since-days]');

  function setUnit(key, str) {
    var el = unitEls[key];
    if (!el || el.textContent === str) return;
    el.textContent = str;
    if (reduce) return;
    el.classList.remove('is-tick');
    void el.offsetWidth;
    el.classList.add('is-tick');
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function tick() {
    var now = new Date();
    if (sinceDate) {
      var diff = now.getTime() - sinceDate.getTime();
      if (diff < 0) diff = 0;
      var d = Math.floor(diff / 86400000);
      var h = Math.floor(diff / 3600000) % 24;
      var m = Math.floor(diff / 60000) % 60;
      var s = Math.floor(diff / 1000) % 60;
      setUnit('d', d < 10 ? pad2(d) : String(d));
      setUnit('h', pad2(h));
      setUnit('m', pad2(m));
      setUnit('s', pad2(s));
    }
    totalDaysEls.forEach(function (el) {
      var start = parseLocalDate(el.getAttribute('data-since-days'));
      var days = Math.floor((now.getTime() - start.getTime()) / 86400000);
      if (days < 0) days = 0;
      var txt = String(days);
      if (el.textContent !== txt) el.textContent = txt;
    });
  }

  function tickLoop() {
    tick();
    var ms = 1000 - (Date.now() % 1000) + 8;
    setTimeout(tickLoop, ms);
  }
  tick();
  tickLoop();

  /* ======================================================================
     ٨) المحطات: أيام الأسبوع + الفلاتر + العارض (Lightbox)
     ====================================================================== */
  /* أيام الأسبوع للتواريخ */
  (function () {
    var fmt;
    try { fmt = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }); } catch (e) { fmt = null; }
    var EN_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    $$('.tl__date[datetime]').forEach(function (timeEl) {
      var dayEl = timeEl.parentNode ? timeEl.parentNode.querySelector('[data-weekday]') : null;
      if (!dayEl) return;
      var dt = parseLocalDate(timeEl.getAttribute('datetime'));
      var name = '';
      try { name = fmt ? fmt.format(dt) : EN_DAYS[dt.getDay()]; } catch (e) { name = EN_DAYS[dt.getDay()]; }
      dayEl.textContent = name;
    });
  })();

  var filters = $$('.filter');
  var shots = $$('.shot');

  function applyFilter(f) {
    filters.forEach(function (b) {
      var on = b.getAttribute('data-filter') === f;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    shots.forEach(function (s) {
      var show = f === 'all' || s.getAttribute('data-cat') === f;
      s.classList.toggle('is-hidden', !show);
      if (show && !reduce) {
        s.style.animation = 'none';
        void s.offsetWidth;
        s.style.animation = '';
      }
    });
  }

  filters.forEach(function (b) {
    b.addEventListener('click', function () { applyFilter(b.getAttribute('data-filter')); });
  });

  /* ---------- العارض ---------- */
  var lb = $('#lightbox');
  var lbImg = $('#lbImg');
  var lbWrap = $('#lbWrap');
  var lbCap = $('#lbCap');
  var lbCount = $('#lbCount');
  var lbDl = $('#lbDl');
  var lbThumbs = $('#lbThumbs');
  var lbClose = $('#lbClose');
  var lbPrev = $('#lbPrev');
  var lbNext = $('#lbNext');
  var lbStage = lb ? $('.lb__stage', lb) : null;
  var lbOpen = false;
  var lbItems = [];
  var lbIndex = 0;
  var lbLastFocus = null;
  var lbCloseTimer = 0;
  var lbToken = 0;

  function shotInfo(s) {
    var im = s.querySelector('img');
    var fb = s.getAttribute('data-fallback') || '';
    var thumb = (im && (im.currentSrc || im.src)) || s.getAttribute('data-full') || '';
    if (im && im.dataset.fbUsed === '1' && fb) thumb = fb;
    return {
      full: s.getAttribute('data-full') || (im ? im.getAttribute('src') : ''),
      fallback: fb,
      caption: s.getAttribute('data-caption') || '',
      alt: im ? im.getAttribute('alt') || '' : '',
      rot: s.getAttribute('data-rot') === '1',
      thumb: thumb,
      node: s
    };
  }

  function buildThumbs() {
    if (!lbThumbs) return;
    lbThumbs.innerHTML = '';
    lbItems.forEach(function (it, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lb__thumb';
      b.setAttribute('aria-label', 'الصورة ' + (i + 1));
      var im = document.createElement('img');
      im.alt = '';
      im.src = it.thumb;
      im.draggable = false;
      if (it.rot) im.setAttribute('data-rot', '1');
      im.addEventListener('error', function () {
        /* لو الصورة المصغّرة فشلت: نجرب البديل، وبعدين الصورة الكاملة */
        if (it.fallback && im.dataset.fb !== 'fb') { im.dataset.fb = 'fb'; im.src = it.fallback; return; }
        if (it.full && im.dataset.fb !== 'full') { im.dataset.fb = 'full'; im.src = it.full; }
      });
      b.appendChild(im);
      b.addEventListener('click', function () { showItem(i); });
      lbThumbs.appendChild(b);
    });
  }

  function updateDl() {
    if (!lbDl || !lbImg) return;
    var it = lbItems[lbIndex];
    if (!it) return;
    var src = lbImg.currentSrc || lbImg.src || it.full;
    lbDl.setAttribute('href', src);
    lbDl.setAttribute('download', 'lovely-' + (lbIndex + 1) + '.jpg');
  }

  function fitRotated() {
    /* الصورة الملفوفة ٩٠°: نقيس مكانها الفعلي بعد اللف ونظبط المقاس على قد الشاشة */
    if (!lbImg || !lbItems[lbIndex] || !lbItems[lbIndex].rot) return;
    var w = lbWrap.clientWidth, h = lbWrap.clientHeight;
    if (!w || !h) return;
    var nw = lbImg.naturalWidth || 1080, nh = lbImg.naturalHeight || 1920;
    lbImg.style.width = Math.floor(Math.min(h, w * nh / nw)) + 'px';
  }

  function showItem(i) {
    var n = lbItems.length;
    if (!n) return;
    lbIndex = ((i % n) + n) % n;
    var it = lbItems[lbIndex];
    var token = ++lbToken;

    if (lbWrap) lbWrap.classList.add('is-loading');
    if (lb) lb.classList.toggle('lb--rot', !!it.rot);
    if (lbCap) lbCap.textContent = it.caption;
    if (lbCount) lbCount.textContent = (lbIndex + 1) + ' / ' + n;
    if (lbImg) {
      lbImg.alt = it.alt || it.caption || 'صورة من ذكرياتنا';
      lbImg.style.width = '';
      lbImg.onload = function () {
        if (token !== lbToken) return;
        if (lbWrap) lbWrap.classList.remove('is-loading');
        fitRotated();
        updateDl();
      };
      lbImg.onerror = function () {
        if (token !== lbToken) return;
        if (it.fallback && lbImg.getAttribute('src') !== it.fallback) {
          lbImg.src = it.fallback;
        } else {
          if (lbWrap) lbWrap.classList.remove('is-loading');
        }
      };
      lbImg.src = it.full;
      if (lbImg.complete && lbImg.naturalWidth > 0) {
        if (lbWrap) lbWrap.classList.remove('is-loading');
        fitRotated();
      }
      updateDl();
    }
    if (lbThumbs) {
      var thumbs = lbThumbs.children;
      for (var k = 0; k < thumbs.length; k++) {
        thumbs[k].classList.toggle('is-active', k === lbIndex);
      }
      var active = thumbs[lbIndex];
      if (active && lbThumbs.scrollTo) {
        var cr = lbThumbs.getBoundingClientRect();
        var ar = active.getBoundingClientRect();
        var delta = (ar.left + ar.width / 2) - (cr.left + cr.width / 2);
        try { lbThumbs.scrollTo({ left: lbThumbs.scrollLeft + delta, behavior: reduce ? 'auto' : 'smooth' }); } catch (e) {}
      }
    }
  }

  function openLightbox(shot) {
    if (!lb || !lbImg) return;
    clearTimeout(lbCloseTimer);
    lbItems = shots.filter(function (s) { return !s.classList.contains('is-hidden'); }).map(shotInfo);
    var idx = shots.indexOf(shot);
    var visibleIdx = -1;
    if (idx >= 0) {
      var vis = shots.filter(function (s) { return !s.classList.contains('is-hidden'); });
      visibleIdx = vis.indexOf(shot);
    }
    if (visibleIdx < 0) visibleIdx = 0;
    lbLastFocus = document.activeElement;
    lbOpen = true;
    lb.hidden = false;
    buildThumbs();
    /* نخلي المتصفح يحس بالعنصر قبل ما نضيف is-open عشان الأنيميشن يشتغل */
    void lb.offsetWidth;
    lb.classList.add('is-open');
    body.classList.add('is-lb-open');
    showItem(visibleIdx);
    if (lbClose) { try { lbClose.focus({ preventScroll: true }); } catch (e) { lbClose.focus(); } }
  }

  function closeLightbox(instant) {
    if (!lb) return;
    if (!lbOpen) { lb.hidden = true; lb.classList.remove('is-open'); body.classList.remove('is-lb-open'); return; }
    lbOpen = false;
    lb.classList.remove('is-open');
    body.classList.remove('is-lb-open');
    lbToken++;
    function hide() {
      lb.hidden = true;
      if (lbImg) { lbImg.onload = null; lbImg.onerror = null; lbImg.removeAttribute('src'); lbImg.alt = ''; }
      if (lbThumbs) lbThumbs.innerHTML = '';
      lbItems = [];
    }
    if (instant || reduce) hide();
    else lbCloseTimer = setTimeout(hide, 330);
    if (lbLastFocus && lbLastFocus.focus) {
      try { lbLastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    lbLastFocus = null;
  }

  if (lb && lbWrap) {
    /* السحب بالماوس: شمال = اللي بعده، يمين = اللي قبله */
    lbWrap.addEventListener('pointerdown', function (e) {
      if (!lbOpen || e.pointerType !== 'mouse' || e.button !== 0) return;
      var sx = e.clientX, sy = e.clientY, moved = false;
      function move(ev) {
        if (Math.abs(ev.clientX - sx) > 6 || Math.abs(ev.clientY - sy) > 6) moved = true;
      }
      function up(ev) {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!moved || !lbOpen) return;
        var dx = ev.clientX - sx;
        if (Math.abs(dx) > 70) {
          if (dx < 0) showItem(lbIndex + 1);
          else showItem(lbIndex - 1);
        }
      }
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    window.addEventListener('resize', fitRotated);
  }

  shots.forEach(function (s) {
    s.addEventListener('click', function () { openLightbox(s); });
  });
  if (lbClose) lbClose.addEventListener('click', function () { closeLightbox(false); });
  if (lbPrev) lbPrev.addEventListener('click', function () { showItem(lbIndex - 1); });
  if (lbNext) lbNext.addEventListener('click', function () { showItem(lbIndex + 1); });
  if (lb) {
    lb.addEventListener('click', function (e) {
      if (e.target === lb || e.target === lbStage) closeLightbox(false);
    });
    /* السحب باللمس: شمال = اللي بعده، يمين = اللي قبله */
    var tx = 0, ty = 0, tId = null;
    lb.addEventListener('touchstart', function (e) {
      if (!lbOpen || !e.changedTouches || !e.changedTouches.length) return;
      var t = e.changedTouches[0];
      tx = t.clientX; ty = t.clientY; tId = t.identifier;
    }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (!lbOpen || tId === null || !e.changedTouches) return;
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier !== tId) continue;
        var dx = t.clientX - tx, dy = t.clientY - ty;
        tId = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (dx < 0) showItem(lbIndex + 1);
          else showItem(lbIndex - 1);
        }
      }
    }, { passive: true });
  }

  /* ======================================================================
     ٩) الجواب: الظرف
     ====================================================================== */
  var letterWrap = $('#letterWrap');
  var envelopeBtn = $('#envelopeBtn');
  var envelopeHint = $('#envelopeHint');
  var letterSheet = $('#letterSheet');
  var LETTER_HINT = 'دوسي تفتحي الجواب 💌';
  var LETTER_HINT_OPEN = 'جوابي ليكي… اقريه بالراحة 🤍';

  function openLetter() {
    if (!letterWrap || letterWrap.classList.contains('is-open')) return;
    letterWrap.classList.add('is-open');
    if (envelopeBtn) {
      envelopeBtn.classList.add('is-open');
      envelopeBtn.setAttribute('aria-expanded', 'true');
    }
    if (letterSheet) letterSheet.setAttribute('aria-hidden', 'false');
    if (envelopeHint) envelopeHint.textContent = LETTER_HINT_OPEN;
    if (envelopeBtn && !reduce) {
      var r = envelopeBtn.getBoundingClientRect();
      FX.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 44, power: 10, life: 85, hearts: 0.62 });
      FX.heartRain(14);
    }
  }

  function resetLetter() {
    if (!letterWrap) return;
    letterWrap.classList.remove('is-open');
    if (envelopeBtn) {
      envelopeBtn.classList.remove('is-open');
      envelopeBtn.setAttribute('aria-expanded', 'false');
    }
    if (letterSheet) letterSheet.setAttribute('aria-hidden', 'true');
    if (envelopeHint) envelopeHint.textContent = LETTER_HINT;
    /* لو القفل مفتوح نقفله ونفضّي الخانة */
    if (lockOpen) closeLockModal(true);
    if (lockInput) lockInput.value = '';
    setLockError('');
  }

  /* ---------- قفل الجواب: كلمة السر ily (ظاهرة قدامها في المودال) ---------- */
  var LETTER_PASS_KEY = 'ily';
  var lockModal = $('#letterLock');
  var lockForm = $('#letterLockForm');
  var lockInput = $('#letterPass');
  var lockError = $('#letterLockError');
  var lockClose = $('#letterLockClose');
  var lockOpen = false;
  var lockTimer = 0;
  var lockShakeTimer = 0;
  var lockLastFocus = null;

  /* بنقارن من غير حساسية لحالة الحروف ولا المسافات: iLY / ILY / ily */
  function normalizeLetterPass(v) {
    return String(v || '').toLowerCase().replace(/[\s\u00A0\u200B-\u200D\uFEFF]+/g, '');
  }

  function setLockError(msg) {
    if (lockError) lockError.textContent = msg || '';
    if (lockInput) {
      if (msg) lockInput.setAttribute('aria-invalid', 'true');
      else lockInput.removeAttribute('aria-invalid');
    }
  }

  function shakeLock() {
    if (!lockModal || reduce) return;
    lockModal.classList.remove('is-shake');
    void lockModal.offsetWidth;
    lockModal.classList.add('is-shake');
    clearTimeout(lockShakeTimer);
    lockShakeTimer = setTimeout(function () { lockModal.classList.remove('is-shake'); }, 650);
  }

  function openLockModal() {
    if (!lockModal) { openLetter(); return; }
    if (lockOpen) return;
    if (letterWrap && letterWrap.classList.contains('is-open')) return;
    lockOpen = true;
    lockLastFocus = document.activeElement;
    clearTimeout(lockTimer);
    setLockError('');
    if (lockInput) { lockInput.value = ''; lockInput.removeAttribute('aria-invalid'); }
    lockModal.hidden = false;
    void lockModal.offsetWidth;
    lockModal.classList.add('is-open');
    body.classList.add('is-modal-open');
    setTimeout(function () {
      if (lockOpen && lockInput) { try { lockInput.focus({ preventScroll: true }); } catch (e) { lockInput.focus(); } }
    }, reduce ? 0 : 140);
  }

  function closeLockModal(instant) {
    if (!lockModal) return;
    clearTimeout(lockTimer);
    var wasOpen = lockOpen;
    lockOpen = false;
    lockModal.classList.remove('is-open', 'is-shake');
    body.classList.remove('is-modal-open');
    if (instant || reduce) {
      lockModal.hidden = true;
    } else {
      lockTimer = setTimeout(function () { if (!lockOpen) lockModal.hidden = true; }, 320);
    }
    if (wasOpen && !instant) {
      var back = (lockLastFocus && lockLastFocus.focus) ? lockLastFocus : envelopeBtn;
      if (back) { try { back.focus({ preventScroll: true }); } catch (e) {} }
    }
  }

  if (envelopeBtn) {
    envelopeBtn.addEventListener('click', function () {
      /* لو الجواب مفتوح خلاص → مفيش حاجة تحصل، ولو مقفول → اسألي عن كلمة السر */
      if (letterWrap && letterWrap.classList.contains('is-open')) return;
      openLockModal();
    });
  }
  if (lockClose) lockClose.addEventListener('click', function () { closeLockModal(false); });
  if (lockModal) {
    lockModal.addEventListener('mousedown', function (e) {
      if (e.target === lockModal || (e.target && e.target.classList && e.target.classList.contains('lockmodal__backdrop'))) closeLockModal(false);
    });
  }
  if (lockInput) {
    lockInput.addEventListener('input', function () {
      if (lockInput.getAttribute('aria-invalid') === 'true') setLockError('');
    });
  }
  if (lockForm) {
    lockForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var raw = lockInput ? lockInput.value : '';
      if (!raw || !raw.trim()) {
        setLockError('اكتبي كلمة السر الأول 🤍');
        shakeLock();
        if (lockInput) lockInput.focus();
        return;
      }
      if (normalizeLetterPass(raw) !== LETTER_PASS_KEY) {
        setLockError('كلمة السر هي iLY ❤️');
        shakeLock();
        if (lockInput) { lockInput.value = ''; lockInput.focus(); }
        return;
      }
      setLockError('');
      closeLockModal(true);
      openLetter();
      if (envelopeBtn) { try { envelopeBtn.focus({ preventScroll: true }); } catch (e) {} }
    });
  }
  document.addEventListener('keydown', function (e) {
    if (!lockOpen) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      closeLockModal(false);
      return;
    }
    if (e.key === 'Tab' && lockModal) {
      var f = $$('button, [href], input, [tabindex]:not([tabindex="-1"])', lockModal).filter(function (el) { return !el.disabled && el.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ======================================================================
     ١٠) رسالة من القلب: الختم
     ====================================================================== */
  var heartLetter = $('#heartLetter');
  var heartOpen = $('#heartOpen');
  var heartNotes = $('#heartNotes');
  var sealHint = $('#sealHint');
  var SEAL_HINT = 'دوسي على الختم… الرسالة مستنياكي 💌';
  var SEAL_HINT_OPEN = 'اقريها بالراحة… كل كلمة فيها من قلبي 🤍';

  function openHeart() {
    if (!heartLetter || heartLetter.classList.contains('is-open')) return;
    heartLetter.classList.add('is-open');
    if (heartOpen) {
      heartOpen.classList.add('is-open');
      heartOpen.setAttribute('aria-expanded', 'true');
    }
    if (heartNotes) heartNotes.setAttribute('aria-hidden', 'false');
    if (sealHint) sealHint.textContent = SEAL_HINT_OPEN;
    if (heartOpen && !reduce) {
      var r = heartOpen.getBoundingClientRect();
      FX.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 46, power: 10, life: 88, hearts: 0.66 });
    }
  }

  function resetHeart() {
    if (!heartLetter) return;
    heartLetter.classList.remove('is-open');
    if (heartOpen) {
      heartOpen.classList.remove('is-open');
      heartOpen.setAttribute('aria-expanded', 'false');
    }
    if (heartNotes) heartNotes.setAttribute('aria-hidden', 'true');
    if (sealHint) sealHint.textContent = SEAL_HINT;
  }

  if (heartOpen) heartOpen.addEventListener('click', openHeart);

  /* ======================================================================
     ١١) الفيديو: يوطّي الموسيقى شوية وهو شغال + شريط الفيلم يتحرك
     ====================================================================== */
  var video = $('#memoryVideo');
  var filmFrame = video ? video.closest('.film__frame') : null;
  function setMusicVolume(v) { if (PL && PL.setVolume) { try { PL.setVolume(v); } catch (e) {} } }
  if (video) {
    video.addEventListener('play', function () {
      if (filmFrame) filmFrame.classList.add('is-playing');
      setMusicVolume(0.2);
    });
    video.addEventListener('pause', function () {
      if (filmFrame) filmFrame.classList.remove('is-playing');
      setMusicVolume(1);
    });
    video.addEventListener('ended', function () {
      if (filmFrame) filmFrame.classList.remove('is-playing');
      setMusicVolume(1);
    });
  }

  /* ======================================================================
     ١٢) الخاتمة: نرجع من الأول
     ====================================================================== */
  var replayBtn = $('#replayBtn');
  if (replayBtn) {
    replayBtn.addEventListener('click', function () {
      if (!reduce) {
        var r = replayBtn.getBoundingClientRect();
        FX.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 36, power: 10, life: 80, hearts: 0.55 });
      }
      closeLightbox(true);
      resetLetter();
      resetHeart();
      applyFilter('all');
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      startIntro(reduce ? 0 : 750);
    });
  }

  /* ======================================================================
     ١٣) زرار الموسيقى في الشريط + مزامنة الحالة
     ====================================================================== */
  function syncMusicToggle() {
    if (!musicToggle) return;
    var playing = !!(playerEl && playerEl.classList.contains('is-playing'));
    musicToggle.classList.toggle('is-playing', playing);
    musicToggle.setAttribute('aria-pressed', String(playing));
    musicToggle.setAttribute('aria-label', playing ? 'إيقاف الموسيقى مؤقتًا' : 'تشغيل الموسيقى');
  }
  if (musicToggle) {
    musicToggle.addEventListener('click', function () {
      if (PL) { try { PL.toggle(); } catch (e) {} }
      setTimeout(syncMusicToggle, 60);
    });
  }
  if (playerEl && 'MutationObserver' in window) {
    new MutationObserver(syncMusicToggle).observe(playerEl, { attributes: true, attributeFilter: ['class'] });
  }
  syncMusicToggle();

  /* ======================================================================
     ١٤) قلوب صغيرة لما تدوسي في أي مكان في الموقع
     ====================================================================== */
  document.addEventListener('pointerdown', function (e) {
    if (!unlocked || lbOpen || reduce) return;
    var t = e.target;
    if (t && t.closest && t.closest('button, a, input, textarea, select, video, [role="slider"], .player, .topbar, .lightbox, .envelope, .lockmodal')) return;
    FX.hearts(e.clientX, e.clientY, 5);
  });

  /* ======================================================================
     ١٥) الكيبورد: العارض (Esc / أسهم / Tab)
     ====================================================================== */
  document.addEventListener('keydown', function (e) {
    if (!lbOpen) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      closeLightbox(false);
      return;
    }
    if (e.key === 'ArrowLeft') { e.preventDefault(); showItem(lbIndex + 1); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); showItem(lbIndex - 1); return; }
    if (e.key === 'Home') { e.preventDefault(); showItem(0); return; }
    if (e.key === 'End') { e.preventDefault(); showItem(lbItems.length - 1); return; }
    if (e.key === 'Tab' && lb) {
      var f = $$('button, [href], [tabindex]:not([tabindex="-1"])', lb).filter(function (el) { return !el.disabled && el.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ======================================================================
     ١٦) الإقلاع
     ====================================================================== */
  function boot() {
    if (storeGet(LOCK_KEY) === '1') {
      unlock(true);
    } else {
      /* مقفولة: نركّز على خانة كلمة السر */
      setTimeout(function () { if (pass) { try { pass.focus({ preventScroll: true }); } catch (e) {} } }, 250);
    }
    syncScroll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
