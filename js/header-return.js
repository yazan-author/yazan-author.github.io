/* ============================================================
   عودة الهيدر — النسخة المعكوسة من إغلاق النبذة
   ------------------------------------------------------------
   حالة النبذة: الشعار يبهت، ثم تنطبق كبسولة الزجاج من طرفيها نحو
   المركز (scaleX) وتتلاشى، فيغيب الشريط تماماً.
   هنا نعكس الخط نفسه بالترتيب المعاكس وبالمدد المعاكسة:

     الإغلاق (٠ms):   الشعار يبهت ٠→٢٤٠
                      الكبسولة تنطبق ٢٥٠→٧٧٠
                      الظل يتلاشى ٥٠٠→٨٠٠
                      الكبسولة تتلاشى ٦٤٠→٨٤٠

     الفتح (٠ms):     الكبسولة تظهر ٠→٢٠٠
                      الظل يعود ٤٠→٣٤٠
                      الكبسولة تتفتّح ٧٠→٥٩٠
                      الشعار يعود ٦٠٠→٨٤٠

   تُنفَّذ بـ scaleX كما في الإغلاق، لا بـ clip-path، فتبدو الحركة
   هي نفسها معكوسةً حرفياً: الكبسولة تنبسط من نقطة في منتصفها نحو
   الجهتين، ومحتوى الزجاج يتمدّد معها.
   تعمل مرّة واحدة عند الوصول من النبذة: الراية تُرفع في js/app.js
   عند الخروج من bio.html وتُقرأ وتُمسح هنا.
   ============================================================ */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('logo-return')) return;

  const pill = document.querySelector('.site-head .brand');
  const logo = document.querySelector('.site-head .brand-logo');

  /* في كل مسار غير الحركة يعود الهيدر لحالته الطبيعية */
  const done = () => root.classList.remove('logo-return');

  if (!pill || !logo) {
    done();
    return;
  }

  try {
    sessionStorage.removeItem('yazn:logo-return');
  } catch (_) {
    /* التخزين محجوب: لا يهمّ، الراية لم تُقرأ إلا هنا */
  }

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    done();
    return;
  }

  const baseShadow = getComputedStyle(pill).boxShadow;
  const zeroShadow =
    'inset 0 0 0 rgb(255 255 255 / 0), inset 0 0 0 rgb(255 255 255 / 0), ' +
    'inset 0 0 0 rgb(255 255 255 / 0), 0 0 0 rgb(0 0 0 / 0)';

  /* الحالة الابتدائية: نهاية الإغلاق نفسها — كبسولة مضغوطة ومختفية
     وشعار غائب. الصفحة تصل إليها من الرسم الأول (قاعدة html.logo-return). */
  pill.style.transition = 'none';
  pill.style.transformOrigin = '50% 50%';
  pill.style.willChange = 'transform, opacity';
  pill.style.transform = 'scaleX(0)';
  pill.style.opacity = '0';
  pill.style.boxShadow = zeroShadow;
  logo.style.transition = 'none';
  logo.style.opacity = '0';

  void pill.offsetWidth; /* إجبار اعتماد الحالة الابتدائية */

  /* الفتح: نفس الخط الزمني معكوساً */
  pill.style.transition =
    'opacity 200ms linear 0ms, ' +
    'transform 520ms cubic-bezier(.8,0,.38,1) 70ms, ' +
    'box-shadow 300ms linear 40ms';
  pill.style.opacity = '1';
  pill.style.transform = 'scaleX(1)';
  pill.style.boxShadow = baseShadow;

  /* الشعار يعود بعد أن تكتمل الكبسولة — آخر خطوة في الإغلاق أولاً هنا */
  logo.style.transition = 'opacity 240ms var(--ease) 600ms';
  logo.style.opacity = '1';

  /* بعد أن تنتهي الحركة: تُرفع القاعدة فلا يبقى للهيدر حالتان */
  done();

  /* تنظيف كامل بعد الاستقرار: لا أثر للأنماط السطرية */
  window.setTimeout(() => {
    pill.style.transition = '';
    pill.style.transform = '';
    pill.style.transformOrigin = '';
    pill.style.willChange = '';
    pill.style.opacity = '';
    pill.style.boxShadow = '';
    logo.style.transition = '';
    logo.style.opacity = '';
  }, 940);
})();
