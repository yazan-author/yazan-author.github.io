/* ============================================================
   توسيط هيرو الرئيسية بين الهيدر وشريط التنقل
   ------------------------------------------------------------
   الهيدر يجري في التخطيط (sticky) فيبدأ الهيرو تحته بلا فجوة،
   بينما الشريط السفلي ثابت (fixed) وتحت الهيرو فجوة. النتيجة أن
   الهيرو كان ملتصقاً بالهيدر ونازلاً نحو الأعلى عن منتصف المساحة.

   هنا نقيس المساحة الحرة بين أسفل الهيدر وأعلى الشريط الساكن،
   ونضع نصفها كهامش أعلى للهيرو، فيتساوى الفراغ فوقه وتحته.

   - نستخدم موضع الشريط الساكن لا موضعه بعد transform: الشريط قد
     يكون is-hidden خلف مشهد في لحظة القياس، وارتفاعه وإزاحته
     السفلية لا يتأثران بالصنف.
   - يعاد الحساب عند تغيير الحجم وبعد تحميل الخطوط.
   - بلا JS يبقى التخطيط كما كان، فلا يتكسر شيء.
   ============================================================ */
(() => {
  const hero = document.querySelector('.hero');
  if (!hero) return;

  const head = document.querySelector('.site-head');
  const nav = document.querySelector('.bottom-nav');
  if (!head || !nav) return;

  /* آخر قيمة طُبّقت — لا نطلق حدث resize إلا عند تغيّر فعلي،
     حتى تعيد مشاهد الكتاب وفيلم الزهرة قياس مواضعها بعد التوسيط */
  let applied = -1;

  const place = () => {
    /* الإزاحة السفلية للشريط كما يحسبها المتصفح (تشمل safe-area) */
    const navBottom = parseFloat(getComputedStyle(nav).bottom) || 0;

    /* أعلى الشريط في وضعه الساكن، بلا نظر إلى transform الإخفاء */
    const navTop = document.documentElement.clientHeight - navBottom - nav.offsetHeight;

    /* الفراغ الكلي حول الهيرو، ونصفه من فوق ونصفه من تحت */
    const slack = navTop - head.offsetHeight - hero.offsetHeight;
    const margin = Math.max(0, slack / 2);

    hero.style.marginTop = margin + 'px';

    if (Math.abs(margin - applied) > 0.5) {
      const first = applied < 0;
      applied = margin;
      /* بعد أول تطبيق وعند تغيّر القياس، نبلّغ المشاهد بمواضعها الجديدة */
      if (!first) window.dispatchEvent(new Event('resize'));
    }
  };

  place();
  window.addEventListener('resize', place, { passive: true });
  window.addEventListener('load', place);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(place).catch(() => {});
  }
})();
