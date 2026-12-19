/* ============================================================
   حراسة لوحة ASCII في الواجهة
   ------------------------------------------------------------
   · لا تُكشف اللوحة إلا بعد أن يرسم المحرّك إطاره الأول فعلاً،
     فلا تظهر مساحة فارغة ثم «يقفز» الرسم عليها.
   · عند العودة إلى الصفحة من صفحة أخرى أو من تبويب آخر، قد
     يوقف المتصفح حلقة الرسم (bfcache أو إخفاء التبويب). نقارن
     إطارين صغيرين؛ إن تطابقا فالحلقة جامدة فنعيد تشغيلها.
   ============================================================ */
(() => {
  const host = document.querySelector('.hero-art');
  const el   = document.querySelector('ascii-art');
  if (!host || !el) return;

  const canvas = () => (el.shadowRoot && el.shadowRoot.querySelector('canvas')) || null;
  const reveal = () => host.classList.add('is-ascii-ready');

  /* --- أول إطار: المحرّك يرسم قبل أول rAF، فوجود لوحة بأبعاد = جاهزية --- */
  let tries = 0;
  (function waitPaint(){
    const cv = canvas();
    if (cv && cv.width > 0) return reveal();
    /* شبكة بطيئة أو ملف مفقود: لا نُبقي اللوحة مخفية إلى الأبد */
    if (++tries > 240) return reveal();
    requestAnimationFrame(waitPaint);
  })();

  /* --- بصمة 16×16: رخيصة، تكشف إن كانت الحلقة ترسم أم لا --- */
  let off = null;
  let octx = null;
  function sig(){
    const cv = canvas();
    if (!cv || !cv.width) return null;
    if (!off){
      off  = document.createElement('canvas');
      off.width = off.height = 16;
      octx = off.getContext('2d', { willReadFrequently: true });
    }
    /* لا بدّ من محو اللوحة الصغيرة قبل كل رسم: drawImage يرسم فوق
       الإطار السابق لا مكانه، فتبدو البصمة متغيّرة أبداً ولو كانت
       اللوحة جامدة — وبذلك يفشل كشف الجمود. */
    octx.clearRect(0, 0, 16, 16);
    octx.drawImage(cv, 0, 0, 16, 16);
    const d = octx.getImageData(0, 0, 16, 16).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
    return h;
  }

  function restart(){
    if (typeof el.start === 'function'){
      try { el.start(); } catch (e) {}
    }
  }

  function ensureLive(){
    if (document.hidden) return;
    const a = sig();
    if (a === null){ restart(); return; }   /* لا لوحة بعد: أعد المحاولة */
    setTimeout(() => {
      if (document.hidden) return;
      if (sig() === a) restart();           /* الإطار نفسه مرتين: متوقفة */
      reveal();
    }, 400);
  }

  /* bfcache يعيد الصفحة كما هي؛ visibilitychange يعالج تبديل التبويبات */
  addEventListener('pageshow', (e) => { if (e.persisted) ensureLive(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ensureLive(); });
})();
