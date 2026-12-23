/* ============================================================
   مشهد الكتاب — محرّك صغير بلا مكتبات
   ------------------------------------------------------------
   يقرأ موضع التمرير ويعطيه أربع قيم:
     · ستارة الدخول      (بنفسجية تصعد من الأسفل فوق المنارة)
     · الحقل            (ظهور، تعتيم أثناء التقليب)
     · زمن الفيديو       (تقليب الصفحات يتبع التمرير بدقة)
     · ستارة الخروج      (ورقة تصعد من الأسفل فتسلّم المشهد للفصل)

   كل القيم تمرّ على مُنعِّم (lerp) قبل الرسم: لو حرّك المستخدم
   الصفحة بسرعة، يلحق المشهد بها بنعومة بدل أن يقفز إطاراً
   بإطار — لكن بسرعة قصوى لا تتجاوز سرعة التمرير العادي (شاشة
   كاملة في الثانية)، فلا يتسارع إظهار المشهد مع التمرير السريع.
   وهذا أيضاً ما يجعل تغيّر اللون في الخروج متّصلاً.

   الفيديو يُحمَّل مباشرة من مصدره (Range مدعوم على GitHub Pages)
   بدل جلبه كـ Blob: بدء أسرع، ذاكرة أقل، وقفزات أكثر ثباتاً على
   iOS وبقية متصفحات الهواتف. يُحمَّل قبل الوصول للمشهد بمسافة
   كافية (وعند فراغ المتصفح بعد اكتمال الصفحة)، والبوستر يبقى حتى
   يرسم الفيديو أول إطار حقيقي. وإن تعذّر الفيديو لأي سبب يبقى
   المشهد والنصوص والبوستر تعمل بلا توقّف.
   ============================================================ */
(() => {
  'use strict';

  const spacer  = document.querySelector('[data-bookscene]');
  const overlay = document.querySelector('[data-bf-overlay]');
  if (!spacer || !overlay) return;

  /* تقليل الحركة: CSS يلغي المشهد بالكامل، فلا حاجة لأي شيء هنا */
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const clip  = overlay.querySelector('[data-bf-clip]');
  const frame = overlay.querySelector('[data-bf-frame]');
  const copy  = overlay.querySelector('[data-bf-copy]');
  const copyEnd = overlay.querySelector('[data-bf-copy-end]');
  const heroArt = document.querySelector('.hero-art');
  const veil = overlay.querySelector('[data-bf-veil]');
  const crowEl = document.querySelector('[data-crow]');
  const navEl = document.querySelector('.bottom-nav');
  const headEl = document.querySelector('.site-head');

  window.__booksceneMounted = true;

  /* ---- تحميض الحقل: لا حافّة مكانية ----
     الحقل كلّه يزداد كثافة فوق الواجهة (فتخفت الصفحة كما تخفت غرفة)،
     وبقعتان ضوئيتان تشتدّان أولاً ثم تنسحبان. لا شيء يتحرّك عرضياً. */

  /* ---- نوافذ المشهد: نسب من 0 (أعلى) إلى 1 (أسفل) ----
     الدخول تحميض لوني فوق المنارة (لا ستارة بحافة)، والخروج تحميض
     ورقي فوق الحقل — الطرفان بلا خطّ فاصل. */
  const FIELD_IN     = 0.10; // اكتمال كثافة الحقل فوق المنارة
  const BOOK_IN      = 0.11; // يبدأ الكتاب بالظهور بعد اكتمال التحميض
  const BOOK_FULL    = 0.23; // يكتمل ظهور الكتاب قبل أن يبدأ التقليب
  const SCRUB_IN     = 0.24; // بداية تقليب الصفحات — بعد اكتمال هيئة الكتاب والنصّين
  const SCRUB_OUT    = 0.94; // نهاية التقليب (نفس مسافة التقليب السابقة 0.70)
  /* الخروج يبدأ قبل نهاية التقليب بـ 0.2 ثانية:
     0.2 ثانية من فيديو مدته 10.05 ثوانٍ ≈ 0.014 من مسار المشهد
     (مسار التقليب 0.24 → 0.94) → 0.94 − 0.014 = 0.926 */
  const EXIT_OUT     = 0.926; // بداية تأثير الانتقال للخروج (قبل نهاية التقليب بـ 0.2s)
  const EXIT_FULL    = 0.9985; // اكتمال تدرّج الخروج اللوني
  /* الكتاب يبقى كاملاً حتى آخر إطار من التقليب، ثم يذوب في التدرّج
     اللوني (ضباب خفيف + اتساع بسيط) بدل أن يختفي فجأة مع التقليب */
  const BOOK_OUT     = 0.94; // نهاية التقليب = بداية ذوبان الكتاب
  const BOOK_GONE    = 0.997; // اختفاء الكتاب داخل تدرّج الورق
  const COPY_IN      = 0.13; // بداية ظهور نص المشهد مع هيئة الكتاب
  const COPY_FULL    = 0.24; // اكتمال ظهوره قبل بدء التقليب
  const COPY_OUT     = EXIT_OUT; // بداية تلاشي النص مع الخروج
  const COPY_GONE    = 0.99; // اختفاء النص
  const COPY2_IN     = 0.17; // النص الثاني يظهر بعد الأول بقليل
  const COPY2_FULL   = 0.25; // اكتمال ظهوره مع بدء التقليب
  const COPY2_OUT    = EXIT_OUT; // بداية تلاشيه مع الخروج
  const COPY2_GONE   = 0.992; // اختفاؤه
  const DEEP_IN      = 0.20; // يبدأ تعتيم الحقل أثناء التقليب
  const DEEP_FULL    = 0.64; // أقصى تعتيم
  const DEEP_MAX     = 0.58; // مقدار التعتيم (0–1)
  /* غسيل الورق العلوي لا يبدأ مع الخروج مباشرة: قبله تنزلق خلفية
     متدرّجة (بنفسجي ← لافندر ← وردي فاتح ← ورق) تحمل المشهد بألوان
     مشبعة بدل اختلاط الورق بالبنفسجي الذي يمرّ برمادي باهت */
  const PAPER_IN     = 0.952; // بداية توحيد الورق فوق التدرّج
  const PAPER_FULL   = 0.9985; // اكتماله قبل إخفاء الطبقة

  const clamp01 = (n) => (n < 0 ? 0 : n > 1 ? 1 : n);
  const smooth = (a, b, x) => {
    const t = clamp01((x - a) / ((b - a) || 1e-6));
    return t * t * (3 - 2 * t);
  };
  const smoother = (a, b, x) => {
    const t = clamp01((x - a) / ((b - a) || 1e-6));
    return t * t * t * (t * (t * 6 - 15) + 10);
  };

  /* ---- سرعة إظهار المشهد ----
     لا يتقدّم المشهد مع التمرير السريع أسرع من إيقاع التمرير
     العادي (شاشة كاملة كل ثانية): يلحق بالتمرير على مهل فيكمل
     مراحله بدل أن يقفز فوقها. */
  const EASE           = 0.16;  // نعومة المتابعة (نفس إحساس التنعيم)
  const PACE_VH_PER_SEC = 1;    // سرعة التمرير العادي: شاشة/ثانية
  const CATCH_EPS      = 0.0004;

  let start = 0;        // بداية المشهد في المستند (px)
  let span  = 1;        // طول مسافته (px)
  let maxRate = 0.2;    // أقصى تقدّم للمشهد في الثانية (نسبة)
  let targetP = 0;      // النسبة المطلوبة من التمرير
  let curP    = 0;      // النسبة المعروضة (بعد التنعيم)
  let started = false;
  let ticking = false;
  let vraf    = 0;      // معرّف حلقة المتابعة
  let lastTick = 0;
  let isLive  = false;
  let artHidden = false;
  let introOn  = false; // هل نحن داخل مقدمة الرئيسية الثلاثية؟

  /* ---- حالة الفيديو ----
     تقليب الصفحات يتبع التمرير كما كان: يبدأ مع دخول المشهد،
     ويتقدّم ويتراجع مع موضع الصفحة، ويستقرّ على الكتاب المفتوح
     عند نهاية المشهد. */
  let ready = false;    // البيانات جاهزة والمدة معروفة
  let loadStarted = false;
  let duration = 0;
  let painted = false;

  /* ---- القفز (seek) داخل الفيديو ----
     لا ننتظر حدث seeked لبدء قفزة جديدة: بعض متصفحات الهواتف تترك
     clip.seeking عالقاً فلا يعمل التقليب أبداً. بدل ذلك نخزّن آخر
     زمن مطلوب، ونطبّقه على إيقاع محدود (٣٠ إطاراً/ث على اللمس و٦٠
     على سطح المكتب)، مع إعادة محاولة قصيرة إن أُهملت القفزة. */
  const SEEK_EPS = 0.008;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const SEEK_INTERVAL = coarse ? 34 : 16;
  const SEEK_STUCK_MS = 140;
  let pendingTarget = 0;
  let hasPendingSeek = false;
  let seekRaf = 0;
  let seekTimer = 0;
  let verifyTimer = 0;
  let verifyTries = 0;
  let lastSeekAt = 0;
  let seekStartedAt = 0;
  let lastAppliedTarget = -1;

  /* ---------------------------------------------------- التحميل -- */
  function load(){
    if (!clip || loadStarted) return;
    const small = window.matchMedia('(max-width:760px)').matches;
    const src = (small && clip.dataset.srcMobile) || clip.dataset.src;
    if (!src) return;

    loadStarted = true;

    clip.addEventListener('loadedmetadata', () => {
      const d = Number(clip.duration) || 0;
      if (!(d > 0)) return; // مدة غير صالحة: نُبقي البوستر بلا فيديو
      duration = d;
      ready = true;
      clearVerify();
      /* إطار أول حقيقي بدل الشاشة الفارغة */
      try { clip.currentTime = 0.001; } catch (e) {}
      /* تشغيل مكتوم فوري ثم إيقاف: يفتح مفكّك الفيديو على iOS */
      const play = clip.play();
      if (play && play.then) {
        play.then(() => { try { clip.pause(); } catch (e) {} }).catch(() => {});
      } else {
        try { clip.pause(); } catch (e) {}
      }
      /* لو صار المشهد جاهزاً بعد أن استقرّ التمرير، نطبّق موضعه فوراً */
      if (started) render(curP);
    }, { once: true });

    clip.addEventListener('seeked', () => {
      paint();
      if (!ready) return;
      const max = Math.max(0, duration - 0.001);
      const t = pendingTarget < 0 ? 0 : pendingTarget > max ? max : pendingTarget;
      /* تغيّر الهدف أثناء القفزة: نلحق به بدل أن نترك إطاراً قديماً */
      if (Math.abs(t - lastAppliedTarget) > SEEK_EPS && !hasPendingSeek) {
        queueSeek(pendingTarget);
      }
    });

    clip.addEventListener('error', () => {
      /* فشل الشبكة/الفكّ: يبقى البوستر والنصوص والمشهد تعمل */
      ready = false;
      clearVerify();
    }, { once: true });

    clip.preload = 'auto';
    clip.src = src;
    clip.load();
  }

  /* البوستر يخفت بعد أول إطار — وهو نفس الإطار، فلا يُرى الانتقال */
  function paint(){
    if (painted) return;
    painted = true;
    overlay.classList.add('is-painted');
  }
  if (clip){
    clip.addEventListener('loadeddata', paint, { once: true });
  }

  /* -------------------------------------------------- نافذة الزمن -- */
  function clearVerify(){
    if (verifyTimer) {
      window.clearTimeout(verifyTimer);
      verifyTimer = 0;
    }
  }

  function queueSeek(t){
    if (Math.abs(t - pendingTarget) > 0.05) verifyTries = 0;
    pendingTarget = t;
    if (!ready || duration <= 0) return;
    hasPendingSeek = true;
    if (seekRaf || seekTimer) return;
    const wait = SEEK_INTERVAL - (performance.now() - lastSeekAt);
    if (wait > 6) seekTimer = window.setTimeout(runSeek, wait);
    else seekRaf = requestAnimationFrame(runSeek);
  }

  function runSeek(){
    seekRaf = 0;
    if (seekTimer) {
      window.clearTimeout(seekTimer);
      seekTimer = 0;
    }
    if (!ready || !hasPendingSeek) return;
    const max = Math.max(0, duration - 0.001);
    const t = pendingTarget < 0 ? 0 : pendingTarget > max ? max : pendingTarget;
    const now = performance.now();

    if (clip.seeking && now - seekStartedAt < SEEK_STUCK_MS) {
      /* قفزة سابقة لم تنتهِ بعد: نعاود بعد قليل بدل التكديس */
      seekTimer = window.setTimeout(runSeek, 40);
      return;
    }

    if (Math.abs(clip.currentTime - t) <= SEEK_EPS && !clip.seeking) {
      hasPendingSeek = false;
      return;
    }

    lastSeekAt = now;
    seekStartedAt = now;
    lastAppliedTarget = t;
    hasPendingSeek = false;
    try { clip.currentTime = t; } catch (e) {}
    clearVerify();
    verifyTimer = window.setTimeout(verifySeek, 220);
  }

  /* بعض الهواتف تُهمل أول قفزة قبل فكّ أول إطار أو أثناء السحب
     السريع؛ نتحقق بعد لحظة ونعيد المحاولة مرات محدودة فقط. */
  function verifySeek(){
    verifyTimer = 0;
    if (!ready || document.hidden) return;
    if (clip.seeking) {
      /* لا نُبقي المؤقّت حياً إلى الأبد إن علقت حالة seeking */
      if (performance.now() - seekStartedAt < 1200) {
        verifyTimer = window.setTimeout(verifySeek, 120);
      }
      return;
    }
    if (hasPendingSeek || seekRaf || seekTimer) return;
    const max = Math.max(0, duration - 0.001);
    const t = pendingTarget < 0 ? 0 : pendingTarget > max ? max : pendingTarget;
    if (Math.abs(clip.currentTime - t) > SEEK_EPS && verifyTries < 4) {
      verifyTries += 1;
      hasPendingSeek = true;
      runSeek();
    } else {
      verifyTries = 0;
    }
  }

  /* --------------------------------------------------------- القياس -- */
  /* ارتفاع «أكبر» نافذة (lvh): ثابت لا يتغيّر مع شريط المتصفح على
     الجوال، فيبقى بدء المشهد ومسافته على هندسة CSS نفسها (lvh). */
  let lvhProbe = null;
  function viewportLvh(){
    if (!lvhProbe){
      lvhProbe = document.createElement('div');
      lvhProbe.setAttribute('aria-hidden', 'true');
      lvhProbe.style.cssText =
        'position:fixed;top:0;left:0;width:0;height:100vh;height:100lvh;' +
        'visibility:hidden;pointer-events:none;contain:strict;';
      (document.body || document.documentElement).appendChild(lvhProbe);
    }
    return lvhProbe.offsetHeight || window.innerHeight || document.documentElement.clientHeight;
  }

  function measure(){
    const y  = window.pageYOffset;
    const vh = viewportLvh();
    const hero = document.querySelector('.hero');
    const crow = document.querySelector('[data-crow]');
    const next = spacer.nextElementSibling;

    const heroBottom = hero ? hero.getBoundingClientRect().bottom + y : 0;
    const nextTop = next
      ? next.getBoundingClientRect().top + y
      : heroBottom + spacer.offsetHeight;

    /* مشهد الكتاب يبدأ مع اللحظة التي ينتهي فيها تثبيت الكتاب تماماً
       (والمنارة كاملة الشاشة تحته)، فيتحمّض الحقل البنفسجي فوقها
       وهي في الشاشة — تغيّر لوني متدرّج بلا ستارة بحافة. وينتهي
       والفصل التالي في أعلى الشاشة تماماً، فيتّحد الورق بالورق. */
    const crowBottom = crow ? crow.getBoundingClientRect().bottom + y : 0;
    const pinEnd = crow ? crowBottom - vh : 0;
    start = Math.max(pinEnd + vh * 0.01, heroBottom - vh * 0.99);
    span  = Math.max(vh * 0.8, nextTop - start);
    /* سقف السرعة = سرعة التمرير العادي مقسومة على طول مسار المشهد */
    maxRate = (vh * PACE_VH_PER_SEC) / span;
    /* للفحص والتشخيص فقط */
    spacer.dataset.start = String(Math.round(start));
    spacer.dataset.span  = String(Math.round(span));

    /* عرض البطاقة الفعلي — يستخدمه نص الجوال ليصطفّ مع حافّتها اليمنى
       (العرض التخطيطي لا المتغيّر بالحركة، فـ offsetWidth يتجاهل التحويل) */
    if (frame) overlay.style.setProperty('--bf-card-w-px', frame.offsetWidth + 'px');
  }

  /* --------------------------------------------------------- الرسم -- */
  /* ذاكرة صغيرة لآخر قيمة كُتبت لكل متغيّر/خاصية: في منتصف المشهد
     تثبت معظم القيم (البقعتان صفر، والتدرّج والغسيل صفر، والنص ظاهر
     تماماً) فلا نُعيد كتابتها ولا نُجبر المتصفح على إعادة حساب الأنماط
     كل إطار — فرق واضح في الإطارات على الهواتف. */
  const lastVar = Object.create(null);
  const setVar = (name, value) => {
    if (lastVar[name] === value) return;
    lastVar[name] = value;
    overlay.style.setProperty(name, value);
  };
  let lastCover = '';
  let frameO = '', frameF = '', frameT = '';
  let copyO = '', copyK = '', copyF = '';
  let copy2O = '', copy2K = '', copy2F = '';

  function render(p){
    setVar('--bf-p', p.toFixed(4));

    /* الدخول: تحميض بنفسجي يتكثّف فوق المنارة وهي ما زالت في
       الشاشة — تغيّر لوني متدرّج بلا حافة تمرّ، فيختفي الانتقال
       بين التصميمين داخل اللون نفسه. */
    const ink = smooth(0, FIELD_IN, p);
    setVar('--bf-ink', ink.toFixed(3));

    const bloom = 0.95 * smooth(0.06, 0.18, p) * (1 - 0.5 * smooth(0.50, 0.75, p));
    setVar('--bf-bloom', bloom.toFixed(3));

    const bloom2 = 0.55 * smooth(0.10, 0.24, p) * (1 - smooth(0.46, 0.72, p));
    setVar('--bf-bloom2', bloom2.toFixed(3));

    /* تعتيم أثناء التقليب: يتنفّس مع الكتاب ثم ينسحب مع بدء الخروج. */
    const flip = smooth(DEEP_IN, DEEP_FULL, p) * DEEP_MAX * (1 - smooth(EXIT_OUT, EXIT_OUT + 0.02, p));
    setVar('--bf-deep', flip.toFixed(3));

    /* الخروج بتدرّج لوني: طبقة التدرّج (overlay::after) تنزلق عمودياً
       من البنفسجي العميق عبر اللافندر والوردي إلى الورق، فتتغيّر
       الخلفية بألوان متدرّجة بدل غسيل مسطّح. --bf-grade تشغّل الطبقة
       بسرعة في أول الخروج وهي لا تزال بلون الحقل، و--bf-exit تدفع
       انزلاق التدرّج حتى اكتماله. */
    const exit = smoother(EXIT_OUT, EXIT_FULL, p);
    setVar('--bf-exit', exit.toFixed(4));
    setVar('--bf-grade', smooth(EXIT_OUT, EXIT_OUT + 0.01, p).toFixed(3));

    /* غسيل الورق العلوي: يتأخّر قليلاً حتى لا يخلط الألوان في منتصف
       الخروج، ثم يوحّد المشهد على لون الصفحة تماماً قبل إخفاء الطبقة. */
    setVar('--bf-veil', smoother(PAPER_IN, PAPER_FULL, p).toFixed(4));

    /* مقدار تغطية المشهد للشاشة (٠..١). الهيدر الزجاجي يستخدمه
       ليغيب حين يصير المشهد مرئياً فعلاً — لا بمجرّد بدء تقدّمه. */
    const cover = Math.max(ink, flip).toFixed(3);
    if (cover !== lastCover){
      lastCover = cover;
      overlay.dataset.effectCover = cover;
    }

    const live = p > 0.0008 && p < 0.9985;
    if (live !== isLive){
      isLive = live;
      overlay.classList.toggle('is-live', live);
    }

    /* مقدمة الرئيسية: الكتاب ثم المنارة ثم مشهد الكتاب. الهيدر
       وشريط التنقل يبقيان مخفيين طوال المقدمة في الاتجاهين — مهما
       صعد القارئ — ولا يعودان إلا عند وصول الفصل (نهاية المشهد).
       التبديل يصير مع كل تمرير، فلا يظهر الشريط فوق مقدمة عاد
       إليها القارئ. وإذا كان الكتاب ثابتاً (بلا JS أو WebGL) فالمقدمة
       ليست شاشة كاملة: الهيدر يبقى ظاهراً فوق البطاقة. */
    const crowStill =
      crowEl && (crowEl.classList.contains('is-static') || crowEl.classList.contains('is-fallback'));
    const inIntro = p < 0.9986 && !crowStill;
    if (inIntro !== introOn) {
      introOn = inIntro;
      document.documentElement.classList.toggle('intro-home', inIntro);
      if (!inIntro) {
        if (navEl) navEl.classList.remove('is-hidden');
        if (headEl) headEl.classList.remove('is-held', 'is-away');
      }
    }

    /* رسم ASCII في الواجهة يستهلك الإطارات. بعد أن يغطي البنفسجي
       الشاشة كاملة يصبح مخفياً تماماً، فنوقفه ونعيده عند الرجوع —
       فيمشي بقيّة المشهد بستّين إطاراً بلا تقطيع. */
    if (heroArt){
      const hideArt = p >= FIELD_IN + 0.01;
      if (hideArt !== artHidden){
        artHidden = hideArt;
        heroArt.style.display = hideArt ? 'none' : '';
      }
    }

    /* الكتاب: يظهر في مكانه من العتمة بلا صعود ولا تكبير، مع تبلّط
       خفيف جداً (٤px كحد أقصى) يوحي بأن الضوء وقع عليه، لا بأن صورة
       تُحمّل. يبقى كاملاً حتى آخر إطار تقليب، ثم يذوب في التدرّج
       اللوني بضباب واتساع خفيفين قبل أن يُكشف الفصل */
    if (frame){
      const enter = smooth(BOOK_IN, BOOK_FULL, p);
      const leave = smoother(BOOK_OUT, BOOK_GONE, p);
      const defocus = 1 - enter;
      const o = enter * (1 - leave);
      const oStr = o.toFixed(3);
      if (oStr !== frameO){
        frameO = oStr;
        frame.style.opacity = oStr;
      }
      /* الضباب والاتساع يُتركان عند الصفر خارج الدخول/الخروج: يوفّر
         طبقة تركيب كاملة في منتصف المشهد حيث لا يُرى أيّ منهما */
      let f = '';
      let t = '';
      if (o > 0.002 && (defocus > 0.004 || leave > 0.001)){
        f = 'blur(' + (defocus * 4 + leave * 7).toFixed(2) + 'px) ' +
            'brightness(' + (1 + defocus * 0.07 + leave * 0.12).toFixed(3) + ')';
        if (leave > 0.001) t = 'scale(' + (1 + leave * 0.03).toFixed(4) + ')';
      }
      if (f !== frameF){
        frameF = f;
        frame.style.filter = f;
      }
      if (t !== frameT){
        frameT = t;
        frame.style.transform = t;
      }
    }

    /* نص المشهد — الأول ثم الثاني بعده بقليل: كلٌّ يدخل من جانبه
       (الأول من اليمين والثاني من اليسار) بانزياح جانبي ناعم يزول
       مع اكتمال الظهور، ويعود إلى جانبه عند الخروج. --bf-copy-k
       معامل الإزاحة: 1 مخفي تماماً ← 0 ظاهر في مكانه. */
    if (copy){
      const o = smooth(COPY_IN, COPY_FULL, p) * (1 - smooth(COPY_OUT, COPY_GONE, p));
      const oStr = o.toFixed(3);
      const kStr = (1 - o).toFixed(3);
      if (oStr !== copyO){ copyO = oStr; copy.style.setProperty('--bf-copy-o', oStr); }
      if (kStr !== copyK){ copyK = kStr; copy.style.setProperty('--bf-copy-k', kStr); }
      const f = o < 0.995 ? 'blur(' + ((1 - o) * 1.6).toFixed(2) + 'px)' : '';
      if (f !== copyF){ copyF = f; copy.style.filter = f; }
    }
    if (copyEnd){
      const o2 = smooth(COPY2_IN, COPY2_FULL, p) * (1 - smooth(COPY2_OUT, COPY2_GONE, p));
      const oStr = o2.toFixed(3);
      const kStr = (1 - o2).toFixed(3);
      if (oStr !== copy2O){ copy2O = oStr; copyEnd.style.setProperty('--bf-copy-o', oStr); }
      if (kStr !== copy2K){ copy2K = kStr; copyEnd.style.setProperty('--bf-copy-k', kStr); }
      const f = o2 < 0.995 ? 'blur(' + ((1 - o2) * 1.6).toFixed(2) + 'px)' : '';
      if (f !== copy2F){ copy2F = f; copyEnd.style.filter = f; }
    }

    /* تقليب الصفحات: يتبع التمرير في الاتجاهين، فيبقى الزمن صحيحاً
       عند العودة للأعلى ولا يقفز الكتاب إلى إطار قديم */
    if (ready && duration > 0){
      const u = clamp01((p - SCRUB_IN) / (SCRUB_OUT - SCRUB_IN));
      queueSeek(u * duration * 0.998);
    }
  }

  /* حلقة المتابعة: تنعيم خفيف + سقف سرعة عند إيقاع التمرير العادي.
     dt زمن حقيقي حتى ثانية واحدة: الإطارات البطيئة (الجوال) تمشي
     بالزمن الصحيح فلا يتعطّل المشهد، والعودة من تبويب آخر تُصفَّر. */
  function tick(){
    vraf = 0;
    const now = performance.now();
    const dt = lastTick
      ? Math.min(1, Math.max(0.001, (now - lastTick) / 1000))
      : 1 / 60;
    lastTick = now;

    const d = targetP - curP;
    if (d !== 0){
      let step = d * (1 - Math.pow(1 - EASE, dt * 60));
      const maxStep = maxRate * dt;
      if (Math.abs(step) > maxStep) step = Math.sign(d) * maxStep;
      curP += step;
      if (Math.abs(targetP - curP) < CATCH_EPS) curP = targetP;
    }

    render(curP);

    if (curP !== targetP) vraf = requestAnimationFrame(tick);
    else lastTick = 0;
  }

  function read(){
    ticking = false;
    const y = window.pageYOffset;
    targetP = clamp01((y - start) / span);

    /* أول قراءة: نبدأ من المكان الفعلي بلا حركة دخول مصطنعة */
    if (!started){
      started = true;
      curP = targetP;
      render(curP);
    }

    if (!vraf) { lastTick = 0; vraf = requestAnimationFrame(tick); }
  }

  /* -------------------------------------------------------- الأحداث -- */
  function onScroll(){
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(read);
  }

  /* العودة من تبويب آخر: نبدأ عدّ الزمن من جديد فلا يقفز المشهد
     بمقدار الغياب دفعة واحدة. */
  document.addEventListener('visibilitychange', () => { lastTick = 0; });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { measure(); read(); }, { passive: true });
  window.addEventListener('load', () => { measure(); read(); });

  if (document.fonts && document.fonts.ready){
    document.fonts.ready.then(() => { measure(); read(); });
  }

  /* ارتفاع الصفحة يتغيّر بعد تحميل الخطوط أو لوحة ASCII:
     نعيد القياس بدل أن ينزاح المشهد عن مكانه. */
  if ('ResizeObserver' in window){
    let lastHeight = 0;
    new ResizeObserver(() => {
      const h = document.documentElement.scrollHeight;
      if (h === lastHeight) return;
      lastHeight = h;
      measure();
      read();
    }).observe(document.body);
  }

  /* التحميل المسبق: يبدأ قبل الوصول للمشهد بمسافة كافية (١٥٠٠px
     ≈ شاشة ونصف) حتى يجهز الفيديو قبل أول تمريرة. وعلى الشبكات
     الجيدة نبدأ كذلك في وقت فراغ المتصفح بعد اكتمال الصفحة، فلو
     مرّ القارئ سريعاً نحو المشهد كان جاهزاً — بلا مزاحمة أول رسم. */
  let preloadTimer = 0;
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = Boolean(conn && conn.saveData);
  const slowNet = Boolean(conn && (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g'));

  if ('IntersectionObserver' in window){
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        if (preloadTimer) {
          window.clearTimeout(preloadTimer);
          preloadTimer = 0;
        }
        load();
      });
    }, { rootMargin: '1500px 0px' });
    io.observe(spacer);
  } else {
    load();
  }

  if (!saveData && !slowNet && !loadStarted){
    const idleLoad = () => {
      preloadTimer = 0;
      if (loadStarted) return;
      if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 2500 });
      else load();
    };
    const armIdle = () => {
      if (loadStarted || preloadTimer) return;
      preloadTimer = window.setTimeout(idleLoad, 700);
    };
    if (document.readyState === 'complete') armIdle();
    else window.addEventListener('load', armIdle, { once: true });
  }

  measure();
  read();
})();
