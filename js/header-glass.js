/* ============================================================
   الهيدر الزجاجي — الانكسار + حركة الاختفاء
   ------------------------------------------------------------
   ١) خريطة إزاحة SVG على قياس الشريط نفسه، تُبنى مرة وتُعاد
      عند تغيّر الحجم أو أنصاف الأقطار (ResizeObserver). الانكسار
      في كروم فقط، وغير ذلك يبقى الزجاج الأساسي (blur + rims).
   ٢) الهيدر يثبت أثناء التمرير (CSS)، ويغيب في حالتين:
      - خلف أي مشهد data-scroll-effect حي (is-held).
      - عند الرجوع للأعلى، فينسحب كاملاً فوق الشاشة (is-away)،
        ويعود بالنزول — مثل شريط التنقل لكن في الاتجاه المعاكس.
   ============================================================ */
(() => {
  const brand = document.querySelector('.site-head .brand');
  const map = document.getElementById('lg-map');
  const displacement = document.querySelector('#lg-refract feDisplacementMap');
  const head = document.querySelector('.site-head');

  /* ---------- ١) الانكسار ---------- */
  const isChromium =
    navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium') ?? false;

  /* المحرّكات البرمجية (SwiftShader/llvmpipe) وبلا WebGL: فلتر الانكسار
     نفسه يُحسب على المعالج، وأول رسم لخريطته كان يكلّف ثوانٍ على هذه
     الأجهزة. الزجاج الأساسي (blur + rims) يبقى كما هو. */
  const softwareGL = (() => {
    if (typeof window.__softGL === 'boolean') return window.__softGL;
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      const soft = /swiftshader|llvmpipe|software|basic render|mesa offscreen/i.test(name);
      window.__softGL = soft;
      return soft;
    } catch (e) {
      return true;
    }
  })();

  if (brand && map && displacement && isChromium && !softwareGL) {
    /* Signed distance to a rounded rectangle with a radius per corner.
       The header is flush with the top edge (square top corners), so the
       map must follow the real CSS radii instead of one uniform value. */
    const makeDisplacementMap = (w, h, radii, bezel) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      const img = ctx.createImageData(w, h);

      const sdf = (x, y) => {
        const qx = x - w / 2;
        const qy = y - h / 2;
        const r = qx > 0
          ? (qy > 0 ? radii.br : radii.tr)
          : (qy > 0 ? radii.bl : radii.tl);
        const dx = Math.abs(qx) - (w / 2 - r);
        const dy = Math.abs(qy) - (h / 2 - r);
        return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
      };

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const inset = -sdf(x, y); // distance in from the edge
          let dx = 0;
          let dy = 0;
          if (inset > 0 && inset < bezel) {
            const nx = sdf(x + 1, y) - sdf(x - 1, y); // gradient points outward
            const ny = sdf(x, y + 1) - sdf(x, y - 1);
            const len = Math.hypot(nx, ny) || 1;
            const t = 1 - inset / bezel; // 1 at the rim, 0 where the flat top starts
            const strength = t * t;
            dx = (-nx / len) * strength; // sample toward the center near the rim
            dy = (-ny / len) * strength;
          }
          const i = (y * w + x) * 4;
          img.data[i] = 128 + dx * 127;
          img.data[i + 1] = 128 + dy * 127;
          img.data[i + 2] = 128;
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return canvas.toDataURL();
    };

    let lastKey = '';
    const buildMap = () => {
      /* القياس من التخطيط لا من الشاشة: الكبسولة قد تكون مضغوطة
         بـ scaleX(0) لحظة التحميل (عودة الهيدر)، وقياس الشاشة
         عندها صفر فتضيع خريطة الانكسار نهائياً. */
      const width = brand.offsetWidth;
      const height = brand.offsetHeight;
      const w = Math.round(width);
      const h = Math.round(height);
      if (!w || !h) return;

      const min = Math.min(w, h);
      const cap = min / 2;
      const cs = getComputedStyle(brand);
      const toPx = (v) => {
        const n = parseFloat(v);
        return Number.isFinite(n) ? n : 0;
      };
      const radii = {
        tl: Math.min(cap, toPx(cs.borderTopLeftRadius)),
        tr: Math.min(cap, toPx(cs.borderTopRightRadius)),
        br: Math.min(cap, toPx(cs.borderBottomRightRadius)),
        bl: Math.min(cap, toPx(cs.borderBottomLeftRadius)),
      };

      const key = w + 'x' + h + ':' + radii.tl + ',' + radii.tr + ',' + radii.br + ',' + radii.bl;
      if (key === lastKey) return;
      lastKey = key;

      const bezel = Math.min(24, min * 0.34);
      /* الإزاحة على قياس الكبسولة: لا تنفع ٦٠px على كبسولة بعرض ٩٠ */
      const scale = Math.max(12, Math.min(60, Math.round(min * 0.32)));

      map.setAttribute('width', w);
      map.setAttribute('height', h);
      map.setAttribute('href', makeDisplacementMap(w, h, radii, bezel));
      displacement.setAttribute('scale', scale);
      brand.classList.add('is-refracting');
    };

    buildMap();
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(buildMap);
      ro.observe(brand);
    } else {
      window.addEventListener('resize', buildMap, { passive: true });
    }
    window.addEventListener('load', buildMap);
    document.fonts?.ready.then(buildMap).catch(() => {});
  }

  /* ---------- ٢) الغياب: خلف المشاهد + عند الرجوع للأعلى ----------
     - المشهد الحي: is-held (تلاشٍ خفيف) كما كان.
     - الرفع للأعلى: is-away (ينسحب كاملاً فوق الشاشة بسلاسة، مثل شريط
       التنقل لكنه يختفي عند الصعود ويظهر عند النزول).
     - تقليل الحركة: لا احتجاز خلف المشاهد (لا مشهد متحرك أصلاً). */
  if (head) {
    const effects = [...document.querySelectorAll('[data-scroll-effect]')];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    /* كل مشهد يعلن كم يغطّي الشاشة في data-effect-cover (٠..١).
       لا نُغيّب الهيدر بمجرّد بدء تقدّمه — حينها لا يزال كل شيء
       كما هو — بل حين تصير التغطية مرئية فعلاً. المشهد الذي لا
       يعلن شيئاً يُحسب مغطّياً بالكامل (السلوك الافتراضي). */
    const coverOf = (el) => {
      const v = parseFloat(el.dataset.effectCover);
      return Number.isFinite(v) ? v : 1;
    };

    let lastY = window.scrollY;
    let away = false; /* مخفي لأن القارئ يرجع للأعلى */
    let ticking = false;

    const paint = () => {
      const live =
        !reduce.matches &&
        effects.some(
          (el) => el.classList.contains('is-live') && coverOf(el) > 0.1
        );
      head.classList.toggle('is-held', live);
      head.classList.toggle('is-away', away && !live);
    };

    window.addEventListener(
      'scroll',
      () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          const y = window.scrollY;
          const delta = y - lastY;
          /* ٦px عتبة صغيرة تتجنّب الاهتزاز مع ارتداد التمرير على الهاتف */
          if (Math.abs(delta) > 6) {
            away = delta < 0; /* رفع للأعلى = يختفي، نزول = يعود */
            lastY = y;
          }
          /* أعلى الصفحة (بداية الموقع): يعود الهيدر دائماً —
             لا يبقى منسحباً فوق الشاشة بعد الوصول للبداية */
          if (y <= 8) away = false;
          paint();
        });
      },
      { passive: true }
    );

    if (effects.length && 'MutationObserver' in window) {
      const observer = new MutationObserver(() => {
        /* المشهد يعلن تغطّيته باستمرار — نكتفي بإعادة الطلاء ولا نلمس
           مرجع الاتجاه (lastY)، وإلا التهم تحديثُ المشهد فرقَ التمرير
           فلا يُقرأ الرفع/النزول إطلاقاً. */
        paint();
      });
      effects.forEach((el) =>
        observer.observe(el, {
          attributes: true,
          attributeFilter: ['class', 'data-effect-cover'],
        })
      );
    }

    reduce.addEventListener?.('change', paint);
    window.addEventListener('load', () => {
      lastY = window.scrollY;
      paint();
    });
    paint();
  }
})();
