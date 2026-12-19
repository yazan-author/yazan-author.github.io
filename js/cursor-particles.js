/* ============================================================
   حبيبات المؤشر — طبقة كانفس شفافة تتبع الماوس
   ------------------------------------------------------------
   السلوك المطلوب:
     · المؤشر ساكن  →  دائرة واحدة فقط عند المؤشر.
     · المؤشر يتحرّك →  الدوائر تظهر واحدة بعد الأخرى خلف المؤشر
       (عكس اتجاه الحركة) ثم تعود وتندمج في الدائرة الواحدة حين
       يتوقّف.
   ------------------------------------------------------------
   التنفيذ:
     · نسجّل مسار المؤشر الممهّد في كل إطار (تاريخ زمني).
     · كل حبيبة تقرأ موضع المؤشر متأخّرة عنه بمقدار خاص، فتقع خلفه
       على المسار نفسه — أي عكس اتجاه الحركة تماماً. والتأخير يُضبط
       حسب السرعة فيبقى طول الذيل ≈220px مهما كانت، فلا تتكوّم
       الدوائر عند الحركة البطيئة ولا تطول بلا داعٍ عند السريعة.
     · التأخير يتزايد مع ترتيب الحبيبة، فتبدأ الدوائر بالتتابع،
       وشفافيتها تتناسب مع بُعدها عن المؤشر: لا تظهر حتى تنفصل،
       وتخبو حتى تندمج. لذلك عند السكون لا يبقى إلا دائرة واحدة.
     · موضع كل حبيبة يُنعّم (ease) ومسارها مُستوفى بين الإطارات،
       فالحركة سلسة بلا قفزات حتى مع ماوس سريع.
     · كانفس بدقّة الشاشة (DPR) فالدوائر حادّة تماماً.
     · حين تستقرّ الحركة تتوقّف الحلقة كلّياً وتستيقظ مع أول حركة.
     · تُحترم «تقليل الحركة» والأجهزة اللمسية: لا شيء يعمل.
   الطبقة فوق المحتوى وتحت شريط التنقل (z-index)، وشفافة تماماً
   ولا تستقبل أي نقرة (pointer-events:none).
   ============================================================ */
(() => {
  'use strict';

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fine   = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (reduce.matches || !fine.matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'cursor-field';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) { canvas.remove(); return; }

  /* درجتان متوسطتان من بنفسجية الهوية: تُقرأ على الورق وعلى الكحلي */
  const TONE_A = '107,98,140';   /* #6B628C — أعمق */
  const TONE_B = '152,144,186';  /* #9890BA — أفتح */
  /* حدّ ورقي شديد الخفوت: لا يُرى على الورق، ويحدّ الدائرة على الكحلي */
  const RIM = 'rgba(244,239,243,0.26)';
  const TAU = Math.PI * 2;

  const COUNT = 22;
  const MAX_DELAY = 520;   /* أقصى تأخير ممكن في الذيل (ms) */
  const MIN_DELAY = 110;   /* أدنى تأخير (حركة سريعة) */
  const HISTORY = 700;     /* كم نحفظ من مسار المؤشر (ms) */
  const TRAIL = 220;       /* طول الذيل المستهدف بالبكسل */

  const parts = [];
  const hist = [];         /* {t,x,y} — مسار المؤشر الممهّد */

  let W = 0, H = 0, dpr = 1;
  let raf = 0, started = false, settle = 0, lastMove = 0;
  let speed = 0.6;         /* سرعة المؤشر الممهّدة (px/ms) */

  /* موضع الدائرة الواحدة (ممهّد) والهدف الفعلي للمؤشر */
  const core = { x: 0, y: 0, tx: 0, ty: 0 };

  const rand = (a, b) => a + Math.random() * (b - a);

  function seed() {
    parts.length = 0;
    for (let i = 0; i < COUNT; i++) {
      const f = i / (COUNT - 1);          /* 0 = الرأس … 1 = آخر الذيل */
      parts.push({
        f,
        x: core.x,
        y: core.y,
        vis: 0,
        rad: (4.3 - f * 2.4) * rand(0.88, 1.12),
        alpha: 0.62 - f * 0.44,
        tone: Math.random() < 0.3 ? TONE_B : TONE_A,
        /* انزياح جانبي يمنح الذيل عرضاً، ويتلاشى عند السكون */
        jx: rand(-1, 1) * rand(1, 9),
        jy: rand(-1, 1) * rand(1, 9),
      });
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width  = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const p of parts) {
      p.x = Math.min(Math.max(p.x, -40), W + 40);
      p.y = Math.min(Math.max(p.y, -40), H + 40);
    }
  }

  function prune(now) {
    while (hist.length > 1 && hist[0].t < now - HISTORY) hist.shift();
  }

  /* موضع المسار في زمن سابق، باستيفاء خطّي بين عيّنتين.
     إن كان الزمن أقدم من المسار المحفوظ نعيد null: الحبيبة لم «تظهر» بعد. */
  function sampleAt(t) {
    const n = hist.length;
    if (!n) return null;
    if (t < hist[0].t) return null;
    if (t >= hist[n - 1].t) return hist[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (hist[mid].t <= t) lo = mid; else hi = mid;
    }
    const a = hist[lo], b = hist[hi];
    const f = (t - a.t) / (b.t - a.t || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = RIM;

    /* الذيل أولاً (تحت الرأس) */
    for (const p of parts) {
      if (p.vis < 0.03) continue;
      if (p.x < -12 || p.y < -12 || p.x > W + 12 || p.y > H + 12) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.rad, 0, TAU);
      ctx.fillStyle = 'rgba(' + p.tone + ',' + (p.alpha * p.vis).toFixed(3) + ')';
      ctx.fill();
      ctx.stroke();
    }

    /* الدائرة الواحدة عند المؤشر */
    ctx.beginPath();
    ctx.arc(core.x, core.y, 3.8, 0, TAU);
    ctx.fillStyle = 'rgba(' + TONE_A + ',0.66)';
    ctx.fill();
    ctx.stroke();
  }

  function frame(now) {
    raf = 0;

    const pdx = core.tx - core.x;
    const pdy = core.ty - core.y;
    core.x += pdx * 0.5;
    core.y += pdy * 0.5;

    /* نضيف عيّنة المسار في كل إطار: مسار مستمر وناعم */
    hist.push({ t: now, x: core.x, y: core.y });
    prune(now);

    /* سرعة ممهّدة (px/ms) لضبط طول الذيل: مسافة ثابتة تقريباً مهما كانت
       السرعة، فتبقى الدوائر متباعدة ومتميّزة بدل أن تتكوّم عند البطء. */
    const n = hist.length;
    if (n > 7) {
      const a = hist[n - 1], b = hist[n - 7];
      const dt = a.t - b.t;
      if (dt > 0) {
        const inst = Math.hypot(a.x - b.x, a.y - b.y) / dt;
        speed += (inst - speed) * 0.12;
      }
    }
    const maxDelay = Math.max(MIN_DELAY, Math.min(MAX_DELAY, TRAIL / Math.max(speed, 0.05)));

    let energy = Math.abs(pdx) + Math.abs(pdy);

    for (const p of parts) {
      const s = sampleAt(now - (16 + Math.pow(p.f, 1.15) * maxDelay));
      let tx = s ? s.x : core.x;
      let ty = s ? s.y : core.y;

      /* بُعد العيّنة عن المؤشر: يقود الظهور والعرض الجانبي */
      const dx = tx - core.x;
      const dy = ty - core.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const spread = Math.min(1, d / 24);

      tx += p.jx * spread;
      ty += p.jy * spread;

      const mx = (tx - p.x) * 0.55;
      const my = (ty - p.y) * 0.55;
      p.x += mx;
      p.y += my;

      const vis = Math.min(1, d / 8);
      p.vis += (vis - p.vis) * 0.5;

      const v = Math.abs(mx) + Math.abs(my);
      if (v > energy) energy = v;
    }

    draw();

    /* استقرّت الحركة: الذيل اندمج في الدائرة الواحدة، فلا داعي لإطار آخر */
    if (energy < 0.03) {
      if (++settle > 12) return;
    } else {
      settle = 0;
    }
    raf = requestAnimationFrame(frame);
  }

  function wake() {
    settle = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function onMove(e) {
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;

    const now = performance.now();

    if (!started) {
      started = true;
      core.x = core.tx = e.clientX;
      core.y = core.ty = e.clientY;
      seed();
      hist.push({ t: now, x: core.x, y: core.y });
      canvas.classList.add('is-on');
    } else if (now - lastMove > 400) {
      /* عودة بعد سكون: نبدأ مساراً جديداً كي لا يظهر ذيل قديم */
      hist.length = 0;
      hist.push({ t: now, x: core.x, y: core.y });
    }

    lastMove = now;
    core.tx = e.clientX;
    core.ty = e.clientY;
    wake();
  }

  /* أول حركة فقط تبدأ المؤثر؛ قبلها لا شيء يُرسم */
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('resize', () => { if (started) { resize(); wake(); } }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else if (started) {
      wake();
    }
  });

  /* تقليل الحركة قد يُفعّل أثناء التصفّح: نوقف كل شيء فوراً */
  reduce.addEventListener('change', () => {
    if (!reduce.matches) return;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    canvas.remove();
  });

  resize();
})();
