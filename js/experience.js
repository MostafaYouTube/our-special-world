/* ==========================================================================
   عالمنا الخاص · Lovely — experience.js
   ١) أفضل اللحظات: الفيديوهات بتشتغل لوحدها أول ما توصلي ليها
   ٢) السنة الجديدة: العدّ التنازلي + الاحتفال ٧ أيام
   ٣) تحديث التحية بالساعة لو الصفحة فضلت مفتوحة
   (الطريق ثلاثي الأبعاد في js/road3d.js)
   (بيتحمّل بعد app.js — التواصل بينهم عن طريق الـ DOM وبس)
   ========================================================================== */
(function () {
  'use strict';

  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var PL = window.LovelyPlayer || null;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function sign(n) { return n < 0 ? -1 : 1; }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  /* ======================================================================
     ١) أفضل اللحظات: الفيديوهات
     ====================================================================== */
  function initReels() {
    var reels = $$('.reel');
    if (!reels.length) return;

    var items = [];
    var playingCount = 0;

    function setMusicVolume(v) { if (PL && PL.setVolume) { try { PL.setVolume(v); } catch (e) {} } }

    function refreshDuck() {
      /* كل ما فيديو يشتغل نوطّي الموسيقى شوية، وأول ما مفيش فيديو شغال نرجّعها */
      setMusicVolume(playingCount > 0 ? 0.2 : 1);
    }

    function syncState(it) {
      var v = it.video;
      var on = !v.paused && !v.ended;
      it.reel.classList.toggle('is-playing', on);
      it.reel.classList.remove('is-blocked');
      it.btn.setAttribute('aria-pressed', String(on));
      it.btn.setAttribute('aria-label', on ? 'إيقاف الفيديو مؤقتًا' : (it.reel.classList.contains('is-ended') ? 'إعادة تشغيل الفيديو' : 'تشغيل الفيديو'));
    }

    function tryPlay(it) {
      var v = it.video;
      if (!v || !v.paused) return;
      v.muted = true;            /* شرط التشغيل التلقائي في المتصفحات */
      var pr;
      try { pr = v.play(); } catch (e) { pr = null; it.reel.classList.add('is-blocked'); }
      if (pr && typeof pr.then === 'function') {
        pr.then(function () {
          it.reel.classList.remove('is-blocked');
        }).catch(function () {
          /* المتصفح رفض التشغيل التلقائي — نوريه زرار التشغيل */
          it.reel.classList.add('is-blocked');
        });
      }
    }

    function userToggle(it) {
      var v = it.video;
      if (!v) return;
      if (v.paused || v.ended) {
        if (v.ended) { try { v.currentTime = 0; } catch (e) {} }
        it.reel.classList.remove('is-ended');
        try { v.play(); } catch (e) {}
      } else {
        try { v.pause(); } catch (e) {}
      }
    }

    reels.forEach(function (reel, idx) {
      var video = $('.reel__video', reel);
      var btn = $('.reel__play', reel);
      if (!video || !btn) return;
      var it = { reel: reel, video: video, btn: btn };

      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      try { video.setAttribute('playsinline', ''); } catch (e) {}

      /* أرقام/مدة الفيديو لو المتصفح قدر يقراها */
      var timeEl = $('.reel__time', reel);
      function setTime() {
        if (!timeEl || timeEl.hasAttribute('data-keep-time')) return;
        var d = video.duration;
        if (!isFinite(d) || d <= 0) return;
        var total = Math.round(d);
        var m = Math.floor(total / 60);
        var s = total % 60;
        timeEl.textContent = '⏱ ' + arNum(m) + ':' + arNum(s < 10 ? '0' + s : s);
      }
      video.addEventListener('loadedmetadata', setTime);
      setTime();

      video.addEventListener('play', function () {
        var was = reel.classList.contains('is-playing');
        if (!was) { playingCount++; refreshDuck(); }
        reel.classList.remove('is-ended', 'is-blocked');
        syncState(it);
      });
      video.addEventListener('playing', function () { reel.classList.remove('is-blocked'); syncState(it); });
      video.addEventListener('pause', function () {
        if (reel.classList.contains('is-playing')) { playingCount = Math.max(0, playingCount - 1); refreshDuck(); }
        syncState(it);
      });
      video.addEventListener('ended', function () {
        if (reel.classList.contains('is-playing')) { playingCount = Math.max(0, playingCount - 1); refreshDuck(); }
        reel.classList.add('is-ended');
        reel.classList.remove('is-playing');
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('aria-label', 'إعادة تشغيل الفيديو');
      });
      video.addEventListener('error', function () { reel.classList.add('is-blocked'); syncState(it); });

      btn.addEventListener('click', function () { userToggle(it); });
      video.addEventListener('click', function () { userToggle(it); });

      items.push(it);
    });

    if (!items.length) return;

    /* التشغيل التلقائي أول ما الفيديو يبان في الشاشة (أكتر من نصه تقريبًا) */
    if ('IntersectionObserver' in window) {
      var ratios = {};
      function update(id) {
        var best = null, bestR = 0;
        items.forEach(function (it, i) {
          var rr = ratios[i] || 0;
          if (rr > bestR) { bestR = rr; best = it; }
        });
        items.forEach(function (it, i) {
          var rr = ratios[i] || 0;
          var shouldPlay = false;
          if (best && it === best) shouldPlay = bestR >= 0.55;
          else if (rr >= 0.55) shouldPlay = true;      /* لو اتنين ظاهرين مع بعض (تابلت/ديسكتوب) */
          if (shouldPlay) {
            if (it.video.paused) tryPlay(it);
          } else {
            if (!it.video.paused) { try { it.video.pause(); } catch (e) {} }
          }
        });
      }

      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var i = items.findIndex(function (it) { return it.video === en.target; });
          if (i < 0) return;
          ratios[i] = en.isIntersecting ? en.intersectionRatio : 0;
        });
        update();
      }, { threshold: [0, 0.2, 0.4, 0.55, 0.7, 0.85, 1] });

      items.forEach(function (it) { io.observe(it.video); });

      /* لما الصفحة تتقفل أو تخرج من التاب نوقف كل الفيديوهات */
      document.addEventListener('lovely:lock', function () {
        items.forEach(function (it) { try { it.video.pause(); } catch (e) {} });
        ratios = {};
      });
      /* رجعنا من التاب تاني: الـ IO مش بيبعت تحديث جديد لو النِسب ماغيرتش،
         فبنطلب منه يقرأها من الأول عشان الفيديو اللي في الشاشة يكمل تشغيل */
      function refreshVisibility() {
        ratios = {};
        items.forEach(function (it) { io.unobserve(it.video); io.observe(it.video); });
      }
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          items.forEach(function (it) { try { it.video.pause(); } catch (e) {} });
        } else {
          refreshVisibility();
        }
      });
    } else {
      /* متصفحات قديمة: زرار تشغيل بس */
      items.forEach(function (it) { it.reel.classList.add('is-blocked'); });
    }
  }

  /* ======================================================================
     ٢) السنة الجديدة: بطاقة السنة + العد التنازلي (٣١ ديسمبر) + عدّ ١٠→١
          + احتفال ٧ أيام (تلج + هدايا + كلام حلو) — وبتتكرر لوحدها كل سنة
     ====================================================================== */
  function initNewYear() {
    var sec = $('#newyear');
    if (!sec) return;
    var titleEl = $('#nyTitle');
    var cardWrap = $('#nyCardWrap');
    var tagEl = $('#nyTag');
    var yearEl = $('#nyYear');
    var lineEl = $('#nyCardLine');
    var subEl = $('#nyCardSub');
    var teaserEl = $('#nyTeaser');
    var countBox = $('#nyCount');
    var grid = $('#nyCountGrid');
    var labelEl = $('#nyCountLabel');
    var noteEl = $('#nyCountNote');
    var ten = $('#nyTen');
    var tenNum = $('#nyTenNum');
    var daysEl = $('#nyDays');
    var hoursEl = $('#nyHours');
    var minsEl = $('#nyMins');
    var secsEl = $('#nySecs');
    var party = $('#nyParty');
    var partyTitle = $('#nyPartyTitle');
    var partyText = $('#nyPartyText');
    var partyDays = $('#nyPartyDays');
    var snow = $('#nySnow');

    var TITLE_DEFAULT = 'سنة جديدة… وإحنا سُواء 🤍';
    var TITLE_PARTY = 'كل سنة وإحنا مع بعض 🤍';
    var NOTE_COUNT = 'استني… كل ثانية قربتنا من بداية جديدة مع بعض 💗';
    var NOTE_FINAL = 'استعدّي… هدية صغيرة مستنياكي 🎁';
    var HEART_WORDS = [
      'يا رب تكون سنة خير وفرح علينا… وكل سنة وإحنا جنب بعض، بنكبر مع بعض وبنتعلم من بعض وبكمّل معاكي كل يوم من أول السنة لآخرها.',
      'سنة جديدة… ونفس القلب اللي بيحبك من أول يوم. كل سنة وإحنا مع بعض يا أحلى حاجة حصلت لي.',
      'كل سنة وإحنا سُواء… بنكتب حكاية جديدة بقلوبنا، وكل سنة بحبك أكتر من اللي قبلها.',
      'يا رب السنة الجديدة تكون مليانة ضحك وفرح وصحة وستر… وإنتي جنبي فيها على طول.',
      'دي أول أيام السنة الجديدة… وكل يوم بيعدي وإحنا مع بعض هو هدية لوحدها 🎁'
    ];

    /* ---------- التلج والنجوم اللي بيتساقطوا وقت الاحتفال ---------- */
    function buildSnow() {
      if (!snow || snow.childNodes.length) return;
      var frag = document.createDocumentFragment();
      var chars = ['❄', '❅', '❆', '✦', '❄', '✧'];
      for (var i = 0; i < 36; i++) {
        var f = document.createElement('i');
        f.className = 'ny-flake' + (i % 6 === 3 ? ' ny-flake--star' : '');
        f.textContent = chars[i % chars.length];
        f.style.left = (Math.random() * 100).toFixed(2) + '%';
        f.style.fontSize = (5 + Math.random() * 15).toFixed(1) + 'px';
        f.style.animationDuration = (6 + Math.random() * 9).toFixed(2) + 's';
        f.style.animationDelay = (-Math.random() * 15).toFixed(2) + 's';
        f.style.setProperty('--drift', ((Math.random() * 10 - 5) * 7).toFixed(0) + 'px');
        f.style.opacity = (0.35 + Math.random() * 0.55).toFixed(2);
        frag.appendChild(f);
      }
      snow.appendChild(frag);
    }

    /* ---------- تحديد الحالة حسب الساعة الحقيقية ---------- */
    function compute() {
      var now = new Date();
      var Y = now.getFullYear();
      var m = now.getMonth();     /* ٠ = يناير */
      var d = now.getDate();

      /* أول ٧ أيام من السنة (١ → ٧ يناير): احتفال */
      if (m === 0 && d <= 7) {
        return { mode: 'party', year: Y, day: d, ms: 0 };
      }

      var ny = new Date(Y + 1, 0, 1, 0, 0, 0, 0);
      var ms = ny.getTime() - now.getTime();

      /* ٣١ ديسمبر (أو آخر ٢٤ ساعة قبل نص الليل): عد تنازلي */
      if (ms > 0 && ((m === 11 && d === 31) || ms <= 86400000)) {
        return { mode: ms <= 10000 ? 'final' : 'count', year: Y + 1, ms: ms };
      }

      /* باقي أيام السنة: استعداد لسنة جديدة */
      return { mode: 'teaser', year: Y + 1, ms: 0 };
    }

    function show(el, on) { if (el) el.hidden = !on; }

    function apply(st) {
      var mode = st.mode;
      var yr = st.year;
      var changed = sec.getAttribute('data-state') !== mode;
      if (changed) sec.setAttribute('data-state', mode);

      /* نصوص سنة جديدة جاية */
      if (tagEl) tagEl.textContent = String(yr);
      if (yearEl) yearEl.textContent = String(yr);
      if (lineEl) lineEl.textContent = 'اللي هنبدأها سُواء… ونكمّل حياتنا سُواء';
      if (subEl) subEl.textContent = 'أو أواخر ' + arNum(yr - 1) + '… ولسه هنكمّل مع بعض 🤍';
      if (titleEl) titleEl.textContent = mode === 'party' ? TITLE_PARTY : TITLE_DEFAULT;

      show(cardWrap, mode === 'teaser' || mode === 'count');
      show(teaserEl, mode === 'teaser');
      show(countBox, mode === 'count' || mode === 'final');
      show(party, mode === 'party');

      if (mode === 'count') {
        show(grid, true);
        show(ten, false);
        if (labelEl) labelEl.textContent = 'فاضل على ' + arNum(yr) + '…';
        if (noteEl) noteEl.textContent = NOTE_COUNT;

        var total = Math.max(0, Math.ceil(st.ms / 1000));
        var dd = Math.floor(total / 86400);
        var hh = Math.floor((total % 86400) / 3600);
        var mm = Math.floor((total % 3600) / 60);
        var ss = total % 60;
        if (daysEl) daysEl.textContent = arNum(dd < 10 ? '0' + dd : dd);
        if (hoursEl) hoursEl.textContent = arNum(hh < 10 ? '0' + hh : hh);
        if (minsEl) minsEl.textContent = arNum(mm < 10 ? '0' + mm : mm);
        if (secsEl) secsEl.textContent = arNum(ss < 10 ? '0' + ss : ss);
      } else if (mode === 'final') {
        show(grid, false);
        show(ten, true);
        if (labelEl) labelEl.textContent = 'ثواني وتيجي ' + arNum(yr) + '…';
        if (noteEl) noteEl.textContent = NOTE_FINAL;
        var n = clamp(Math.ceil(st.ms / 1000), 1, 10);
        if (tenNum && tenNum.getAttribute('data-n') !== String(n)) {
          tenNum.setAttribute('data-n', String(n));
          /* أرقام لاتينية كبيرة في عدّاد آخر ١٠ ثواني (10 → 1) */
          tenNum.textContent = String(n);
          /* إعادة تشغيل نبضة الرقم */
          ten.classList.remove('is-beat');
          void ten.offsetWidth;
          ten.classList.add('is-beat');
        }
      } else if (mode === 'party') {
        if (snow) snow.setAttribute('aria-hidden', 'true');
        buildSnow();
        if (partyTitle) partyTitle.textContent = 'سنة جديدة سعيدة… ' + arNum(yr) + ' بدأت وإحنا سُواء';
        if (partyText) partyText.textContent = HEART_WORDS[(st.day - 1) % HEART_WORDS.length];
        if (partyDays) partyDays.textContent = 'احتفالنا مستمر ٧ أيام… النهاردة اليوم ' + arNum(st.day) + ' من ' + arNum(7) + ' 🎁';
      }
    }

    var timerId = 0;
    function loop() {
      window.clearTimeout(timerId);
      var st;
      try { st = compute(); } catch (e) { return; }
      apply(st);
      /* في آخر ١٠ ثواني بنحدّث بسرعة عشان الرقم يقلب بالظبط مع الثانية */
      var delay = st.mode === 'final' ? 50 : 250;
      timerId = window.setTimeout(loop, delay);
    }

    document.addEventListener('visibilitychange', function () { if (!document.hidden) loop(); });
    window.addEventListener('focus', loop);
    loop();
  }

  function arNum(n) {
    try { return Number(n).toLocaleString('ar-EG', { useGrouping: false }); }
    catch (e) { return String(n); }
  }

  /* ======================================================================
     ٢) التحية: تحديث كل شوية لو الصفحة فضلت مفتوحة (الساعة الحقيقية)
     ====================================================================== */
  function initGreeting() {
    if (window.LovelyGreeting) {
      window.setInterval(window.LovelyGreeting, 30000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) window.LovelyGreeting(); });
      window.addEventListener('focus', window.LovelyGreeting);
      return;
    }
    /* احتياطي لو app.js مالوش الدالة */
    var greet = $('#gateGreet');
    var pill = $('#gateMoment');
    var ic = $('#gateMomentIc');
    var label = $('#gateMomentLabel');
    var time = $('#gateTime');
    if (!greet) return;
    var M = 'صباح الجمال يا كل دنيتي، مفيش صباح بيعدي عليا غير وإنتي أول فكرة في بالي.. ربنا يخليكي ليا';
    var N = 'مساء الحب لأغلى إنسانة في حياتي، اليوم كله كوم ولحظة كلامي معاكي بالليل كوم تاني خالص';
    function tick() {
      var now = new Date();
      var h = now.getHours();
      var am = h >= 5 && h < 12;
      greet.textContent = am ? M : N;
      if (pill) pill.classList.toggle('is-night', !am);
      if (ic) ic.textContent = am ? '☀️' : '🌙';
      if (label) label.textContent = am ? 'صباح الخير' : 'مساء الحب';
      if (time) {
        var tt = '';
        try { tt = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); } catch (e) {}
        time.textContent = tt || (pad2(h) + ':' + pad2(now.getMinutes()));
      }
    }
    tick();
    window.setInterval(tick, 30000);
  }

  /* ======================================================================
     الإقلاع
     ====================================================================== */
  function boot() {
    initReels();
    initNewYear();
    initGreeting();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
