/* ==========================================================================
   عالمنا الخاص · Lovely — fx.js
   قلوب وكونفتي على الكانفاس: احتفالات + مطر قلوب خفيف + قلوب لما تدوسي في أي مكان
   ========================================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('fx');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var W = 0, H = 0, DPR = 1;
  var particles = [];
  var MAX = 420;
  var ambientOn = false;
  var rafId = 0;
  var lastT = 0;
  var ambientAcc = 0;
  var ambientEvery = 1100; // مللي ثانية بين كل قلب وقلب

  /* لوحة الألوان */
  var PALETTE = ['#F0658F', '#FFB6C1', '#EBCF95', '#C63A66', '#FFFFFF', '#FFE4E9', '#F9A8C0', '#B58A4B'];

  var TAU = Math.PI * 2;
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  /* ---------- المقاس ---------- */
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();

  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  });

  /* ---------- الرسم ---------- */
  function heartPath(c) {
    c.beginPath();
    c.moveTo(0, 9);
    c.bezierCurveTo(-12, 0, -12, -9, -6, -9);
    c.bezierCurveTo(-2.5, -9, 0, -6.6, 0, -4.4);
    c.bezierCurveTo(0, -6.6, 2.5, -9, 6, -9);
    c.bezierCurveTo(12, -9, 12, 0, 0, 9);
    c.closePath();
  }

  function petalPath(c) {
    c.beginPath();
    c.moveTo(0, -1);
    c.bezierCurveTo(0.9, -0.6, 1, 0.4, 0, 1);
    c.bezierCurveTo(-1, 0.4, -0.9, -0.6, 0, -1);
    c.closePath();
  }

  function draw(p, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    var s = p.size;

    if (p.type === 'heart') {
      ctx.scale(s / 18, s / 18);
      heartPath(ctx);
      ctx.fill();
      if (p.glow) {
        ctx.globalAlpha = alpha * 0.35;
        ctx.scale(1.18, 1.18);
        ctx.fill();
      }
    } else if (p.type === 'petal') {
      ctx.scale(s, s);
      petalPath(ctx);
      ctx.fill();
    } else if (p.type === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, s / 2, 0, TAU);
      ctx.fill();
    } else if (p.type === 'spark') {
      ctx.beginPath();
      var r = s / 2, r2 = r * 0.28;
      for (var i = 0; i < 8; i++) {
        var ang = (i / 8) * TAU;
        var rr = i % 2 === 0 ? r : r2;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      /* confetti: شريط أو مربع */
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(s, p.w) / 2, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -s / 2, p.w, s);
      }
    }
    ctx.restore();
  }

  /* ---------- الحلقة ---------- */
  function loop(t) {
    rafId = 0;
    if (!lastT) lastT = t;
    var dt = Math.min(34, t - lastT) / 16.667; // بالوحدات بتاعة 60fps
    lastT = t;

    /* مطر القلوب الخفيف */
    if (ambientOn && !document.hidden && !reduceMotion) {
      ambientAcc += dt * 16.667;
      if (ambientAcc >= ambientEvery) {
        ambientAcc = 0;
        if (particles.length < MAX - 40) spawnAmbient(1);
      }
    }

    ctx.clearRect(0, 0, W, H);

    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.age += dt;
      p.vy += p.g * dt;
      p.vx *= Math.pow(p.drag, dt);
      p.vy *= Math.pow(p.drag, dt);
      p.x += (p.vx + Math.sin((p.age + p.phase) * p.swayFreq) * p.sway) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;

      var alpha = 1;
      if (p.fadeIn && p.age < p.fadeIn) alpha = p.age / p.fadeIn;
      if (p.life) {
        var left = p.life - p.age;
        if (left <= 0) { particles.splice(i, 1); continue; }
        if (left < 18) alpha *= left / 18;
      }
      if (p.y > H + 40 || p.x < -60 || p.x > W + 60) {
        if (!p.life) { particles.splice(i, 1); continue; }
      }
      if (alpha > 0.01) draw(p, Math.max(0, Math.min(1, alpha)) * (p.alpha || 1));
    }

    if (particles.length) {
      rafId = requestAnimationFrame(loop);
    } else {
      lastT = 0;
      ctx.clearRect(0, 0, W, H);
    }
  }

  function kick() {
    if (!rafId) {
      lastT = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  function push(p) {
    if (reduceMotion) return;
    if (particles.length >= MAX) particles.shift();
    particles.push(p);
  }

  /* ---------- الأنواع ---------- */

  /* انفجار احتفالي من نقطة */
  function burst(x, y, opts) {
    if (reduceMotion) return;
    opts = opts || {};
    var count = opts.count || 36;
    var power = opts.power || 9;
    var spread = ((opts.spread == null ? 360 : opts.spread) * Math.PI) / 180;
    var angle = ((opts.angle == null ? -90 : opts.angle) * Math.PI) / 180;
    var colors = opts.colors || PALETTE;
    var heartRatio = opts.hearts == null ? 0.42 : opts.hearts;
    var scale = opts.scale || 1;

    for (var i = 0; i < count; i++) {
      var a = angle + rand(-spread / 2, spread / 2);
      var sp = power * rand(0.45, 1.15);
      var isHeart = Math.random() < heartRatio;
      var isSpark = !isHeart && Math.random() < 0.16;
      var col = isHeart ? pick(['#F0658F', '#FF7AA2', '#FFB6C1', '#EBCF95', '#FFE4E9', '#C63A66']) : pick(colors);
      var base;
      if (isHeart) {
        base = {
          type: 'heart',
          size: rand(11, 22) * scale,
          vr: rand(-0.14, 0.14),
          g: rand(0.14, 0.22),
          drag: 0.965,
          sway: rand(0, 0.6),
          swayFreq: rand(0.04, 0.09),
          glow: Math.random() < 0.35
        };
      } else if (isSpark) {
        base = {
          type: 'spark',
          size: rand(7, 13) * scale,
          vr: rand(-0.1, 0.1),
          g: rand(0.05, 0.1),
          drag: 0.95,
          sway: 0,
          swayFreq: 0.05
        };
      } else {
        base = {
          type: 'confetti',
          size: rand(5, 9) * scale,
          w: rand(3, 6) * scale,
          round: Math.random() < 0.25,
          vr: rand(-0.3, 0.3),
          g: rand(0.2, 0.3),
          drag: 0.95,
          sway: rand(0.2, 1.1),
          swayFreq: rand(0.06, 0.14)
        };
      }
      base.x = x;
      base.y = y;
      base.vx = Math.cos(a) * sp;
      base.vy = Math.sin(a) * sp;
      base.rot = rand(0, TAU);
      base.color = col;
      base.age = 0;
      base.phase = rand(0, TAU);
      base.life = (opts.life || 82) * rand(0.8, 1.25);
      base.alpha = 1;
      push(base);
    }
    kick();
  }

  /* قلوب صغيرة بتطلع لفوق (عند الدوس) */
  function hearts(x, y, n) {
    if (reduceMotion) return;
    n = n || 5;
    for (var i = 0; i < n; i++) {
      push({
        type: 'heart',
        x: x + rand(-12, 12),
        y: y + rand(-6, 6),
        vx: rand(-1.2, 1.2),
        vy: rand(-3.2, -1.6),
        g: -0.012,
        drag: 0.975,
        rot: rand(-0.4, 0.4),
        vr: rand(-0.08, 0.08),
        size: rand(8, 17),
        color: pick(['#F0658F', '#FF7AA2', '#FFB6C1', '#EBCF95', '#FF8FB0']),
        age: 0,
        phase: rand(0, TAU),
        sway: rand(0.2, 0.7),
        swayFreq: rand(0.05, 0.1),
        life: rand(55, 85),
        fadeIn: 5,
        glow: Math.random() < 0.3
      });
    }
    kick();
  }

  /* مطر قلوب من فوق (لحظة احتفال) */
  function heartRain(n, opts) {
    if (reduceMotion) return;
    opts = opts || {};
    n = n || 22;
    for (var i = 0; i < n; i++) {
      push({
        type: Math.random() < 0.72 ? 'heart' : 'petal',
        x: rand(0, W),
        y: rand(-H * 0.5, -20),
        vx: rand(-0.5, 0.5),
        vy: rand(1.2, 2.8),
        g: 0.012,
        drag: 0.995,
        rot: rand(-0.5, 0.5),
        vr: rand(-0.05, 0.05),
        size: Math.random() < 0.72 ? rand(12, 26) : rand(12, 18),
        color: pick(['#F0658F', '#FF7AA2', '#FFB6C1', '#EBCF95', '#FFD1DC', '#FFE4E9']),
        age: 0,
        phase: rand(0, TAU),
        sway: rand(0.5, 1.6),
        swayFreq: rand(0.02, 0.05),
        life: 0,
        alpha: opts.alpha || 0.9,
        fadeIn: 20,
        glow: Math.random() < 0.25
      });
    }
    kick();
  }

  function spawnAmbient(n) {
    for (var i = 0; i < n; i++) {
      var isPetal = Math.random() < 0.4;
      push({
        type: isPetal ? 'petal' : 'heart',
        x: rand(-20, W + 20),
        y: -24,
        vx: rand(-0.25, 0.25),
        vy: rand(0.45, 1.05),
        g: 0.004,
        drag: 0.999,
        rot: rand(-0.6, 0.6),
        vr: rand(-0.02, 0.02),
        size: isPetal ? rand(10, 18) : rand(8, 17),
        color: pick(['#F0658F', '#FF8FB0', '#FFB6C1', '#EBCF95', '#FFD6DF']),
        age: 0,
        phase: rand(0, TAU),
        sway: rand(0.4, 1.3),
        swayFreq: rand(0.012, 0.03),
        life: 0,
        alpha: isPetal ? 0.55 : 0.5,
        fadeIn: 30,
        ambient: true
      });
    }
  }

  function setAmbient(on) {
    ambientOn = !!on;
    if (ambientOn) {
      if (!reduceMotion && !document.hidden) {
        spawnAmbient(document.hidden ? 0 : 10);
        kick();
      }
    }
  }

  function clear() {
    particles.length = 0;
  }

  /* ---------- واجهة عامة ---------- */
  window.LovelyFX = {
    burst: burst,
    hearts: hearts,
    heartRain: heartRain,
    setAmbient: setAmbient,
    clear: clear,
    reduced: reduceMotion
  };
})();
