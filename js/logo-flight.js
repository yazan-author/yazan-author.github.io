/* ============================================================
   رحلة الشعار — من الهيدر إلى صورة النبذة
   ------------------------------------------------------------
   عند الضغط على «النبذة» ترفع js/app.js رايةً في sessionStorage،
   فتقرأها هذه الصفحة مرة واحدة وتنفّذ:
   ١) الشعار يبهت ويختفي من شريط الهيدر، وتتبخّر معه كبسولة الزجاج
      التي كانت تحمله.
   ٢) نسخة مطابقة تظهر في مكانه نفسه (تسليم بلا وميض)، ثم تهبط
      وتكبر حتى مركز الصورة — وهي تتتبّع موضع الصورة كل إطار لأن
      الصورة تنزلق ٣٤px أثناء ظهورها الأول.
   ٣) عند الوصول يُكشف شعار الصورة الثابت (كان مخفياً طوال الرحلة)
      ويُرفع الشعار الطائر بعد إطار رسم — بلا أي قفزة بصرية.
   الشعار موجود في الإطار دائماً، فيراه من يفتح النبذة مباشرة أو
   يحدّث الصفحة. الراية تُمسح فور قراءتها فلا تتكرّر الرحلة.

   وبلا راية — تحديث الصفحة أو الوصول إليها مباشرة — لا رحلة، فالشعار
   في الإطار سلفاً، لكن الهيدر يُغلق بالحركة نفسها: الشعار يبهت ثم تنطبق
   الكبسولة من طرفيها. فحالة النبذة واحدة كيفما وصلت.
   ومع تقليل الحركة تُطبَّق الحالة النهائية فوراً بلا حركة.
   ============================================================ */
(() => {
  const KEY = 'yazn:logo-flight';

  let armed = false;
  try {
    armed = sessionStorage.getItem(KEY) === '1';
    if (armed) sessionStorage.removeItem(KEY);
  } catch (_) {
    /* التخزين محجوب: نكتفي بإغلاق الهيدر */
  }

  const logo = document.querySelector('.site-head .brand-logo');
  const avatar = document.querySelector('.avatar');
  const avatarLogo = avatar && avatar.querySelector('.avatar__logo');
  if (!logo || !avatar) return;

  /* كبسولة الزجاج حول الشعار: تتبخّر معه، إذ لم يبقَ فيها ما يُعرض */
  const pill = logo.closest('.brand');

  const SHARE = 0.54; /* حجم الشعار داخل الصورة — مطابق لـ .avatar__logo */
  const SRC = logo.currentSrc || logo.src;

  /* الحالة النهائية بلا حركة: لا شعار في الشريط ولا كبسولة */
  const hideHeader = () => {
    logo.style.transition = 'none';
    logo.style.visibility = 'hidden';
    if (pill) pill.style.visibility = 'hidden';
  };

  /* إغلاق الهيدر: الشعار يبهت أولاً، ثم تُغلق كبسولة الزجاج من طرفيها
     (يمين ويسار) نحو المركز، إذ لم يبقَ فيها ما يُعرض. */
  const closeHeader = (delay) => {
    const run = () => {
      logo.style.transition = 'opacity 240ms var(--ease)';
      logo.style.opacity = '0';
      if (pill) {
        pill.style.transformOrigin = '50% 50%';
        pill.style.willChange = 'transform,opacity';
        /* الظل لا يُقاس مع الانطباق: كبسولة بعرض يقارب الصفر يبقى لها
           ظلٌّ شعاعه 30px، فيُرسم خط رأسي ضبابي فوق الشاشة وتحت الكبسولة.
           لذلك يتلاشى الظل وحدوده الداخلية مع انطباقها. */
        pill.style.transition =
          'transform 520ms cubic-bezier(.62,0,.2,1) 250ms, ' +
          'opacity 200ms linear 640ms, box-shadow 300ms linear 500ms';
        pill.style.boxShadow =
          'inset 0 0 0 rgb(255 255 255 / 0), inset 0 0 0 rgb(255 255 255 / 0), ' +
          'inset 0 0 0 rgb(255 255 255 / 0), 0 0 0 rgb(0 0 0 / 0)';
        pill.style.transform = 'scaleX(0)';
        pill.style.opacity = '0';
      }
      /* بعد اكتمال الانطباق: لا يبقى في الشريط ما يُرسم أو يلتقط نقراً */
      window.setTimeout(() => {
        logo.style.visibility = 'hidden';
        if (pill) pill.style.visibility = 'hidden';
      }, 1100);
    };
    if (delay > 0) window.setTimeout(run, delay);
    else run();
  };

  /* الحالة النهائية: الشعار داخل الإطار */
  const land = () => {
    if (avatarLogo) {
      avatarLogo.style.opacity = '1';
      return;
    }
    const img = document.createElement('img');
    img.className = 'avatar__logo';
    img.src = SRC;
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    avatar.appendChild(img);
  };

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    hideHeader();
    return;
  }

  /* بلا راية: تحديث الصفحة أو الوصول المباشر. الشعار في الإطار سلفاً،
     فلا رحلة — لكن الهيدر يُغلق بالحركة نفسها بعد لحظة من ظهور الصفحة. */
  if (!armed) {
    closeHeader(200);
    return;
  }

  const start = logo.getBoundingClientRect();
  const first = avatar.getBoundingClientRect();
  /* الصورة خارج الشاشة (نافذة قصيرة أو تمرير محفوظ): لا رحلة،
     لكن الشريط يُغلق لتبقى حالة الصفحة هي نفسها. */
  if (first.bottom <= 0 || first.top >= window.innerHeight) {
    closeHeader(0);
    return;
  }

  /* مقاس الشعار النهائي (مربّع) — يُحسب مرة واحدة */
  const box = Math.min(first.width, first.height) * SHARE;

  /* الشعار الثابت ينتظر في الإطار: يظهر فقط لحظة الوصول */
  if (avatarLogo) avatarLogo.style.opacity = '0';

  const flyer = document.createElement('img');
  flyer.className = 'logo-flight';
  flyer.src = SRC;
  flyer.alt = '';
  flyer.setAttribute('aria-hidden', 'true');
  flyer.style.width = box + 'px';
  flyer.style.height = box + 'px';
  document.body.appendChild(flyer);

  /* نقطة البداية: مركز شعار الهيدر، بالمقاس المرئي نفسه */
  const sx = start.left + start.width / 2;
  const sy = start.top + start.height / 2;
  const place = (x, y, s) => {
    flyer.style.transform =
      `translate3d(${x - box / 2}px,${y - box / 2}px,0) scale(${s})`;
  };
  place(sx, sy, start.width / box);

  /* fade out من الهيدر — الشعار أولاً، ثم تُغلق كبسولة الزجاج
     من طرفيها (يمين ويسار) نحو المركز، إذ لم يبقَ فيها ما يُعرض. */
  closeHeader(0);

  const DURATION = 780; /* مدة الهبوط */
  const DELAY = 40;
  const FADE_IN = 0.22; /* نسبة الرحلة التي يكتمل فيها ظهور الشعار */

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  /* بداية هادئة، ثم هبوط، ثم استقرار ناعم في الإطار */
  const ease = (p) =>
    p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

  let startedAt = 0;
  let finished = false;

  const frame = (now) => {
    if (finished) return;
    if (!startedAt) startedAt = now;

    const p = clamp01((now - startedAt - DELAY) / DURATION);
    const e = ease(p);

    /* الصورة تتحرّك مع ظهورها المنزلق — نتبّعها كل إطار */
    const rect = avatar.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const x = sx + (cx - sx) * e;
    const y = sy + (cy - sy) * e;
    const scale = (start.width + (box - start.width) * e) / box;

    place(x, y, scale);
    flyer.style.opacity = String(clamp01(p / FADE_IN));

    if (p < 1) {
      requestAnimationFrame(frame);
      return;
    }

    /* الوصول: نكشف الشعار الثابت أولاً ثم نرفع الطائر بعد إطار رسم */
    finished = true;
    land();
    requestAnimationFrame(() => {
      flyer.remove();
      logo.style.visibility = 'hidden';
      if (pill) pill.style.visibility = 'hidden';
    });
  };

  requestAnimationFrame(frame);
})();
