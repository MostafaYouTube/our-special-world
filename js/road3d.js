/* ==========================================================================
   عالمنا الخاص · Lovely — road3d.js
   الطريق ثلاثي الأبعاد اللي بيمشي مع السكرول (على طريقة abouzaid.me):
   خط مضيء واحد فيه ٢٢ محطة — ١٤ صورة + ٨ فيديوهات —
   الكاميرا بتمشي عليه مع السكرول، وكل محطة ليها كارت زجاجي و«لافتة» طايرة فوقها.
   بيشتغل بـ Three.js المحلي (assets/vendor/three.min.js).
   لو الصفحة مفتوحة مباشرة من الجهاز (file://) المتصفح بيمنع الصور المحلية تتلوّد كـ textures،
   فبنجيب نسخة data: مدمجة من الصور والفيديوهات (js/inline-assets.js) ونكمّل بيها الطريق عادي.
   ولو مفيش WebGL أو الملف المدمج مش موجود → بيرجع للشكل العادي (static).
   ========================================================================== */
(function () {
  'use strict';

  var T = window.THREE || null;
  var D = document;
  var hasOwn = Object.prototype.hasOwnProperty;

  function $(s, c) { return (c || D).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || D).querySelectorAll(s)); }
  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function clamp01(n) { return n < 0 ? 0 : (n > 1 ? 1 : n); }
  function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function noop() {}

  var api = {
    boot: noop,
    staticMode: noop,
    scrollToStation: noop,
    refreshLayout: noop,
    is3D: function () { return false; }
  };
  window.LovelyJourney3D = api;

  /* ---------------- عناصر الصفحة ---------------- */
  var space = null, stage = null, canvas = null, overlay = null, rail = null, hint = null;
  var cards = [], reels = [], items = [], overlays = [], railBtns = [];
  var N = 0;               /* عدد المحطات: كروت الصور + الفيديوهات */
  var state = 'idle';      /* idle | 3d | static */
  var onFile = false;      /* الصفحة مفتوحة مباشرة من الجهاز (file://) */
  var inlineMap = null;    /* نسخة data: من صور المحطات وفيديوهاتها (js/inline-assets.js) */
  var inlineLoading = false, inlineFailed = false;
  var reduce = false;
  try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

  /* ---------------- قراءة البيانات من العناصر ---------------- */
  function read(e, key, val) {
    var a = e && e.getAttribute('data-' + key);
    if (a === null || a === '') return val;
    if (val === true) return a !== 'false' && a !== '0';
    var t = typeof val;
    if (t === 'number') { var n = parseFloat(a); return isFinite(n) ? n : val; }
    return a;
  }

  /* المحطات = الكروت (data-at) + الفيديوهات (data-at)، بالترتيب */
  var stations = [];       /* [{el, at, kind}] */

  function collect() {
    stations = [];
    overlays = [];
    var ovs = overlay ? $$('[data-ov]', overlay) : [];
    ovs.forEach(function (el, i) {
      var o = {
        el: el,
        kind: el.getAttribute('data-ov') || 'photo',
        order: read(el, 'order', i),
        at: read(el, 'at', -1),
        w: read(el, 'w', 0.5),
        from: read(el, 'from', -1),
        to: read(el, 'to', -1),
        on: false
      };
      overlays.push(o);
      /* المحطات اللي ليها شكل ثلاثي الأبعاد = الصور + الفيديوهات بس */
      if (o.at >= 0 && (o.kind === 'photo' || o.kind === 'reel')) stations.push({ el: el, at: o.at, kind: o.kind });
    });
    stations.sort(function (a, b) { return a.at - b.at; });
    overlays.sort(function (a, b) { return a.order - b.order; });
    railBtns = rail ? $$('button', rail).map(function (b) { return { el: b, at: read(b, 'at', -1), on: false }; }) : [];
  }

  /* ---------------- الألوان + الإعدادات ---------------- */
  var CFG = {
    bg: 0x170410,
    fog: 0.036,
    accent: 0xF0658F,      /* وردي فاتح مضيء (نفس أحمر abouzaid بس على باليت الموقع) */
    accent2: 0xFFB6C1,     /* blush */
    frame: 0x3B0C1E,       /* عنابي غامق (بدل الرمادي بتاع abouzaid) */
    grid: 0xEBCF95,        /* دهبي */
    dustSize: 0.09,
    dustOpacity: 0.8,
    dustCountWide: 1800,
    dustCountSmall: 900,
    spacing: 16,
    camDist: 9
  };

  var labelFont = '"El Messiri", "Tajawal", sans-serif';

  /* ---------------- أدوات الرسم ---------------- */
  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function roundedShape(w, h, r) {
    var s = new T.Shape();
    var x = w / 2, y = h / 2;
    r = Math.min(r, x, y);
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y);
    s.quadraticCurveTo(x, -y, x, -y + r);
    s.lineTo(x, y - r);
    s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y);
    s.quadraticCurveTo(-x, y, -x, y - r);
    s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x, -y, -x + r, -y);
    return s;
  }

  /* بلاطة مستديرة الحواف (Extrude بدون شطف) و uv متظبطة 0..1 — زي me() عند abouzaid */
  function slab(w, h, r, depth) {
    var geo = new T.ExtrudeGeometry(roundedShape(w, h, r), { depth: depth, bevelEnabled: false, curveSegments: 8 });
    var pos = geo.attributes.position, uv = geo.attributes.uv, i;
    for (i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
    }
    uv.needsUpdate = true;
    return geo;
  }

  function softDotTexture() {
    var c = D.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d');
    var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    return t;
  }

  /* لافتة نصية فوق كل صورة/فيديو (نفس فكرة _e عند abouzaid) */
  function textTexture(lines, w, h, paint) {
    var c = D.createElement('canvas');
    c.width = Math.round(w * 2); c.height = Math.round(h * 2);
    var x = c.getContext('2d');
    x.scale(2, 2);
    if (paint) paint(x, w, h);
    x.direction = 'rtl';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    var n = lines.length || 1;
    lines.forEach(function (ln, k) {
      x.font = ln.font || ('700 46px ' + labelFont);
      x.fillStyle = ln.color || '#FFE4E9';
      x.fillText(ln.text || '', w / 2, h / (n + 1) * (k + 1), w - 24);
    });
    var t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    t.minFilter = T.LinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = false;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }

  /* صورة بديلة أنيقة (للفيديو اللي لسه بيتحمّل أو لو الصورة الحقيقية مش مسموحة) */
  function placeholderTexture(w, h, title, sub, icon) {
    return textTexture([], w * 120, h * 120, function (x, W, H) {
      var g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#4A0F28');
      g.addColorStop(0.48, '#9C2450');
      g.addColorStop(1, '#C63A66');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      var rg = x.createRadialGradient(W * 0.3, H * 0.16, 0, W * 0.3, H * 0.16, Math.max(W, H) * 0.8);
      rg.addColorStop(0, 'rgba(255,228,233,0.42)');
      rg.addColorStop(0.5, 'rgba(255,182,193,0.12)');
      rg.addColorStop(1, 'rgba(255,182,193,0)');
      x.fillStyle = rg; x.fillRect(0, 0, W, H);
      x.strokeStyle = 'rgba(235,207,149,0.55)';
      x.lineWidth = 3;
      roundRectPath(x, 16, 16, W - 32, H - 32, 26); x.stroke();
      x.strokeStyle = 'rgba(235,207,149,0.22)';
      x.lineWidth = 1.5;
      roundRectPath(x, 26, 26, W - 52, H - 52, 20); x.stroke();
      var cx = W / 2, cy = H * 0.42, R = Math.min(W, H) * 0.17;
      x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2);
      x.fillStyle = 'rgba(23,4,16,0.42)'; x.fill();
      x.lineWidth = 3; x.strokeStyle = 'rgba(235,207,149,0.9)'; x.stroke();
      x.fillStyle = '#FFE4E9';
      x.beginPath();
      var hs = R * 0.62;
      x.moveTo(cx, cy + hs * 0.62);
      x.bezierCurveTo(cx - hs * 1.15, cy - hs * 0.02, cx - hs * 0.62, cy - hs * 0.86, cx, cy - hs * 0.26);
      x.bezierCurveTo(cx + hs * 0.62, cy - hs * 0.86, cx + hs * 1.15, cy - hs * 0.02, cx, cy + hs * 0.62);
      x.fill();
      x.direction = 'rtl';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      if (title) {
        x.font = '700 ' + Math.round(Math.min(W, H) * 0.058) + 'px ' + labelFont;
        x.fillStyle = '#FFF6F1';
        x.fillText(title, W / 2, H * 0.685, W - 70);
      }
      if (sub) {
        x.font = '700 ' + Math.round(Math.min(W, H) * 0.046) + 'px "Amiri", "Tajawal", serif';
        x.fillStyle = 'rgba(255,228,233,0.86)';
        x.fillText(sub, W / 2, H * 0.78, W - 80);
      }
      if (icon) {
        x.font = Math.round(Math.min(W, H) * 0.055) + 'px "Tajawal", sans-serif';
        x.fillStyle = 'rgba(235,207,149,0.85)';
        x.fillText(icon, W / 2, H * 0.885, W - 80);
      }
    });
  }

  function coverTexture(w, h, sub) {
    return placeholderTexture(w, h, 'فيديو من لحظاتنا', sub || '', '');
  }

  /* ---------------- الصور: هل ينفع نستخدمها كـ textures؟ ---------------- */
  /* على http(s) الصور بتتلوّد عادي. على file:// المتصفح بيمنع قراءة الصور المحلية
     جوه WebGL، فبنسأل المتصفح الأول ولو مش مسموح بنرجع للشكل العادي (static). */
  var canUseImages = true;    /* هل الصور الحقيقية مسموحة كـ textures */
  var canUseVideo = true;

  function rawProbe() {
    try {
      var c = D.createElement('canvas'); c.width = c.height = 4;
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      return true;
    } catch (e) { return false; }
  }

  function probeRealImage(img) {
    if (!img || !img.complete || !img.naturalWidth) return null;  /* لسه بتتحمل */
    try {
      var c = D.createElement('canvas'); c.width = c.height = 4;
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      var err = gl.getError();
      var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      return err === 0;
    } catch (e) { return false; }
  }

  function probeVideo(video) {
    if (!video) return false;
    try {
      if (video.readyState < 2) return null;
      var c = D.createElement('canvas'); c.width = c.height = 4;
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      var err = gl.getError();
      var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      return err === 0;
    } catch (e) { return false; }
  }

  /* ---------------- file:// : النسخ المدمجة (data:) ---------------- */
  /* لو الصفحة مفتوحة من الجهاز مباشرة (file://) المتصفح بيمنع الصور والفيديوهات المحلية
     تتلوّد كـ textures جوه WebGL. الحل: js/inline-assets.js فيه نسخة data: من صور
     المحطات وفيديوهاتها — بنحمّله وقت الحاجة بس (على file:) وبعدين نكمّل عادي.
     على http(s) الطريق بيستخدم الملفات الأصلية زي ما هو. */
  function loadInline() {
    if (inlineLoading) return;
    inlineLoading = true;
    var s = D.createElement('script');
    s.src = 'js/inline-assets.js';
    s.async = true;
    s.onload = function () { inlineLoading = false; init(); };
    s.onerror = function () { inlineLoading = false; inlineFailed = true; staticMode(); };
    (D.head || D.documentElement).appendChild(s);
  }

  /* على file: بنبدّل مصادر الفيديوهات بنسخ data: اللي في inlineMap (نفس المسار النسبي) */
  function useInlineVideos() {
    if (!inlineMap) return;
    reels.forEach(function (reel) {
      var v = $('.reel__video', reel);
      if (!v || v.getAttribute('data-inline') === '1') return;
      var s = $('source', v);
      var rel = (s && s.getAttribute('src')) || v.getAttribute('src') || '';
      var d = inlineMap[rel];
      if (!d) return;
      v.setAttribute('data-inline', '1');
      while (v.firstChild) v.removeChild(v.firstChild);
      v.src = d;
      try { v.load(); } catch (e) {}
    });
  }

  /* على file: بنستخدم Image منفصلة بنسخة data: بدل <img> المحلية (عشان الـ canvas ميتلوّثش) */
  function photoImage(img) {
    if (!img || !onFile) return img;
    if (img.__inlineImg) return img.__inlineImg;
    var rel = img.getAttribute('src') || '';
    var d = inlineMap ? inlineMap[rel] : '';
    if (!d) return img;
    var im = new Image();
    im.setAttribute('data-inline', '1');
    im.src = d;
    img.__inlineImg = im;
    return im;
  }

  /* ---------------- التهيئة ---------------- */
  function init() {
    space = $('#journeySpace');
    if (!space) return;
    stage = $('#jrStage', space);
    canvas = $('#jrCanvas', space);
    overlay = $('#jrHtml', space);
    rail = $('#jrRail', space);
    hint = $('#jrHint', space);
    if (!stage || !canvas || !overlay) { staticMode(); return; }
    cards = $$('.jr-card', overlay);
    reels = $$('.reel', overlay);
    if (!cards.length) { staticMode(); return; }
    collect();
    N = Math.round(read(space, 'n', cards.length + reels.length));
    if (N < 2 || !stations.length) { staticMode(); return; }

    if (!T || reduce) { staticMode(); return; }
    onFile = location.protocol === 'file:';
    if (onFile) {
      /* file:// : لازم النسخة المدمجة (data:) عشان الصور والفيديوهات تتلوّد جوه WebGL.
         أول مرة بنحمّل inline-assets.js وبعدها بنكمّل من أول التهيئة تاني. */
      inlineMap = window.LOVELY_INLINE || null;
      if (!inlineMap) {
        if (inlineFailed || inlineLoading) { staticMode(); return; }
        loadInline();
        return;
      }
    }
    if (!rawProbe()) { staticMode(); return; }

    if (onFile) useInlineVideos();

    /* هل الصور الحقيقية مسموح تتلوّد؟ (بنختبر أول صورة خلصت تحميل) */
    var tested = false, pending = null;
    for (var i = 0; i < cards.length; i++) {
      var im = $('img', cards[i]);
      var src = onFile ? photoImage(im) : im;
      var r = probeRealImage(src);
      if (r !== null) {
        tested = true;
        canUseImages = r;
        if (!r) break;
      } else if (onFile && src !== im && !pending) {
        pending = src;   /* نسخة data: لسه بتتفك — نستناها تخلص ونكمّل */
      }
    }
    if (!tested && pending) {
      if (inlineLoading) return;
      inlineLoading = true;
      var again = function () { inlineLoading = false; init(); };
      pending.addEventListener('load', again);
      pending.addEventListener('error', function () { inlineLoading = false; inlineFailed = true; staticMode(); });
      return;
    }
    /* لو الصور لسه بتتحمل (lazy): منعتمد على البروتوكول */
    if (!tested) canUseImages = !onFile;
    if (!canUseImages) { staticMode(); return; }
    /* نحمّل كل الصور فوراً (مش lazy) عشان تبقى textures جاهزة على الطريق */
    cards.forEach(function (c) {
      var im = $('img', c);
      if (!im) return;
      if (im.loading === 'lazy' && 'loading' in im) im.loading = 'eager';
    });

    /* الفيديوهات: بنجرّب أول فيديو جهز، وإلا بنقرر من البروتوكول */
    canUseVideo = true;   /* على file: الفيديوهات بقت نسخ data: (useInlineVideos) */

    var ok = false;
    try { ok = build(); } catch (e) { ok = false; }
    if (!ok) { staticMode(); return; }

    D.documentElement.classList.add('has-3d');
    state = '3d';
    api.is3D = function () { return state === '3d'; };
    bindNav();
    requestAnimationFrame(function () { layout(); applyProgress(true); renderOnce(); });
  }

  function staticMode() {
    state = 'static';
    D.documentElement.classList.remove('has-3d');
    if (space) space.classList.add('is-static');
    overlays.forEach(function (o) {
      o.on = false;
      if (o.el && o.el.classList) o.el.classList.remove('is-on');
    });
  }
  api.staticMode = staticMode;

  /* ---------------- بناء المشهد ---------------- */
  var renderer, scene, camera, curve, curveLen, camOff, nodeU;
  var frameColor, accentColor, dust;
  var pointer = { x: 0, y: 0 }, pointerT = { x: 0, y: 0 };
  var progressTarget = 0, progressSmooth = 0, elapsed = 0, lastNow = 0;
  var inView = false, raf = 0, running = false, lastActive = -1, W = 0, H = 0, K = false;
  var stations3d = [];   /* كل محطة: { base, ring, orb, item } */

  function build() {
    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputEncoding = T.sRGBEncoding;

    scene = new T.Scene();
    scene.background = new T.Color(CFG.bg);
    scene.fog = new T.FogExp2(CFG.bg, CFG.fog);
    camera = new T.PerspectiveCamera(55, 1, 0.1, 240);

    frameColor = new T.Color(CFG.frame);
    accentColor = new T.Color(CFG.accent);

    /* مسار المرجع: نفس منحنى abouzaid (متمدد على عدد المحطات) */
    var C = N, b = CFG.spacing, i;
    var A = [];
    for (i = 0; i < C; i++) {
      A.push(new T.Vector3(Math.sin(i * 1.1) * 3.2, Math.cos(i * 0.75) * 1.3, -i * b));
    }
    var startPt = new T.Vector3(0, 0.5, b);
    var endPt = A[C - 1].clone().add(new T.Vector3(0, 0, -24));
    var pts = [startPt].concat(A).concat([endPt]);
    curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
    curveLen = curve.getLength();
    camOff = CFG.camDist / curveLen;

    var M = 3000;
    var spaced = curve.getSpacedPoints(M);
    nodeU = [];
    for (i = 0; i < C; i++) {
      var best = 0, bestD = Infinity;
      for (var k = 0; k < spaced.length; k++) {
        var d = spaced[k].distanceToSquared(A[i]);
        if (d < bestD) { bestD = d; best = k; }
      }
      nodeU.push(best / M);
    }

    /* الخط المضيء + هالته (نفس TubeGeometry بتاعة abouzaid) */
    var tube = new T.Mesh(new T.TubeGeometry(curve, 1100, 0.045, 8, false), new T.MeshBasicMaterial({ color: CFG.accent }));
    scene.add(tube);
    var glow = new T.Mesh(
      new T.TubeGeometry(curve, 1100, 0.22, 12, false),
      new T.MeshBasicMaterial({ color: CFG.accent, transparent: true, opacity: 0.12, depthWrite: false })
    );
    scene.add(glow);

    /* غبار النجوم المضيء */
    var count = window.innerWidth < 760 ? CFG.dustCountSmall : CFG.dustCountWide;
    var dpos = new Float32Array(count * 3), dcol = new Float32Array(count * 3);
    var cA = new T.Color(CFG.accent), cB = new T.Color(CFG.accent2), cW = new T.Color(0xFFF6F1);
    var span = (C + 2) * b;
    for (i = 0; i < count; i++) {
      dpos[i * 3] = (Math.random() - 0.5) * 60;
      dpos[i * 3 + 1] = (Math.random() - 0.5) * 30;
      dpos[i * 3 + 2] = b - Math.random() * span;
      var r = Math.random();
      var col = r < 0.3 ? cA : (r < 0.55 ? cB : cW);
      dcol[i * 3] = col.r; dcol[i * 3 + 1] = col.g; dcol[i * 3 + 2] = col.b;
    }
    var dgeo = new T.BufferGeometry();
    dgeo.setAttribute('position', new T.BufferAttribute(dpos, 3));
    dgeo.setAttribute('color', new T.BufferAttribute(dcol, 3));
    var dmat = new T.PointsMaterial({
      size: CFG.dustSize, map: softDotTexture(), vertexColors: true, transparent: true,
      opacity: CFG.dustOpacity, depthWrite: false, blending: T.AdditiveBlending
    });
    dust = new T.Points(dgeo, dmat);
    dust.rotation.z = 0;
    scene.add(dust);

    /* شبكة الأرضية */
    var B = (C + 3) * b;
    var grid = new T.GridHelper(B * 1.4, Math.round(B * 0.7), CFG.grid, CFG.grid);
    if (grid.material) {
      grid.material.transparent = true;
      grid.material.opacity = 0.14;
      grid.material.depthWrite = false;
    }
    grid.position.set(0, -3.2, b - B / 2);
    scene.add(grid);

    /* المحطات: كروت الصور + الفيديوهات (المحطات الفاضية بينهم بتعدّي من غير شكل) */
    stations3d = [];
    var byAt = {};
    stations.forEach(function (s) { byAt[s.at] = s; });
    for (i = 0; i < N; i++) {
      var st = byAt[i];
      if (!st) continue;
      var base = A[i];
      var it = st.kind === 'reel' ? addVideoStation(st.el, i, base) : addPhotoStation(st.el, i, base);
      /* حلقة + نقطة مضيئة عند المحطة (زي ring/orb عند abouzaid) */
      var ring = new T.Mesh(new T.TorusGeometry(0.42, 0.06, 12, 48), new T.MeshBasicMaterial({ color: CFG.accent }));
      ring.position.copy(base);
      scene.add(ring);
      var orb = new T.Mesh(new T.SphereGeometry(0.14, 16, 16), new T.MeshBasicMaterial({ color: 0xFFF9F3 }));
      orb.position.copy(base);
      scene.add(orb);
      it.ring = ring;
      it.orb = orb;
      stations3d.push({ base: base, ring: ring, orb: orb, item: it });
    }

    /* مستمعات */
    window.addEventListener('scroll', function () { progressTarget = readProgress(); }, { passive: true });
    window.addEventListener('pointermove', function (e) {
      pointerT.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerT.y = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', function () { setTimeout(layout, 160); });
    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { layout(); }).observe(stage); } catch (e) {}
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) {
        inView = en[0].isIntersecting;
        if (inView) start();
      }, { rootMargin: '8% 0px 8% 0px' });
      io.observe(space);
    } else { inView = true; }
    D.addEventListener('lovely:lock', function () { stop(); });
    D.addEventListener('lovely:unlock', function () {
      progressTarget = readProgress();
      progressSmooth = progressTarget;
      layout();
      if (inView) start();
    });
    D.addEventListener('visibilitychange', function () { if (D.hidden) stop(); else if (inView) start(); });

    return true;
  }

  function stationLabel(el, fallback) {
    var t = el.getAttribute('data-label') || fallback || '';
    return t;
  }

  function makeLabel(text, h) {
    if (!text) return null;
    var lt = textTexture([{ text: text, font: '700 52px ' + labelFont, color: '#FFE4E9' }], 440, 92);
    var m = new T.Mesh(new T.PlaneGeometry(3.9, 0.815), new T.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false }));
    m.position.set(0, h / 2 + 0.82, 0.2);
    m.renderOrder = 2;
    return m;
  }

  /* كارت الصورة: برواز + صورة (ونفس أبعاد الصورة الحقيقية) */
  function addPhotoStation(card, idx, base) {
    var img = photoImage($('img', card));
    var rot = card.getAttribute('data-rot') === '1';
    var aspect = 0.5625, tex = null;

    if (img) {
      var nw = img.naturalWidth || 0, nh = img.naturalHeight || 0;
      if (nw > 0 && nh > 0) {
        aspect = rot ? (nh / nw) : (nw / nh);   /* العرض/الطول بعد ما الصورة تتعرض صح */
      } else {
        var mock = card.getAttribute('data-aspect');
        if (mock && parseFloat(mock) > 0) aspect = parseFloat(mock);
        else aspect = 0.5625;
      }
    }
    if (rot && aspect < 1) aspect = 1.7778;   /* احتياطي: أول صورة معروضة بالعرض */

    var h = aspect < 1 ? 4.6 : 3.8;          /* نفس h بتاعة abouzaid */
    var w = h * aspect;

    var grp = new T.Group();
    var frameMat = new T.MeshBasicMaterial({ color: frameColor.clone() });
    grp.add(new T.Mesh(slab(w + 0.24, h + 0.24, 0.22, 0.42), frameMat));

    var picMat = new T.MeshBasicMaterial({ color: 0x2A0A18 });
    var pic = new T.Mesh(slab(w, h, 0.16, 0.1), picMat);
    pic.position.z = 0.36;                    /* قدّام البرواز */
    grp.add(pic);

    items.push({
      group: grp, frameMat: frameMat, ring: null, orb: null,
      label: makeLabel(stationLabel(card, ''), h),
      w: w, h: h, fit: 1, lift: 0, base: base, seed: idx * 1.7,
      picMat: picMat, img: img, rot: rot, idx: idx
    });

    var it = items[items.length - 1];
    if (it.label) grp.add(it.label);
    scene.add(grp);

    function setPhoto(aspectNow) {
      /* إعادة بناء البلاطة لو الأبعاد اتغيرت بعد التحميل */
      if (Math.abs(aspectNow - w / h) > 0.01) {
        var h2 = aspectNow < 1 ? 4.6 : 3.8, w2 = h2 * aspectNow;
        pic.geometry.dispose();
        pic.geometry = slab(w2, h2, 0.16, 0.1);
        it.w = w2; it.h = h2; it.needLayout = true;
      }
    }

    function applyTex() {
      if (!canUseImages || !img || !img.naturalWidth) {
        picMat.map = placeholderTexture(w, h, 'ذكرى من ذكرانا', '', '');
        picMat.color.set(0xffffff);
        picMat.needsUpdate = true;
        return;
      }
      try {
        /* بننسخ الصورة على canvas الأول ونستخدم CanvasTexture — أضمن طريقة للتلويد
           (تحميل <img> مباشرة كـ texture بيطلع أسود أحيانًا مع sRGB على WebGL2). */
        var cw = img.naturalWidth || img.videoWidth || img.width;
        var ch = img.naturalHeight || img.videoHeight || img.height;
        var cv = D.createElement('canvas');
        cv.width = cw; cv.height = ch;
        cv.getContext('2d').drawImage(img, 0, 0, cw, ch);
        tex = new T.CanvasTexture(cv);
        tex.encoding = T.sRGBEncoding;
        tex.anisotropy = 4;
        tex.minFilter = T.LinearFilter;
        tex.magFilter = T.LinearFilter;
        tex.generateMipmaps = false;
        if (rot) { tex.center.set(0.5, 0.5); tex.rotation = Math.PI / 2; }
        tex.needsUpdate = true;
        picMat.map = tex;
        picMat.color.set(0xffffff);
        picMat.needsUpdate = true;
      } catch (e) {
        picMat.map = placeholderTexture(w, h, 'ذكرى من ذكرانا', '', '');
        picMat.color.set(0xffffff);
        picMat.needsUpdate = true;
      }
    }

    if (img) {
      if (img.complete && img.naturalWidth) {
        var a0 = rot ? img.naturalHeight / img.naturalWidth : img.naturalWidth / img.naturalHeight;
        setPhoto(a0);
        applyTex();
      } else {
        /* بديل لحد ما الصورة توصل */
        picMat.map = placeholderTexture(w, h, '', '', '');
        picMat.color.set(0xffffff);
        picMat.needsUpdate = true;
        img.addEventListener('load', function () {
          var a1 = rot ? img.naturalHeight / img.naturalWidth : img.naturalWidth / img.naturalHeight;
          setPhoto(a1);
          applyTex();
          if (it.needLayout) { it.needLayout = false; layout(); }
        });
      }
    } else {
      picMat.map = placeholderTexture(w, h, '', '', '');
      picMat.color.set(0xffffff);
      picMat.needsUpdate = true;
    }
    return it;
  }

  /* كارت الفيديو: برواز مربع + VideoTexture (وبديل لحد ما الفيديو يشتغل) */
  function addVideoStation(reel, idx, base) {
    var video = $('.reel__video', reel);
    var h = 4.6, w = 4.6;
    var grp = new T.Group();
    var frameMat = new T.MeshBasicMaterial({ color: frameColor.clone() });
    grp.add(new T.Mesh(slab(w + 0.24, h + 0.24, 0.22, 0.42), frameMat));

    var picMat = new T.MeshBasicMaterial({ color: 0x22060F });
    var pic = new T.Mesh(slab(w, h, 0.16, 0.1), picMat);
    pic.position.z = 0.36;
    grp.add(pic);

    items.push({
      group: grp, frameMat: frameMat, ring: null, orb: null,
      label: makeLabel(stationLabel(reel, ''), h),
      w: w, h: h, fit: 1, lift: 0, base: base, seed: idx * 1.7,
      picMat: picMat, video: video, idx: idx, isVideo: true
    });
    var it = items[items.length - 1];
    if (it.label) grp.add(it.label);
    scene.add(grp);

    var vtex = null;
    /* البلاطة مربعة زي شاشة الكارت (aspect-ratio 1/1 + object-fit: cover) —
       بنعمل «قص» مربع من منتصف الفيديو بـ repeat/offset على الـ VideoTexture
       عشان الفيديو يبان بنسبة أبعاده الحقيقية من غير تمدد ولا تكرار. */
    function fitRep() {
      var vw = video.videoWidth || 0, vh = video.videoHeight || 0;
      if (!vw || !vh) return { x: 1, y: 1, ox: 0, oy: 0 };
      var ar = vw / vh;
      if (ar > 1) return { x: 1 / ar, y: 1, ox: (1 - 1 / ar) / 2, oy: 0 };   /* عرضي: نقص من الجنبين */
      if (ar < 1) return { x: 1, y: ar, ox: 0, oy: (1 - ar) / 2 };           /* طولي: نقص من فوق وتحت */
      return { x: 1, y: 1, ox: 0, oy: 0 };
    }
    function useCover() {
      picMat.map = coverTexture(w, h, '');
      picMat.color.set(0xffffff);
      picMat.needsUpdate = true;
    }
    function useVideo() {
      if (!video || vtex) return;
      if (!canUseVideo) { return; }
      try {
        vtex = new T.VideoTexture(video);
        vtex.encoding = T.sRGBEncoding;
        vtex.minFilter = T.LinearFilter;
        vtex.magFilter = T.LinearFilter;
        vtex.generateMipmaps = false;
        vtex.wrapS = T.ClampToEdgeWrapping;
        vtex.wrapT = T.ClampToEdgeWrapping;
        it.vtex = vtex;
        picMat.map = vtex;
        picMat.color.set(0xffffff);
        picMat.needsUpdate = true;
      } catch (e) { vtex = null; }
    }
    function applyRep() {
      if (!vtex) return;
      var r = fitRep();
      vtex.repeat.set(r.x, r.y);
      vtex.offset.set(r.ox, r.oy);
      vtex.needsUpdate = true;
    }
    useCover();
    if (video) {
      it.video = video;
      if (video.readyState >= 1) applyRep();
      else video.addEventListener('loadedmetadata', applyRep);
      /* الفيديو بيبقى جاهز كـ texture أول ما يبدأ يعرض فعلاً (لما الكارت بتاعه يبقى هو الظاهر) */
      video.addEventListener('playing', function () {
        if (!canUseVideo) return;
        var pv = probeVideo(video);
        if (pv === false) { canUseVideo = false; return; }
        useVideo();
        applyRep();
      });
      if (!video.paused && video.readyState >= 2) { useVideo(); applyRep(); }
    }
    return it;
  }

  /* ---------------- التخطيط (نفس معادلات Ne عند abouzaid) ---------------- */
  function layout() {
    if (state !== '3d') return;
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;

    K = W / H < 0.85;
    camera.fov = K ? 70 : 55;

    var n = W, r = H;
    var cr = canvas.getBoundingClientRect();
    var cardsBox = overlay.querySelector('.jr-cards');
    var a = cardsBox ? cardsBox.getBoundingClientRect() : null;

    if (K) {
      /* موبايل/تابلت بالطول: الكروت تحت، والمحور فوق في المساحة الفاضية */
      if (a) {
        var hh = a.height || H * 0.5;
        r = Math.max(200, Math.min(H * 0.58, H - (a.top - cr.top) + 10));
        r = Math.max(180, Math.min(r, hh + 20));
      } else { r = H * 0.46; }
      camera.setViewOffset(W, H, 0, H / 2 - r / 2, W, H);
    } else if (a) {
      /* ديسكتوب (RTL): الكروت على اليمين، والمحور في المساحة الحرة على الشمال */
      var leftEdge = Math.max(0, a.left - cr.left);
      n = Math.max(240, leftEdge - 24);
      camera.setViewOffset(W, H, W / 2 - n * 0.66, 0, W, H);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();

    var fovR = camera.fov * Math.PI / 180;
    var px = H / (2 * Math.tan(fovR / 2) * CFG.camDist);
    items.forEach(function (it) {
      var tFit = n * (K ? 0.84 : 0.62) / px;
      var iFit = r * (K ? 0.56 : 0.62) / px;
      it.fit = Math.min(1.15, tFit / it.w, iFit / it.h);
      it.lift = it.h * it.fit / 2 + 0.95;
      it.group.position.set(it.base.x, it.base.y + it.lift, it.base.z);
      if (it.label) it.label.visible = !K;
    });
    progressTarget = readProgress();
    if (!running) renderOnce();
  }
  api.refreshLayout = layout;

  /* ---------------- السكرول ---------------- */
  function spaceTop() {
    try { return parseFloat(window.getComputedStyle(space).top) || 0; } catch (e) { return 0; }
  }
  function scrollLen() {
    return Math.max(1, space.offsetHeight - stage.clientHeight);
  }
  function readProgress() {
    var rect = space.getBoundingClientRect();
    return clamp01((spaceTop() - rect.top) / scrollLen());
  }

  /* موقع الكاميرا على المنحنى — نفس Be(q) بتاعة abouzaid */
  function camU(q) {
    var C = N;
    var t = q * (C - 1);
    var n0 = Math.min(C - 2, Math.floor(t));
    var r = smooth(clamp01((t - n0 - 0.2) / 0.6));
    return lerp(nodeU[n0], nodeU[n0 + 1], r) - camOff;
  }

  /* ---------------- الكروت الزجاجية (HTML فوق الكانفس) ---------------- */
  /* كل كارت بيظهر لما الكاميرا تبقى أقرب محطة ليه (نافذة ±w حوالين رقم المحطة) */
  function applyProgress(force) {
    var k = progressSmooth * (N - 1);
    var act = Math.round(clamp(k, 0, N - 1));
    if (act !== lastActive || force) {
      lastActive = act;
      railBtns.forEach(function (b) {
        var on = b.at === act;
        if (on !== b.on) {
          b.on = on;
          b.el.classList.toggle('is-active', on);
          if (on) b.el.setAttribute('aria-current', 'true'); else b.el.removeAttribute('aria-current');
        }
      });
      if (hint) hint.classList.toggle('is-gone', k > 0.3);
    }
    /* نختار الكارت الأقرب للمحطة الحالية (واحد بس في المرة) */
    var win = null, best = Infinity;
    overlays.forEach(function (o) {
      if (o.at < 0) return;
      var d = Math.abs(k - o.at);
      if (d <= o.w && d < best) { best = d; win = o; }
    });
    overlays.forEach(function (o) {
      var on = o === win;
      if (on !== o.on) {
        o.on = on;
        o.el.classList.toggle('is-on', on);
      }
    });
  }

  /* ---------------- الحلقة ---------------- */
  function start() {
    if (running || state !== '3d') return;
    running = true;
    lastNow = (window.performance && performance.now) ? performance.now() : Date.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function renderOnce() {
    if (state !== '3d' || !renderer) return;
    var q = progressSmooth;
    var n = Math.max(0, camU(q));
    var Z = curve.getPointAt(n);
    var Q = curve.getPointAt(Math.min(1, n + 0.02));
    camera.position.set(Z.x + pointer.x * 0.8, Z.y + 1.1 - pointer.y * 0.5, Z.z);
    camera.lookAt(Q.x, Q.y + (K ? 1.5 : 1.9), Q.z);
    items.forEach(function (it) {
      var r = 1 - Math.min(1, Math.abs(q * (N - 1) - it.idx));
      it.group.position.set(it.base.x, it.base.y + it.lift + Math.sin(elapsed * 0.8 + it.seed) * 0.12, it.base.z);
      it.group.rotation.y = (K ? 0 : 0.22) * (1 - r) + Math.sin(elapsed * 0.5 + it.seed) * 0.04;
      it.group.rotation.z = Math.sin(elapsed * 0.6 + it.seed) * 0.015;
      it.group.scale.setScalar((0.82 + r * 0.18) * it.fit);
      it.frameMat.color.copy(frameColor).lerp(accentColor, r);
    });
    stations3d.forEach(function (st) {
      var k = st.item.idx;
      var r = 1 - Math.min(1, Math.abs(q * (N - 1) - k));
      st.ring.rotation.z = elapsed * 0.8;
      var sc = 0.8 + r * 0.25 + Math.sin(elapsed * 3) * 0.04 * r;
      st.ring.scale.set(sc, sc, 1);
      st.ring.rotation.x = elapsed * 0.35;
      var os = 0.9 + r * 0.35 + Math.sin(elapsed * 2.2 + k) * 0.06;
      st.orb.scale.set(os, os, os);
    });
    if (dust) dust.rotation.z = elapsed * 0.01;
    renderer.render(scene, camera);
  }

  function frame(now) {
    if (!running || state !== '3d') return;
    raf = requestAnimationFrame(frame);
    var dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    if (!inView) return;
    elapsed += dt;
    progressTarget = readProgress();
    progressSmooth += (progressTarget - progressSmooth) * (1 - Math.exp(-dt * 4.5));
    pointer.x += (pointerT.x - pointer.x) * (1 - Math.exp(-dt * 3));
    pointer.y += (pointerT.y - pointer.y) * (1 - Math.exp(-dt * 3));
    renderOnce();
    applyProgress(false);
  }

  /* ---------------- الرابط #film + التنقل ---------------- */
  function stationScrollY(i) {
    var rect = space.getBoundingClientRect();
    var top = rect.top + (window.pageYOffset || 0) - spaceTop();
    return top + (i / (N - 1)) * scrollLen();
  }

  function scrollToStation(i) {
    if (state !== '3d') {
      var el = D.getElementById('film');
      if (el) { try { el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); } catch (e) { el.scrollIntoView(); } }
      return;
    }
    i = clamp(i, 0, N - 1);
    var y = stationScrollY(i);
    try { window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' }); }
    catch (e) { window.scrollTo(0, y); }
  }
  api.scrollToStation = scrollToStation;

  function stationIndex(kind, el) {
    for (var i = 0; i < N; i++) if (stations[i].el === el) return i;
    return -1;
  }

  function bindNav() {
    var links = $$('a[href^="#"]');
    links.forEach(function (a) {
      a.addEventListener('click', function (ev) {
        if (state !== '3d') return;
        var href = a.getAttribute('href') || '';
        var id = href.slice(1);
        if (!id) return;
        if (id === 'gallery') { ev.preventDefault(); scrollToStation(0); return; }
        var el = D.getElementById(id);
        if (!el || !overlay.contains(el)) return;
        var idx = stationIndex('', el);
        if (idx < 0) {
          /* header الفيديوهات → أول فيديو */
          var firstReel = reels.length ? stationIndex('reel', reels[0]) : -1;
          idx = firstReel;
        }
        if (idx >= 0) { ev.preventDefault(); scrollToStation(idx); }
      }, false);
    });
    /* أزرار الـ rail */
    railBtns.forEach(function (b) {
      b.el.addEventListener('click', function () { if (b.at >= 0) scrollToStation(b.at); });
    });
  }

  /* ---------------- للخارج ---------------- */
  api.boot = init;

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init);
  else init();
})();
