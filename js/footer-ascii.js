/* ============================================================
   خلفية الفوتر — «مهرجان فوانيس النهر»
   مشهد ASCII متحرك من ascii-magic (رخصة MIT)، منسوخ محلياً بلا
   وحدات ES وبلا أي طلب شبكة، فيعمل من file:// أيضاً:
   https://www.ascii-magic.com/ascii/river-lantern-festival
   المشهد يُحسب مرة واحدة كنصف-تون نقطي (dots) ويُرسم على كانفس.
   يتوقّف خارج الشاشة، ويظهر كإطار ثابت مع «تقليل الحركة».
   ============================================================ */
(function () {
  'use strict';

  /* ---------- أدوات مشتركة (من ascii-magic/lib/kit.js — MIT) ---------- */
  var KEYS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function clamp(v, a, b) {
    if (a === undefined) a = 0;
    if (b === undefined) b = 1;
    return v < a ? a : v > b ? b : v;
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  /* مولّد أرقام شبه عشوائي ثابت (mulberry32) */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise2(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = smooth(x - xi), yf = smooth(y - yi);
    var a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
    var c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
    return lerp(lerp(a, b, xf), lerp(c, d, xf), yf);
  }

  /* ---------- المشهد (river-lantern-festival — ascii-magic) ----------
     سماء ليلية، بلدة بعيدة بمئذنة/معبد، نهر، جسر مقوّس، وناس عليه.
     كل إطار يضيف الفوانيس الصاعدة، انعكاساتها، وعوّامات النهر. */
  var W = 192, H = 108;
  var hex = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); };
  var mix = function (a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };

  var ANCHORS = [
    ['#1c2258', '#2c3470', '#463c7c', '#62487e', '#7e5880', 8],
    ['#a8607a', '#c87870', 2],
    ['#0a0a18', '#141428', '#20203a', 3],
    ['#1a2650', '#24325e', '#30406e', '#3e4e7c', 4],
    ['#c04a20', '#e07030', '#f89a40', '#ffc060', '#ffe4a0', '#fff6dc', 7],
    ['#7a4448', '#a85a44', 2],
    ['#4a3a78', '#5c4a8a', 2]
  ];
  var PAL = [];
  (function () {
    for (var n = 0; n < ANCHORS.length; n++) {
      var a = ANCHORS[n];
      var count = a[a.length - 1], cs = a.slice(0, -1).map(hex);
      for (var i = 0; i < count; i++) {
        var t = (i / Math.max(1, count - 1)) * (cs.length - 1);
        var k = Math.min(cs.length - 2, Math.floor(t));
        PAL.push(cs.length === 1 ? cs[0] : mix(cs[k], cs[k + 1], t - k));
      }
    }
  })();
  var toHex = function (c) {
    return '#' + c.map(function (v) {
      return Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
    }).join('');
  };

  var LUM = PAL.map(function (c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; });
  var LEVELS = '▁▂▃▄▅▆▇█';
  var SKY = 1, TOWN = 2, WATER = 3, BRIDGE = 4;

  var C = {};
  (function () {
    var src = {
      s0: '#1c2258', s1: '#2c3470', s2: '#463c7c', s3: '#62487e', s4: '#7e5880', warm: '#a8607a', warm2: '#c87870',
      ink: '#0a0a18', ink2: '#141428', ink3: '#20203a', w0: '#1a2650', w1: '#24325e', w2: '#30406e', w3: '#3e4e7c',
      l0: '#c04a20', l1: '#e07030', l2: '#f89a40', l3: '#ffc060', l4: '#ffe4a0', l5: '#fff6dc', r0: '#7a4448', r1: '#a85a44', town: '#4a3a78', town2: '#5c4a8a'
    };
    for (var k in src) C[k] = hex(src[k]);
  })();

  var HOR = 60;
  var deckY = function (x) { return 66 - 22 * Math.sin(Math.PI * clamp((x - 14) / 164)); };

  function create() {
    var rgb = new Float32Array(W * H * 3), mask = new Uint8Array(W * H);
    var put = function (x, y, c, m) {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      var i = y * W + x;
      rgb[i * 3] = c[0]; rgb[i * 3 + 1] = c[1]; rgb[i * 3 + 2] = c[2];
      mask[i] = m;
    };

    /* 1. سماء الليل، تدفأ نحو الأفق من البلدة والفوانيس */
    for (var y = 0; y < HOR; y++) for (var x = 0; x < W; x++) {
      var v = y / HOR;
      var c = v < 0.5 ? mix(C.s0, C.s2, v / 0.5) : mix(C.s2, C.s4, (v - 0.5) / 0.5);
      put(x, y, mix(c, C.warm, clamp(1 - Math.hypot(x - 96, (y - 46) * 1.6) / 70) * 0.35), SKY);
    }
    /* 2. بلدة بعيدة: أسطح، معبد، نوافذ مضاءة */
    var R = rng(9), windows = [];
    for (var bx = 0; bx < W;) {
      var bw = 6 + Math.floor(R() * 10), bh = 3 + Math.floor(R() * 6);
      for (var yy = HOR - bh; yy < HOR; yy++) for (var xx = bx; xx < bx + bw; xx++) put(xx, yy, C.town, TOWN);
      for (var x2 = bx - 1; x2 <= bx + bw; x2++) put(x2, HOR - bh - 1, C.town2, TOWN);
      for (var kk = 0; kk < 3; kk++) if (R() > 0.4) {
        var wx = bx + 1 + Math.floor(R() * (bw - 2)), wy = HOR - bh + 1 + Math.floor(R() * (bh - 2));
        put(wx, wy, C.l3, TOWN); windows.push([wx, wy]);
      }
      bx += bw + Math.floor(R() * 3);
    }
    for (var y3 = HOR - 5; y3 < HOR; y3++) for (var x3 = 0; x3 < W; x3++) put(x3, y3, C.town, TOWN);
    /* معبد من خمس طبقات على الضفة اليسرى */
    var PX = 34;
    for (var k4 = 0; k4 < 5; k4++) {
      var base = HOR - 6 - k4 * 6, hw = 9 - k4 * 1.5;
      for (var y4 = base - 3; y4 < base; y4++) for (var x4 = Math.floor(PX - hw + 2); x4 <= PX + hw - 2; x4++) put(x4, y4, C.town, TOWN);
      for (var x5 = Math.floor(PX - hw - 1); x5 <= PX + hw + 1; x5++) put(x5, base, C.town2, TOWN);
      put(PX - hw - 2, base - 1, C.town2, TOWN); put(PX + hw + 2, base - 1, C.town2, TOWN);
      put(PX, base - 2, C.l3, TOWN);
    }
    for (var y5 = HOR - 6 - 4 * 6 - 9; y5 < HOR - 6 - 4 * 6 - 3; y5++) put(PX, y5, C.town2, TOWN);
    for (var y6 = HOR - 6; y6 < HOR; y6++) for (var x6 = PX - 8; x6 <= PX + 8; x6++) put(x6, y6, C.town, TOWN);
    /* 3. النهر وانعكاس أضواء البلدة */
    for (var y7 = HOR; y7 < H; y7++) for (var x7 = 0; x7 < W; x7++) {
      var v7 = (y7 - HOR) / (H - HOR);
      put(x7, y7, mix(C.w2, C.w0, v7), WATER);
    }
    for (var wi = 0; wi < windows.length; wi++) {
      var wx2 = windows[wi][0], wy2 = windows[wi][1];
      for (var y8 = HOR + (HOR - wy2); y8 < HOR + (HOR - wy2) + 6; y8++) {
        if (noise2(wx2, y8 / 2, 4) > 0.35) put(wx2, y8, C.r1, WATER);
      }
    }
    /* 4. الجسر المقوّس وفتحته وانعكاسه */
    var archY = function (x) { return 70 - 18 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 96) / 52, 2))); };
    for (var x9 = 6; x9 < 186; x9++) {
      var top = deckY(x9);
      for (var y9 = Math.floor(top); y9 < H; y9++) {
        if (Math.abs(x9 - 96) < 52 && y9 >= archY(x9)) break;
        if (y9 > 74) break;
        put(x9, y9, y9 < top + 1.5 ? C.ink3 : C.ink, BRIDGE);
      }
      for (var y10 = Math.floor(top) - 2; y10 < top; y10++) put(x9, y10, C.ink, BRIDGE);
    }
    for (var x10 = 44; x10 <= 148; x10++) {
      var ay = archY(x10), ry = 2 * 70 - ay;
      for (var y11 = 71; y11 <= Math.min(H - 1, ry); y11++) if (mask[y11 * W + x10] === WATER) put(x10, y11, mix(C.w0, C.ink, 0.4), WATER);
      for (var y12 = 71; y12 <= 74; y12++) put(x10, y12, mix(C.w0, C.ink, 0.4), WATER);
    }
    for (var x11 = 6; x11 < 186; x11++) for (var y13 = 74; y13 < 82; y13++) if (Math.abs(x11 - 96) >= 52) put(x11, y13, mix(C.w0, C.ink, 0.4), WATER);
    /* الحشد الواقف على الجسر */
    var people = [];
    var PR = rng(31);
    for (var x12 = 20; x12 < 176; x12 += 5 + Math.floor(PR() * 5)) people.push([x12, 5 + Math.floor(PR() * 3), PR() > 0.6]);
    for (var pi = 0; pi < people.length; pi++) {
      var px = people[pi][0], ph = people[pi][1], holds = people[pi][2];
      var ptop = Math.round(deckY(px)) - 1;
      for (var y14 = ptop - ph; y14 <= ptop; y14++) { put(px, y14, C.ink, BRIDGE); put(px + 1, y14, C.ink, BRIDGE); }
      put(px, ptop - ph - 1, C.ink, BRIDGE); put(px + 1, ptop - ph - 1, C.ink, BRIDGE);
      if (holds) { put(px + 2, ptop - ph + 1, C.ink, BRIDGE); put(px + 3, ptop - ph - 1, C.l2, BRIDGE); put(px + 3, ptop - ph - 2, C.l3, BRIDGE); }
    }

    var out = new Float32Array(W * H * 3), adj = new Int8Array(W * H), keyCache = new Map();
    var nearest = function (r, g, b) {
      var key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      var hit = keyCache.get(key);
      if (hit !== undefined) return hit;
      var best = 0, bd = 1e9;
      for (var i = 0; i < PAL.length; i++) {
        var p = PAL[i];
        var d = (p[0] - r) * (p[0] - r) * 0.3 + (p[1] - g) * (p[1] - g) * 0.59 + (p[2] - b) * (p[2] - b) * 0.11;
        if (d < bd) { bd = d; best = i; }
      }
      keyCache.set(key, best);
      return best;
    };
    var LR = rng(77);
    var lanterns = [];
    for (var li = 0; li < 26; li++) lanterns.push({ x0: 30 + LR() * 132, P: 24 + LR() * 14, ph: LR() * 40, size: 2.2 + LR() * 2.2, drift: 8 + LR() * 14, sway: LR() * 6 });
    lanterns.push({ x0: 98, P: 30, ph: 21, size: 5.5, drift: 6, sway: 1, hero: true });
    var floats = [];
    for (var fi = 0; fi < 8; fi++) floats.push({ y: HOR + 16 + LR() * 30, ph: LR() * 400, sp: 1.2 + LR() * 1.5 });

    return function (t) {
      out.set(rgb); adj.fill(0);
      var add = function (x, y, c, a, only, lv) {
        x = Math.round(x); y = Math.round(y);
        if (x < 0 || y < 0 || x >= W || y >= H) return;
        var i = y * W + x;
        if (only && mask[i] !== only) return;
        out[i * 3] = lerp(out[i * 3], c[0], a); out[i * 3 + 1] = lerp(out[i * 3 + 1], c[1], a); out[i * 3 + 2] = lerp(out[i * 3 + 2], c[2], a);
        if (lv) adj[i] = lv;
      };
      /* خطوط تموّج تنزلق نحو المشاهد */
      for (var ry = HOR + 1; ry < H; ry++) {
        var s = Math.sin((30 / (ry - HOR + 3) - t * 0.4) * 6.28);
        if (s < 0.85) continue;
        for (var rx = 0; rx < W; rx++) if (noise2(rx / 7 + ry * 3, 1, 8) > 0.5) add(rx, ry, C.w3, 0.5, WATER, 1);
      }
      /* عابران يعبران الجسر في اتجاهين */
      var walkers = [[2.4, 0, 1], [1.8, 70, -1]];
      for (var wk = 0; wk < walkers.length; wk++) {
        var sp = walkers[wk][0], off = walkers[wk][1], dir = walkers[wk][2];
        var u = ((t * sp + off) % 170) / 170;
        var wx3 = Math.round(dir > 0 ? lerp(10, 180, u) : lerp(180, 10, u));
        var wtop = Math.round(deckY(wx3)) - 1;
        var step = Math.sin(t * 6 + off) > 0;
        for (var wy3 = wtop - 6; wy3 <= wtop - 1; wy3++) { add(wx3, wy3, C.ink, 1); add(wx3 + 1, wy3, C.ink, 1); }
        add(wx3 + (step ? -1 : 0), wtop, C.ink, 1); add(wx3 + (step ? 2 : 1), wtop, C.ink, 1);
        add(wx3, wtop - 7, C.ink, 1); add(wx3 + 1, wtop - 7, C.ink, 1);
      }
      /* فوانيس صغيرة عائمة مع النهر */
      for (var fl = 0; fl < floats.length; fl++) {
        var f = floats[fl];
        var fx = ((t * f.sp + f.ph) % (W + 20)) - 10, sc = 1 + (f.y - HOR) / 30;
        add(fx, f.y, C.l3, 1, WATER);
        if (sc > 1.6) add(fx + 1, f.y, C.l2, 1, WATER);
        add(fx, f.y + 1, C.r1, 0.6, WATER);
      }
      /* فوانيس السماء الصاعدة مع الريح */
      for (var ln = 0; ln < lanterns.length; ln++) {
        var L = lanterns[ln];
        var a = ((t + L.ph) % L.P) / L.P;
        var startY = deckY(L.x0) - 9;
        var ly = startY - a * (startY + 16);
        var lx = L.x0 + a * L.drift + Math.sin(a * 6 + L.ph) * L.sway;
        var ls = L.size * (1 - a * 0.62);
        var fade = clamp(a * 25) * clamp((1 - a) * 6);
        if (fade <= 0) continue;
        var lw = Math.max(1, Math.round(ls)), lh = Math.max(1, Math.round(ls * 1.3));
        var hr = ls * 2.4;
        for (var hy = Math.floor(ly - hr); hy <= ly + hr; hy++) for (var hx = Math.floor(lx - hr); hx <= lx + hr; hx++) {
          var hd = Math.hypot(hx - lx, hy - ly);
          if (hd < hr) add(hx, hy, C.warm2, (1 - hd / hr) * 0.45 * fade, SKY);
        }
        for (var j = 0; j < lh; j++) for (var i2 = 0; i2 < lw; i2++) {
          var lxx = Math.round(lx - lw / 2 + i2), lyy = Math.round(ly - lh / 2 + j);
          var vv = j / Math.max(1, lh - 1), edge = (i2 === 0 || i2 === lw - 1) && lw > 2;
          var col = L.hero ? (edge ? C.l3 : vv > 0.55 ? C.l5 : C.l4) : edge ? C.l0 : vv > 0.6 ? C.l3 : C.l2;
          add(lxx, lyy, col, fade, 0, 1);
        }
        /* الانعكاس في النهر للفوانيس المنخفضة */
        var refY = HOR + (HOR - ly) * 0.8;
        if (refY < H - 1) {
          var reps = Math.max(2, ls * 2);
          for (var rk = 0; rk < reps; rk++) add(lx, refY + rk, C.r1, fade * 0.6 * (1 - rk / (ls * 2 + 2)), WATER);
        }
      }

      var text = [], color = [];
      for (var ty = 0; ty < H; ty++) {
        var tr = '', cr = '';
        for (var tx = 0; tx < W; tx++) {
          var ti = (ty * W + tx) * 3, rr = out[ti], gg = out[ti + 1], bb = out[ti + 2];
          var kk2 = nearest(rr, gg, bb), Y = (0.2126 * rr + 0.7152 * gg + 0.0722 * bb) / 255;
          var lv2 = Y > 0.86 ? 7 : clamp(Math.round(5 + (Y - LUM[kk2]) * 12) + adj[ty * W + tx], 2, 6);
          tr += LEVELS[lv2]; cr += KEYS[kk2];
        }
        text.push(tr); color.push(cr);
      }
      return { text: text.join('\n'), color: color.join('\n') };
    };
  }

  /* ---------- العارض: نصف-تون نقطي مطابق لمحرّك ascii-magic ---------- */
  var COVER = [0.135, 0.257, 0.378, 0.51, 0.635, 0.757, 0.878, 1];
  var SIZES = [0.2, 0.5, 0.85, 1.32];
  var B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var DENSITY = 1.31, DOT_SIZE = 0.51 / 0.85, GAMMA = 1.1, SAT = 0.82;
  var LO = 0.04, HI = 0.985, TAU = Math.PI * 2;

  var KEYIDX = new Int16Array(128);
  for (var ki = 0; ki < KEYIDX.length; ki++) KEYIDX[ki] = -1;
  for (var kk = 0; kk < PAL.length; kk++) KEYIDX[KEYS.charCodeAt(kk)] = kk;

  var LUMV = new Float32Array(PAL.length);
  var FILL = new Array(PAL.length);
  (function () {
    for (var i = 0; i < PAL.length; i++) {
      var c = PAL[i];
      LUMV[i] = LUM[i];
      /* نفس تفتيح ascii-magic للون: أقصى قناة تُرفع نحو 255 مع حفظ الصبغة */
      var mx = Math.max(c[0], c[1], c[2], 1);
      var f = (255 / mx) * SAT + (1 - SAT);
      FILL[i] = '#' + c.map(function (v) {
        return Math.round(Math.min(255, v * f)).toString(16).padStart(2, '0');
      }).join('');
    }
  })();

  var vals = new Float32Array(W * H);
  var keysArr = new Uint8Array(W * H);
  var hist = new Uint32Array(512);

  /* منحنى القيمة (gamma) في جدول: يغني عن Math.pow لكل نقطة */
  var POWLUT = new Float32Array(1024);
  (function () {
    for (var i = 0; i < 1024; i++) POWLUT[i] = Math.pow(i / 1023, GAMMA);
  })();

  /* شبكة النقاط ثابتة ما دام المقاس ثابتاً: نحسب مواضعها وأوزان
     الاستعيان مرة واحدة، فلا يتكرر الحساب في كل إطار. */
  var GX = 0, GY = 0, DOTN = 0, SX = 0, SY = 0;
  var GPX, GPY, GI00, GI10, GI01, GI11, GTX, GTY, GNI, GBAY, GRAD;

  function buildGrid(cell, originX) {
    if (!originX) originX = 0;
    var step = cell / DENSITY;
    GX = Math.max(1, Math.round((W * cell) / step));
    GY = Math.max(1, Math.round((H * cell) / step));
    SX = (W * cell) / GX;
    SY = (H * cell) / GY;
    DOTN = GX * GY;

    GPX = new Float32Array(DOTN); GPY = new Float32Array(DOTN);
    GI00 = new Int32Array(DOTN); GI10 = new Int32Array(DOTN);
    GI01 = new Int32Array(DOTN); GI11 = new Int32Array(DOTN);
    GTX = new Float32Array(DOTN); GTY = new Float32Array(DOTN);
    GNI = new Int32Array(DOTN); GBAY = new Float32Array(DOTN);
    GRAD = new Float32Array(4);
    for (var l = 0; l < 4; l++) GRAD[l] = 0.5 * cell * DOT_SIZE * SIZES[l];

    var q = 0;
    for (var j = 0; j < GY; j++) {
      var py = (j + 0.5) * SY;
      var fy = py / cell - 0.5;
      var r0 = Math.floor(fy); if (r0 < 0) r0 = 0; else if (r0 > H - 1) r0 = H - 1;
      var r1 = r0 + 1 > H - 1 ? H - 1 : r0 + 1;
      var ty = fy - r0; if (ty < 0) ty = 0; else if (ty > 1) ty = 1;

      for (var ii = 0; ii < GX; ii++) {
        var px = (ii + 0.5) * SX;
        var fx = px / cell - 0.5;
        var c0 = Math.floor(fx); if (c0 < 0) c0 = 0; else if (c0 > W - 1) c0 = W - 1;
        var c1 = c0 + 1 > W - 1 ? W - 1 : c0 + 1;
        var tx = fx - c0; if (tx < 0) tx = 0; else if (tx > 1) tx = 1;

        var niR = Math.round(fy); if (niR < 0) niR = 0; else if (niR > H - 1) niR = H - 1;
        var niC = Math.round(fx); if (niC < 0) niC = 0; else if (niC > W - 1) niC = W - 1;

        GPX[q] = px - originX; GPY[q] = py;
        GI00[q] = r0 * W + c0; GI10[q] = r0 * W + c1;
        GI01[q] = r1 * W + c0; GI11[q] = r1 * W + c1;
        GTX[q] = tx; GTY[q] = ty;
        GNI[q] = niR * W + niC;
        GBAY[q] = (B4[(j & 3) * 4 + (ii & 3)] + 0.5) / 16;
        q++;
      }
    }
  }

  function drawFrame(frame, cell, ctx, cssW, cssH) {
    var text = frame.text, color = frame.color, stride = W + 1;
    var vmax = 0, i, r, c, p;

    for (r = 0; r < H; r++) {
      var rowOff = r * stride;
      for (c = 0; c < W; c++) {
        p = rowOff + c;
        var lv = text.charCodeAt(p) - 0x2581;
        if (lv < 0 || lv > 7) lv = 0;
        var kidx = KEYIDX[color.charCodeAt(p)];
        if (kidx < 0) kidx = 0;
        var val = COVER[lv] * LUMV[kidx];
        i = r * W + c;
        vals[i] = val; keysArr[i] = kidx;
        if (val > vmax) vmax = val;
      }
    }

    /* توزيع القيم على مداها الفعلي (نسب مئوية 4% و98.5%) */
    hist.fill(0);
    var n = 0;
    for (i = 0; i < vals.length; i++) {
      hist[Math.min(511, Math.floor((vals[i] / (vmax || 1)) * 512))]++;
      n++;
    }
    var P = function (q) {
      var acc = 0, want = q * n;
      for (var b = 0; b < 512; b++) {
        acc += hist[b];
        if (acc >= want) return ((b + 0.5) / 512) * vmax;
      }
      return vmax;
    };
    var a = P(LO), b = Math.max(P(HI), a + 1e-4);

    var inv = 1 / (b - a), t4, lvl, v, v0, v1, tt, rad, k;
    var paths = [new Array(PAL.length), new Array(PAL.length), new Array(PAL.length), new Array(PAL.length)];

    /* النقاط الصغيرة جداً (نصف قطرها أقل من بكسل ونصف) تُرسم مربّعات:
       عند هذا الحجم لا يفرّق البصر بين الدائرة والمربّع، لكن مسار
       الدائرة في كانفس يكلّف أضعاف تكلفة المستطيل — والنقاط الصغيرة
       هي الغالبية في مشهد ليلي، فكانت وحدها تستهلك الإطارات. */
    var RECT_R = 1.35;

    for (var q = 0; q < DOTN; q++) {
      var qpx = GPX[q];
      /* النقاط خارج نافذة الرسم لا تُبنى أصلاً */
      if (qpx < -4 || qpx > cssW + 4) continue;
      var tx = GTX[q], ty = GTY[q], ix = 1 - tx, iy = 1 - ty;
      v0 = vals[GI00[q]] * ix + vals[GI10[q]] * tx;
      v1 = vals[GI01[q]] * ix + vals[GI11[q]] * tx;
      v = v0 * iy + v1 * ty;

      tt = (v - a) * inv;
      if (tt < 0) tt = 0; else if (tt > 1) tt = 1;
      t4 = POWLUT[(tt * 1023) | 0] * 4 - 0.5;
      lvl = Math.floor(t4);
      if (t4 - lvl > GBAY[q]) lvl++;
      if (lvl < 0) continue;
      if (lvl > 3) lvl = 3;

      rad = GRAD[lvl];
      if (rad < 0.3) continue;

      k = keysArr[GNI[q]];
      var arr = paths[lvl], pth = arr[k];
      if (pth === undefined) { pth = new Path2D(); arr[k] = pth; }
      if (rad < RECT_R) {
        /* جانب المربّع يُضبط ليطابق مساحة الدائرة نفسها (πr²) */
        var half = rad * 0.886;
        pth.rect(GPX[q] - half, GPY[q] - half, half * 2, half * 2);
      } else {
        pth.moveTo(GPX[q] + rad, GPY[q]);
        pth.arc(GPX[q], GPY[q], rad, 0, TAU);
      }
    }

    ctx.clearRect(0, 0, cssW, cssH);
    for (var li = 0; li < 4; li++) {
      var lv = paths[li];
      for (var ci = 0; ci < PAL.length; ci++) {
        var p2 = lv[ci];
        if (p2 === undefined) continue;
        ctx.fillStyle = FILL[ci];
        ctx.fill(p2);
      }
    }
  }

  /* ---------- التشغيل ---------- */
  function init() {
    var foot = document.querySelector('.site-foot');
    if (!foot) return;
    var canvas = foot.querySelector('.site-foot__ascii');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var scene = create();
    var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    /* ٨ إطارات في الثانية تكفي لانزلاق الفوانيس البطيء؛ وعلى اللوحات
       الكبيرة (١٩٢٠+) نهبط إلى ٦ حفاظاً على سلاسة بقية الصفحة. */
    var FRAME = 1000 / 8, T0 = 0.5;

    var dpr = 1, cssW = 0, cssH = 0, cell = 0, frameMs = FRAME, originX = 0;
    var visible = false, raf = 0, last = 0, clock = 0;

    function layout() {
      var w = foot.clientWidth, h = foot.clientHeight;
      if (!w || !h) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cell = Math.max(w / W, h / H);
      cell = Math.min(cell, 10);
      if (cell < 3.2) cell = 3.2;
      /* المشهد يغطّي الارتفاع، فقد يكون أعرض من الفوتر على الشاشات
         الضيّقة فتُقصّ جوانبه. لا نرسم إلا النافذة المرئية: كانفس
         بعرض الفوتر لا بعرض المشهد، والنقاط خارجها لا تُبنى أصلاً —
         فتنخفض مساحة الصورة المُرسلة للتركيب إلى الثلث على الجوال. */
      var fullW = W * cell;
      cssW = Math.min(fullW, w);
      cssH = H * cell;
      originX = (fullW - cssW) / 2;
      frameMs = cssW * cssH > 1.8e6 ? 1000 / 6 : FRAME;

      /* سقف لدقّة الصورة: الطبقة كلها خلف ضباب 3px، ففرق الدقّة لا
         يُرى، لكن مساحة الصورة التي يعالجها المركّب في كل إطار تُرى:
         كانت ١٤٠٠×٧٨٨ بكسل على سطح المكتب تجعل كل تحديث (٨ مرات في
         الثانية) يتجاوز ميزانية الإطار. بسقف ١١٠٠ بكسل عرضاً تنزل
         الكلفة إلى الثلثين ويبقى المشهد كما هو بصرياً. */
      if (cssW * dpr > 1100) dpr = 1100 / cssW;

      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';

      /* الأفق (الصف 60) يقع عند 58% من ارتفاع الفوتر، وإن بقي فراغ
         أسفل المشهد يُلصق بأسفل الفوتر */
      var top = Math.round(h * 0.58 - HOR * cell);
      if (top + cssH < h) top = h - cssH;
      canvas.style.top = top + 'px';

      /* التلاشي الرأسي بقياس ثابت على اللوحة، مع تعويض ما اختفى منها
         فوق الفوتر، فيبدأ المشهد دائماً متلاشياً من أعلى ما يُرى */
      var fadeIn = Math.min(220, Math.max(120, w * 0.26)) + (top < 0 ? -top : 0);
      var mask = 'linear-gradient(180deg,transparent 0,#000 ' + fadeIn +
                 'px,#000 calc(100% - 110px),transparent 100%)';
      canvas.style.webkitMaskImage = mask;
      canvas.style.maskImage = mask;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildGrid(cell, originX);
      /* لا نرسم إطار الفوتر قبل أن يقترب من الشاشة: رسمه الأول بمساره
         الكامل كان يكلّف مئات الميلي ثانية أثناء تحميل الصفحة بينما هو
         أسفل الطوية. أول ظهور له يرسمه من مراقب التقاطع. */
      if (visible || reduce.matches) drawFrame(scene(T0 + clock), cell, ctx, cssW, cssH);
    }

    /* أثناء تمرير الصفحة نُجمّد الرسم: التمرير يبقى ناعماً، والمشهد
       يعود للحركة بعد أن تستقر العجلة. نقيس موضع التمرير في كل إطار
       بدل الاعتماد على حدث scroll وحده: الأحداث تتأخّر أو تتجمّع
       أثناء اندفاع اللمس، فيفلت الرسم إلى منتصف التمرير ويقطعه. */
    var lastY = window.pageYOffset, movedAt = -1e9;
    var SCROLL_SETTLE = 180;

    function frame(now) {
      raf = requestAnimationFrame(frame);
      var y = window.pageYOffset;
      if (y !== lastY) { lastY = y; movedAt = now; }
      if (now - movedAt < SCROLL_SETTLE) { last = now; return; }
      if (!last) last = now;
      var dt = now - last;
      if (dt < frameMs) return;
      last = now;
      if (dt > 500) dt = 0;
      clock += dt / 1000;
      drawFrame(scene(T0 + clock), cell, ctx, cssW, cssH);
    }

    function start() {
      if (reduce.matches || raf || !cssW) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function applyMotion() {
      if (reduce.matches) {
        stop();
        drawFrame(scene(T0), cell, ctx, cssW, cssH);
      } else if (visible) {
        start();
      }
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        var was = visible;
        visible = entries[0].isIntersecting;
        if (visible) {
          /* أول ظهور: إطار فوري ثم الحلقة؛ ولوضع تقليل الحركة إطار واحد */
          if (reduce.matches) drawFrame(scene(T0), cell, ctx, cssW, cssH);
          else if (!was) { drawFrame(scene(T0 + clock), cell, ctx, cssW, cssH); start(); }
          else start();
        } else stop();
      }, { rootMargin: '250px 0px' });
      io.observe(foot);
    } else {
      visible = true;
    }

    if (reduce.addEventListener) reduce.addEventListener('change', applyMotion);
    else if (reduce.addListener) reduce.addListener(applyMotion);

    var rt = 0;
    function relayout() {
      clearTimeout(rt);
      rt = setTimeout(function () {
        layout();
        if (!reduce.matches) { last = 0; }
      }, 140);
    }
    if ('ResizeObserver' in window) new ResizeObserver(relayout).observe(foot);
    else window.addEventListener('resize', relayout);

    layout();
    if (visible) start();
  }

  /* لا نُجهّز الفوتر (بناء المشهد وقراءة الأبعاد ورسم الإطار) إلا حين
     يقترب من الشاشة: الفوتر أسفل كل الصفحات، وكان تجهيزه الفوري يكلّف
     مئات الميلي ثانية في تحميل الصفحة بلا أن يراه أحد. */
  var footEl = document.querySelector('.site-foot');
  if (!footEl) return;
  if (!('IntersectionObserver' in window)) {
    init();
    return;
  }
  var bootIO = new IntersectionObserver(function (entries, obs) {
    if (!entries[0].isIntersecting) return;
    obs.disconnect();
    init();
  }, { rootMargin: '350px 0px' });
  bootIO.observe(footEl);
})();


