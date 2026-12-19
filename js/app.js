/* ============================================================
   1) الصوت — أُلغي مؤقتاً
   كان هناك مؤثر يُشغَّل لحظة ظهور عناصر الصفحة (reveal-plip).
   أُوقف تماماً: لا تحميل ولا تشغيل، بانتظار المؤثرات الجديدة.
   ============================================================ */
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const body = document.body;

/* ============================================================
   2) تمييز رابط الصفحة الحالية
   ============================================================ */
const page = body.dataset.page;
document.querySelectorAll('.nav-item').forEach((item) => {
  item.classList.toggle('active', item.dataset.nav === page);
  if (item.dataset.nav === page) item.setAttribute('aria-current', 'page');
});

/* ============================================================
   2b) رحلة شعار النبذة
   الضغط على أي رابط يفتح bio.html يرفع رايةً لمرّة واحدة،
   تقرأها الصفحة (js/logo-flight.js) وتنقل الشعار من الهيدر إلى
   صورة النبذة. النقر في تبويب جديد لا يشغّل رحلة هذه الصفحة.
   ============================================================ */
document.querySelectorAll('a[href$="bio.html"]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    try {
      sessionStorage.setItem('yazn:logo-flight', '1');
    } catch (_) {
      /* التخزين محجوب: تُفتح الصفحة بلا رحلة */
    }
  });
});

/* ============================================================
   2c) الخروج من النبذة — عكس رحلة الشعار
   في bio.html يكون الهيدر مغلقاً والشعار داخل إطار النبذة. عند
   الانتقال إلى أي صفحة أخرى نرفع رايةً لمرّة واحدة، تقرأها الصفحة
   الجديدة (js/header-return.js) وتفتح الكبسولة من طرفيها ثم تُعيد
   الشعار إلى مكانه.
   ============================================================ */
if (page === 'bio') {
  document.addEventListener('click', (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const link = event.target.closest('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;

    let url;
    try {
      url = new URL(link.getAttribute('href'), location.href);
    } catch (_) {
      return;
    }

    /* نفس الأصل فقط، وليس صفحة النبذة نفسها ولا ارتباطاً داخلياً (#) */
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname) return;

    try {
      sessionStorage.setItem('yazn:logo-return', '1');
      /* لو أُلغي الانتقال (شبكة أو زر الإيقاف) لا تبقى الراية معلّقة
         فتُشغّل الحركة عند أول انتقال لاحق من صفحة أخرى. */
      window.setTimeout(() => {
        try {
          if (sessionStorage.getItem('yazn:logo-return') === '1') {
            sessionStorage.removeItem('yazn:logo-return');
          }
        } catch (_) {
          /* لا شيء */
        }
      }, 3000);
    } catch (_) {
      /* التخزين محجوب: تُفتح الصفحة بهيدر عادي */
    }
  });
}

/* ============================================================
   3) حركة الظهور الجانبية عند التمرير — درجات متتالية من الجانب
   ============================================================ */
const revealEls = [...document.querySelectorAll('[data-reveal]')];
const revealOrder = new Map(revealEls.map((el, index) => [el, index]));
let revealStarted = false;

function applyReveal(elements, observer){
  const batch = elements
    .filter((el) => el && !el.classList.contains('in'))
    .sort((a, b) => revealOrder.get(a) - revealOrder.get(b));

  batch.forEach((el, index) => {
    el.style.setProperty('--d', `${Math.min(index, 10) * 85}ms`);
    el.classList.add('in');
    if (observer) observer.unobserve(el);
  });
}

function initReveal(){
  if (revealStarted) return;
  revealStarted = true;

  const observer = new IntersectionObserver((entries) => {
    applyReveal(
      entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target),
      observer
    );
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

  revealEls.forEach((el) => observer.observe(el));

  /*
    داخل iframe المعاينة، IntersectionObserver قد لا يطلق أول callback
    إلا بعد تمرير أو إعادة رسم — فيتأخر ظهور المواد والصوت.
    نكشف العناصر الظاهرة حالياً فوراً كاحتياط.
  */
  const revealVisibleNow = () => {
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const visible = revealEls.filter((el) => {
      if (el.classList.contains('in')) return false;
      const rect = el.getBoundingClientRect();
      return rect.top < vh * 0.94 && rect.bottom > 0;
    });
    applyReveal(visible, observer);
  };

  requestAnimationFrame(() => requestAnimationFrame(revealVisibleNow));
  setTimeout(revealVisibleNow, 120);

  /* احتياط إضافي عند التمرير داخل الإطار */
  window.addEventListener('scroll', revealVisibleNow, { passive: true });
}

/* البداية — درجات ظهور المحتوى */
initReveal();

/* ============================================================
   4) لمسة عمق خفيفة في عنوان الرئيسية
   ============================================================ */
const heroTitle = document.querySelector('.hero-title');
/* في الرئيسية ذات لوحة ASCII نُبقي العنوان ثابتاً: اللوحة نفسها هي الحركة */
const heroHasArt = !!document.querySelector('.hero-art');
if (heroTitle && !reduceMotion && !heroHasArt) {
  window.addEventListener('scroll', () => {
    heroTitle.style.transform = `translateY(${Math.min(window.scrollY * 0.16, 70)}px)`;
  }, { passive: true });
}

/* ============================================================
   5) نموذج التواصل — تحقق صارم من المدخلات + إرسال آمن
   - فحص الحقول قبل الإرسال برسائل عربية واضحة تحت الزر.
   - فخّ للبوتات (honeypot) مخفي + عدّاد زمني: الرسالة التي تُرسل
     خلال أقل من 3 ثوانٍ من فتح الصفحة تُرفض.
   - يُرسل عبر خدمة FlowForm (AJAX) إلى بريد الموقع؛ لأن استضافة
     AwardSpace المجانية لا تسمح بـ mail() على النطاقات الفرعية.
   - عند تعذّر الاتصال تظهر رسالة بالبريد المباشر بدل فتح برنامج البريد.
   ============================================================ */
const contactForm = document.getElementById('contactForm');
if (contactForm) {
  const FIELDS = {
    name: { el: contactForm.querySelector('#cName'), min: 2, max: 80, label: 'الاسم' },
    email: { el: contactForm.querySelector('#cEmail'), min: 6, max: 254, label: 'البريد الإلكتروني' },
    subject: { el: contactForm.querySelector('#cSubject'), min: 2, max: 120, label: 'الموضوع' },
    message: { el: contactForm.querySelector('#cMessage'), min: 10, max: 2000, label: 'الرسالة' },
  };
  const statusEl = document.getElementById('formStatus');
  const honeypot = contactForm.querySelector('#cWebsite');
  const submitBtn = contactForm.querySelector('.contact-form__submit');
  const countEl = document.getElementById('cMessageCount');
  const MIN_FILL_MS = 3000;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const startedAt = Date.now();

  const setStatus = (message, kind) => {
    if (!statusEl) return;
    statusEl.textContent = message || '';
    statusEl.classList.toggle('is-error', kind === 'error');
    statusEl.classList.toggle('is-success', kind === 'success');
  };
  const setInvalid = (field, invalid) => {
    if (!field || !field.el) return;
    if (invalid) field.el.setAttribute('aria-invalid', 'true');
    else field.el.removeAttribute('aria-invalid');
  };
  const updateCount = () => {
    if (countEl && FIELDS.message.el) {
      countEl.textContent = `${FIELDS.message.el.value.length} / ${FIELDS.message.max}`;
    }
  };
  updateCount();

  /* يعيد اسم الحقل ورسالته إن كان غير صالح، أو null إن كان سليماً */
  const validateField = (key) => {
    const field = FIELDS[key];
    if (!field || !field.el) return null;
    const value = field.el.value.trim();
    let error = '';
    if (!value) error = `اكتب ${field.label} أولاً.`;
    else if (value.length > field.max) error = `${field.label} أطول من المسموح (${field.max} حرفاً كحد أقصى).`;
    else if (key === 'email') {
      if (!EMAIL_RE.test(value)) error = 'صيغة البريد الإلكتروني غير صحيحة — مثال: name@example.com';
    }
    else if (value.length < field.min) error = `${field.label} قصير جداً (${field.min} أحرف على الأقل).`;
    else if ((key === 'name' || key === 'subject') && /[\r\n]/.test(value)) error = `${field.label} يجب أن يكون في سطر واحد.`;
    setInvalid(field, !!error);
    return error ? { field, error } : null;
  };

  Object.keys(FIELDS).forEach((key) => {
    const field = FIELDS[key];
    if (!field.el) return;
    field.el.addEventListener('input', () => {
      if (field.el.hasAttribute('aria-invalid')) validateField(key);
      if (key === 'message') updateCount();
      if (statusEl && statusEl.classList.contains('is-error')) setStatus('');
    });
    field.el.addEventListener('blur', () => {
      if (field.el.value.trim()) validateField(key);
    });
  });

  contactForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitBtn && submitBtn.disabled) return;

    /* فخّ البوتات: إن امتلأ الحقل المخفي نتجاهل الإرسال بصمت */
    if (honeypot && honeypot.value.trim() !== '') return;

    let firstError = null;
    for (const key of Object.keys(FIELDS)) {
      const result = validateField(key);
      if (result && !firstError) firstError = result;
    }
    if (firstError) {
      setStatus(firstError.error, 'error');
      firstError.field.el.focus();
      return;
    }

    /* عدّاد التأخير الزمني: الرسائل الفورية جداً تُعدّ آلية */
    if (Date.now() - startedAt < MIN_FILL_MS) {
      setStatus('تملأ الحقول على عجل؟ انتظر لحظة ثم أعد الإرسال.', 'error');
      return;
    }

    const name = FIELDS.name.el.value.trim();
    const email = FIELDS.email.el.value.trim();
    const subject = FIELDS.subject.el.value.trim();
    const message = FIELDS.message.el.value.trim();
    const mail = contactForm.dataset.email || 'yazn4business@gmail.com';
    const formEndpoint = 'https://flowform.to/' + encodeURIComponent(mail);

    const showFallback = () => {
      setStatus('تعذّر إرسال الرسالة الآن. يمكنك مراسلتي مباشرة على ' + mail, 'error');
    };

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.setAttribute('aria-busy', 'true');
    }
    contactForm.classList.add('is-sending');
    setStatus('جارٍ إرسال الرسالة…', '');

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? window.setTimeout(() => controller.abort(), 25000) : 0;

    try {
      const response = await fetch(formEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          name,
          email,
          subject,
          message,
          _subject: 'رسالة جديدة من الموقع — ' + subject,
          _gotcha: honeypot ? honeypot.value : '',
        }),
        signal: controller ? controller.signal : undefined,
      });
      let data = null;
      try { data = await response.json(); } catch (_) { data = null; }

      if (data && (data.success === true || String(data.success) === 'true')) {
        contactForm.reset();
        updateCount();
        Object.keys(FIELDS).forEach((key) => setInvalid(FIELDS[key], false));
        setStatus('تم إرسال رسالتك بنجاح — شكرًا لتواصلك، سأردّ عليك في أقرب فرصة.', 'success');
        return;
      }
      showFallback();
    } catch (_) {
      showFallback();
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.removeAttribute('aria-busy');
      }
      contactForm.classList.remove('is-sending');
    }
  });
}

/* ============================================================
   7) مشهد ASCII طولي — يملأ الواجهة (تغطية عمودية)
   المكوّن يرسم شبكة 192×108 خانة. نحسب حجم الخط من ارتفاع الواجهة
   حتى تغطي اللوحة كامل الارتفاع، وتُقصّ من الجوانب (المنارة على اليمين).
   ============================================================ */
const hero = document.querySelector('.hero');
const heroPin = document.querySelector('.hero__pin') || hero;
const heroArt = document.querySelector('.hero-art');
const asciiArt = document.querySelector('.hero-ascii');
if (hero && heroPin && heroArt && asciiArt) {
  const ROWS = 108;   /* صفوف القطعة */
  const CELL = 0.602; /* نسبة عرض الخانة إلى حجم الخط */
  let lastHeight = 0;
  let pending = 0;

  const fitAscii = () => {
    /* قياس اللوحة المثبّتة (شاشة واحدة) لا الحاوية الطويلة كلها */
    const height = heroPin.clientHeight || window.innerHeight;
    if (!height || Math.abs(height - lastHeight) < 1) return;
    lastHeight = height;
    /* size (px): ارتفاع الخانة = size × CELL، فـ size = height/(ROWS×CELL) */
    asciiArt.setAttribute('size', (height / (ROWS * CELL)).toFixed(3));
    /* عرض اللوحة = 192/108 × height — نثبته على المضيف لئلا تقصّه max-width */
    asciiArt.style.width = Math.round((192 / 108) * height) + 'px';
  };

  fitAscii();
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(fitAscii);
    }).observe(heroPin);
  } else {
    window.addEventListener('resize', fitAscii, { passive: true });
  }
}

/* تقدّم التمرير داخل هيرو المنارة (0 عند وصوله، 1 عند انتهاء التثبيت)
   يغذّي انزياح/تقريب خفيفاً في CSS عبر --hero-p. */
if (hero && heroPin && !reduceMotion) {
  let heroRaf = 0;
  const updateHeroProgress = () => {
    heroRaf = 0;
    const total = Math.max(1, hero.offsetHeight - heroPin.offsetHeight);
    const top = hero.getBoundingClientRect().top;
    const p = Math.min(1, Math.max(0, -top / total));
    hero.style.setProperty('--hero-p', p.toFixed(4));
  };
  const requestHeroProgress = () => {
    if (!heroRaf) heroRaf = requestAnimationFrame(updateHeroProgress);
  };
  window.addEventListener('scroll', requestHeroProgress, { passive: true });
  window.addEventListener('resize', requestHeroProgress, { passive: true });
  updateHeroProgress();
}

/* ============================================================
   7b) وقفة قصيرة عند بطاقة المنارة أثناء التمرير
   عندما يصل القارئ إلى الهيرو (تبدأ تثبيتته) نُبقيه عندها ثانية
   ونصفاً قبل أن يكمل نزوله إلى مشهد الكتاب — مرّة واحدة في كل
   نزول. من يجرّ عجلة الفأرة أو إصبعه للأعلى أثناء الوقفة يُترك
   ليعود فوراً بلا احتجاز، والاحتجاز لا يعمل في «تقليل الحركة».
   ============================================================ */
if (hero && heroPin && !reduceMotion) {
  const HERO_HOLD_MS = 1500;
  const heroLayoutTop = () => hero.getBoundingClientRect().top + window.scrollY;
  const heroPinSpan = () => Math.max(0, hero.offsetHeight - heroPin.offsetHeight);

  let heroArmed = window.scrollY < heroLayoutTop() - 80;
  let heroHeld = false;
  let heroHoldY = 0;
  let heroHoldTimer = 0;
  let heroPrevY = window.scrollY;
  let heroTouchY = 0;

  const startLenis = () => {
    if (window.lenis && typeof window.lenis.start === 'function') window.lenis.start();
  };
  const stopLenis = () => {
    if (window.lenis && typeof window.lenis.stop === 'function') window.lenis.stop();
  };

  const endHeroHold = () => {
    if (!heroHeld) return;
    heroHeld = false;
    window.clearTimeout(heroHoldTimer);
    document.documentElement.classList.remove('hero-holding');
    startLenis();
  };
  /* تراجع القارئ للأعلى أثناء الوقفة: نلغيها ونتركه يمرّ */
  const cancelHeroHold = () => {
    if (!heroHeld) return;
    heroHeld = false;
    window.clearTimeout(heroHoldTimer);
    heroArmed = false;
    document.documentElement.classList.remove('hero-holding');
    startLenis();
  };

  const beginHeroHold = (y) => {
    if (heroHeld) return;
    heroHeld = true;
    heroArmed = false;
    heroHoldY = Math.max(0, Math.round(y));
    document.documentElement.classList.add('hero-holding');
    stopLenis();
    if (Math.abs(window.scrollY - heroHoldY) > 1) window.scrollTo(0, heroHoldY);
    heroHoldTimer = window.setTimeout(endHeroHold, HERO_HOLD_MS);
  };

  const checkHeroHold = () => {
    const y = window.scrollY;
    const top = heroLayoutTop();
    const span = heroPinSpan();

    if (!heroArmed) {
      /* يُعاد التسليح فقط عندما يرجع القارئ فوق بداية الهيرو */
      if (!heroHeld && y < top - 160) heroArmed = true;
      heroPrevY = y;
      return;
    }

    if (heroHeld) {
      /* أي محاولة انزلاق متبقّية أثناء الوقفة تُردّ إلى موضعها */
      if (Math.abs(y - heroHoldY) > 1) window.scrollTo(0, heroHoldY);
      heroPrevY = y;
      return;
    }

    const crossed = heroPrevY < top - 2 && y >= top - 2;
    if (y >= top - 2 && y < top + span - 2) {
      /* داخل نافذة تثبيت الهيرو: نتوقّف هنا (أو عند أي تجاوز طفيف) */
      if (crossed || y <= top + 4) beginHeroHold(Math.min(y, top + span - 4));
    } else if (crossed && y >= top + span - 2) {
      /* قفزة كبيرة تجاوزت الهيرو كله: نعيده إلى بدايته ثم نتوقّف */
      beginHeroHold(top);
    }
    heroPrevY = window.scrollY;
  };

  window.addEventListener('scroll', checkHeroHold, { passive: true });

  /* أثناء الوقفة نمنع تمرير العجلة واللمس ولوحة المفاتيح للأسفل،
     ونسمح بالاتجاه المعاكس (للأعلى) فيلغي الوقفة فوراً. */
  window.addEventListener('wheel', (event) => {
    if (!heroHeld) return;
    if (event.deltaY < 0) { cancelHeroHold(); return; }
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
  }, { passive: false, capture: true });

  window.addEventListener('touchstart', (event) => {
    if (!event.touches || !event.touches.length) return;
    heroTouchY = event.touches[0].clientY;
  }, { passive: true, capture: true });

  window.addEventListener('touchmove', (event) => {
    if (!heroHeld) return;
    const currentY = event.touches && event.touches.length ? event.touches[0].clientY : heroTouchY;
    if (currentY - heroTouchY > 16) { cancelHeroHold(); return; }
    /* اللمسة التي أشعلت الوقفة قد تكون غير قابلة للإلغاء (المتصفح
       بدأ تمريرها)؛ نتجاهل تحذيره ونترك مراقب التمرير يردّها لمكانها */
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
  }, { passive: false, capture: true });

  window.addEventListener('keydown', (event) => {
    if (!heroHeld) return;
    if (event.key === 'ArrowUp' || event.key === 'PageUp' || event.key === 'Home') {
      cancelHeroHold();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'PageDown' || event.key === 'End' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
    }
  }, { capture: true });
}

/* ============================================================
   8) إخفاء/إظهار شريط التنقل عند التمرير (hide on scroll)
   - نزولاً: ينزل ويختفي (translateY + opacity)
   - صعوداً: يظهر من الأسفل إلى الأعلى
   - سلس via requestAnimationFrame + threshold 6px (تجنب الاهتزاز)

   استثناء واحد: أثناء أي مشهد تحريك كامل الشاشة — كتاب المقدمة،
   ومشهد الكتاب، وأي مشهد قادم — يبقى الشريط مخفياً في الاتجاهين.
   المشهد يعلن نفسه بـ data-scroll-effect ويكون حياً حين يحمل
   الصنف is-live، فلا يظهر الشريط فوقه أبداً أثناء عكس الحركة.
   وعند مغادرة آخر مشهد يعود الشريط ظاهراً فوراً (لا يبقى مخفياً
   من انتظار صعود القارئ)، ثم يستأنف سلوكه العادي.
   ============================================================ */
const bottomNav = document.querySelector('.bottom-nav');
if (bottomNav) {
  let lastY = window.scrollY;
  let ticking = false;
  let held = false;                 /* هل الشريط محتجز خلف مشهد؟ */

  const effects = [...document.querySelectorAll('[data-scroll-effect]')];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  /* في «تقليل الحركة» لا يوجد مشهد متحرك أصلاً، فلا يُحتجز الشريط:
     طبقة الفيلم تبقى is-live هناك لمجرد أنها تظهر وتتلاشى بالشفافية. */
  const anyEffectLive = () =>
    !reduceMotion.matches && effects.some((el) => el.classList.contains('is-live'));

  /* الاحتجاز: نخفي الشريط ونصفّر مرجع الاتجاه حتى لا يُقرأ
     فرقُ التمرير عند الخروج كأنه صعود فيظهر فجأة. وعند الخروج
     نُظهره مرة واحدة: مغادرة آخر مشهد تعني أن المقدمة انتهت،
     فلا يصحّ أن يبقى الشريط مخفياً بلا سبب. */
  const hold = (on) => {
    if (on === held) return;
    held = on;
    lastY = window.scrollY;
    if (on) bottomNav.classList.add('is-hidden');
    else bottomNav.classList.remove('is-hidden');
  };

  const updateNav = () => {
    ticking = false;
    const y = window.scrollY;

    if (anyEffectLive()) {
      hold(true);
      lastY = y;
      return;
    }
    hold(false);

    /* أعلى الصفحة: الشريط ظاهر دائماً، حتى لو وصل القارئ إليها
       بقفزة واحدة فلا يبقى مخفياً بلا سبب. */
    if (y <= 2) {
      bottomNav.classList.remove('is-hidden');
      lastY = y;
      return;
    }

    const delta = y - lastY;
    if (Math.abs(delta) > 6) {
      if (delta > 0 && y > 80) {
        bottomNav.classList.add('is-hidden');
      } else {
        bottomNav.classList.remove('is-hidden');
      }
      lastY = y;
    }
  };

  window.addEventListener('scroll', () => {
    if (!ticking) { requestAnimationFrame(updateNav); ticking = true; }
  }, { passive: true });

  /* المشهد قد يصبح حياً أو ساكناً دون حدث تمرير (وصول لنهاية
     الحركة، تغيّر حجم، تحميل في منتصف الصفحة): نراقب الصنف. */
  if ('MutationObserver' in window) {
    const observer = new MutationObserver(() => {
      if (anyEffectLive()) {
        held = true;
        lastY = window.scrollY;
        bottomNav.classList.add('is-hidden');
      } else {
        /* خرج المشهد دون حدث تمرير (نهاية الحركة): نعيد للشريط
           سلوكه الطبيعي فوراً، وupdateNav تتكفّل بأعلى الصفحة. */
        updateNav();
      }
    });
    effects.forEach((el) => observer.observe(el, { attributes: true, attributeFilter: ['class'] }));
  }

  window.addEventListener('load', updateNav);
  window.addEventListener('resize', updateNav, { passive: true });
  updateNav();
}

/* ============================================================
   10) GSAP + ScrollTrigger — ظهور الكلمات جانبيّاً من خلف قناع
   - يعمل فقط إذا تحمّلت GSAP بنجاح وفي غير وضع تقليل الحركة.
   - إذا تعذّر تحميل المكتبة نُزيل صنف js من <html> فتظهر العناوين
     بشكل عادي، ولا يتكسر الموقع عند انقطاع الاتصال.
   ============================================================ */
(function initGsapReveals(){
  const root = document.documentElement;
  const canAnimate = !reduceMotion && !!window.gsap && !!window.ScrollTrigger;

  if (!canAnimate) {
    root.classList.remove('js'); /* fallback: النصوص تظهر فوراً */
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  /* بناء الكلمات كعقد DOM آمنة عبر textContent — بلا innerHTML */
  const splitWords = (element) => {
    if (element.dataset.maskedRevealReady === 'true') return;
    const text = element.textContent.trim();
    element.setAttribute('aria-label', text); /* النص الكامل لقارئات الشاشة */
    const fragment = document.createDocumentFragment();
    text.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (!part.trim()) {
        fragment.appendChild(document.createTextNode(part)); /* المسافات كما هي */
        return;
      }
      const mask = document.createElement('span');
      mask.className = 'word-mask';
      mask.setAttribute('aria-hidden', 'true');
      const word = document.createElement('span');
      word.className = 'word';
      word.textContent = part;
      mask.appendChild(word);
      fragment.appendChild(mask);
    });
    element.replaceChildren(fragment);
    element.dataset.maskedRevealReady = 'true';
    element.classList.add('is-split');
  };

  document.querySelectorAll('[data-masked-reveal]').forEach((element) => {
    splitWords(element);
    const words = element.querySelectorAll('.word');
    if (!words.length) return;

    gsap.set(element, { autoAlpha: 1 });
    /* ظهور جانبي: كل كلمة تنزلق من الجانب (RTL: من اليمين) داخل
       قناعها الأفقي؛ x:0 صريح حتى لا تبقى إزاحة من CSS سابقة */
    gsap.fromTo(words,
      { xPercent: 110, x: 0 },
      {
        xPercent: 0,
        duration: 0.9,
        ease: 'power3.out',
        stagger: 0.03,
        scrollTrigger: { trigger: element, start: 'top 82%', once: true }
      }
    );
  });

  /* إعادة حساب مواضع التريجر بعد تحميل الخطوط وتغيّر ارتفاع العناوين */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => ScrollTrigger.refresh());
  }
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
})();

/* ============================================================
   11) Animation on Scroll — IntersectionObserver + keyframes
   من مهارة animation-on-scroll (بدون Tailwind):
   - الشكل: opacity + translateY(30px) + blur(8px) → 0
   - المدة: 0.8s ease-out، تأخير 0.1s، تشغيل مرة واحدة فقط
   - الزناد: threshold 0.2 / rootMargin 0px 0px -10% 0px
   ============================================================ */
(function initAnimationOnScroll(){
  /* حقن حالتي paused/running من JS: إذا لم يعمل JS → لا إخفاء للمحتوى */
  const style = document.createElement('style');
  style.textContent = `
    .animate-on-scroll{animation-play-state:paused!important}
    .animate-on-scroll.animate{animation-play-state:running!important}
  `;
  document.head.appendChild(style);

  const once = true;

  if (!window.__inViewIO){
    window.__inViewIO = new IntersectionObserver((entries)=>{
      entries.forEach((entry)=>{
        if (entry.isIntersecting){
          entry.target.classList.add('animate');
          if (once) window.__inViewIO.unobserve(entry.target);
        }
      });
    },{threshold:0.2,rootMargin:'0px 0px -10% 0px'});
  }

  window.initInViewAnimations = function(selector='.animate-on-scroll'){
    document.querySelectorAll(selector).forEach((el)=>window.__inViewIO.observe(el));
  };

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded',()=>window.initInViewAnimations());
  } else {
    window.initInViewAnimations();
  }
})();