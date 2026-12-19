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

   الفيديو يُجلب كـ Blob حتى تعمل القفزات (seek) بلا دعم
   Range من السيرفر، ويُحمَّل قبل الوصول للمشهد بشاشة تقريباً.
   والبوستر يبقى حتى يرسم الفيديو أول إطار حقيقي.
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
  let loading = false;
  let duration = 0;
  let cur = 0;          // الزمن المعروض الآن
  let target = 0;       // الزمن المطلوب من التمرير
  let seeking = 0;      // معرّف حلقة التحريك
  let painted = false;

  /* ---------------------------------------------------- التحميل -- */
  function load(){
    if (!clip || loading || ready) return;
    const small = window.matchMedia('(max-width:760px)').matches;
    const src = (small && clip.dataset.srcMobile) || clip.dataset.src;
    if (!src) return;

    loading = true;
    fetch(src)
      .then((res) => {
        if (!res.ok) throw new Error(res.status);
        return res.blob();
      })
      .then((blob) => {
        clip.addEventListener('loadedmetadata', () => {
          duration = clip.duration || 0;
          ready = true;
          /* إطار أول حقيقي بدل الشاشة الفارغة */
          try { clip.currentTime = 0.001; } catch (e) {}
          /* تشغيل مكتوم فوري ثم إيقاف: يفتح مفكّك الفيديو على iOS */
          const play = clip.play();
          if (play && play.then) play.then(() => clip.pause()).catch(() => {});
          /* لو صار المشهد جاهزاً بعد أن استقرّ التمرير، نطبّق موضعه فوراً */
          render(curP);
        }, { once: true });

        clip.src = URL.createObjectURL(blob);
        clip.load();
      })
      .catch(() => { loading = false; });
  }

  /* البوستر يخفت بعد أول إطار — وهو نفس الإطار، فلا يُرى الانتقال */
  function paint(){
    if (painted) return;
    painted = true;
    overlay.classList.add('is-painted');
  }
  if (clip){
    clip.addEventListener('loadeddata', paint, { once: true });
    clip.addEventListener('seeked', paint, { once: true });
  }

  /* -------------------------------------------------- نافذة الزمن -- */
  function step(){
    seeking = 0;
    cur = target;

    if (!clip.seeking && Math.abs(clip.currentTime - cur) > 0.008){
      try { clip.currentTime = cur; } catch (e) {}
    }
    /* كل تحديث تمرير يكتب الزمن المطلوب مباشرة، بلا تأخر تعنيم. */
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
  function render(p){
    overlay.style.setProperty('--bf-p', p.toFixed(4));

    /* الدخول: تحميض بنفسجي يتكثّف فوق المنارة وهي ما زالت في
       الشاشة — تغيّر لوني متدرّج بلا حافة تمرّ، فيختفي الانتقال
       بين التصميمين داخل اللون نفسه. */
    const ink = smooth(0, FIELD_IN, p);
    overlay.style.setProperty('--bf-ink', ink.toFixed(3));

    const bloom = 0.95 * smooth(0.06, 0.18, p) * (1 - 0.5 * smooth(0.50, 0.75, p));
    overlay.style.setProperty('--bf-bloom', bloom.toFixed(3));

    const bloom2 = 0.55 * smooth(0.10, 0.24, p) * (1 - smooth(0.46, 0.72, p));
    overlay.style.setProperty('--bf-bloom2', bloom2.toFixed(3));

    /* تعتيم أثناء التقليب: يتنفّس مع الكتاب ثم ينسحب مع بدء الخروج. */
    const flip = smooth(DEEP_IN, DEEP_FULL, p) * DEEP_MAX * (1 - smooth(EXIT_OUT, EXIT_OUT + 0.02, p));
    overlay.style.setProperty('--bf-deep', flip.toFixed(3));

    /* الخروج بتدرّج لوني: طبقة التدرّج (overlay::after) تنزلق عمودياً
       من البنفسجي العميق عبر اللافندر والوردي إلى الورق، فتتغيّر
       الخلفية بألوان متدرّجة بدل غسيل مسطّح. --bf-grade تشغّل الطبقة
       بسرعة في أول الخروج وهي لا تزال بلون الحقل، و--bf-exit تدفع
       انزلاق التدرّج حتى اكتماله. */
    const exit = smoother(EXIT_OUT, EXIT_FULL, p);
    overlay.style.setProperty('--bf-exit', exit.toFixed(4));
    overlay.style.setProperty('--bf-grade', smooth(EXIT_OUT, EXIT_OUT + 0.01, p).toFixed(3));

    /* غسيل الورق العلوي: يتأخّر قليلاً حتى لا يخلط الألوان في منتصف
       الخروج، ثم يوحّد المشهد على لون الصفحة تماماً قبل إخفاء الطبقة. */
    overlay.style.setProperty('--bf-veil', smoother(PAPER_IN, PAPER_FULL, p).toFixed(4));

    /* مقدار تغطية المشهد للشاشة (٠..١). الهيدر الزجاجي يستخدمه
       ليغيب حين يصير المشهد مرئياً فعلاً — لا بمجرّد بدء تقدّمه. */
    overlay.dataset.effectCover = Math.max(ink, flip).toFixed(3);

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
    const crowEl = document.querySelector('[data-crow]');
    const crowStill =
      crowEl && (crowEl.classList.contains('is-static') || crowEl.classList.contains('is-fallback'));
    const inIntro = p < 0.9986 && !crowStill;
    if (inIntro !== introOn) {
      introOn = inIntro;
      document.documentElement.classList.toggle('intro-home', inIntro);
      if (!inIntro) {
        const nav = document.querySelector('.bottom-nav');
        if (nav) nav.classList.remove('is-hidden');
        const head = document.querySelector('.site-head');
        if (head) head.classList.remove('is-held', 'is-away');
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
      frame.style.opacity = o.toFixed(3);
      /* الضباب والاتساع يُتركان عند الصفر خارج الدخول/الخروج: يوفّر
         طبقة تركيب كاملة في منتصف المشهد حيث لا يُرى أيّ منهما */
      if (o > 0.002 && (defocus > 0.004 || leave > 0.001)){
        frame.style.filter =
          'blur(' + (defocus * 4 + leave * 7).toFixed(2) + 'px) ' +
          'brightness(' + (1 + defocus * 0.07 + leave * 0.12).toFixed(3) + ')';
        frame.style.transform = leave > 0.001
          ? 'scale(' + (1 + leave * 0.03).toFixed(4) + ')'
          : '';
      } else {
        if (frame.style.filter) frame.style.filter = '';
        if (frame.style.transform) frame.style.transform = '';
      }
    }

    /* نص المشهد — الأول ثم الثاني بعده بقليل: كلٌّ يدخل من جانبه
       (الأول من اليمين والثاني من اليسار) بانزياح جانبي ناعم يزول
       مع اكتمال الظهور، ويعود إلى جانبه عند الخروج. --bf-copy-k
       معامل الإزاحة: 1 مخفي تماماً ← 0 ظاهر في مكانه. */
    if (copy){
      const o = smooth(COPY_IN, COPY_FULL, p) * (1 - smooth(COPY_OUT, COPY_GONE, p));
      copy.style.setProperty('--bf-copy-o', o.toFixed(3));
      copy.style.setProperty('--bf-copy-k', (1 - o).toFixed(3));
      if (o < 0.995) copy.style.filter = 'blur(' + ((1 - o) * 1.6).toFixed(2) + 'px)';
      else if (copy.style.filter) copy.style.filter = '';
    }
    if (copyEnd){
      const o2 = smooth(COPY2_IN, COPY2_FULL, p) * (1 - smooth(COPY2_OUT, COPY2_GONE, p));
      copyEnd.style.setProperty('--bf-copy-o', o2.toFixed(3));
      copyEnd.style.setProperty('--bf-copy-k', (1 - o2).toFixed(3));
      if (o2 < 0.995) copyEnd.style.filter = 'blur(' + ((1 - o2) * 1.6).toFixed(2) + 'px)';
      else if (copyEnd.style.filter) copyEnd.style.filter = '';
    }

    /* تقليب الصفحات: يتبع التمرير في الاتجاهين، فيبقى الزمن صحيحاً
       عند العودة للأعلى ولا يقفز الكتاب إلى إطار قديم */
    if (ready && duration > 0){
      const u = clamp01((p - SCRUB_IN) / (SCRUB_OUT - SCRUB_IN));
      target = u * duration * 0.998;
      if (!seeking) seeking = requestAnimationFrame(step);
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

  /* التحميل المسبق: شاشة قبل الوصول */
  if ('IntersectionObserver' in window){
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        load();
      });
    }, { rootMargin: '700px 0px' });
    io.observe(spacer);
  } else {
    load();
  }

  measure();
  read();
})();
