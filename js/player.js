/* ==========================================================================
   عالمنا الخاص · Lovely — player.js
   مشغل الموسيقى: ٥ أغاني، تقدّم/تأخير، شريط تمرير بالسحب، ألبوم دوّار
   ========================================================================== */
(function () {
  'use strict';

  var audio = document.getElementById('audio');
  var player = document.getElementById('player');
  if (!audio || !player) return;

  /* ---------- قائمة الأغاني (عدّلي من هنا) ----------
     الترتيب هو ترتيب التشغيل:
     ١) بقيت معاه — محمد حماقي   (بتشتغل أول ما الموقع يفتح)
     ٢) قدام الناس — محمد حماقي
     ٣) قد الوعد — تامر عاشور
     ٤) انت حبيبي
     ٥) ❤

     src      : المسار الأساسي
     fallback : مسار بديل بيتجرّب تلقائيًا لو الأساسي مش موجود
     cover    : صورة الألبوم الدائرة
  ---------------------------------------------------- */
  var COVER_FB = 'assets/img/lovely_cover.jpg';
  var TRACKS = [
    {
      title: 'بقيت معاه — محمد حماقي',
      src: 'assets/audio/song-baet-maah.mp3',
      cover: 'assets/img/صورنا/2.jpeg',
      coverFallback: COVER_FB
    },
    {
      title: 'قدام الناس — محمد حماقي',
      src: 'assets/audio/song-odam-el-nas.mp3',
      cover: 'assets/img/صورنا/5.jpeg',
      coverFallback: COVER_FB
    },
    {
      title: 'قد الوعد — تامر عاشور',
      src: 'assets/audio/song-qad-el-waad.mp3',
      cover: 'assets/img/صورنا/4.jpeg',
      coverFallback: COVER_FB
    },
    // {
    //   title: 'انت حبيبي',
    //   src: 'assets/audio/song-2.mp3',
    //   fallback: '_research/lovely/s1.mp3',
    //   cover: 'assets/img/صورنا/6.jpeg',
    //   coverFallback: COVER_FB
    // },
    // {
    //   title: '❤',
    //   src: 'assets/audio/song-3.mp3',
    //   fallback: '_research/lovely/s2.mp3',
    //   cover: 'assets/img/صورنا/3.jpeg',
    //   coverFallback: COVER_FB
    // }
  ];

  var titleEl = document.getElementById('playerTitle');
  var countEl = document.getElementById('playerCount');
  var curEl = document.getElementById('playerCur');
  var durEl = document.getElementById('playerDur');
  var fill = document.getElementById('playerFill');
  var thumb = document.getElementById('playerThumb');
  var bar = document.getElementById('playerBar');
  var playBtn = document.getElementById('playerPlay');
  var prevBtn = document.getElementById('playerPrev');
  var nextBtn = document.getElementById('playerNext');
  var cover = document.getElementById('playerCover');

  var current = 0;
  var loaded = false;     // هل اتحمّل مسار فعليًا للتراك الحالي؟
  var wantPlay = false;   // هل المستخدم عايز الأغنية تشتغل؟
  var dragging = false;
  var autoBlocked = false; // المتصفح منع التشغيل التلقائي — مستنيين أول لمسة من الزائرة
  var gestureArmed = false;

  function mod(n) { return ((n % TRACKS.length) + TRACKS.length) % TRACKS.length; }
  function fmt(s) {
    if (!isFinite(s) || s < 0) s = 0;
    s = Math.floor(s);
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  /* ---------- الواجهة ---------- */
  function render() {
    var playing = !audio.paused && !audio.ended && audio.readyState >= 2;
    player.classList.toggle('is-playing', playing);
    if (playBtn) {
      playBtn.setAttribute('aria-pressed', String(playing));
      playBtn.setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل');
    }
  }

  function updateTimeUI() {
    var dur = audio.duration;
    var cur = audio.currentTime || 0;
    var hasDur = isFinite(dur) && dur > 0;
    var pct = hasDur ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;

    if (fill) fill.style.width = pct.toFixed(2) + '%';
    if (thumb) thumb.style.right = pct.toFixed(2) + '%';
    if (curEl) curEl.textContent = fmt(cur);
    if (durEl) durEl.textContent = fmt(hasDur ? dur : 0);
    if (bar) {
      bar.setAttribute('aria-valuenow', String(Math.round(pct)));
      bar.setAttribute('aria-valuetext', fmt(cur) + ' من ' + fmt(hasDur ? dur : 0));
    }
  }

  function setCover(t) {
    if (!cover) return;
    var want = t.cover || COVER_FB;
    if (cover.getAttribute('src') === want) return;
    cover.onerror = function () {
      cover.onerror = null;
      if (t.coverFallback) cover.src = t.coverFallback;
    };
    cover.src = want;
  }

  function updateTrackUI(unavailable) {
    var t = TRACKS[current];
    if (titleEl) titleEl.textContent = unavailable ? 'مفيش موسيقى متاحة دلوقتي 🤍' : t.title;
    if (countEl) countEl.textContent = (current + 1) + ' / ' + TRACKS.length;
    if (!unavailable) setCover(t);
  }

  /* ---------- التحميل والتشغيل ---------- */
  function load(i, autoplay) {
    current = mod(i);
    var t = TRACKS[current];
    t.triedFallback = false;
    loaded = true;
    audio.src = t.src;
    updateTrackUI();
    updateTimeUI();
    if (autoplay) {
      wantPlay = true;
      attemptPlay();
    }
    render();
  }

  function attemptPlay() {
    var p;
    try { p = audio.play(); } catch (e) { return; }
    if (p && typeof p.then === 'function') {
      p.then(function () { render(); }).catch(function (err) {
        /* المتصفح منع التشغيل التلقائي؟ نرجّع الحالة لـ "متوقف" ونستنى أول لمسة */
        if (err && err.name === 'NotAllowedError') {
          wantPlay = false;
          autoBlocked = true;
          armGesture();
          render();
        }
      });
    }
  }

  /* ---------- التشغيل التلقائي: لو المتصفح منعه، أول لمسة/زر في الصفحة تشغّلها ---------- */
  function armGesture() {
    if (gestureArmed) return;
    gestureArmed = true;
    document.addEventListener('pointerdown', onFirstGesture, true);
    document.addEventListener('touchstart', onFirstGesture, true);
    document.addEventListener('touchend', onFirstGesture, true);
    document.addEventListener('click', onFirstGesture, true);
    document.addEventListener('keydown', onFirstGesture, true);
  }

  function disarmGesture() {
    if (!gestureArmed) return;
    gestureArmed = false;
    document.removeEventListener('pointerdown', onFirstGesture, true);
    document.removeEventListener('touchstart', onFirstGesture, true);
    document.removeEventListener('touchend', onFirstGesture, true);
    document.removeEventListener('click', onFirstGesture, true);
    document.removeEventListener('keydown', onFirstGesture, true);
  }

  function onFirstGesture(e) {
    if (!autoBlocked) return;
    /* لمسات أزرار المشغل نفسها ليها معناها (تشغيل/إيقاف/تالي) — مش هنغيّرها من هنا */
    var t = e.target;
    if (t && t.closest && t.closest('.player, #musicToggle, #lockBtn')) return;
    autoBlocked = false;
    disarmGesture();
    wantPlay = true;
    if (!loaded) { play(); return; }
    attemptPlay();
    render();
  }

  /* أول تراك لسه قابل للتشغيل بدايةً من from في اتجاه dir */
  function findPlayable(from, dir) {
    for (var n = 0; n < TRACKS.length; n++) {
      var idx = mod(from + dir * n);
      if (!TRACKS[idx].failed) return idx;
    }
    return -1;
  }

  function play() {
    autoBlocked = false;
    disarmGesture();
    wantPlay = true;
    if (!loaded) {
      var idx = findPlayable(current, 1);
      if (idx < 0) { wantPlay = false; updateTrackUI(true); render(); return; }
      load(idx, true);
      return;
    }
    attemptPlay();
    render();
  }

  function pause() {
    autoBlocked = false;
    disarmGesture();
    wantPlay = false;
    audio.pause();
    render();
  }

  function toggle() {
    if (!audio.paused && !audio.ended) pause();
    else play();
  }

  function skip(dir, forcePlay) {
    autoBlocked = false;
    disarmGesture();
    for (var n = 1; n <= TRACKS.length; n++) {
      var idx = mod(current + dir * n);
      if (!TRACKS[idx].failed) {
        load(idx, forcePlay ? true : wantPlay);
        return;
      }
    }
  }

  /* ---------- أحداث الصوت ---------- */
  audio.addEventListener('play', render);
  audio.addEventListener('playing', render);
  audio.addEventListener('canplay', render);
  audio.addEventListener('waiting', render);
  audio.addEventListener('ended', function () {
    /* آخر الأغاني خلصت؟ نعيد من الأول */
    render();
    skip(1, true);
  });
  audio.addEventListener('pause', function () {
    /* مش بنغيّر wantPlay هنا: المتصفح ممكن يطلق pause لوحده أثناء تغيير المصدر */
    render();
  });
  audio.addEventListener('timeupdate', function () { if (!dragging) updateTimeUI(); });
  audio.addEventListener('durationchange', updateTimeUI);
  audio.addEventListener('loadedmetadata', updateTimeUI);
  audio.addEventListener('seeked', updateTimeUI);
  audio.addEventListener('emptied', updateTimeUI);

  audio.addEventListener('error', function () {
    if (!loaded) return;
    var t = TRACKS[current];
    if (!t) return;

    /* ١) نجرب المسار البديل الأول */
    if (t.fallback && !t.triedFallback) {
      t.triedFallback = true;
      audio.src = t.fallback;
      audio.load();
      if (wantPlay) attemptPlay();
      return;
    }

    /* ٢) الاتنين فشلوا → نعلّم التراك وننتقل للي بعده */
    t.failed = true;
    var nextIdx = findPlayable(current + 1, 1);
    if (nextIdx < 0 || nextIdx === current) {
      loaded = false;
      wantPlay = false;
      autoBlocked = false;
      disarmGesture();
      updateTrackUI(true);
      render();
      return;
    }
    load(nextIdx, wantPlay);
  });

  /* ---------- أزرار التحكم ---------- */
  if (playBtn) playBtn.addEventListener('click', toggle);
  if (prevBtn) prevBtn.addEventListener('click', function () { skip(-1, false); });
  if (nextBtn) nextBtn.addEventListener('click', function () { skip(1, false); });

  /* ---------- شريط التقدم: سحب + لمس + كيبورد ---------- */
  function ratioFromEvent(e) {
    var r = bar.getBoundingClientRect();
    var x = e.clientX;
    /* الشريط RTL: البداية على اليمين */
    return Math.min(1, Math.max(0, (r.right - x) / (r.width || 1)));
  }

  function seekToRatio(ratio) {
    var dur = audio.duration;
    if (!isFinite(dur) || dur <= 0) return;
    audio.currentTime = Math.min(Math.max(0, dur - 0.05), Math.max(0, ratio * dur));
    updateTimeUI();
  }

  if (bar) {
    bar.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true;
      bar.classList.add('is-dragging');
      try { bar.setPointerCapture(e.pointerId); } catch (err) {}
      seekToRatio(ratioFromEvent(e));
      e.preventDefault();
    });
    bar.addEventListener('pointermove', function (e) {
      if (dragging) seekToRatio(ratioFromEvent(e));
    });
    var endDrag = function (e) {
      if (!dragging) return;
      dragging = false;
      bar.classList.remove('is-dragging');
      try { bar.releasePointerCapture(e.pointerId); } catch (err) {}
    };
    bar.addEventListener('pointerup', endDrag);
    bar.addEventListener('pointercancel', endDrag);

    bar.addEventListener('keydown', function (e) {
      var dur = audio.duration;
      if (!isFinite(dur) || dur <= 0) return;
      var handled = true;
      switch (e.key) {
        case 'ArrowLeft': case 'ArrowUp': audio.currentTime = Math.min(dur, audio.currentTime + 5); break;
        case 'ArrowRight': case 'ArrowDown': audio.currentTime = Math.max(0, audio.currentTime - 5); break;
        case 'Home': audio.currentTime = 0; break;
        case 'End': audio.currentTime = Math.max(0, dur - 0.1); break;
        case 'PageUp': audio.currentTime = Math.min(dur, audio.currentTime + 15); break;
        case 'PageDown': audio.currentTime = Math.max(0, audio.currentTime - 15); break;
        default: handled = false;
      }
      if (handled) {
        e.preventDefault();
        updateTimeUI();
      }
    });
  }

  /* ---------- الحالة الابتدائية ---------- */
  updateTrackUI();
  if (cover) {
    cover.onerror = function () { cover.onerror = null; cover.src = COVER_FB; };
    if (cover.complete && cover.naturalWidth === 0) cover.src = COVER_FB;
  }
  updateTimeUI();
  render();

  window.LovelyPlayer = {
    play: play,
    pause: pause,
    toggle: toggle,
    next: function () { skip(1, false); },
    prev: function () { skip(-1, false); },
    setVolume: function (v) {
      v = Math.min(1, Math.max(0, v));
      try { audio.volume = v; } catch (e) {}
    },
    isPlaying: function () { return !audio.paused && !audio.ended; },
    audio: audio,
    tracks: TRACKS
  };
})();
