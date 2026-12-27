/* ==========================================================================
   Kushagra Kartikey — Portfolio scripts
   Vanilla JavaScript, no build step. Every module is optional: if one fails,
   the page content stays visible and the rest keeps working.
   Modules: header, menu, scroll spy, split headings, reveal, counters, one
   shared scroll loop (word lighting, timeline spine, project
   frames), floating windows, tile lean, copy email, footer year, and three 3D
   scenes built with three.js (loaded lazily from assets/vendor): the hero
   globe, the capacity-roadmap model and the container yard.
   ========================================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  // The folder this script was loaded from, so assets resolve from any page depth (work/dhl/ too)
  var ASSET_BASE = (function () {
    var s = document.currentScript || document.querySelector('script[src*="script.js"]');
    return ((s && s.getAttribute('src')) || '').replace(/script\.js(\?.*)?$/, '');
  })();
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var finePointerQuery = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;

  /* Motion has two modes, set on <html data-motion> before first paint (see index.html):
     "full", and "reduced", a gentle mode that keeps fades, counts and fills but drops travel, turns,
     spin and parallax. A system request for reduced motion starts the page reduced; the Animations
     switch lets any visitor choose, and the choice is remembered. */
  function reducedMotion() { return root.getAttribute('data-motion') === 'reduced'; }
  function savedMotion() {
    try { var m = window.localStorage.getItem('motion'); return m === 'full' || m === 'reduced' ? m : null; }
    catch (e) { return null; }
  }
  function setMotion(mode, remember) {
    if (root.getAttribute('data-motion') === mode) return;
    root.setAttribute('data-motion', mode);
    if (remember) { try { window.localStorage.setItem('motion', mode); } catch (e) { /* private mode */ } }
    window.dispatchEvent(new Event('motionchange'));
  }
  if (!root.getAttribute('data-motion')) root.setAttribute('data-motion', motionQuery && motionQuery.matches ? 'reduced' : 'full');
  // Follow a change to the system setting, unless the visitor has made their own choice
  if (motionQuery && motionQuery.addEventListener) {
    motionQuery.addEventListener('change', function (e) { if (!savedMotion()) setMotion(e.matches ? 'reduced' : 'full', false); });
  }
  function finePointer() { return !!(finePointerQuery && finePointerQuery.matches); }

  function warn(name, err) {
    if (window.console && console.warn) console.warn('[portfolio] ' + name + ' disabled:', err);
  }

  /** Runs a module and contains any error so one failure never blocks the others. */
  function safely(name, fn) {
    try { fn(); } catch (err) { warn(name, err); }
  }

  /* ---------- Motion maths shared by the 3D scenes: the same curves as the CSS tokens ---------- */
  var DEG = Math.PI / 180;
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

  /** cubic-bezier(x1, y1, x2, y2) as a function of progress, solved the way browsers do. */
  function cubicBezier(x1, y1, x2, y2) {
    var cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    var cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    function curveX(t) { return ((ax * t + bx) * t + cx) * t; }
    function curveY(t) { return ((ay * t + by) * t + cy) * t; }
    function slopeX(t) { return (3 * ax * t + 2 * bx) * t + cx; }
    function solveX(x) {
      var t = x, i;
      for (i = 0; i < 8; i++) {               // Newton–Raphson
        var err = curveX(t) - x;
        if (Math.abs(err) < 1e-6) return t;
        var d = slopeX(t);
        if (Math.abs(d) < 1e-6) break;
        t -= err / d;
      }
      var lo = 0, hi = 1;                     // bisection fallback
      t = x;
      for (i = 0; i < 32; i++) {
        var v = curveX(t);
        if (Math.abs(v - x) < 1e-6) break;
        if (v < x) lo = t; else hi = t;
        t = (lo + hi) / 2;
      }
      return t;
    }
    return function (x) { return x <= 0 ? 0 : x >= 1 ? 1 : curveY(solveX(x)); };
  }
  var easeOut = cubicBezier(0.23, 1, 0.32, 1);     // --ease-out
  var easeInOut = cubicBezier(0.77, 0, 0.175, 1);  // --ease-in-out
  /** Lands with a small, settled overshoot (about 4%); used for markers, never for text. */
  function easeOutBack(t) { var c = 1.1; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }

  /** Small seeded random generator, so each 3D scene looks the same on every visit. */
  function seeded(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Header: hairline appears once the page scrolls ---------- */
  function initHeader() {
    var header = document.querySelector('.site-header');
    if (!header) return;
    var ticking = false;
    function update() {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ---------- Mobile menu: aria-expanded, Escape, outside click, close on select ---------- */
  function initMenu() {
    var header = document.querySelector('.site-header');
    var toggle = document.querySelector('.menu-toggle');
    var menu = document.getElementById('site-menu');
    if (!header || !toggle || !menu) return;

    var label = toggle.querySelector('.menu-toggle__label');
    var desktop = window.matchMedia('(min-width: 1200px)');

    function setOpen(open, returnFocus) {
      header.setAttribute('data-menu', open ? 'open' : 'closed');
      toggle.setAttribute('aria-expanded', String(open));
      if (label) label.textContent = open ? 'Close' : 'Menu';
      if (!open && returnFocus) toggle.focus();
    }
    function isOpen() { return toggle.getAttribute('aria-expanded') === 'true'; }

    toggle.addEventListener('click', function () {
      var open = !isOpen();
      setOpen(open, false);
      if (open) {
        var first = menu.querySelector('a');
        if (first) first.focus({ preventScroll: true });
      }
    });

    // Close after choosing a section (or the resume link)
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a') && isOpen()) setOpen(false, false);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) setOpen(false, true);
    });

    document.addEventListener('click', function (e) {
      if (isOpen() && !header.contains(e.target)) setOpen(false, false);
    });

    // Leaving the mobile layout resets the menu
    var onChange = function (e) { if (e.matches) setOpen(false, false); };
    if (desktop.addEventListener) desktop.addEventListener('change', onChange);
    else if (desktop.addListener) desktop.addListener(onChange);
  }

  /* ---------- Scroll spy: marks the nav link of the section in view ---------- */
  function initScrollSpy() {
    if (!('IntersectionObserver' in window)) return;
    var links = Array.prototype.slice.call(document.querySelectorAll('.nav-links a[href^="#"], .rail__link[href^="#"]'));
    var map = {};
    links.forEach(function (link) {
      var id = link.getAttribute('href').slice(1);
      var section = document.getElementById(id);
      if (!section) return;
      if (!map[id]) map[id] = { links: [], section: section };
      map[id].links.push(link);
    });
    var ids = Object.keys(map);
    if (!ids.length) return;

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (l) { l.removeAttribute('aria-current'); });
        var hit = map[entry.target.id];
        if (hit) hit.links.forEach(function (l) { l.setAttribute('aria-current', 'true'); });
        setSectionLabel(hit ? hit.links[0].textContent.trim() : '');
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });

    ids.forEach(function (id) { observer.observe(map[id].section); });

    // Above the first tracked section, nothing is current
    var hero = document.getElementById('top');
    if (hero) {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting && entries[0].intersectionRatio > 0.5) {
          links.forEach(function (l) { l.removeAttribute('aria-current'); });
          setSectionLabel('');
        }
      }, { threshold: [0.5] }).observe(hero);
    }
  }

  /* ---------- Liquid glass: real refraction on the floating chrome (Chromium) ----------
     Each lens gets its own SVG filter. A displacement map, drawn to the element's exact size, is
     neutral across the flat middle; within a bevel of the rim each pixel holds the outward normal, so
     the page behind bends at the edge the way it does through a thick pane. The filter runs inside
     backdrop-filter, ahead of a light blur. Safari and Firefox do not run SVG backdrop filters, so they
     keep the plain frosted glass from the stylesheet. Reduced transparency turns the lens off. */
  var lenses = [];
  function lensSupported() {
    var ua = navigator.userAgentData;
    var chromium = !!(ua && ua.brands && ua.brands.some(function (b) { return /Chromium/.test(b.brand); }));
    var reducedTransparency = window.matchMedia && window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
    return chromium && !reducedTransparency && window.CSS && CSS.supports('backdrop-filter', 'url(#a) blur(1px)');
  }
  function lensMap(w, h, r, bevel, step) {
    var W = Math.max(2, Math.round(w / step)), H = Math.max(2, Math.round(h / step));
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(W, H), d = img.data;
    var rr = Math.min(r, w / 2, h / 2);
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var px = (x + 0.5) * step - w / 2, py = (y + 0.5) * step - h / 2;
        var qx = Math.abs(px) - (w / 2 - rr), qy = Math.abs(py) - (h / 2 - rr);
        var ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        var inside = -(Math.min(Math.max(qx, qy), 0) + Math.sqrt(ox * ox + oy * oy) - rr);
        var nx = 0, ny = 0, m = 0;
        if (inside < bevel) {
          if (qx > 0 && qy > 0) { var l = Math.sqrt(ox * ox + oy * oy) || 1; nx = ox / l; ny = oy / l; }
          else if (qx > qy) nx = 1; else ny = 1;
          if (px < 0) nx = -nx;
          if (py < 0) ny = -ny;
          var t = 1 - clamp(inside, 0, bevel) / bevel;
          m = t * t * (3 - 2 * t);
        }
        var i = (y * W + x) * 4;
        d[i] = 128 + nx * m * 127; d[i + 1] = 128 + ny * m * 127; d[i + 2] = 128; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }
  function addLens(el, opts) {
    if (!el || !lensSupported()) return;
    var NS = 'http://www.w3.org/2000/svg';
    var defs = document.getElementById('lens-defs');
    if (!defs) {
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      svg.style.position = 'absolute';
      defs = document.createElementNS(NS, 'defs'); defs.id = 'lens-defs';
      svg.appendChild(defs); document.body.appendChild(svg);
    }
    var id = 'lens-' + lenses.length;
    var filter = document.createElementNS(NS, 'filter');
    filter.id = id;
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    var image = document.createElementNS(NS, 'feImage');
    image.setAttribute('x', '0'); image.setAttribute('y', '0');
    image.setAttribute('preserveAspectRatio', 'none'); image.setAttribute('result', 'map');
    var disp = document.createElementNS(NS, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic'); disp.setAttribute('in2', 'map');
    disp.setAttribute('scale', String(opts.scale)); disp.setAttribute('xChannelSelector', 'R'); disp.setAttribute('yChannelSelector', 'G');
    filter.appendChild(image); filter.appendChild(disp); defs.appendChild(filter);
    var lens = { el: el, w: 0, h: 0, timer: 0 };
    function draw() {
      lens.timer = 0;
      var w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
      if (!w || !h || (w === lens.w && h === lens.h)) return;
      lens.w = w; lens.h = h;
      var radius = parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 0;
      var bevel = Math.min(opts.bevel, h * 0.5, w * 0.5);
      image.setAttribute('width', String(w)); image.setAttribute('height', String(h));
      image.setAttribute('href', lensMap(w, h, radius, bevel, w * h > 120000 ? 2 : 1));
      var value = 'url(#' + id + ') blur(' + opts.blur + 'px) saturate(' + (opts.saturate || 180) + '%)';
      el.style.webkitBackdropFilter = value;
      el.style.backdropFilter = value;
      el.classList.add('is-lens');
    }
    // A size change (the rail opening, a resize) redraws the map, at most every 120ms and once at the end
    function schedule() { if (!lens.timer) lens.timer = window.setTimeout(draw, 120); }
    if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(el);
    else window.addEventListener('resize', schedule);
    el.addEventListener('transitionend', function () { window.clearTimeout(lens.timer); draw(); });
    lenses.push(lens);
    draw();
  }

  /* The light on the glass: the rim brightens on the side facing the pointer and a soft glint rides
     the top edge under it, eased so it glides rather than jumps. Fine pointers only, full motion only. */
  function initGlassLight() {
    var panes = Array.prototype.slice.call(document.querySelectorAll('.site-header .nav, .rail__inner'));
    if (!panes.length || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var states = panes.map(function (el) { return { el: el, box: null, a: 150, ta: 150, g: 50, tg: 50 }; });
    var px = -1, py = -1, raf = 0;
    function boxes() { states.forEach(function (s) { s.box = s.el.getBoundingClientRect(); }); }
    function frame() {
      raf = 0;
      var moving = false;
      states.forEach(function (s) {
        if (!s.box) s.box = s.el.getBoundingClientRect();
        var b = s.box, cx = b.left + b.width / 2, cy = b.top + b.height / 2;
        var vx = cx - px, vy = cy - py;
        s.ta = Math.atan2(vx, -vy) * 180 / Math.PI;
        var vertical = b.height > b.width;
        s.tg = clamp(vertical ? (py - b.top) / b.height * 100 : (px - b.left) / b.width * 100, -10, 110);
        var da = ((s.ta - s.a + 540) % 360) - 180;
        s.a += da * 0.18; s.g += (s.tg - s.g) * 0.18;
        if (Math.abs(da) > 0.3 || Math.abs(s.tg - s.g) > 0.3) moving = true;
        s.el.style.setProperty('--la', s.a.toFixed(1) + 'deg');
        s.el.style.setProperty('--gx', s.g.toFixed(1) + '%');
      });
      if (moving && !reducedMotion()) raf = window.requestAnimationFrame(frame);
    }
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || reducedMotion()) return;
      px = e.clientX; py = e.clientY;
      if (!raf) raf = window.requestAnimationFrame(frame);
    }, { passive: true });
    window.addEventListener('resize', boxes);
    window.addEventListener('scroll', function () { states.forEach(function (s) { s.box = null; }); }, { passive: true });
  }

  function initLiquidGlass() {
    addLens(document.querySelector('.site-header .nav'), { bevel: 18, scale: 28, blur: 3, saturate: 195 });
    addLens(document.querySelector('.rail__inner'), { bevel: 16, scale: 24, blur: 3, saturate: 195 });
    addLens(document.querySelector('.motion-note'), { bevel: 18, scale: 26, blur: 6 });
    initGlassLight();
  }

  /* ---------- Quick menu: Cmd/Ctrl + K opens a filterable list of the sections and the common actions.
     Arrow keys move, Enter opens, Esc closes (the dialog's own behaviour); focus returns to where it was. ---------- */
  function initPalette() {
    var dialog = document.querySelector('[data-palette]');
    var input = dialog && dialog.querySelector('[data-palette-input]');
    var list = dialog && dialog.querySelector('[data-palette-list]');
    var status = dialog && dialog.querySelector('[data-palette-status]');
    if (!dialog || !input || !list || typeof dialog.showModal !== 'function') return;
    var trigger = document.querySelector('[data-palette-open]');
    var mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    var items = [], shown = [], active = 0, opener = null;

    function linkHref(sel) { var a = document.querySelector(sel); return a ? a.getAttribute('href') : null; }
    Array.prototype.forEach.call(document.querySelectorAll('.rail__link'), function (a) {
      var use = a.querySelector('use');
      items.push({ label: a.textContent.trim(), hint: 'Section', icon: use ? use.getAttribute('href') : '#i-arrow',
        run: function () { goTo(a.getAttribute('href')); } });
    });
    var email = 'kushagrakartikey29@gmail.com';
    var booking = document.querySelector('[data-booking]');
    var external = [
      ['Book a 20-minute Google Meet', booking && booking.getAttribute('href'), '#i-video'],
      ['LinkedIn', linkHref('.contact-link[href*="linkedin.com"]'), '#i-external'],
      ['GitHub', linkHref('.contact-link[href*="github.com"]'), '#i-github'],
      ['WhatsApp', linkHref('.contact-link[href*="wa.me"]'), '#i-external']
    ];
    items.push({ label: 'Copy email address', hint: email, icon: '#i-copy', run: copyEmail, keep: true });
    items.push({ label: 'Email Kushagra', hint: 'Opens your mail app', icon: '#i-mail', run: function () { window.location.href = 'mailto:' + email + '?subject=Portfolio%20enquiry'; } });
    external.forEach(function (e) {
      if (!e[1]) return;
      var mail = e[1].indexOf('mailto:') === 0;
      items.push({ label: e[0], hint: mail ? 'Opens your mail app' : 'Opens in a new tab', icon: e[2],
        run: function () { if (mail) window.location.href = e[1]; else window.open(e[1], '_blank', 'noopener,noreferrer'); } });
    });
    items.push({ label: 'Read the DHL case study', hint: 'Ugandan coffee exports', icon: '#i-doc', run: function () { window.location.href = 'work/dhl/'; } });
    items.push({ label: 'Switch light or dark theme', hint: 'Theme', icon: '#i-contrast', run: function () { var t = document.querySelector('[data-theme-toggle]'); if (t) t.click(); } });
    items.push({ label: 'Turn animations on or off', hint: 'Motion', icon: '#i-motion', run: function () { var m = document.querySelector('[data-motion-toggle]'); if (m) m.click(); } });

    function goTo(hash) {
      var el = document.querySelector(hash);
      if (!el) return;
      el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      if (history.replaceState) history.replaceState(null, '', hash);
    }
    function copyEmail() {
      function done(ok) {
        status.textContent = ok ? 'Email address copied' : 'Could not copy: ' + email;
        window.setTimeout(close, ok ? 700 : 2200);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(email).then(function () { done(true); }, function () { done(false); });
      else done(false);
    }
    function render() {
      var q = input.value.trim().toLowerCase();
      shown = items.filter(function (it) { return !q || (it.label + ' ' + it.hint).toLowerCase().indexOf(q) !== -1; });
      // Labels that start with what was typed come first
      if (q) shown.sort(function (a, b) {
        return (b.label.toLowerCase().indexOf(q) === 0) - (a.label.toLowerCase().indexOf(q) === 0);
      });
      active = shown.length ? Math.min(active, shown.length - 1) : -1;
      list.textContent = '';
      shown.forEach(function (it, i) {
        var li = document.createElement('li');
        li.id = 'palette-opt-' + i;
        li.className = 'palette__item';
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === active));
        li.innerHTML = '<svg class="icon" aria-hidden="true"><use href="' + it.icon + '"/></svg><span class="palette__label"></span><span class="palette__meta"></span>';
        li.querySelector('.palette__label').textContent = it.label;
        li.querySelector('.palette__meta').textContent = it.hint;
        li.addEventListener('pointermove', function () { if (active !== i) { active = i; mark(); } });
        li.addEventListener('click', function () { activate(i); });
        list.appendChild(li);
      });
      if (!shown.length) {
        var none = document.createElement('li');
        none.className = 'palette__empty';
        none.textContent = 'Nothing matches "' + input.value.trim() + '"';
        list.appendChild(none);
      }
      mark();
    }
    function mark() {
      Array.prototype.forEach.call(list.children, function (li, i) { if (li.getAttribute('role') === 'option') li.setAttribute('aria-selected', String(i === active)); });
      if (active >= 0) {
        input.setAttribute('aria-activedescendant', 'palette-opt-' + active);
        var el = list.children[active];
        if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    }
    function activate(i) {
      var it = shown[i];
      if (!it) return;
      if (it.keep) { it.run(); return; }
      close();
      // Let the dialog close (and focus return) before the page moves
      window.setTimeout(it.run, 0);
    }
    function open() {
      if (dialog.open) return;
      opener = document.activeElement;
      input.value = ''; status.textContent = ''; active = 0;
      render();
      dialog.showModal();
      input.focus();
    }
    function close() {
      if (!dialog.open) return;
      dialog.close();
    }
    dialog.addEventListener('close', function () { if (opener && opener.focus) opener.focus({ preventScroll: true }); });
    // A click on the dimmed backdrop (outside the box) closes it
    dialog.addEventListener('click', function (e) { if (e.target === dialog) close(); });
    input.addEventListener('input', function () { active = 0; render(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!shown.length) return;
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
        mark();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        activate(active);
      }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (dialog.open) close(); else open();
      }
    });
    if (trigger) {
      var kbd = trigger.querySelector('[data-palette-kbd]');
      if (kbd) kbd.textContent = mac ? '\u2318K' : 'Ctrl K';
      trigger.hidden = false;
      trigger.addEventListener('click', open);
    }
    addLens(dialog.querySelector('.palette__box'), { bevel: 20, scale: 26, blur: 14, saturate: 180 });
  }

  /* On phones and tablets the header names the section on screen, under the name, since the side rail
     is hidden there. Screen readers already hear the current link in the menu, so this is visual only. */
  function setSectionLabel(text) {
    var el = document.querySelector('[data-section-label]');
    if (!el || el.textContent === text) return;
    el.classList.add('is-changing');
    window.setTimeout(function () {
      el.textContent = text;
      el.classList.toggle('is-empty', !text);
      el.classList.remove('is-changing');
    }, 140);
  }

  /* ---------- Section rail (wide screens): the glass marker rides the dashed route as the page scrolls.
     Each stop maps to the scroll position where its section lands after a nav click, and the marker is
     interpolated between stops, so it glides rather than jumps. Dragging the marker scrubs the page;
     a tap on it opens the section under it. Below 1200px the rail is hidden and does no work. ---------- */
  function initRail() {
    var rail = document.querySelector('.rail');
    if (!rail) return;
    var inner = rail.querySelector('.rail__inner');
    var thumb = rail.querySelector('.rail__thumb');
    var links = Array.prototype.slice.call(rail.querySelectorAll('.rail__link'));
    var items = links.map(function (link) {
      return { link: link, li: link.parentNode, section: document.getElementById(link.getAttribute('href').slice(1)) };
    }).filter(function (it) { return it.section; });
    if (!items.length || !thumb) return;
    var wide = window.matchMedia('(min-width: 1200px)');
    var stops = [], lands = [], dragging = null, under = -1;

    function measure() {
      var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      var y = window.scrollY;
      stops = items.map(function (it) { return it.li.offsetTop; });
      lands = items.map(function (it) {
        var margin = parseFloat(window.getComputedStyle(it.section).scrollMarginTop) || 0;
        return Math.min(max, Math.max(0, it.section.getBoundingClientRect().top + y - margin));
      });
      // Keep the stops in order even where the last sections share the page's foot
      for (var i = 1; i < lands.length; i++) if (lands[i] <= lands[i - 1]) lands[i] = lands[i - 1] + 1;
    }
    // Scroll position → marker offset (and which stop it is over)
    function toMarker(y) {
      var n = lands.length;
      if (y <= lands[0]) return { pos: stops[0], fade: clamp(1 - (lands[0] - y) / (window.innerHeight * 0.6), 0, 1), at: 0 };
      for (var i = 0; i < n - 1; i++) {
        if (y < lands[i + 1]) {
          // The marker rests on the section being read and glides on as the next one comes up
          var t = smoothstep(Math.max(lands[i], lands[i + 1] - window.innerHeight * 0.8), lands[i + 1] - window.innerHeight * 0.15, y);
          return { pos: lerp(stops[i], stops[i + 1], t), fade: 1, at: t < 0.5 ? i : i + 1, passed: i, t: t };
        }
      }
      return { pos: stops[n - 1], fade: 1, at: n - 1, passed: n - 1, t: 1 };
    }
    // Marker offset → scroll position (for dragging)
    function toScroll(pos) {
      var n = stops.length;
      pos = clamp(pos, stops[0], stops[n - 1]);
      for (var i = 0; i < n - 1; i++) {
        if (pos <= stops[i + 1]) {
          var t = (pos - stops[i]) / (stops[i + 1] - stops[i] || 1);
          return lerp(lands[i], lands[i + 1], t);
        }
      }
      return lands[n - 1];
    }
    function paint(m) {
      thumb.style.setProperty('--thumb-y', m.pos.toFixed(1) + 'px');
      rail.style.setProperty('--thumb-o', m.fade.toFixed(3));
      rail.classList.add('has-marker');
      if (m.at !== under) {
        if (under >= 0) items[under].link.classList.remove('is-under');
        under = m.at;
        items[under].link.classList.add('is-under');
      }
      items.forEach(function (it, i) { it.li.classList.toggle("is-passed", m.passed !== undefined && i < m.passed); });
    }

    var measuredAt = 0;
    window.addEventListener('resize', function () { measuredAt = 0; });
    onScroll(function () {
      if (!wide.matches || dragging) return null;
      // Section positions only move when something above them changes size, so read them a few
      // times a second rather than every frame
      var now = performance.now();
      if (!stops.length || now - measuredAt > 400) { measure(); measuredAt = now; }
      var m = toMarker(window.scrollY);
      return function () { paint(m); };
    });

    // Drag to scrub; a tap opens the section under the marker
    thumb.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      measure();
      var box = inner.getBoundingClientRect();
      var current = parseFloat(thumb.style.getPropertyValue('--thumb-y')) || 0;
      dragging = { id: e.pointerId, startY: e.clientY, offset: e.clientY - box.top - current, moved: false };
      thumb.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    thumb.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== dragging.id) return;
      if (!dragging.moved && Math.abs(e.clientY - dragging.startY) < 4) return;
      if (!dragging.moved) { dragging.moved = true; rail.classList.add('is-dragging'); }
      var box = inner.getBoundingClientRect();
      var pos = clamp(e.clientY - box.top - dragging.offset, stops[0], stops[stops.length - 1]);
      var y = toScroll(pos);
      try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); } catch (err) { window.scrollTo(0, y); }
      var near = 0;
      stops.forEach(function (s, i) { if (Math.abs(s - pos) < Math.abs(stops[near] - pos)) near = i; });
      paint({ pos: pos, fade: 1, at: near, passed: near }); // under the pointer while it is dragged
    });
    function release(e) {
      if (!dragging || e.pointerId !== dragging.id) return;
      var tapped = !dragging.moved;
      dragging = null;
      rail.classList.remove('is-dragging');
      if (tapped && under >= 0) items[under].link.click();
    }
    thumb.addEventListener('pointerup', release);
    thumb.addEventListener('pointercancel', release);
    window.addEventListener('load', requestScrollFrame);
  }

  /* ---------- Scroll reveal: elements that arrive together rise in a short stagger, once ---------- */
  function initReveal() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!items.length || !('IntersectionObserver' in window)) return; // content simply stays visible

    function show(el, order) {
      el.style.setProperty('--i', String(Math.min(order, 6)));
      el.classList.add('is-visible');
    }

    // Tiles in a staggered list arrive in order: each one's place becomes --k for its delays
    Array.prototype.forEach.call(document.querySelectorAll('.stagger'), function (list) {
      Array.prototype.forEach.call(list.children, function (child, k) { child.style.setProperty('--k', String(Math.min(k, 9))); });
    });

    var observer = new IntersectionObserver(function (entries) {
      // Stagger only among the elements entering in this batch, top to bottom, left to right
      var arriving = entries.filter(function (entry) { return entry.isIntersecting; });
      arriving.sort(function (a, b) {
        return (a.boundingClientRect.top - b.boundingClientRect.top) || (a.boundingClientRect.left - b.boundingClientRect.left);
      });
      arriving.forEach(function (entry, n) {
        show(entry.target, n);
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    items.forEach(function (el) { observer.observe(el); });
    root.classList.add('reveal-ready');

    // Failsafe: after scrolling settles (or an anchor jump), reveal everything already reached,
    // so a skipped observer callback can never leave content hidden.
    var settleTimer = 0;
    function revealReached() {
      var limit = window.innerHeight;
      items.forEach(function (el) {
        if (!el.classList.contains('is-visible') && el.getBoundingClientRect().top < limit) {
          show(el, 0);
          observer.unobserve(el);
        }
      });
    }
    window.addEventListener('scroll', function () {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(revealReached, 150);
    }, { passive: true });
    window.addEventListener('hashchange', function () { window.setTimeout(revealReached, 50); });
    window.setTimeout(revealReached, 400);

    // Printing should never leave content hidden
    window.addEventListener('beforeprint', function () { items.forEach(function (el) { show(el, 0); }); });
  }

  /* ---------- Counters: each figure counts from its "before" reading to the result as it comes
     into view; the hero's keep time with the ledger's entrance, the rest with their tile's ---------- */
  function initCounters() {
    if (!('IntersectionObserver' in window)) return; // final values are already in the HTML
    var nodes = document.querySelectorAll('[data-count-to]');
    var duration = 1400;

    function count(node, delay) {
      var from = parseFloat(node.getAttribute('data-count-from'));
      var to = parseFloat(node.getAttribute('data-count-to'));
      var decimals = parseInt(node.getAttribute('data-decimals') || '0', 10);
      var finalText = node.textContent;
      if (isNaN(from) || isNaN(to)) return;
      // A figure written with thousands separators (1,899) keeps them while it counts
      var grouped = finalText.indexOf(',') >= 0;
      function show(v) {
        node.textContent = grouped ? v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : v.toFixed(decimals);
      }

      show(from);
      var start = null;
      function frame(now) {
        if (start === null) start = now + delay;
        var t = Math.min(Math.max((now - start) / duration, 0), 1);
        show(from + (to - from) * easeInOut(t));
        if (t < 1) window.requestAnimationFrame(frame);
        else node.textContent = finalText;
      }
      window.requestAnimationFrame(frame);
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        var tile = entry.target.closest('.stagger > *');
        var k = tile ? parseFloat(tile.style.getPropertyValue('--k')) || 0 : 0;
        count(entry.target, entry.target.closest('.hero') ? 600 : 300 + k * 75);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    Array.prototype.forEach.call(nodes, function (node) { io.observe(node); });
  }

  /* ---------- One scroll loop for every scroll-linked effect ----------
     Each effect reads what it needs and returns a function that writes (transforms, classes),
     so every read in a frame happens before any write. */
  var scrollEffects = [];
  var scrollRaf = 0, syncedY = -1;
  function runScrollFrame() {
    scrollRaf = 0;
    var vh = window.innerHeight;
    var writes = scrollEffects.map(function (read) { return read(vh); });
    writes.forEach(function (write) { if (write) write(); });
  }
  // The smooth scroll calls this right after it moves the page, so every linked effect is drawn in the
  // same frame as the page itself instead of one frame behind it
  function syncScrollFrame() {
    if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
    syncedY = window.scrollY;
    runScrollFrame();
  }
  function onScrollEvent() { if (window.scrollY !== syncedY) { syncedY = -1; requestScrollFrame(); } }
  function requestScrollFrame() { if (!scrollRaf) scrollRaf = window.requestAnimationFrame(runScrollFrame); }
  function onScroll(read) {
    if (!scrollEffects.length) {
      window.addEventListener('scroll', onScrollEvent, { passive: true });
      window.addEventListener('resize', requestScrollFrame);
    }
    scrollEffects.push(read);
    requestScrollFrame();
  }

  /* ---------- Ambient light: one cool and one warm light behind the whole page. Each section sets where they
     stand and how strong they are, and the page fades from one setting to the next with the scroll. Each picture is
     drawn once, at 96 x 60 pixels, and stretched; scrolling only changes the opacity of one or two of them. ---------- */
  function initAmbient() {
    if (!document.createElement('canvas').getContext) return; // the still gradient in the stylesheet stays
    var W = 96, H = 60, box = document.createElement('div');
    box.className = 'ambient'; box.setAttribute('aria-hidden', 'true');
    // cool x, y, strength, warm x, y, strength (as shares of the screen)
    var SETTINGS = {
      top: [0.74, 0.34, 1, 0.04, 1.02, 0.7], results: [0.10, 0.10, 0.8, 0.96, 0.72, 0.8], about: [0.06, 0.86, 0.95, 1.0, 0.16, 0.75],
      experience: [0.04, 0.22, 0.75, 0.90, 0.80, 0.9], projects: [0.30, 0.46, 0.9, 1.0, 1.0, 0.7], skills: [0.92, 0.24, 0.9, 0.02, 0.92, 0.75],
      strategy: [0.06, 0.08, 0.8, 0.96, 0.94, 0.95], industries: [0.80, 0.70, 0.8, 0.02, 0.04, 0.6], education: [0.96, 0.84, 0.85, 0.04, 0.22, 0.8], contact: [0.40, 0.95, 1, 0.98, 0.02, 0.7]
    };
    var CYCLE = ['top', 'about', 'experience', 'skills', 'strategy', 'education'], n = 0;
    var places = Array.prototype.slice.call(document.querySelectorAll('main section, .site-footer')).filter(function (el) { return !el.parentElement.closest('section'); }).map(function (el) {
      return { el: el, at: SETTINGS[el.id] || (el.classList.contains('results') ? SETTINGS.results : el.classList.contains('flow') ? SETTINGS.top : el.classList.contains('site-footer') ? SETTINGS.about : SETTINGS[CYCLE[n++ % CYCLE.length]]) };
    });
    var sheets = [];
    places.forEach(function (p) {
      var last = sheets[sheets.length - 1];
      if (last && last.at === p.at) { p.sheet = last; return; }
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      p.sheet = { at: p.at, cv: cv, ctx: cv.getContext('2d', { alpha: false }), el: p.el, o: -1 };
      sheets.push(p.sheet); box.appendChild(cv);
    });
    document.body.insertBefore(box, document.body.firstChild);
    document.body.classList.add('has-ambient');
    function draw(sheet) {
      var k = sheet.at, img = sheet.ctx.createImageData(W, H), px = img.data, i = 0;
      var light = themeIsLight(), wide = window.innerWidth / Math.max(1, window.innerHeight), a = Math.max(1, wide), b = Math.max(1, 1 / wide);
      var B = light ? [245, 244, 241] : [8, 11, 18], C = light ? [-40, -21, 9] : [9, 33, 88], O = light ? [8, -14, -36] : [50, 19, 4];
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var u = (x + 0.5) / W, v = (y + 0.5) / H, cx = (u - k[0]) * a, cy = (v - k[1]) * b, wx = (u - k[3]) * a, wy = (v - k[4]) * b;
        var c = k[2] * Math.exp(-(cx * cx + cy * cy) / 0.30), w = k[5] * Math.exp(-(wx * wx + wy * wy) / 0.26);
        w *= 1 - 0.85 * Math.min(1, c); // where they meet, the cool light wins, so the mix never turns purple
        px[i] = B[0] + C[0] * c + O[0] * w; px[i + 1] = B[1] + C[1] * c + O[1] * w; px[i + 2] = B[2] + C[2] * c + O[2] * w; px[i + 3] = 255; i += 4;
      }
      sheet.ctx.putImageData(img, 0, 0);
    }
    function again() { sheets.forEach(draw); }
    again();
    onScroll(function (vh) {
      var mid = vh / 2, reach = vh * 0.45, still = reducedMotion(), on = [1], top = 0;
      for (var i = 1; i < sheets.length; i++) {
        on[i] = still ? 0 : smoothstep(mid + reach, mid - reach, sheets[i].el.getBoundingClientRect().top);
        if (on[i] >= 1) top = i;
      }
      return function () {
        sheets.forEach(function (s, i) {
          var o = i < top ? 0 : Math.round(on[i] * 60) / 60; // a sheet that is fully covered is not drawn at all
          if (o === s.o) return;
          s.o = o; s.cv.style.opacity = o; s.cv.style.visibility = o ? '' : 'hidden';
        });
      };
    });
    var wait = 0;
    window.addEventListener('themechange', again);
    window.addEventListener('resize', function () { window.clearTimeout(wait); wait = window.setTimeout(again, 150); });
    window.addEventListener('motionchange', requestScrollFrame);
  }

  /* ---------- Display headings: split into words (letters for one-word headings) so each part can
     stand up in 3D as the heading is revealed. A visually hidden copy keeps the full text for
     assistive technology, with the footer's arrows read as commas; the split copy is aria-hidden. ---------- */
  function initSplitText() {
    if (!('IntersectionObserver' in window)) return; // no scroll reveal, so nothing to stagger
    Array.prototype.forEach.call(document.querySelectorAll('.section-title, .footer__chain'), function (el) {
      var text = el.textContent.replace(/\s+/g, ' ').trim();
      var words = text.split(' ');
      var byLetter = el.classList.contains('section-title'); // section titles roll in letter by letter
      var said = document.createElement('span');
      said.className = 'visually-hidden';
      said.textContent = text.replace(/ → /g, ', ');
      var shown = document.createElement('span');
      shown.setAttribute('aria-hidden', 'true');
      var order = 0;
      var word;
      words.forEach(function (w) {
        var arrow = w === '→';
        // An arrow joins the word before it (words never break inside), so it never starts a line
        if (arrow && word) word.appendChild(document.createTextNode('\u00A0'));
        else {
          if (word) shown.appendChild(document.createTextNode(' '));
          word = document.createElement('span');
          word.className = 'split-word';
          shown.appendChild(word);
        }
        (byLetter ? w.split('') : [w]).forEach(function (piece) {
          var part = document.createElement('span');
          part.className = arrow ? 'split-part split-arrow' : 'split-part';
          part.textContent = piece;
          // --n is the part's place, so a gradient can run across the whole heading part by part
          part.style.setProperty('--n', String(order));
          part.style.setProperty('--d', String(order++ * (byLetter ? 24 : 75)));
          word.appendChild(part);
        });
      });
      el.textContent = '';
      el.appendChild(said);
      el.appendChild(shown);
      el.style.setProperty('--count', String(Math.max(2, order)));
      el.classList.add('split');
    });
  }

  /* ---------- The About statement lights word by word as it moves up the screen ---------- */
  function initWordLight() {
    var el = document.querySelector('[data-light]');
    if (!el) return;
    var words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    var spans = words.map(function (w, i) {
      var s = document.createElement('span');
      s.className = 'light-w';
      s.textContent = w;
      el.appendChild(s);
      if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
      return s;
    });
    el.classList.add('is-lighting');
    var lit = -1;
    onScroll(function (vh) {
      var r = el.getBoundingClientRect();
      // From the statement's top at 90% of the screen to its foot at 72%, so it is fully lit
      // by the time the section settles under the header
      var p = clamp((vh * 0.9 - r.top) / (vh * 0.18 + r.height), 0, 1);
      var n = Math.round(p * spans.length);
      if (n === lit) return null;
      return function () {
        lit = n;
        spans.forEach(function (s, i) { s.classList.toggle('is-lit', i < n); });
      };
    });
  }

  /* ---------- Experience: the spine fills as a reading line (55% down the screen) moves through
     the roles, and each role's dot turns amber when the fill reaches it ---------- */
  function initSpine() {
    var wrap = document.querySelector('.timeline-wrap');
    var fill = wrap && wrap.querySelector('.timeline__fill');
    var head = wrap && wrap.querySelector('.timeline__head');
    if (!fill) return;
    var roles = Array.prototype.slice.call(wrap.querySelectorAll('.role'));
    var dotOffset = 64;
    function measure() {
      var t = parseFloat(window.getComputedStyle(roles[0], '::before').top);
      if (!isNaN(t)) dotOffset = t + 7;
    }
    measure();
    window.addEventListener('resize', measure);
    onScroll(function (vh) {
      var line = vh * 0.55;
      var r = wrap.getBoundingClientRect();
      var p = clamp((line - r.top) / r.height, 0, 1);
      var reached = roles.map(function (role) { return role.getBoundingClientRect().top + dotOffset <= line; });
      var headY = p * r.height;
      return function () {
        fill.style.transform = 'scaleY(' + p.toFixed(4) + ')';
        // A glowing head rides the end of the fill
        if (head) head.style.transform = 'translate3d(0,' + headY.toFixed(1) + 'px,0)';
        roles.forEach(function (role, i) { role.classList.toggle('is-reached', reached[i]); });
      };
    });
  }

  /* ---------- Hero: the floating dashboards lean away from a mouse pointer, each by its depth,
     so they read as further back than the globe. They never drift with the scroll, which would
     carry them over the caption. ---------- */
  function initFloatWindows() {
    var hero = document.getElementById('top');
    var tracks = Array.prototype.slice.call(document.querySelectorAll('.float-window__track'));
    if (!hero || !tracks.length) return;
    var depth = tracks.map(function (t) { return parseFloat(t.getAttribute('data-depth')) || 1; });
    var lean = { x: 0, y: 0, tx: 0, ty: 0 }, raf = 0, last = 0;
    function write() {
      tracks.forEach(function (t, i) {
        var d = depth[i];
        t.style.transform = 'translate3d(' + (-lean.x * 18 * d).toFixed(2) + 'px,' + (-lean.y * 12 * d).toFixed(2) + 'px,0)';
      });
    }
    function frame(time) {
      raf = 0;
      var dt = last ? Math.min(0.05, (time - last) / 1000) : 1 / 60;
      last = time;
      var k = 1 - Math.exp(-dt * 4);
      lean.x += (lean.tx - lean.x) * k;
      lean.y += (lean.ty - lean.y) * k;
      write();
      if (Math.abs(lean.tx - lean.x) + Math.abs(lean.ty - lean.y) > 0.002) raf = window.requestAnimationFrame(frame);
      else last = 0;
    }
    function kick() { if (!raf) raf = window.requestAnimationFrame(frame); }
    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || !finePointer() || reducedMotion()) return;
      lean.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      lean.ty = (e.clientY / window.innerHeight - 0.5) * 2;
      kick();
    });
    hero.addEventListener('pointerleave', function () { lean.tx = 0; lean.ty = 0; kick(); });
  }

  /* ---------- Projects: each framed dashboard straightens into focus as it nears the middle of
     the screen, leans toward a mouse pointer, and can be dragged to spin; it springs back on release.
     Positions are read from the untransformed parent, so the frame's own turn never feeds back. ---------- */
  function initShowcase() {
    var frames = Array.prototype.slice.call(document.querySelectorAll('[data-spin]'));
    if (!frames.length) return;
    var items = frames.map(function (el) {
      return { el: el, box: el.parentElement, side: 1, near: true, s: 0, spin: 0, vel: 0, dragging: false,
               lastX: 0, hx: 0, hy: 0, tx: 0, ty: 0, raf: 0, last: 0 };
    });

    // A frame left of its text opens toward the right, and the reverse; a stacked frame faces front
    function measureSides() {
      items.forEach(function (it) {
        var r = it.box.getBoundingClientRect(), rr = it.box.parentElement.getBoundingClientRect();
        var mid = r.left + r.width / 2, rowMid = rr.left + rr.width / 2;
        it.side = Math.abs(mid - rowMid) < 8 ? 0 : (mid < rowMid ? 1 : -1);
      });
    }

    function render(it) {
      var still = reducedMotion();
      var s = still ? 0 : it.s;
      var rotY = (still ? 0 : it.side * (3 + 13 * Math.abs(s))) + it.spin + it.hx * 6;
      var rotX = s * 10 - it.hy * 4;
      var scale = 1 - Math.abs(s) * 0.06;
      it.el.style.transform = 'perspective(1600px) rotateY(' + rotY.toFixed(2) + 'deg) rotateX(' +
        rotX.toFixed(2) + 'deg) scale(' + scale.toFixed(4) + ')';
    }

    function step(it, time) {
      it.raf = 0;
      var dt = it.last ? Math.min(0.05, (time - it.last) / 1000) : 1 / 60;
      it.last = time;
      if (!it.dragging) {
        // A light spring returns the spin to rest, with a small, settled overshoot
        it.vel += (-90 * it.spin - 14 * it.vel) * dt;
        it.spin += it.vel * dt;
      }
      var k = 1 - Math.exp(-dt * 8);
      it.hx += (it.tx - it.hx) * k;
      it.hy += (it.ty - it.hy) * k;
      render(it);
      var moving = it.dragging || Math.abs(it.spin) > 0.05 || Math.abs(it.vel) > 0.05 ||
        Math.abs(it.tx - it.hx) + Math.abs(it.ty - it.hy) > 0.002;
      if (moving) it.raf = window.requestAnimationFrame(function (t) { step(it, t); });
      else it.last = 0;
    }
    function kick(it) { if (!it.raf) it.raf = window.requestAnimationFrame(function (t) { step(it, t); }); }

    items.forEach(function (it) {
      var el = it.el;
      el.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        it.dragging = true;
        it.lastX = e.clientX;
        it.vel = 0;
        el.classList.add('is-dragging');
        if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
        kick(it);
      });
      el.addEventListener('pointermove', function (e) {
        if (it.dragging) {
          var dx = e.clientX - it.lastX;
          it.lastX = e.clientX;
          it.spin = clamp(it.spin + dx * 0.35, -42, 42);
          kick(it);
        } else if (e.pointerType === 'mouse' && finePointer() && !reducedMotion()) {
          var r = it.box.getBoundingClientRect();
          it.tx = (e.clientX - r.left) / r.width - 0.5;
          it.ty = (e.clientY - r.top) / r.height - 0.5;
          kick(it);
        }
      });
      function release() {
        if (!it.dragging) return;
        it.dragging = false;
        el.classList.remove('is-dragging');
        if (reducedMotion()) { it.spin = 0; it.vel = 0; render(it); return; }
        kick(it);
      }
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('pointerleave', function () { it.tx = 0; it.ty = 0; kick(it); });
    });

    // Only frames near the screen follow the scroll
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var it = items[frames.indexOf(entry.target)];
          if (it) it.near = entry.isIntersecting;
        });
      }, { rootMargin: '25% 0px' });
      frames.forEach(function (el) { io.observe(el); });
    }
    measureSides();
    window.addEventListener('resize', measureSides);

    onScroll(function (vh) {
      var reads = items.map(function (it) {
        if (!it.near) return null;
        var r = it.box.getBoundingClientRect();
        return clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
      });
      return function () {
        items.forEach(function (it, i) {
          if (reads[i] === null) return;
          it.s = reads[i];
          if (!it.raf) render(it);
        });
      };
    });
  }

  /* ---------- Service-level model (Strategy): safety stock = z × demand variability × √lead time.
     Dragging on the chart moves the point 1:1 with the pointer; the slider and its arrow keys step it
     directly; a preset glides there on a critically damped spring (instant in reduced motion).
     The chart is drawn in the HTML, so without JavaScript it still shows the 95% reading.
     Geometry here must match the SVG in index.html. ---------- */
  function initTradeoff() {
    var box = document.querySelector('[data-tradeoff]');
    if (!box) return;
    var input = box.querySelector('[data-tradeoff-input]');
    var svg = box.querySelector('.tradeoff__svg');
    if (!input || !svg) return;
    function q(sel) { return box.querySelector(sel); }
    var out = { level: q('[data-tradeoff-level]'), index: q('[data-tradeoff-index]'), risk: q('[data-tradeoff-risk]') };
    var dot = q('[data-tradeoff-dot]'), halo = q('[data-tradeoff-halo]'), gx = q('[data-tradeoff-gx]'), gy = q('[data-tradeoff-gy]');
    var clipRect = q('[data-tradeoff-clip]'), tag = q('[data-tradeoff-tag]'), tagText = q('[data-tradeoff-tag-text]');
    var presets = Array.prototype.slice.call(box.querySelectorAll('[data-tradeoff-preset]'));
    var MIN = 80, MAX = 99.9, X0 = 64, X1 = 612, Y0 = 28, Y1 = 318, IMIN = 60, IMAX = 250;

    /* Inverse of the standard normal distribution (Acklam's rational approximation, |error| < 1.2e-9) */
    function probit(p) {
      var a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239];
      var b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
      var c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
      var d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
      var lo = 0.02425, r, t;
      if (p < lo) {
        t = Math.sqrt(-2 * Math.log(p));
        return (((((c[0] * t + c[1]) * t + c[2]) * t + c[3]) * t + c[4]) * t + c[5]) / ((((d[0] * t + d[1]) * t + d[2]) * t + d[3]) * t + 1);
      }
      if (p > 1 - lo) {
        t = Math.sqrt(-2 * Math.log(1 - p));
        return -(((((c[0] * t + c[1]) * t + c[2]) * t + c[3]) * t + c[4]) * t + c[5]) / ((((d[0] * t + d[1]) * t + d[2]) * t + d[3]) * t + 1);
      }
      t = p - 0.5; r = t * t;
      return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * t / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    }
    var Z90 = probit(0.9);
    function indexOf(level) { return probit(level / 100) / Z90 * 100; }
    function xOf(level) { return X0 + (level - MIN) / (MAX - MIN) * (X1 - X0); }
    function yOf(index) { return Y1 - (index - IMIN) / (IMAX - IMIN) * (Y1 - Y0); }
    function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

    var value = parseFloat(input.value) || 95;
    function render(level) {
      level = clamp(Math.round(level * 10) / 10, MIN, MAX);
      value = level;
      var idx = indexOf(level), x = xOf(level), y = yOf(idx);
      var delta = Math.round(idx - 100);
      var odds = Math.round(1 / (1 - level / 100));
      if (out.level) out.level.textContent = level.toFixed(1) + '%';
      if (out.index) out.index.textContent = String(Math.round(idx));
      if (out.risk) out.risk.textContent = '1 in ' + group(odds);
      dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
      halo.setAttribute('cx', x.toFixed(1)); halo.setAttribute('cy', y.toFixed(1));
      gx.setAttribute('x1', x.toFixed(1)); gx.setAttribute('x2', x.toFixed(1)); gx.setAttribute('y1', y.toFixed(1));
      gy.setAttribute('y1', y.toFixed(1)); gy.setAttribute('y2', y.toFixed(1)); gy.setAttribute('x2', x.toFixed(1));
      clipRect.setAttribute('width', Math.max(0, x - X0).toFixed(1));
      tagText.textContent = (delta > 0 ? '+' : delta < 0 ? '−' : '±') + Math.abs(delta) + '% stock';
      var tx = clamp(x, X0 + 44, X1 - 44), ty = Math.max(Y0 + 4, y - 40);
      tag.setAttribute('transform', 'translate(' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ')');
      if (String(input.value) !== String(level)) input.value = level;
      input.style.setProperty('--fill', ((level - MIN) / (MAX - MIN) * 100).toFixed(2) + '%');
      input.setAttribute('aria-valuetext', level.toFixed(1) + ' percent service level; safety stock ' + Math.round(idx) + ', where 90 percent is 100; one stockout in ' + group(odds) + ' cycles');
      presets.forEach(function (b) { b.setAttribute('aria-pressed', String(parseFloat(b.getAttribute('data-tradeoff-preset')) === level)); });
    }

    // A preset glides on a critically damped spring (response 0.38 s) from wherever the point is now
    var anim = 0;
    function stopAnim() { if (anim) window.cancelAnimationFrame(anim); anim = 0; }
    function glideTo(target) {
      stopAnim();
      if (reducedMotion()) { render(target); return; }
      var y = value, v = 0, last = 0, omega = 2 * Math.PI / 0.38;
      function step(time) {
        var dt = last ? Math.min(0.032, (time - last) / 1000) : 1 / 60;
        last = time;
        for (var k = 0, h = dt / 4; k < 4; k++) { v += (-omega * omega * (y - target) - 2 * omega * v) * h; y += v * h; }
        if (Math.abs(y - target) < 0.02 && Math.abs(v) < 0.05) { anim = 0; render(target); return; }
        render(y);
        anim = window.requestAnimationFrame(step);
      }
      anim = window.requestAnimationFrame(step);
    }

    input.addEventListener('input', function () { stopAnim(); render(parseFloat(input.value)); });
    presets.forEach(function (b) {
      b.addEventListener('click', function () { glideTo(parseFloat(b.getAttribute('data-tradeoff-preset'))); });
    });

    // Direct manipulation on the chart: the point follows the pointer's x, with no easing
    var dragging = null;
    function levelAt(clientX) {
      var r = svg.getBoundingClientRect();
      var vx = (clientX - r.left) / r.width * 640;
      return MIN + clamp((vx - X0) / (X1 - X0), 0, 1) * (MAX - MIN);
    }
    svg.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      stopAnim();
      dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, active: e.pointerType === 'mouse' };
      if (dragging.active) {
        if (svg.setPointerCapture) svg.setPointerCapture(e.pointerId);
        render(levelAt(e.clientX));
        e.preventDefault();
      }
    });
    svg.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== dragging.id) return;
      if (!dragging.active) {
        // Touch: commit after 8px sideways; a vertical swipe stays a page scroll
        var dx = Math.abs(e.clientX - dragging.x), dy = Math.abs(e.clientY - dragging.y);
        if (dx < 8 && dy < 8) return;
        if (dy >= dx) { dragging = null; return; }
        dragging.active = true;
        if (svg.setPointerCapture) svg.setPointerCapture(e.pointerId);
      }
      render(levelAt(e.clientX));
      e.preventDefault();
    });
    function end(e) {
      if (!dragging || e.pointerId !== dragging.id) return;
      // A plain tap on touch places the point too
      if (!dragging.active && e.type === 'pointerup') render(levelAt(e.clientX));
      dragging = null;
    }
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);

    render(value);
  }

  /* ---------- Theme: light or dark. The page starts on the visitor's saved choice, else the system's
     setting (set before first paint in the page head). The switch flips it, remembers it, and follows
     the system again only while the visitor has not chosen. Where the browser supports it, the switch
     cross-fades the whole page in full motion. ---------- */
  function initThemeToggle() {
    var btn = document.querySelector('[data-theme-toggle]');
    var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    function current() { return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
    function saved() {
      try { var t = window.localStorage.getItem('theme'); return t === 'light' || t === 'dark' ? t : null; }
      catch (e) { return null; }
    }
    function paintMeta(theme) {
      Array.prototype.forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) {
        m.setAttribute('content', theme === 'dark' ? '#080B12' : '#F5F4F1');
      });
    }
    function sync() {
      if (!btn) return;
      var dark = current() === 'dark';
      btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
      btn.setAttribute('aria-pressed', String(dark));
    }
    function apply(theme, remember) {
      if (theme === current()) return;
      function swap() {
        root.setAttribute('data-theme', theme);
        paintMeta(theme);
        sync();
        window.dispatchEvent(new Event('themechange'));
      }
      if (remember) { try { window.localStorage.setItem('theme', theme); } catch (e) { /* private mode */ } }
      if (document.startViewTransition && !reducedMotion() && !document.hidden) document.startViewTransition(swap);
      else swap();
    }
    if (saved()) paintMeta(current());
    if (darkQuery && darkQuery.addEventListener) {
      darkQuery.addEventListener('change', function (e) { if (!saved()) apply(e.matches ? 'dark' : 'light', false); });
    }
    if (!btn) return;
    btn.hidden = false;
    sync();
    btn.addEventListener('click', function () { apply(current() === 'dark' ? 'light' : 'dark', true); });
  }

  /* ---------- Smooth wheel scrolling (mouse and trackpad, full motion only). The page keeps its native
     scroll, so sticky sections, anchors, keyboard, touch and the scroll-driven effects all behave as
     before; a wheel step just eases to its target instead of jumping. Anything else that scrolls the
     page (a key, an anchor) takes over at once. Scroll areas inside the
     page, sideways swipes and pinch-zoom are left alone. ---------- */
  function initSmoothScroll() {
    if (!finePointerQuery) return;
    var target = 0, current = 0, written = -1, raf = 0, last = 0;
    function maxY() { return Math.max(0, document.documentElement.scrollHeight - window.innerHeight); }
    function stop() {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0; last = 0; written = -1;
    }
    function to(y) {
      written = y; // fractions kept: whole pixels would make the slow end of the glide step
      try { window.scrollTo({ top: written, left: 0, behavior: 'instant' }); }
      catch (e) { window.scrollTo(0, written); }
      syncScrollFrame();
    }
    function frame(time) {
      raf = 0;
      // Someone else moved the page since our last step: let them have it
      if (written >= 0 && Math.abs(window.scrollY - written) > 2) { stop(); return; }
      // A slow frame still covers its share of the distance, so a busy page never scrolls in slow motion
      var dt = last ? Math.min(0.1, (time - last) / 1000) : 1 / 60;
      last = time;
      current += (target - current) * (1 - Math.exp(-dt * 6.5));
      if (Math.abs(target - current) < 0.3) { current = target; to(current); stop(); return; }
      to(current);
      raf = window.requestAnimationFrame(frame);
    }
    function scrollsItself(el, dy) {
      for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        var style = window.getComputedStyle(el);
        if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
          if ((dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) || (dy < 0 && el.scrollTop > 0)) return true;
        }
      }
      return false;
    }
    window.addEventListener('wheel', function (e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || reducedMotion() || !finePointer()) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
      if (scrollsItself(e.target, e.deltaY)) return;
      e.preventDefault();
      if (!raf) { current = target = window.scrollY; }
      var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight * 0.9 : 1;
      target = clamp(target + e.deltaY * unit, 0, maxY());
      if (!raf) raf = window.requestAnimationFrame(frame);
    }, { passive: false });
    window.addEventListener('motionchange', function () { if (reducedMotion()) stop(); });
    window.addEventListener('resize', function () { target = clamp(target, 0, maxY()); });
    // Keys, the scrollbar, a touch or a click on a link take over at once: the ease never fights them
    ['keydown', 'mousedown', 'touchstart'].forEach(function (type) {
      window.addEventListener(type, function () { if (raf) stop(); }, { passive: true, capture: true });
    });
  }

  /* ---------- Tiles lean toward a mouse pointer in 3D and settle back when it leaves. One listener
     serves every [data-lean] element; bigger tiles lean less, so their far edge stays close to the page.
     The tile's box is measured when the pointer arrives, so its own lean never feeds back. ---------- */
  function initLean() {
    if (!finePointerQuery) return;
    var moving = [], current = null, box = null, raf = 0, last = 0;

    function state(el) {
      if (!el.leanState) el.leanState = { el: el, x: 0, y: 0, tx: 0, ty: 0, max: 4 };
      return el.leanState;
    }
    function frame(time) {
      raf = 0;
      var dt = last ? Math.min(0.05, (time - last) / 1000) : 1 / 60;
      last = time;
      var k = 1 - Math.exp(-dt * 10);
      moving = moving.filter(function (s) {
        s.x += (s.tx - s.x) * k;
        s.y += (s.ty - s.y) * k;
        var settled = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) < 0.001;
        if (settled && !s.tx && !s.ty) { s.x = 0; s.y = 0; s.el.style.transform = ''; return false; }
        s.el.style.transform = 'perspective(900px) rotateX(' + (-s.y * s.max).toFixed(2) + 'deg) rotateY(' + (s.x * s.max).toFixed(2) + 'deg)';
        return !settled;
      });
      if (moving.length) raf = window.requestAnimationFrame(frame);
      else last = 0;
    }
    function track(s) {
      if (moving.indexOf(s) < 0) moving.push(s);
      if (!raf) raf = window.requestAnimationFrame(frame);
    }
    function release(el) {
      if (!el) return;
      var s = state(el);
      s.tx = 0; s.ty = 0;
      track(s);
    }

    document.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || !finePointer() || reducedMotion()) return;
      var el = e.target.closest ? e.target.closest('[data-lean]') : null;
      if (el !== current) { release(current); current = el; box = null; }
      if (!el) return;
      if (!box) box = el.getBoundingClientRect();
      var s = state(el);
      s.max = clamp(1100 / Math.max(box.width, box.height), 1.5, 6);
      s.tx = clamp((e.clientX - box.left) / box.width - 0.5, -0.5, 0.5) * 2;
      s.ty = clamp((e.clientY - box.top) / box.height - 0.5, -0.5, 0.5) * 2;
      // The tile's spotlight (styles.css) follows the pointer
      el.style.setProperty('--mx', (e.clientX - box.left).toFixed(0) + 'px');
      el.style.setProperty('--my', (e.clientY - box.top).toFixed(0) + 'px');
      track(s);
    }, { passive: true });
    // A scroll moves the tile under a still pointer, so measure it again on the next move
    window.addEventListener('scroll', function () { box = null; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', function () { release(current); current = null; });
  }

  /* ---------- Magnetic buttons: [data-magnet] buttons drift a few pixels toward a mouse pointer and
     settle back when it leaves. The offset uses the CSS translate property, so the press scale on
     transform stays independent. ---------- */
  function initMagnetic() {
    if (!finePointerQuery) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-magnet]'), function (btn) {
      var x = 0, y = 0, tx = 0, ty = 0, raf = 0, last = 0;
      function frame(time) {
        raf = 0;
        var dt = last ? Math.min(0.05, (time - last) / 1000) : 1 / 60;
        last = time;
        var k = 1 - Math.exp(-dt * 12);
        x += (tx - x) * k;
        y += (ty - y) * k;
        if (Math.abs(tx - x) + Math.abs(ty - y) < 0.05) { x = tx; y = ty; last = 0; }
        else raf = window.requestAnimationFrame(frame);
        btn.style.translate = (x || y) ? x.toFixed(2) + 'px ' + y.toFixed(2) + 'px' : '';
      }
      function kick() { if (!raf) raf = window.requestAnimationFrame(frame); }
      btn.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse' || !finePointer() || reducedMotion()) return;
        // Measure the resting box, without the button's own drift
        var r = btn.getBoundingClientRect();
        tx = ((e.clientX - (r.left - x)) / r.width - 0.5) * 10;
        ty = ((e.clientY - (r.top - y)) / r.height - 0.5) * 8;
        kick();
      });
      btn.addEventListener('pointerleave', function () { tx = 0; ty = 0; kick(); });
    });
  }

  /* ---------- Continuous CSS animations (the auroras, the marquee) pause while out of view, so the
     compositor does no work for what nobody can see ---------- */
  function initIdleAnimations() {
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { entry.target.classList.toggle('is-idle', !entry.isIntersecting); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.hero, .marquee, .contact__grid'), function (el) { io.observe(el); });
  }

  /* ---------- Animations switch: turns full motion on or off for this visitor and remembers it ---------- */
  function initMotionToggle() {
    var btn = document.querySelector('[data-motion-toggle]');
    if (!btn) return;
    function sync() { btn.setAttribute('aria-pressed', String(!reducedMotion())); }
    btn.hidden = false;
    sync();
    btn.addEventListener('click', function () { setMotion(reducedMotion() ? 'full' : 'reduced', true); });
    window.addEventListener('motionchange', sync);
  }

  /* ---------- Motion note: on a device that asks for reduced motion, a small prompt offers the full
     animations until the visitor chooses. Either answer is remembered, so it never returns. ---------- */
  function initMotionNote() {
    var note = document.querySelector('[data-motion-note]');
    if (!note) return;
    var answered = false;
    function update() {
      note.hidden = answered || !!savedMotion() || !reducedMotion() || !(motionQuery && motionQuery.matches);
    }
    note.querySelector('[data-motion-on]').addEventListener('click', function () {
      answered = true;
      setMotion('full', true);
      update();
    });
    note.querySelector('[data-motion-keep]').addEventListener('click', function () {
      answered = true;
      try { window.localStorage.setItem('motion', 'reduced'); } catch (e) { /* private mode: this visit only */ }
      update();
    });
    window.addEventListener('motionchange', function () { if (savedMotion()) answered = true; update(); });
    update();
  }

  /* ---------- Copy email: progressive enhancement, shown only when the Clipboard API exists ---------- */
  function initCopy() {
    var btn = document.querySelector('[data-copy]');
    var status = document.querySelector('.copy-status');
    if (!btn || !navigator.clipboard || !window.isSecureContext) return;
    btn.hidden = false;
    var timer = 0;
    btn.addEventListener('click', function () {
      navigator.clipboard.writeText(btn.getAttribute('data-copy')).then(function () {
        if (status) status.textContent = 'Email copied';
      }, function () {
        if (status) status.textContent = 'Copy failed. Select the address instead.';
      }).then(function () {
        window.clearTimeout(timer);
        timer = window.setTimeout(function () { if (status) status.textContent = ''; }, 2600);
      });
    });
  }

  function initYear() {
    var el = document.querySelector('[data-year]');
    if (el) el.textContent = String(new Date().getFullYear());
  }

  /* ==========================================================================
     3D foundation (three.js)
     three.js loads once, after the page itself has loaded, and all three
     scenes share it. Each scene gets a "stage": a renderer sized to its host, a
     render loop that stops off screen or in a background tab, DPR capped at 2.
     ========================================================================== */
  // Tested once and released at once: a browser allows about 16 contexts, and closes the oldest scene beyond that
  var webglOk = null;
  function webglAvailable() {
    if (webglOk !== null) return webglOk;
    try {
      var c = document.createElement('canvas');
      var gl = window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'));
      webglOk = !!gl;
      var ext = gl && gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    } catch (e) { webglOk = false; }
    return webglOk;
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }

  var threeReady = null;
  /** Loads three.js after window load, in idle time, so it never delays first paint. */
  function loadThree() {
    if (!threeReady) {
      threeReady = new Promise(function (resolve, reject) {
        function start() {
          if (window.THREE) { resolve(window.THREE); return; }
          loadScript(ASSET_BASE + 'assets/vendor/three.min.js').then(function () {
            if (window.THREE) resolve(window.THREE);
            else reject(new Error('three.js unavailable'));
          }, reject);
        }
        function schedule() {
          if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 1200 });
          else window.setTimeout(start, 200);
        }
        if (document.readyState === 'complete') schedule();
        else window.addEventListener('load', schedule, { once: true });
      });
    }
    return threeReady;
  }

  /** sRGB colour as a shader vector. Custom shaders write it unconverted, so it renders exactly as the hex. */
  function srgb(THREE, hex) {
    return new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  }
  /** Mixes two hex colours: used to derive tone steps from the design tokens. */
  function mixHex(a, b, t) {
    function ch(c, s) { return (c >> s) & 255; }
    function m(s) { return Math.round(lerp(ch(a, s), ch(b, s), t)); }
    return (m(16) << 16) | (m(8) << 8) | m(0);
  }

  /* ---------- 3D scenes in the light theme ----------
     The stage scenes were drawn for a dark screen. In the light theme each material is re-toned once:
     the dark navy bodies, pads and grid lines become cool light greys, and the bright accents (cyan,
     blue, green, amber) deepen a little so they still read on a light panel. Face shaders keep their
     top-lit, side-shaded look, re-derived from the new body colour. Each material remembers its
     original colours, so switching back to dark restores them exactly. */
  function themeIsLight() { return root.getAttribute('data-theme') === 'light'; }
  function rgbToHsl(r, g, b) {
    var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, h = 0, s = 0;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    function f(p, q, t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    }
    if (!s) return [l, l, l];
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)];
  }
  // One sRGB colour (0–1 channels) re-toned for a light panel
  function toneForLight(rgb) {
    var hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]), h = hsl[0], s = hsl[1], l = hsl[2];
    var chroma = Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]);
    // Dark and greyish (the navy family) is structure; dark but colourful is a shaded accent
    if (l < 0.36 && chroma < 0.3) return hslToRgb(h, s * 0.42, 0.74 + l * 0.4); // bodies, pads, grid lines
    return hslToRgb(h, Math.min(1, s * 1.08), clamp(l * 0.8, 0.26, 0.56)); // accents
  }
  function mixRgb(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function readColour(v) {
    if (v && v.isColor) { var o = {}; v.getRGB(o, window.THREE.SRGBColorSpace); return [o.r, o.g, o.b]; }
    return [v.x, v.y, v.z];
  }
  function writeColour(v, rgb) {
    if (v && v.isColor) v.setRGB(rgb[0], rgb[1], rgb[2], window.THREE.SRGBColorSpace);
    else v.set(rgb[0], rgb[1], rgb[2]);
  }
  function toneMaterial(mat, light) {
    if (mat.userData && mat.userData.keepTone) return;
    var THREE = window.THREE, ud = mat.userData;
    if (!ud.base) {
      ud.base = { color: mat.color ? readColour(mat.color) : null, blending: mat.blending, u: {} };
      if (mat.uniforms) Object.keys(mat.uniforms).forEach(function (k) {
        var v = mat.uniforms[k] && mat.uniforms[k].value;
        if (v && (v.isColor || v.isVector3) && /^u(Color|Top|Lit|Shade)$/.test(k)) ud.base.u[k] = readColour(v);
      });
    }
    var b = ud.base, u = mat.uniforms;
    if (!light) {
      if (b.color) writeColour(mat.color, b.color);
      Object.keys(b.u).forEach(function (k) { writeColour(u[k].value, b.u[k]); });
      if (mat.blending !== b.blending) { mat.blending = b.blending; mat.needsUpdate = true; }
      return;
    }
    if (b.color) writeColour(mat.color, toneForLight(b.color));
    if (b.u.uLit && b.u.uTop && b.u.uShade) {
      var lit = toneForLight(b.u.uLit);
      writeColour(u.uLit.value, lit);
      writeColour(u.uTop.value, mixRgb(lit, [1, 1, 1], 0.32));
      writeColour(u.uShade.value, mixRgb(lit, [0.33, 0.37, 0.45], 0.32));
    }
    if (b.u.uColor) writeColour(u.uColor.value, toneForLight(b.u.uColor));
    if (mat.blending === THREE.AdditiveBlending) { mat.blending = THREE.NormalBlending; mat.needsUpdate = true; }
  }
  function toneScene(stage) {
    var key = themeIsLight() ? 'light' : 'dark';
    stage.scene.traverse(function (obj) {
      var mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
      mats.forEach(function (m) {
        if (m.userData.tone === key) return;
        toneMaterial(m, key === 'light');
        m.userData.tone = key;
      });
    });
  }

  function createStage(host, fov, opts) {
    opts = opts || {};
    var THREE = window.THREE;
    // Above 1.5x the pixels are too small for jagged edges to show, so the GPU skips multisampling there
    var pixelRatio = Math.min(window.devicePixelRatio || 1, opts.ratio || 2);
    var renderer = new THREE.WebGLRenderer({ antialias: opts.antialias || pixelRatio < 1.5, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x000000, 0);
    host.insertBefore(renderer.domElement, host.firstChild);

    var stage = {
      renderer: renderer,
      scene: new THREE.Scene(),
      camera: new THREE.PerspectiveCamera(fov, 1, 0.1, 100),
      pixelRatio: pixelRatio,
      width: 0,
      height: 0,
      onScreen: true,
      update: null,       // (dt) → advance the scene
      afterRender: null,  // → position HTML labels
      onResize: null,     // (width, height)
      themable: true,     // re-toned for the light theme (the globe and the contact backdrop opt out)
      animating: function () { return true; }
    };
    var rafId = 0, last = 0, lost = false, frames = 0, slow = 0;

    /* Frame budget: if this scene keeps missing frames on a slower device, step its resolution down
       so the motion stays smooth. Once it has run smoothly for a few seconds it may step back up, once,
       so a busy moment (or a background tab) never leaves it soft, and it cannot oscillate. */
    var full = pixelRatio, floor = Math.min(full, opts.minRatio || 1), smooth = 0, raised = false;
    function setResolution(next) {
      stage.pixelRatio = next;
      renderer.setPixelRatio(next);
      stage.width = 0;
      stage.resize();
    }

    function frame(time) {
      rafId = 0;
      if (lost) return;
      var raw = last ? time - last : 0;
      if (raw > 0 && raw < 80) { // longer gaps are a paused or throttled page, not a slow scene
        frames++;
        if (raw > 22) { slow++; smooth = 0; } else smooth++;
        if (frames >= 45) {
          if (slow > 22 && stage.pixelRatio > floor) setResolution(Math.max(floor, stage.pixelRatio > 1.5 ? 1.5 : stage.pixelRatio > 1.25 ? 1.25 : 1));
          frames = slow = 0;
        }
        if (smooth > 300 && !raised && stage.pixelRatio < full) { raised = true; setResolution(full); }
      }
      var dt = last ? Math.min(0.05, (time - last) / 1000) : 1 / 60;
      last = time;
      if (stage.update) stage.update(dt);
      // Materials added after the first frame are toned too: each is visited once per theme
      if (stage.themable) toneScene(stage);
      renderer.render(stage.scene, stage.camera);
      if (stage.afterRender) stage.afterRender();
      if (stage.animating() && stage.onScreen && !document.hidden) rafId = window.requestAnimationFrame(frame);
      else last = 0;
    }
    // Shaders compile in the background before the first frame, so a scene arriving never stalls the scroll
    var prepared = 0;
    function prepare() {
      prepared = 1;
      if (stage.themable) toneScene(stage);
      var go = function () { prepared = 2; stage.requestRender(); };
      if (!renderer.compileAsync || !renderer.getContext().getExtension('KHR_parallel_shader_compile')) { go(); return; }
      renderer.compileAsync(stage.scene, stage.camera).then(go, go);
    }
    stage.requestRender = function () {
      if (prepared < 2) { if (!prepared) window.setTimeout(function () { if (!prepared) prepare(); }, 0); return; }
      if (!rafId && !lost && stage.onScreen && !document.hidden) rafId = window.requestAnimationFrame(frame);
    };

    stage.resize = function () {
      var rect = host.getBoundingClientRect();
      var w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
      if (w === stage.width && h === stage.height) return;
      stage.width = w;
      stage.height = h;
      renderer.setSize(w, h, false);
      stage.camera.aspect = w / h;
      stage.camera.updateProjectionMatrix();
      if (stage.onResize) stage.onResize(w, h);
      stage.requestRender();
    };

    // Render only while on screen and while the tab is visible
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        stage.onScreen = entries[entries.length - 1].isIntersecting;
        if (stage.onScreen) stage.requestRender();
      }).observe(host);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) stage.requestRender(); });
    window.addEventListener('motionchange', stage.requestRender);
    window.addEventListener('themechange', stage.requestRender);
    if ('ResizeObserver' in window) new ResizeObserver(stage.resize).observe(host);
    else window.addEventListener('resize', stage.resize);

    renderer.domElement.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      lost = true;
      host.classList.add('is-unavailable');
    });
    return stage;
  }

  /** Build lazy Three.js stages reliably on intersection, rapid scroll jumps, or hash navigation. */
  var stageQueue = [];
  /** On computers, build the scenes one at a time while the page is idle, before the reader reaches them. */
  function buildAhead() {
    var c = navigator.connection;
    if (!finePointer() || window.innerWidth < 1024 || (c && c.saveData)) return;
    var idle = window.requestIdleCallback || function (fn) { return window.setTimeout(fn, 200); };
    function next() {
      var job = stageQueue.shift();
      if (!job) return;
      idle(function () { job(); window.setTimeout(next, 900); }, { timeout: 4000 });
    }
    window.setTimeout(next, 2500); // the hero settles first
  }
  function observeStageStart(host, start) {
    var done = false, io = null;
    function trigger() {
      if (done) return;
      done = true;
      if (io) io.disconnect();
      window.removeEventListener('scroll', check);
      start();
    }
    function check() {
      if (done) return;
      var r = host.getBoundingClientRect();
      var vh = window.innerHeight || 900;
      if (r.top < vh + 1100 && r.bottom > -1100) trigger();
    }
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) trigger();
      }, { rootMargin: '1100px 0px' });
      io.observe(host);
    }
    window.addEventListener('scroll', check, { passive: true });
    stageQueue.push(trigger);
    check();
  }

  /**
   * Drag to turn a model: az and el are camera offsets in radians, within range, that coast after
   * a flick and ease back to the framed view after a pause. A mouse over the model sets leanX and
   * leanY (−1 to 1) so it can lean toward the pointer. Call step(dt, still) once per frame.
   */
  function dragToTurn(host, stage, range) {
    var turn = { az: 0, el: 0, leanX: 0, leanY: 0 };
    var on = false, x = 0, y = 0, vaz = 0, idle = 0, tx = 0, ty = 0;
    host.addEventListener('pointerdown', function (e) {
      on = true; x = e.clientX; y = e.clientY; vaz = 0; idle = 0;
      host.classList.add('is-dragging');
      if (host.setPointerCapture) host.setPointerCapture(e.pointerId);
      stage.requestRender();
    });
    host.addEventListener('pointermove', function (e) {
      if (on) {
        vaz = -(e.clientX - x) * 0.006;
        turn.az = clamp(turn.az + vaz, -range.az, range.az);
        turn.el = clamp(turn.el + (e.clientY - y) * 0.004, range.down, range.up);
        x = e.clientX; y = e.clientY;
        stage.requestRender();
      } else if (e.pointerType === 'mouse' && finePointer()) {
        var r = host.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      }
    });
    function end() {
      if (!on) return;
      on = false;
      host.classList.remove('is-dragging');
      stage.requestRender();
    }
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', end);
    host.addEventListener('lostpointercapture', end);
    host.addEventListener('pointerleave', function () { tx = 0; ty = 0; });

    turn.moving = function () { return on || Math.abs(turn.az) + Math.abs(turn.el) > 0.001; };
    turn.step = function (dt, still) {
      if (on) {
        idle = 0;
      } else {
        turn.az = clamp(turn.az + vaz, -range.az, range.az);
        vaz *= Math.pow(0.9, dt * 60);
        idle += dt;
        if (idle > 3) {
          var back = Math.exp(-dt * 2.2);
          turn.az *= back; turn.el *= back;
        }
      }
      var k = 1 - Math.exp(-dt * 3);
      turn.leanX += ((still ? 0 : tx) - turn.leanX) * k;
      turn.leanY += ((still ? 0 : ty) - turn.leanY) * k;
    };
    return turn;
  }

  /** Round, anti-aliased points whose size is set in world units, so they shrink with distance. */
  var DOT_VERTEX = [
    'uniform float uTime;',
    'uniform float uSize;',
    'uniform float uHalfHeight;',
    'uniform float uRise;',
    'attribute float aDelay;',
    'attribute float aShade;',
    'attribute float aAlpha;',
    'varying float vAlpha;',
    'varying float vShade;',
    'varying float vFeather;',
    'void main() {',
    '  float k = clamp((uTime - aDelay) / 0.65, 0.0, 1.0);',
    '  float e = 1.0 - pow(1.0 - k, 3.0);',
    '  vec3 p = position;',
    '  p.y -= (1.0 - e) * uRise;',
    '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
    '  gl_Position = projectionMatrix * mv;',
    '  gl_PointSize = max(1.0, uSize * projectionMatrix[1][1] * uHalfHeight / -mv.z);',
    '  vAlpha = smoothstep(0.0, 0.6, k) * aAlpha;',
    '  vShade = aShade;',
    '  vFeather = clamp(1.5 / gl_PointSize, 0.02, 0.5);',
    '}'
  ].join('\n');
  var DOT_FRAGMENT = [
    'uniform vec3 uColor;',
    'uniform float uOpacity;',
    'varying float vAlpha;',
    'varying float vShade;',
    'varying float vFeather;',
    'void main() {',
    '  float r = length(gl_PointCoord - 0.5);',
    '  float a = 1.0 - smoothstep(0.5 - vFeather, 0.5, r);',
    '  if (a * vAlpha <= 0.001) discard;',
    '  gl_FragColor = vec4(uColor * vShade, a * vAlpha * uOpacity);',
    '}'
  ].join('\n');

  /** Lines drawn as thin tubes: they draw in along their length, and a bright pulse can travel along them. */
  var PATH_VERTEX = [
    'varying float vU;',
    'void main() {',
    '  vU = uv.x;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');
  var PATH_FRAGMENT = [
    'uniform vec3 uColor;',
    'uniform vec3 uHot;',
    'uniform float uDraw;',
    'uniform float uHead;',
    'uniform float uTail;',
    'uniform float uBase;',
    'uniform float uFadeEnd;',
    'varying float vU;',
    'void main() {',
    '  if (vU > uDraw) discard;',
    '  float d = uHead - vU;',
    '  float c = (d >= 0.0 && d <= uTail) ? 1.0 - d / uTail : 0.0;',
    '  c *= c;',
    '  float a = uBase + (1.0 - uBase) * c;',
    '  if (uFadeEnd > 0.0) a *= 1.0 - smoothstep(1.0 - uFadeEnd, 1.0, vU);',
    '  gl_FragColor = vec4(mix(uColor, uHot, c), a);',
    '}'
  ].join('\n');

  /** Flat three-tone shading (top, lit side, shaded side) with optional corrugation ribs:
      a technical-illustration look that needs no lights. Shared by the roadmap model and the yard. */
  var FACE_VERTEX = [
    'varying vec3 vN;',
    'varying vec3 vL;',
    'void main() {',
    '  vN = normalize(mat3(modelMatrix) * normal);',
    '  vL = position;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');
  var FACE_FRAGMENT = [
    'uniform vec3 uTop;',
    'uniform vec3 uLit;',
    'uniform vec3 uShade;',
    'uniform float uOpacity;',
    'uniform float uRibs;',
    'varying vec3 vN;',
    'varying vec3 vL;',
    'void main() {',
    '  vec3 n = normalize(vN);',
    '  vec3 c = n.y > 0.55 ? uTop : (abs(n.z) >= abs(n.x) ? uLit : uShade);',
    '  if (uRibs > 0.0 && abs(n.z) > 0.5) {',
    '    float rib = abs(fract(vL.x * uRibs) - 0.5);',
    '    c *= 0.93 + 0.16 * smoothstep(0.38, 0.5, rib);',
    '  }',
    '  gl_FragColor = vec4(c, uOpacity);',
    '}'
  ].join('\n');

  /** Positions HTML labels over a scene, kept inside its frame. */
  function makeLabels(container, className, texts) {
    return texts.map(function (text) {
      var el = document.createElement('span');
      el.className = className;
      el.textContent = text;
      if (container) container.appendChild(el);
      return { el: el, w: 0, h: 0, visible: false, x: 0, y: 0 };
    });
  }
  function measureLabels(labels) {
    labels.forEach(function (l) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; });
  }
  function setLabel(l, x, y, visible) {
    l.x = x; l.y = y;
    l.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    if (visible !== l.visible) {
      l.visible = visible;
      l.el.classList.toggle('is-visible', visible);
    }
  }

  /* ==========================================================================
     Hero globe
     Land is drawn as dots sampled from a 240 × 120 land mask (1.5° cells),
     derived from the NOAA GLOBE dataset via the global-land-mask package.
     Arcs connect the places named in the caption. The canvas is decorative
     (aria-hidden); the figcaption carries the same information as text.
     On arrival the dots gather into the continents while the camera eases in;
     the globe then turns slowly, leans toward the pointer and recedes as the
     hero scrolls away. Under reduced motion it is still (it can be dragged).
     ========================================================================== */
  var LAND_MASK_W = 240, LAND_MASK_H = 120;
  var LAND_MASK = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/+H///4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP3/h/////AAAAAAAAAAAAOAAAAAAAAAAAAAAAAAADv4P////8AAAPgAAAAAAAAIAAAAAAAAAAAAAAAAAAPwP////8AAAAAAAAAAAAAMAAAAAAAAAAAAAAAZBhAAAH///8AAAAAAAACAAAP/4AAKAAAAAAAAAAIAAAAAAD///8AAAAAAAAYAAD//gAAAAAAAAAAAAAfwxkXYAB///wAAAAAAABgDA/////wAAAAAAAAAAAA/wMf/AAf//oAAAAAAAAgHfv////y/+AAAAA//gCAf8GGH4AP//wAAAAPwAAAHf////////+AggD/////gwXmF4AP/4AAAAD//gBf7r///////////6A////////+B/A//gAAAAH//4v//f///////////GH////////0D4Af4AHwAAPx+H///////////////AAf///////EA+AP4ABAAAfj////////////////+AD///////8AIAAHwAAAAD/P///////////////v4AD/5/////4APgAAgAAAAD/H//////////////wdAAA+AD////4APyAAAAAAAD/B////////////+ABgAAAEAAf///8AH/AAAAAAMAOD////////////4AHAAAAAAAf////gH/gAAAAAMAkP////////////wAPAAAAAAAH////+P/4AAAAASAgP////////////gAOAAAAAAAD////+P/8AAAAAzD//////////////8AMAAAAAAAB/////f/+AAAAAHn//////////////8AAAAAAAAAB//////9AAAAAAAf//////////////9AAAAAAAAAAP/////2HAAAAAB///////////////4AAAAAAAAAAf/////+AAAAAAB///////////////wAAAAAAAAAAP//////AAAAAAB///yf//////////wAAAAAAAAAAf/////yAAAAAAB+T/gP//////////AAAAAAAAAAAf/////gAAAAAA/wY/AD/////////4BAAAAAAAAAAf////+AAAAAAA/gGfHD/////////wAAAAAAAAAAAP////8AAAAAAA/AAY//////////hgEAAAAAAAAAAP////4AAAAAAA/AAM//////////gwEAAAAAAAAAAH////4AAAAAAAICgAW/////////4QcAAAAAAAAAAD////4AAAAAAAJ/gAA/////////ww4AAAAAAAAAAB////gAAAAAAAf/gAA/////////wAAAAAAAAAAAAA////AAAAAAAA//8IB/////////4EAAAAAAAAAAAAH///AAAAAAAA///fv/////////4AAAAAAAAAAAAAH/wBAAAAAAAB//////z///////4AAAAAAAAAAAAAL/gBAAAAAAAD////8/x///////wAAAAAAAAAAAAAB/gAAAAAAAAH////+/4P//////wAAAAAAAAAAAAAA/gAAAAAAAAP////+f8QH/////gAAAAAAAAAAAAAAfgAAAAAAAAf/////P/4D/////IAAAAAAAAAAAAAAPgAQAAAAAAf/////P/4B/8f/QAAAAAAAAAAAAAAAPgwAAAAAAAf/////n/4Af4P+AAAAAAAAAAAAAAAAHxgAgAAAAAf/////j/wAfwH8AAAAAAAAAAAAAAAAB/gAAAAAAAf/////z/AAfgH+AIAAAAAAAAAAAAAAADgAAAAAAAf/////x8AAfAB/AIAAAAAAAAAAAAAAAB8AAAAAAAf/////5wAAOAB/gAAAAAAAAAAAAAAAAAMAAAAAAAf/////+AAAOAAvgAAAAAAAAAAAAAAAAAEBQAAAAAP/////+EAAGAAHAAAAAAAAAAAAAAAAAACDfgAAAAH//////8AAGAACAAAAAAAAAAAAAAAAAAAP/wAAAAH//////4AABAAgABAAAAAAAAAAAAAAAAAP/4AAAAB//////4AABAAAABAAAAAAAAAAAAAAAAAH//gAAAAyD////wAAAAAYBgAAAAAAAAAAAAAAAAAH//wAAAAAA////gAAAABYDAAAAAAAAAAAAAAAAAAP//wAAAAAAf///AAAAAAoPAAAAAAAAAAAAAAAAAAf//wAAAAAA///+AAAAAA4fgAAAAAAAAAAAAAAAAA///8AAAAAA///8AAAAAAYfACAAAAAAAAAAAAAAAA////AAAAAAf//4AAAAAAcOICYAAAAAAAAAAAAAAA////8AAAAAf//wAAAAAAMAEA/AAAAAAAAAAAAAAA/////AAAAAP//wAAAAAAAAAAPgAAAAAAAAAAAAAAf////gAAAAH//wAAAAAABAAAHwAAAAAAAAAAAAAAf////gAAAAH//wAAAAAAAAAAHIAAAAAAAAAAAAAAP////AAAAAH//wAAAAAAAAAAAAAAAAAAAAAAAAAAP///+AAAAAH//4AAAAAAAAAAAAAAAAAAAAAAAAAAH///8AAAAAH//4AAAAAAAAAHgAAAAAAAAAAAAAAAH///8AAAAAP//4IAAAAAAAAnBAAAAAAAAAAAAAAAB///8AAAAAP//4YAAAAAAAB/jgAAAAAAAAAAAAAAA///8AAAAAP//g4AAAAAAAD/7gAAAAAAAAAAAAAAAf//4AAAAAP//A4AAAAAAAH//gAAAAAAAAAAAAAAAf//4AAAAAH/+AwAAAAAAAP//4AAAAAAAAAAAAAAAf//wAAAAAH/+BwAAAAAAB///4AAAAAAAAAAAAAAAf//AAAAAAD//BwAAAAAAD///8AAAAAAAAAAAAAAAf/8AAAAAAD/+AgAAAAAAD///+AAAAAAAAAAAAAAAf/4AAAAAAD/8AAAAAAAAD////AAAAAAAAAAAAAAAf/4AAAAAAB/8AAAAAAAAD////AAAAAAAAAAAAAAAf/4AAAAAAB/4AAAAAAAAB////AAAAAAAAAAAAAAA//wAAAAAAA/wAAAAAAAAB////AAAAAAAAAAAAAAA//gAAAAAAA/gAAAAAAAAB/B/+AAAAAAAAAAAAAAA//AAAAAAAA+AAAAAAAAABwAv+AAAAAAAAAAAAAAA/4AAAAAAAAAAAAAAAAAAAAAH8AAAAAAAAAAAAAAB/8AAAAAAAAAAAAAAAAAAAAAH8AAAAAAAAAAAAAAB/4AAAAAAAAAAAAAAAAAAAAABQAAGAAAAAAAAAAAB/AAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAB+AAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAA+AAAAAAAAAAAAAAAAAAAAAAAQAAgAAAAAAAAAAAB8AAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAHAAAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAADwAAAD/MAHwAAAAAAAAAAAAAAAAEAAAAAAAAAAAB//8B///////wAAAAAAAAAAAAAAA3AAAAAAAAAADP//8H////////8AAAAAAAAAAAAAAXgAAAAAQf//////8//////////8AAAAAAAAABAAAHgAAAAD///////////////////+AAAAAAAAAB////gAAAAf///////////////////wAAAAAf///////8AAAAD////////////////////AAAAAD///////4AAAAH/////////////////////gAAAA////////AAAHgf/////////////////////AAAAAP///////4AAPAD////////////////////+AAAAA/////////8AAP//////////////////////AAAAH//////////H////////////////////////8A/AAP////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////';

  var PLACES = {
    delhi:   { name: 'Delhi',          lat: 28.61, lon: 77.21,  side: 'left'  },
    lucknow: { name: 'Lucknow',        lat: 26.85, lon: 80.95,  side: 'right' },
    mumbai:  { name: 'Mumbai',         lat: 19.08, lon: 72.88,  side: 'left'  },
    uganda:  { name: 'Uganda',         lat: 1.37,  lon: 32.29,  side: 'right' },
    eu:      { name: 'EU market',      lat: 50.85, lon: 4.35,   side: 'left'  },
    varna:   { name: 'Varna',          lat: 43.21, lon: 27.91,  side: 'right' },
    dc:      { name: 'Washington, DC', lat: 38.90, lon: -77.04, side: 'right' }
  };
  // [from, to, primary?] — Uganda → EU is the coffee export lane
  var ARCS = [
    ['uganda', 'eu', true],
    ['dc', 'uganda', false],
    ['delhi', 'varna', false],
    ['delhi', 'mumbai', false],
    ['delhi', 'lucknow', false]
  ];

  function decodeMask() {
    var bin = window.atob(LAND_MASK);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return function isLand(lat, lon) {
      var r = Math.min(LAND_MASK_H - 1, Math.max(0, Math.floor((90 - lat) / 180 * LAND_MASK_H)));
      var c = Math.min(LAND_MASK_W - 1, Math.max(0, Math.floor((lon + 180) / 360 * LAND_MASK_W)));
      var idx = r * LAND_MASK_W + c;
      return ((bytes[idx >> 3] >> (7 - (idx & 7))) & 1) === 1;
    };
  }

  function initGlobe() {
    var host = document.querySelector('[data-globe]');
    if (!host) return;
    if (!webglAvailable()) { host.classList.add('is-unavailable'); return; }
    loadThree().then(function () { buildGlobe(host); }).catch(function (err) {
      host.classList.add('is-unavailable');
      warn('globe', err);
    });
  }

  function buildGlobe(host) {
    var THREE = window.THREE;
    // Lanes in cyan (the coffee export lane in emerald), places in amber, land shaded blue to cyan
    var COLOR_LANE = 0x22D3EE, COLOR_EXPORT = 0x34D399, COLOR_HOT = 0xDFFBFF, COLOR_PLACE = 0xFFB648;
    var R = 1;
    var small = window.innerWidth < 600;
    var baseZ = small ? 4.2 : 4.6;
    var rand = seeded(1729);

    var stage = createStage(host, 32);
    stage.themable = false; // the globe is its own lit object and reads on either theme
    var scene = stage.scene, camera = stage.camera;
    camera.position.set(0, 0, baseZ);

    // rig: leans toward the pointer · tilt: fixed lean plus vertical drag · spin: turning
    var rig = new THREE.Group();
    var tilt = new THREE.Group();
    var spin = new THREE.Group();
    tilt.rotation.x = 0.36;
    rig.add(tilt);
    tilt.add(spin);
    scene.add(rig);

    function toVec3(lat, lon, radius) {
      var phi = (90 - lat) * DEG;
      var theta = (lon + 180) * DEG;
      return new THREE.Vector3(
        -radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta)
      );
    }

    // Ocean body: opaque, so dots and arcs on the far side are hidden by depth
    spin.add(new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.985, 64, 48),
      new THREE.MeshBasicMaterial({ color: 0x0B1D44 })
    ));

    // Structural 3D geodesic graticule and dual inclined orbital telemetry rings
    var gratMat = new THREE.MeshBasicMaterial({ color: 0x3898FF, transparent: true, opacity: 0.085, depthWrite: false });
    var ring1Geo = new THREE.TorusGeometry(R * 1.001, 0.0015, 6, 96);
    for (var gi = 0; gi < 3; gi++) {
      var mer = new THREE.Mesh(ring1Geo, gratMat);
      mer.rotation.y = (gi * Math.PI) / 3;
      spin.add(mer);
    }
    [-0.45, 0, 0.45].forEach(function (latRad) {
      var latR = R * 1.002 * Math.cos(latRad);
      var latRing = new THREE.Mesh(new THREE.TorusGeometry(latR, 0.0014, 6, 96), gratMat);
      latRing.rotation.x = Math.PI / 2;
      latRing.position.y = R * 1.002 * Math.sin(latRad);
      spin.add(latRing);
    });
    var orbitSpecs = [
      { rad: R * 1.24, tube: 0.0028, color: 0x64D2FF, op: 0.24, rot: [0.42, 0.22, 0.16] },
      { rad: R * 1.33, tube: 0.0022, color: 0x4D8DFF, op: 0.18, rot: [-0.36, -0.18, 0.44] }
    ];
    var satGeo = new THREE.OctahedronGeometry(0.014, 0);
    orbitSpecs.forEach(function (spec) {
      var grp = new THREE.Group();
      grp.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
      grp.add(new THREE.Mesh(
        new THREE.TorusGeometry(spec.rad, spec.tube, 8, 128),
        new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: spec.op, depthWrite: false })
      ));
      var satMat = new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: Math.min(0.65, spec.op * 2.2) });
      for (var si = 0; si < 3; si++) {
        var ang = (si * Math.PI * 2) / 3 + 0.4;
        var sat = new THREE.Mesh(satGeo, satMat);
        sat.position.set(Math.cos(ang) * spec.rad, Math.sin(ang) * spec.rad, 0);
        grp.add(sat);
      }
      tilt.add(grp);
    });

    // Atmosphere: a halo just outside the outline that fades to nothing, and a bright rim on the
    // globe's own edge. Both add light (premultiplied, additive), so they glow over the page behind.
    var glowVertex = [
      'varying vec3 vN;',
      'varying vec3 vV;',
      'void main() {',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  vN = normalize(normalMatrix * normal);',
      '  vV = normalize(-mv.xyz);',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n');
    function glowMaterial(fragment, color, side) {
      var m = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: srgb(THREE, color) }, uStrength: { value: 0 } },
        vertexShader: glowVertex,
        fragmentShader: fragment,
        side: side,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false
      });
      m.premultipliedAlpha = true;
      return m;
    }
    var haloMat = glowMaterial([
      'uniform vec3 uColor;',
      'uniform float uStrength;',
      'varying vec3 vN;',
      'varying vec3 vV;',
      'void main() {',
      '  float k = pow(clamp(-dot(normalize(vN), normalize(vV)), 0.0, 1.0), 1.7) * uStrength;',
      '  gl_FragColor = vec4(uColor * k, k);',
      '}'
    ].join('\n'), 0x2B8CFF, THREE.BackSide);
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.2, 64, 48), haloMat));
    var rimMat = glowMaterial([
      'uniform vec3 uColor;',
      'uniform float uStrength;',
      'varying vec3 vN;',
      'varying vec3 vV;',
      'void main() {',
      '  float k = pow(1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 3.2) * uStrength;',
      '  gl_FragColor = vec4(uColor * k, k);',
      '}'
    ].join('\n'), 0x5FE3FF, THREE.FrontSide);
    var rim = new THREE.Mesh(new THREE.SphereGeometry(R * 1.002, 64, 48), rimMat);
    rim.renderOrder = 4;
    scene.add(rim);

    // Silhouette ring: a faint hairline laid exactly on the sphere's visible outline, facing the camera
    var ringMat = new THREE.MeshBasicMaterial({ color: 0x9FE9FF, transparent: true, opacity: 0, depthWrite: false });
    var silhouette = new THREE.Mesh(new THREE.RingGeometry(1, 1.006, 192), ringMat);
    scene.add(silhouette);
    function placeSilhouette() {
      var d = camera.position.z;
      silhouette.position.set(0, 0, (R * R) / d);
      silhouette.scale.setScalar(R * Math.sqrt(1 - (R * R) / (d * d)) * 1.004);
    }

    // Land dots on a Fibonacci sphere; each starts a little above the surface and settles,
    // in a wave that spreads out from the side facing the viewer
    var isLand = decodeMask();
    var N = small ? 11000 : 18000;
    var golden = Math.PI * (3 - Math.sqrt(5));
    var focus = toVec3(20.6, 45, 1).normalize();
    var land = [], delays = [], lifts = [];
    for (var i = 0; i < N; i++) {
      var y = 1 - 2 * (i + 0.5) / N;
      var rad = Math.sqrt(1 - y * y);
      var t = i * golden;
      var x = Math.cos(t) * rad, z = Math.sin(t) * rad;
      var lat = Math.asin(y) / DEG;
      var lon = Math.atan2(z, -x) / DEG - 180;
      if (lon < -180) lon += 360;
      if (!isLand(lat, lon)) continue;
      land.push(x * R, y * R, z * R);
      var away = Math.acos(clamp(x * focus.x + y * focus.y + z * focus.z, -1, 1)) / Math.PI;
      delays.push(away * 0.55 + rand() * 0.12);
      lifts.push(0.06 + rand() * 0.3);
    }
    var dotCanvas = document.createElement('canvas');
    dotCanvas.width = dotCanvas.height = 64;
    var ctx = dotCanvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(32, 32, 28, 0, Math.PI * 2); ctx.fill();

    var landGeo = new THREE.BufferGeometry();
    landGeo.setAttribute('position', new THREE.Float32BufferAttribute(land, 3));
    landGeo.setAttribute('aDelay', new THREE.Float32BufferAttribute(delays, 1));
    landGeo.setAttribute('aLift', new THREE.Float32BufferAttribute(lifts, 1));
    var intro = { value: 0 };
    // Built-in materials expect working (linear) colour, which THREE.Color converts to from hex
    var landSouth = { value: new THREE.Color(0x4D8DFF) }, landNorth = { value: new THREE.Color(0x7FEBFF) };
    var landMat = new THREE.PointsMaterial({
      color: 0xFFFFFF,
      size: small ? 0.05 : 0.042,
      sizeAttenuation: true,
      map: new THREE.CanvasTexture(dotCanvas),
      transparent: true,
      alphaTest: 0.35,
      depthWrite: false
    });
    // Extends the stock points shader: the gathering intro, dots that thin and dim toward the rim,
    // and a tint from blue in the south to cyan in the north
    landMat.onBeforeCompile = function (shader) {
      shader.uniforms.uIntro = intro;
      shader.uniforms.uSouth = landSouth;
      shader.uniforms.uNorth = landNorth;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', [
          '#include <common>',
          'attribute float aDelay;',
          'attribute float aLift;',
          'uniform float uIntro;',
          'varying float vShade;',
          'varying float vLat;'
        ].join('\n'))
        .replace('#include <begin_vertex>', [
          '#include <begin_vertex>',
          'vLat = normalize(position).y;',
          'float kIn = clamp((uIntro - aDelay) / 0.5, 0.0, 1.0);',
          'float eIn = 1.0 - pow(1.0 - kIn, 4.0);',
          'transformed *= 1.0 + aLift * (1.0 - eIn);'
        ].join('\n'))
        .replace('#include <project_vertex>', [
          '#include <project_vertex>',
          'vec3 nView = normalize(normalMatrix * normalize(position));',
          'float facing = clamp(dot(nView, normalize(-mvPosition.xyz)), 0.0, 1.0);',
          'vShade = smoothstep(0.0, 0.7, kIn) * mix(0.55, 1.0, smoothstep(0.0, 0.5, facing));'
        ].join('\n'))
        .replace('#include <logdepthbuf_vertex>', [
          'gl_PointSize *= mix(0.62, 1.0, smoothstep(0.0, 0.45, facing));',
          '#include <logdepthbuf_vertex>'
        ].join('\n'));
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vShade;\nvarying float vLat;\nuniform vec3 uSouth;\nuniform vec3 uNorth;')
        .replace('#include <alphatest_fragment>', [
          '#include <alphatest_fragment>',
          'diffuseColor.rgb *= mix(uSouth, uNorth, smoothstep(-0.55, 0.8, vLat));',
          'diffuseColor.a *= vShade;'
        ].join('\n'));
    };
    spin.add(new THREE.Points(landGeo, landMat));

    // Place markers: an amber dot that lands with a small settle, and a pulsing ring flat on the surface
    var markers = {};
    var dotGeo = new THREE.SphereGeometry(0.014, 16, 12);
    var beaconGeo = new THREE.CylinderGeometry(0.0022, 0.0055, 0.038, 8);
    beaconGeo.translate(0, 0.019, 0);
    var crownGeo = new THREE.OctahedronGeometry(0.0095, 0);
    crownGeo.translate(0, 0.044, 0);
    var ringGeo = new THREE.RingGeometry(0.018, 0.026, 40);
    var zAxis = new THREE.Vector3(0, 0, 1);
    var yAxis = new THREE.Vector3(0, 1, 0);
    Object.keys(PLACES).forEach(function (key, order) {
      var p = PLACES[key];
      var pos = toVec3(p.lat, p.lon, R * 1.004);
      var norm = pos.clone().normalize();
      var dotMat = new THREE.MeshBasicMaterial({ color: COLOR_PLACE, transparent: true, opacity: 0 });
      var dot = new THREE.Mesh(dotGeo, dotMat);
      var beacon = new THREE.Mesh(beaconGeo, dotMat);
      var crown = new THREE.Mesh(crownGeo, dotMat);
      beacon.add(crown);
      beacon.quaternion.setFromUnitVectors(yAxis, norm);
      dot.add(beacon);
      dot.position.copy(pos);
      spin.add(dot);

      var ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: COLOR_PLACE, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false
      }));
      ring.position.copy(pos).multiplyScalar(1.002);
      ring.quaternion.setFromUnitVectors(zAxis, pos.clone().normalize());
      spin.add(ring);

      markers[key] = { dot: dot, ring: ring, phase: rand() * Math.PI * 2, appear: 1.0 + order * 0.07, shown: 0 };
    });

    // Arcs along great circles, lifted in proportion to distance. Each draws in once,
    // then a short bright pulse carries a traveller along it, like a shipment on its lane.
    var arcs = ARCS.map(function (def, idx) {
      var a = toVec3(PLACES[def[0]].lat, PLACES[def[0]].lon, 1).normalize();
      var b = toVec3(PLACES[def[1]].lat, PLACES[def[1]].lon, 1).normalize();
      var omega = Math.acos(clamp(a.dot(b), -1, 1));
      var lift = 0.04 + 0.24 * (omega / Math.PI);
      var segs = Math.max(24, Math.round(omega * 64));
      var pts = [];
      for (var s = 0; s <= segs; s++) {
        var u = s / segs;
        var v = omega < 1e-4 ? a.clone() :
          a.clone().multiplyScalar(Math.sin((1 - u) * omega) / Math.sin(omega))
            .add(b.clone().multiplyScalar(Math.sin(u * omega) / Math.sin(omega)));
        pts.push(v.normalize().multiplyScalar(R * (1.006 + lift * Math.sin(Math.PI * u))));
      }
      var primary = def[2];
      var curve = new THREE.CatmullRomCurve3(pts);
      var mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: srgb(THREE, primary ? COLOR_EXPORT : COLOR_LANE) },
          uHot: { value: srgb(THREE, COLOR_HOT) },
          uDraw: { value: 0 },
          uHead: { value: -1 },
          uTail: { value: primary ? 0.24 : 0.18 },
          uBase: { value: primary ? 0.9 : 0.55 },
          uFadeEnd: { value: 0 }
        },
        vertexShader: PATH_VERTEX,
        fragmentShader: PATH_FRAGMENT,
        transparent: true,
        depthWrite: false
      });
      var tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(64, segs * 2), primary ? 0.0048 : 0.0032, 6, false), mat);
      tube.renderOrder = 2;
      spin.add(tube);

      var traveller = new THREE.Mesh(
        new THREE.SphereGeometry(primary ? 0.016 : 0.011, 12, 10),
        new THREE.MeshBasicMaterial({ color: COLOR_HOT, transparent: true, opacity: 0 })
      );
      traveller.renderOrder = 3;
      spin.add(traveller);

      return {
        curve: curve, mat: mat, traveller: traveller,
        speed: primary ? 0.16 : 0.11 + (idx % 3) * 0.02,
        tail: mat.uniforms.uTail.value,
        rest: 0.3 + idx * 0.07,
        drawDelay: 1.3 + idx * 0.18,
        cycle: idx * 0.31
      };
    });

    // HTML labels, positioned from projected marker positions
    var keys = Object.keys(PLACES);
    var labels = makeLabels(host.querySelector('[data-globe-labels]'), 'globe__label',
      keys.map(function (key) { return PLACES[key].name; }));

    // Initial view: centred near 45°E so India, East Africa and Europe face the viewer
    var startSpin = -(45 + 90) * DEG;

    // Hero position, for the scroll response
    var hero = document.getElementById('top') || host;
    var heroTop = 0, heroH = 1;
    function measureHero() {
      var r = hero.getBoundingClientRect();
      heroTop = r.top + window.scrollY;
      heroH = Math.max(1, r.height);
    }

    stage.onResize = function () {
      measureLabels(labels);
      measureHero();
    };

    // Drag to rotate, with inertia
    var dragging = false, lastX = 0, lastY = 0, velocity = 0, idleTimer = 0, userIdle = true, spinBase = 0;
    host.addEventListener('pointerdown', function (e) {
      dragging = true; userIdle = false;
      lastX = e.clientX; lastY = e.clientY; velocity = 0;
      host.classList.add('is-dragging');
      if (host.setPointerCapture) host.setPointerCapture(e.pointerId);
      window.clearTimeout(idleTimer);
      stage.requestRender();
    });
    host.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      velocity = dx * 0.006;
      spinBase += velocity;
      tilt.rotation.x = clamp(tilt.rotation.x + dy * 0.004, -0.2, 0.9);
      stage.requestRender();
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      host.classList.remove('is-dragging');
      idleTimer = window.setTimeout(function () { userIdle = true; stage.requestRender(); }, 2500);
      stage.requestRender();
    }
    host.addEventListener('pointerup', endDrag);
    host.addEventListener('pointercancel', endDrag);
    host.addEventListener('lostpointercapture', endDrag);

    // The globe leans gently toward a mouse pointer anywhere over the hero
    var lean = { x: 0, y: 0, tx: 0, ty: 0 };
    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || !finePointer()) return;
      lean.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      lean.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    });
    hero.addEventListener('pointerleave', function () { lean.tx = 0; lean.ty = 0; });

    var clock = 0, scrolled = 0;
    var tmp = new THREE.Vector3(), toCamera = new THREE.Vector3();

    stage.animating = function () {
      return !reducedMotion() || dragging || Math.abs(velocity) > 0.0001;
    };

    stage.update = function (dt) {
      var still = reducedMotion();
      clock = still ? Math.max(clock, 60) : clock + dt;
      var t = clock;

      // Intro: dots gather, the camera eases in and the globe turns into place
      intro.value = Math.min(1.2, t / 1.6);
      var arrive = easeOut(clamp(t / 2.4, 0, 1));
      var turnIn = -0.55 * (1 - easeOut(clamp(t / 2.8, 0, 1)));

      if (!dragging) {
        if (Math.abs(velocity) > 0.0001) { spinBase += velocity * dt * 60; velocity *= Math.pow(0.94, dt * 60); }
        else if (userIdle && !still) spinBase += dt * 0.07;
      }

      // Pointer lean and scroll depth, eased so they never feel attached to the input
      var k = 1 - Math.exp(-dt * 3.5);
      lean.x += ((still ? 0 : lean.tx) - lean.x) * k;
      lean.y += ((still ? 0 : lean.ty) - lean.y) * k;
      var p = still ? 0 : clamp((window.scrollY - heroTop) / heroH, 0, 1);
      scrolled += (p - scrolled) * (1 - Math.exp(-dt * 8));

      rig.rotation.y = lean.x * 0.12;
      rig.rotation.x = lean.y * 0.07;
      spin.rotation.y = startSpin + spinBase + turnIn + scrolled * 0.6;
      camera.position.z = baseZ + 1.1 * (1 - arrive) + scrolled * 0.8;
      placeSilhouette();
      ringMat.opacity = 0.14 * smoothstep(0.4, 1.5, t);
      // The atmosphere brightens as the globe gathers
      var air = smoothstep(0.2, 1.6, t);
      haloMat.uniforms.uStrength.value = 0.85 * air;
      rimMat.uniforms.uStrength.value = 0.9 * air;

      keys.forEach(function (key) {
        var m = markers[key];
        m.shown = clamp((t - m.appear) / 0.5, 0, 1);
        m.dot.scale.setScalar(0.55 + 0.45 * easeOutBack(m.shown));
        m.dot.material.opacity = smoothstep(0, 0.4, m.shown);
        var pulse = still ? 0.5 : (Math.sin(t * 2.2 + m.phase) + 1) / 2;
        var rs = 1 + pulse * 0.9;
        m.ring.scale.set(rs, rs, rs);
        m.ring.material.opacity = (0.65 - pulse * 0.45) * m.shown;
      });

      arcs.forEach(function (arc) {
        var drawn = easeInOut(clamp((t - arc.drawDelay) / 1.1, 0, 1));
        arc.mat.uniforms.uDraw.value = drawn;
        var head = -1;
        if (still) {
          // Reduced motion: no pulse; the traveller rests at the middle of its lane
          arc.traveller.position.copy(arc.curve.getPointAt(0.5));
          arc.traveller.material.opacity = drawn;
        } else if (drawn >= 1) {
          arc.cycle += dt * arc.speed;
          head = arc.cycle % (1 + arc.tail + arc.rest); // runs past the end so the tail leaves, then rests
          if (head <= 1) {
            arc.traveller.position.copy(arc.curve.getPointAt(head));
            arc.traveller.material.opacity = smoothstep(0, 0.04, head) * (1 - smoothstep(0.95, 1, head));
          } else {
            arc.traveller.material.opacity = 0;
          }
        } else {
          arc.traveller.material.opacity = 0;
        }
        arc.mat.uniforms.uHead.value = head;
      });
    };

    var placedLabels = [];
    stage.afterRender = function () {
      var w = stage.width, h = stage.height;
      placedLabels.length = 0;
      keys.forEach(function (key, i) {
        var l = labels[i];
        // Facing = how directly the surface at the marker looks at the camera (the globe sits at the origin)
        markers[key].dot.getWorldPosition(tmp);
        toCamera.subVectors(camera.position, tmp).normalize();
        var facing = toCamera.dot(tmp.normalize());
        markers[key].dot.getWorldPosition(tmp);
        tmp.project(camera);
        var sx = (tmp.x * 0.5 + 0.5) * w;
        var sy = (-tmp.y * 0.5 + 0.5) * h;
        var left = PLACES[key].side === 'left';
        var ly = sy - 11;
        // Keep labels inside the frame; if one would cover a label already placed (close places such as
        // Delhi and Lucknow), try the other side of its marker, and only then move it below
        function at(onLeft) { return clamp(sx + (onLeft ? -(l.w + 10) : 10), 2, w - l.w - 2); }
        function hits(x, y) {
          return placedLabels.some(function (o) { return x < o.x + o.w + 3 && x + l.w + 3 > o.x && y < o.y + o.h + 3 && y + l.h + 3 > o.y; });
        }
        var lx = at(left);
        var visible = facing > 0.28 && markers[key].shown > 0.6;
        if (visible) {
          // First clear spot nearest the marker: its own side, the other side, then just above, then just below
          var step = l.h + 4;
          var spots = [[at(left), ly], [at(!left), ly], [at(left), ly - step], [at(left), ly + step]];
          var pick = spots[spots.length - 1];
          for (var n = 0; n < spots.length; n++) {
            var y = clamp(spots[n][1], 2, h - l.h - 2);
            if (!hits(spots[n][0], y)) { pick = [spots[n][0], y]; break; }
          }
          lx = pick[0];
          ly = clamp(pick[1], 2, h - l.h - 2);
          placedLabels.push({ x: lx, y: ly, w: l.w, h: l.h });
        }
        setLabel(l, lx, ly, visible);
      });
    };

    // Labels are measured in the web font, so place them again once it has arrived
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureLabels(labels); stage.requestRender(); });
    stage.resize();
    measureHero();
    host.classList.add('is-ready');
    stage.requestRender();
  }

  /* ==========================================================================
     Capacity-roadmap model
     A small 3D model of the cooperative's export supply chain, built only from
     the resume figures: 2,000 smallholder farms, washing stations from 3 to 6
     (recommended) and a roadmap to 20 export containers (384 MT) a year for
     the EU market. Solid = in place; dashed outline = recommended or roadmap.
     It assembles when it scrolls into view, can be dragged to turn it, and is
     still under reduced motion. The figcaption carries the same facts.
     ========================================================================== */
  var ROADMAP = { farms: 2000, stationsNow: 3, stationsRecommended: 3, containers: 20 };

  function initRoadmap() {
    var host = document.querySelector('[data-roadmap]');
    if (!host) return;
    if (!webglAvailable()) { host.classList.add('is-unavailable'); return; }
    var started = false;
    function start() {
      if (started) return;
      started = true;
      loadThree().then(function () { buildRoadmap(host); }).catch(function (err) {
        host.classList.add('is-unavailable');
        warn('roadmap', err);
      });
    }
    observeStageStart(host, start);
  }

  function buildRoadmap(host) {
    var THREE = window.THREE;
    var rand = seeded(2000);
    var stage = createStage(host, 26);
    var scene = stage.scene, camera = stage.camera;

    // Colour-coded by role: farms emerald, washing stations blue, the container roadmap amber,
    // lanes cyan with amber flow; the recommended stations stay dark with cyan dashed edges
    var NAVY = 0x0B1426, BLUE = 0x4D8DFF, CYAN = 0x22D3EE, AMBER = 0xFFB648;
    var C = {
      farm: 0x34D399,
      grid: mixHex(NAVY, CYAN, 0.16),
      pad: mixHex(NAVY, 0x060B18, 0.7),
      solidTop: mixHex(BLUE, 0xFFFFFF, 0.18),
      solidLit: BLUE,
      solidShade: mixHex(BLUE, NAVY, 0.42),
      solidEdge: 0xB9D3FF,
      ghostTop: mixHex(NAVY, CYAN, 0.16),
      ghostLit: mixHex(NAVY, CYAN, 0.1),
      ghostShade: mixHex(NAVY, CYAN, 0.05),
      ghostEdge: CYAN,
      boxTop: mixHex(NAVY, AMBER, 0.26),
      boxLit: mixHex(NAVY, AMBER, 0.17),
      boxShade: mixHex(NAVY, AMBER, 0.09),
      boxEdge: AMBER,
      road: mixHex(NAVY, CYAN, 0.55),
      accent: AMBER,
      accentBright: 0xFFD08A
    };

    // Layout in world units; the flow runs along +x
    var FARM = { x: -3.3, z: 0, rx: 1.55, rz: 1.72 };
    var ST = { x: -0.75, w: 0.46, d: 0.5, h: 0.2, roof: 0.13, pitch: 0.62 };
    var BOX = { x: 1.8, l: 0.62, w: 0.25, h: 0.26, gap: 0.025 };
    var LANE_END = new THREE.Vector3(4.3, 0, 0.5);

    var world = new THREE.Group();
    scene.add(world);

    function terrain(x, z) {
      var dx = (x - FARM.x) / FARM.rx, dz = (z - FARM.z) / FARM.rz;
      var fall = 1 - smoothstep(0.5, 1.08, Math.sqrt(dx * dx + dz * dz));
      var hills = 0.5 + 0.5 * Math.sin(x * 2.1 + 0.8) * Math.cos(z * 1.7 - 0.3);
      var ripple = 0.5 + 0.5 * Math.sin(x * 4.3 - z * 3.1 + 1.1);
      return fall * (0.3 * hills + 0.08 * ripple);
    }

    // Shared shaders
    var dotUniforms = [];
    function dotMaterial(color, size, rise) {
      var u = {
        uTime: { value: 0 }, uSize: { value: size }, uHalfHeight: { value: 300 }, uRise: { value: rise },
        uColor: { value: srgb(THREE, color) }, uOpacity: { value: 1 }
      };
      dotUniforms.push(u);
      return new THREE.ShaderMaterial({
        uniforms: u, vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT,
        transparent: true, depthWrite: false
      });
    }
    function faceMaterial(top, lit, shade, ribs) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: srgb(THREE, top) }, uLit: { value: srgb(THREE, lit) }, uShade: { value: srgb(THREE, shade) },
          uOpacity: { value: 0 }, uRibs: { value: ribs || 0 }
        },
        vertexShader: FACE_VERTEX, fragmentShader: FACE_FRAGMENT,
        transparent: true
      });
    }
    function edges(geo, color, dashed, dash) {
      var mat = dashed
        ? new THREE.LineDashedMaterial({ color: color, dashSize: dash || 0.045, gapSize: (dash || 0.045) * 0.6, transparent: true, opacity: 0 })
        : new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0 });
      var lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), mat);
      if (dashed) lines.computeLineDistances();
      return lines;
    }
    function pad(w, d, x, z) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ color: C.pad, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.001, z);
      world.add(m);
      return m;
    }

    // Ground: a faint dot grid gives the model a floor and a sense of scale
    var grid = [], gridDelay = [], gridShade = [], gridAlpha = [];
    for (var gx = -5.6; gx <= 5.6; gx += 0.25) {
      for (var gz = -2.25; gz <= 2.25; gz += 0.25) {
        grid.push(gx, 0, gz);
        gridDelay.push((gx + 5.6) / 11.2 * 0.5);
        gridShade.push(1); gridAlpha.push(1);
      }
    }
    var gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    gridGeo.setAttribute('aDelay', new THREE.Float32BufferAttribute(gridDelay, 1));
    gridGeo.setAttribute('aShade', new THREE.Float32BufferAttribute(gridShade, 1));
    gridGeo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(gridAlpha, 1));
    world.add(new THREE.Points(gridGeo, dotMaterial(C.grid, 0.016, 0)));

    // 2,000 smallholder farms: evenly spaced dots (Poisson disc) over rolling hills
    function placeFarms(count) {
      var minD = 0.048, pts = [];
      for (var attempt = 0; attempt < 6 && pts.length < count; attempt++) {
        pts = [];
        var cell = minD / Math.SQRT2, cells = {}, tries = 0;
        while (pts.length < count && tries < count * 60) {
          tries++;
          var a = rand() * Math.PI * 2, rr = Math.sqrt(rand());
          var edge = 1 + 0.1 * Math.sin(a * 5 + 1.3) + 0.05 * Math.sin(a * 9 + 0.4);
          var x = FARM.x + Math.cos(a) * rr * FARM.rx * edge;
          var z = FARM.z + Math.sin(a) * rr * FARM.rz * edge;
          var cx = Math.floor(x / cell), cz = Math.floor(z / cell), ok = true;
          for (var i = -2; i <= 2 && ok; i++) {
            for (var j = -2; j <= 2 && ok; j++) {
              var q = cells[(cx + i) + ',' + (cz + j)];
              if (q && (q[0] - x) * (q[0] - x) + (q[1] - z) * (q[1] - z) < minD * minD) ok = false;
            }
          }
          if (!ok) continue;
          var pt = [x, z];
          cells[cx + ',' + cz] = pt;
          pts.push(pt);
        }
        minD *= 0.88;
      }
      return pts.slice(0, count);
    }
    var farmPts = placeFarms(ROADMAP.farms);
    var farmPos = [], farmDelay = [], farmShade = [], farmAlpha = [];
    farmPts.forEach(function (p) {
      farmPos.push(p[0], terrain(p[0], p[1]) + 0.012, p[1]);
      farmDelay.push(0.05 + (p[0] - (FARM.x - FARM.rx)) / (FARM.rx * 2) * 0.75 + rand() * 0.25);
      farmShade.push(0.72 + rand() * 0.28);
      farmAlpha.push(1);
    });
    var farmGeo = new THREE.BufferGeometry();
    farmGeo.setAttribute('position', new THREE.Float32BufferAttribute(farmPos, 3));
    farmGeo.setAttribute('aDelay', new THREE.Float32BufferAttribute(farmDelay, 1));
    farmGeo.setAttribute('aShade', new THREE.Float32BufferAttribute(farmShade, 1));
    farmGeo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(farmAlpha, 1));
    world.add(new THREE.Points(farmGeo, dotMaterial(C.farm, 0.03, 0.22)));

    // 3D topographic contour mesh grounding the smallholder highlands
    var hillGeo = new THREE.PlaneGeometry(FARM.rx * 2.25, FARM.rz * 2.25, 32, 32);
    hillGeo.rotateX(-Math.PI / 2);
    var hillPos = hillGeo.attributes.position;
    for (var hi = 0; hi < hillPos.count; hi++) {
      var hx = hillPos.getX(hi) + FARM.x;
      var hz = hillPos.getZ(hi) + FARM.z;
      hillPos.setXYZ(hi, hx, terrain(hx, hz) * 0.94, hz);
    }
    hillPos.needsUpdate = true;
    world.add(new THREE.Mesh(hillGeo, new THREE.MeshBasicMaterial({
      color: C.farm, wireframe: true, transparent: true, opacity: 0.11, depthWrite: false
    })));

    // Washing stations: one row across the flow. The three nearest are in place (solid);
    // the three beyond are the recommended expansion (dashed outline).
    var bodyGeo = new THREE.BoxGeometry(ST.w, ST.h, ST.d);
    bodyGeo.translate(0, ST.h / 2, 0);
    var roofShape = new THREE.Shape();
    roofShape.moveTo(-ST.w / 2 - 0.02, 0);
    roofShape.lineTo(ST.w / 2 + 0.02, 0);
    roofShape.lineTo(0, ST.roof);
    roofShape.lineTo(-ST.w / 2 - 0.02, 0);
    var roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: ST.d + 0.04, bevelEnabled: false });
    roofGeo.translate(0, ST.h, -(ST.d + 0.04) / 2);
    var siloGeo = new THREE.CylinderGeometry(0.064, 0.068, ST.h * 1.32, 16);
    siloGeo.translate(ST.w / 2 + 0.09, (ST.h * 1.32) / 2, -ST.d * 0.22);
    var hopperGeo = new THREE.ConeGeometry(0.072, 0.065, 16);
    hopperGeo.translate(ST.w / 2 + 0.09, ST.h * 1.32 + 0.032, -ST.d * 0.22);

    var stations = [];
    var total = ROADMAP.stationsNow + ROADMAP.stationsRecommended;
    for (var s = 0; s < total; s++) {
      var recommended = s < ROADMAP.stationsRecommended;
      var sz = (s - (total - 1) / 2) * ST.pitch;
      var g = new THREE.Group();
      g.position.set(ST.x, 0, sz);
      var mat = recommended
        ? faceMaterial(C.ghostTop, C.ghostLit, C.ghostShade)
        : faceMaterial(C.solidTop, C.solidLit, C.solidShade);
      var edgeCol = recommended ? C.ghostEdge : C.solidEdge;
      var lines = [
        edges(bodyGeo, edgeCol, recommended),
        edges(roofGeo, edgeCol, recommended),
        edges(siloGeo, edgeCol, recommended),
        edges(hopperGeo, edgeCol, recommended)
      ];
      g.add(new THREE.Mesh(bodyGeo, mat), new THREE.Mesh(roofGeo, mat), new THREE.Mesh(siloGeo, mat), new THREE.Mesh(hopperGeo, mat), lines[0], lines[1], lines[2], lines[3]);
      world.add(g);
      stations.push({
        group: g, mat: mat, lines: lines, recommended: recommended, z: sz,
        pad: pad(ST.w + 0.16, ST.d + 0.16, ST.x, sz),
        appear: recommended ? 1.4 + (ROADMAP.stationsRecommended - 1 - s) * 0.12 : 0.9 + (s - ROADMAP.stationsRecommended) * 0.12
      });
    }
    var nowStations = stations.filter(function (st) { return !st.recommended; });

    // Export containers on the roadmap: 20, stacked 2 long × 5 wide × 2 high, dropped in one by one
    var boxGeo = new THREE.BoxGeometry(BOX.l, BOX.h, BOX.w);
    var containers = [];
    var stackPad = pad(BOX.l * 2 + BOX.gap + 0.2, (BOX.w + BOX.gap) * 5 + 0.2, BOX.x, 0);
    for (var c = 0; c < ROADMAP.containers; c++) {
      var layer = Math.floor(c / 10), rest = c % 10;
      var col = rest % 2, row = Math.floor(rest / 2);
      var mesh = new THREE.Mesh(boxGeo, faceMaterial(C.boxTop, C.boxLit, C.boxShade, 14));
      var outline = edges(boxGeo, C.boxEdge, true, 0.07);
      var box = new THREE.Group();
      box.add(mesh, outline);
      box.position.set(
        BOX.x + (col - 0.5) * (BOX.l + BOX.gap),
        BOX.h / 2 + layer * (BOX.h + 0.01),
        (row - 2) * (BOX.w + BOX.gap)
      );
      world.add(box);
      containers.push({ group: box, mesh: mesh, outline: outline, y: box.position.y, appear: 1.75 + c * 0.055 });
    }

    // Roads: stations to the stack, and the export lane out toward the EU market
    var pathMats = [];
    function road(points, radius, base, fadeEnd, delay) {
      var curve = new THREE.CatmullRomCurve3(points);
      var mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: srgb(THREE, C.road) }, uHot: { value: srgb(THREE, C.accent) },
          uDraw: { value: 0 }, uHead: { value: -1 }, uTail: { value: 0.2 }, uBase: { value: base },
          uFadeEnd: { value: fadeEnd }
        },
        vertexShader: PATH_VERTEX, fragmentShader: PATH_FRAGMENT,
        transparent: true, depthWrite: false
      });
      world.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 96, radius, 5, false), mat));
      pathMats.push({ mat: mat, delay: delay });
      return curve;
    }
    var stackIn = BOX.x - BOX.l - 0.08;
    var roads = nowStations.map(function (st, i) {
      return road([
        new THREE.Vector3(ST.x + ST.w / 2 + 0.04, 0.012, st.z),
        new THREE.Vector3(lerp(ST.x, stackIn, 0.5), 0.012, st.z * 0.55),
        new THREE.Vector3(stackIn, 0.012, st.z * 0.22)
      ], 0.0045, 0.75, 0, 2.3 + i * 0.1);
    });
    var lane = road([
      new THREE.Vector3(BOX.x + BOX.l + 0.08, 0.012, 0),
      new THREE.Vector3(3.15, 0.012, 0.1),
      new THREE.Vector3(3.75, 0.012, 0.3),
      LANE_END.clone().setY(0.012)
    ], 0.006, 0.85, 0, 2.5);

    // The EU market marker matches the globe's: an amber dot with a pulsing ring at the end of the lane
    var euDot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12),
      new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0 }));
    var euAt = LANE_END;
    euDot.position.set(euAt.x, 0.04, euAt.z);
    var euRing = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.075, 40),
      new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    euRing.rotation.x = -Math.PI / 2;
    euRing.position.set(euAt.x, 0.004, euAt.z);
    world.add(euDot, euRing);

    // Architectural 3D EU customs port arch and berth slab framing the market endpoint
    var archMat = new THREE.LineBasicMaterial({ color: C.ghostEdge, transparent: true, opacity: 0.42 });
    var archPillar = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.055, 0.34, 0.055));
    [-0.18, 0.18].forEach(function (dz) {
      var pLine = new THREE.LineSegments(archPillar, archMat);
      pLine.position.set(euAt.x, 0.17, euAt.z + dz);
      world.add(pLine);
    });
    var archBeam = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.08, 0.045, 0.46)), archMat);
    archBeam.position.set(euAt.x, 0.36, euAt.z);
    var berth = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.015, 0.56),
      new THREE.MeshBasicMaterial({ color: mixHex(NAVY, CYAN, 0.22), transparent: true, opacity: 0.45 })
    );
    berth.position.set(euAt.x, 0.007, euAt.z);
    world.add(archBeam, berth);

    // Stylized 3D export cargo vessel docked beside the EU port arch
    var vessel = new THREE.Group();
    vessel.position.set(euAt.x + 0.44, 0, euAt.z);
    var hullGeo = new THREE.BoxGeometry(0.56, 0.09, 0.22);
    var deckGeo = new THREE.BoxGeometry(0.14, 0.14, 0.18);
    var cargoGeo = new THREE.BoxGeometry(0.32, 0.075, 0.16);
    var vMat = faceMaterial(C.ghostTop, C.ghostLit, C.ghostShade, 10);
    vMat.uniforms.uOpacity.value = 0.85;
    var hull = new THREE.Mesh(hullGeo, vMat);
    hull.position.set(0, 0.045, 0);
    hull.add(new THREE.LineSegments(new THREE.EdgesGeometry(hullGeo, 20), archMat));
    var bridge = new THREE.Mesh(deckGeo, vMat);
    bridge.position.set(0.18, 0.16, 0);
    bridge.add(new THREE.LineSegments(new THREE.EdgesGeometry(deckGeo, 20), archMat));
    var deckCargo = new THREE.Mesh(cargoGeo, vMat);
    deckCargo.position.set(-0.07, 0.125, 0);
    deckCargo.add(new THREE.LineSegments(new THREE.EdgesGeometry(cargoGeo, 20), archMat));
    vessel.add(hull, bridge, deckCargo);
    world.add(vessel);

    // Flow: amber dots from individual farms into the stations in place, on to the stack, then out to market
    var FARM_FLOW = 44, ROAD_FLOW = 3, LANE_FLOW = 6;
    var flow = [];
    function respawn(f) {
      var i = Math.floor(rand() * farmPts.length);
      var fx = farmPts[i][0], fz = farmPts[i][1];
      var best = nowStations[0];
      nowStations.forEach(function (st) { if (Math.abs(st.z - fz) < Math.abs(best.z - fz)) best = st; });
      f.from.set(fx, terrain(fx, fz) + 0.03, fz);
      f.to.set(ST.x - ST.w / 2 - 0.05, 0.06, best.z + (rand() - 0.5) * 0.24);
      f.u = 0;
      f.rate = (0.45 + rand() * 0.25) / Math.max(0.5, f.from.distanceTo(f.to));
    }
    for (var fi = 0; fi < FARM_FLOW; fi++) {
      var f = { kind: 'farm', from: new THREE.Vector3(), to: new THREE.Vector3(), u: 0, rate: 0.2 };
      respawn(f);
      f.u = rand();
      flow.push(f);
    }
    roads.forEach(function (curve) {
      for (var r = 0; r < ROAD_FLOW; r++) flow.push({ kind: 'path', curve: curve, u: r / ROAD_FLOW, rate: 0.22 });
    });
    for (var li = 0; li < LANE_FLOW; li++) flow.push({ kind: 'path', curve: lane, u: li / LANE_FLOW, rate: 0.16, fade: true });

    var flowPos = new Float32Array(flow.length * 3);
    var flowAlpha = new Float32Array(flow.length);
    var flowGeo = new THREE.BufferGeometry();
    flowGeo.setAttribute('position', new THREE.BufferAttribute(flowPos, 3));
    flowGeo.setAttribute('aAlpha', new THREE.BufferAttribute(flowAlpha, 1));
    flowGeo.setAttribute('aDelay', new THREE.Float32BufferAttribute(new Array(flow.length).fill(0), 1));
    flowGeo.setAttribute('aShade', new THREE.Float32BufferAttribute(flow.map(function (_, i) { return i % 4 ? 1 : 1.12; }), 1));
    var flowMat = dotMaterial(C.accent, 0.055, 0);
    var flowPoints = new THREE.Points(flowGeo, flowMat);
    flowPoints.frustumCulled = false;
    world.add(flowPoints);
    var tmpV = new THREE.Vector3();

    function placeFlow(dt, moving) {
      flow.forEach(function (f, i) {
        if (moving) {
          f.u += dt * f.rate;
          if (f.u >= 1) { if (f.kind === 'farm') respawn(f); else f.u -= 1; }
        }
        var a;
        if (f.kind === 'farm') {
          tmpV.lerpVectors(f.from, f.to, f.u);
          tmpV.y = lerp(f.from.y, f.to.y, f.u) + 0.1 * Math.sin(Math.PI * f.u);
          a = smoothstep(0, 0.12, f.u) * (1 - smoothstep(0.88, 1, f.u));
        } else {
          f.curve.getPointAt(f.u, tmpV);
          tmpV.y += 0.035;
          a = smoothstep(0, 0.1, f.u) * (1 - smoothstep(f.fade ? 0.7 : 0.9, f.fade ? 0.95 : 1, f.u));
        }
        flowPos[i * 3] = tmpV.x; flowPos[i * 3 + 1] = tmpV.y; flowPos[i * 3 + 2] = tmpV.z;
        flowAlpha[i] = a;
      });
      flowGeo.attributes.position.needsUpdate = true;
      flowGeo.attributes.aAlpha.needsUpdate = true;
    }

    // Labels: anchored above each part of the model
    var labelDefs = [
      { text: '2,000 smallholder farms', at: new THREE.Vector3(FARM.x + 0.1, 0.5, FARM.z - 0.25), show: 1.0 },
      { text: '3 washing stations', at: new THREE.Vector3(ST.x, 0.5, nowStations[1].z), show: 1.5 },
      { text: '3 more recommended', at: new THREE.Vector3(ST.x, 0.5, stations[1].z), show: 1.9 },
      { text: 'Roadmap: 20 containers (384 MT) a year', at: new THREE.Vector3(BOX.x, 0.78, 0), show: 2.8 },
      { text: 'EU market', at: new THREE.Vector3(euAt.x, 0.14, euAt.z), show: 3.0 }
    ];
    var labels = makeLabels(host.querySelector('[data-roadmap-labels]'), 'roadmap__label',
      labelDefs.map(function (d) { return d.text; }));

    // Camera: a three-quarter view, framed to fit the panel's shape. Wide panels look across the
    // flow; tall ones look down it, so farms sit at the back and the stack in front.
    var view = { az: 0, el: 0, dist: 10, target: new THREE.Vector3() };
    // Points that must stay in frame: the field's outline, every building's footprint, the stack,
    // the market marker and the label anchors
    var fitPoints = [];
    (function () {
      for (var a = 0; a < Math.PI * 2; a += Math.PI / 16) {
        var edge = 1 + 0.1 * Math.sin(a * 5 + 1.3) + 0.05 * Math.sin(a * 9 + 0.4);
        fitPoints.push(new THREE.Vector3(FARM.x + Math.cos(a) * FARM.rx * edge, 0, FARM.z + Math.sin(a) * FARM.rz * edge));
      }
      stations.forEach(function (st) {
        [-1, 1].forEach(function (sx) {
          [-1, 1].forEach(function (sz) {
            fitPoints.push(new THREE.Vector3(ST.x + sx * (ST.w / 2 + 0.08), 0, st.z + sz * (ST.d / 2 + 0.08)));
          });
        });
      });
      [BOX.x - BOX.l - 0.05, BOX.x + BOX.l + 0.05].forEach(function (x) {
        [0, BOX.h * 2 + 0.01].forEach(function (y) {
          [-0.7, 0.7].forEach(function (z) { fitPoints.push(new THREE.Vector3(x, y, z)); });
        });
      });
      fitPoints.push(new THREE.Vector3(euAt.x + 0.12, 0, euAt.z), new THREE.Vector3(euAt.x, 0, euAt.z + 0.12));
    })();
    function frameView(aspect) {
      var t = clamp((aspect - 0.85) / (2 - 0.85), 0, 1);
      var az = lerp(64, 34, t) * DEG, el = lerp(44, 37, t) * DEG;
      var pts = fitPoints.concat(labelDefs.map(function (d) { return d.at; }));
      var dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      var target = new THREE.Vector3(0, 0.15, 0), dist = 11, v = new THREE.Vector3();
      var right = new THREE.Vector3(), up = new THREE.Vector3();
      // Labels sit above their anchors, so reserve about 34px at the top of the frame
      var top = 1 - 34 / (stage.height / 2), bottom = -0.92, side = 0.94;
      for (var it = 0; it < 10; it++) {
        camera.position.copy(target).addScaledVector(dir, dist);
        camera.lookAt(target);
        camera.updateMatrixWorld();
        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        pts.forEach(function (p) {
          v.copy(p).project(camera);
          minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
          minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
        });
        var halfH = dist * Math.tan(camera.fov * DEG / 2), halfW = halfH * camera.aspect;
        right.setFromMatrixColumn(camera.matrixWorld, 0);
        up.setFromMatrixColumn(camera.matrixWorld, 1);
        target.addScaledVector(right, (minX + maxX) / 2 * halfW);
        target.addScaledVector(up, ((minY + maxY) / 2 - (top + bottom) / 2) * halfH);
        dist *= Math.max((maxX - minX) / 2 / side, (maxY - minY) / (top - bottom));
      }
      view.az = az; view.el = el; view.dist = dist; view.target.copy(target);
    }

    stage.onResize = function (w, h) {
      frameView(w / h);
      var halfHeight = h * stage.pixelRatio / 2;
      dotUniforms.forEach(function (u) { u.uHalfHeight.value = halfHeight; });
      measureLabels(labels);
    };

    // Drag to turn the model; it eases back to its framed view after a pause.
    // A mouse over the model makes it lean slightly toward the pointer.
    var turn = dragToTurn(host, stage, { az: 0.6, down: -0.2, up: 0.32 });

    // The intro starts once a third of the model is in view
    var playing = false, clock = 0;
    if ('IntersectionObserver' in window) {
      var seen = new IntersectionObserver(function (entries) {
        if (entries[0].intersectionRatio >= 0.3) { playing = true; seen.disconnect(); stage.requestRender(); }
      }, { threshold: [0, 0.3, 0.6] });
      seen.observe(host);
    } else {
      playing = true;
    }

    stage.animating = function () { return !reducedMotion() || turn.moving(); };

    var dir = new THREE.Vector3();
    stage.update = function (dt) {
      var still = reducedMotion();
      if (still) clock = Math.max(clock, 60);
      else if (playing) clock += dt;
      var t = clock;

      dotUniforms.forEach(function (u) { u.uTime.value = t; });

      stations.forEach(function (st) {
        var k = clamp((t - st.appear) / 0.6, 0, 1);
        var e = easeOutBack(k);
        st.group.scale.y = st.recommended ? 1 : Math.max(0.05, lerp(0.15, 1, e));
        st.group.position.y = st.recommended ? (1 - easeOut(k)) * 0.08 : 0;
        st.mat.uniforms.uOpacity.value = smoothstep(0, 0.45, k);
        st.lines.forEach(function (l) { l.material.opacity = smoothstep(0.1, 0.7, k) * (st.recommended ? 0.95 : 0.9); });
        st.pad.material.opacity = smoothstep(0, 0.6, k);
        if (k >= 1) st.mat.transparent = false;
      });

      stackPad.material.opacity = smoothstep(1.6, 2.2, t);
      containers.forEach(function (ct) {
        var k = clamp((t - ct.appear) / 0.55, 0, 1);
        ct.group.position.y = ct.y + (1 - easeOut(k)) * 0.7;
        var a = smoothstep(0, 0.35, k);
        ct.mesh.material.uniforms.uOpacity.value = a;
        ct.outline.material.opacity = a * 0.95;
        if (k >= 1) ct.mesh.material.transparent = false;
      });

      pathMats.forEach(function (p) { p.mat.uniforms.uDraw.value = easeInOut(clamp((t - p.delay) / 0.9, 0, 1)); });

      var markerIn = clamp((t - 2.9) / 0.5, 0, 1);
      euDot.material.opacity = smoothstep(0, 0.4, markerIn);
      euDot.scale.setScalar(0.55 + 0.45 * easeOutBack(markerIn));
      var pulse = still ? 0.5 : (Math.sin(t * 2.2) + 1) / 2;
      euRing.scale.setScalar(1 + pulse * 0.9);
      euRing.material.opacity = (0.65 - pulse * 0.45) * markerIn;

      flowMat.uniforms.uOpacity.value = smoothstep(2.4, 3.2, t);
      placeFlow(dt, !still && t > 2.4);

      // Camera: framed view, plus a slow sway, the pointer lean and any drag offset
      turn.step(dt, still);
      var sway = still ? 0 : 1;
      var az = view.az + turn.az + turn.leanX * 0.035 + sway * 0.03 * Math.sin(t * 0.23);
      var el = clamp(view.el + turn.el + turn.leanY * 0.02 + sway * 0.012 * Math.sin(t * 0.17), 8 * DEG, 70 * DEG);
      var dolly = 1 + 0.14 * (1 - easeOut(clamp(t / 2.8, 0, 1)));
      dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      camera.position.copy(view.target).addScaledVector(dir, view.dist * dolly);
      camera.lookAt(view.target);
    };

    var placed = [];
    stage.afterRender = function () {
      var w = stage.width, h = stage.height;
      placed.length = 0;
      labelDefs.forEach(function (d, i) {
        var l = labels[i];
        // Measured again as it appears: the page's typeface may have arrived after the scene was built
        if (!l.fit && clock >= d.show) { l.fit = true; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
        tmpV.copy(d.at).project(camera);
        var sx = (tmpV.x * 0.5 + 0.5) * w;
        var sy = (-tmpV.y * 0.5 + 0.5) * h;
        var x = clamp(sx - l.w / 2, 10, w - l.w - 10);
        var y = sy - l.h - 10;
        // Nudge a label up if it would cover one already placed
        for (var n = 0; n < placed.length; n++) {
          var o = placed[n];
          if (x < o.x + o.w + 4 && x + l.w + 4 > o.x && y < o.y + o.h + 4 && y + l.h + 4 > o.y) y = o.y - l.h - 6;
        }
        y = clamp(y, 4, h - l.h - 4);
        placed.push({ x: x, y: y, w: l.w, h: l.h });
        setLabel(l, x, y, clock >= d.show);
      });
    };

    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureLabels(labels); stage.requestRender(); });
    stage.resize();
    host.classList.add('is-ready');
    stage.requestRender();
  }

  /* ==========================================================================
     Container yard (three.js)
     A gantry crane stacks one container per tool from the Skills list: SAP,
     WMS, Excel, Power BI, Tableau, MySQL, Python and RPA. On wide screens the
     section's scroll drives the crane while the yard stays pinned beside the
     lists, and each tool in the list gains an amber marker as its container
     lands; on narrow screens it plays once when it comes into view. Dragging
     turns the yard, like the roadmap model. Under reduced motion the stack is
     shown complete. The figcaption names the tools.
     ========================================================================== */
  var YARD_TOOLS = ['SAP', 'WMS', 'Excel', 'Power BI', 'Tableau', 'MySQL', 'Python', 'RPA'];

  function initYard() {
    var host = document.querySelector('[data-yard]');
    if (!host) return;
    if (!webglAvailable()) { host.classList.add('is-unavailable'); return; }
    var started = false;
    function start() {
      if (started) return;
      started = true;
      // The labels are painted in the page's typeface, so give it a moment to arrive first
      var font = document.fonts && document.fonts.load
        ? Promise.race([document.fonts.load('700 160px "Geist"'), new Promise(function (r) { window.setTimeout(r, 1500); })])
        : Promise.resolve();
      Promise.all([loadThree(), font]).then(function () { buildYard(host); }).catch(function (err) {
        host.classList.add('is-unavailable');
        warn('yard', err);
      });
    }
    observeStageStart(host, start);
  }

  function buildYard(host) {
    var THREE = window.THREE;
    var stage = createStage(host, 28);
    var scene = stage.scene, camera = stage.camera;
    var grid = host.closest('.skills') || host;
    var toolList = document.querySelector('.tool-list');
    var chips = toolList ? Array.prototype.slice.call(toolList.querySelectorAll('li')) : [];
    var wide = window.matchMedia('(min-width: 1024px)');

    var NAVY = 0x0B1426, NAVY_950 = 0x060B18, NAVY_700 = 0x172848, SOFT = 0xB6C2D9, INK = 0x06101F;
    var ACCENT = 0x3F86FF, CYAN = 0x7F93B8;
    // The same paint as the container stage after the hero: brand blue, white, steel and slate
    var PAPER = 0xF4F6F9;
    var LIVERY = [[0x1A64EA, PAPER], [0xD9DEE7, INK], [0xFF6A1F, INK], [0x1A64EA, PAPER],
                  [0xD9DEE7, INK], [0x6B7688, PAPER], [0x1A64EA, PAPER], [0xD9DEE7, INK]];
    // A 20 ft container's proportions (6.06 × 2.59 × 2.44 m)
    var L = 1.5, H = 0.64, W = 0.6, GAP = 0.06;
    var STACK_X = -1.25, PICK_X = 1.95, LEG_X = 3.15, LEG_Z = 0.62, LEG_H = 3.9;
    var TRUCK_Y = 0.42 + H / 2;                        // container centre on the truck
    var CARRY_Y = 4 * (H + 0.02) + H / 2 + 0.18;       // container centre while carried over the stack
    var REST_Y = LEG_H - 0.5;                           // spreader height when idle
    var GRIP = H / 2 + 0.035;                           // spreader sits this far above a held container's centre

    var world = new THREE.Group();
    scene.add(world);

    function face(hex, ribs) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: srgb(THREE, mixHex(hex, 0xFFFFFF, 0.14)) },
          uLit: { value: srgb(THREE, hex) },
          uShade: { value: srgb(THREE, mixHex(hex, NAVY, 0.34)) },
          uOpacity: { value: 1 },
          uRibs: { value: ribs || 0 }
        },
        vertexShader: FACE_VERTEX,
        fragmentShader: FACE_FRAGMENT
      });
    }
    function block(w, h, d, x, y, z, mat) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      world.add(m);
      return m;
    }
    function pad(w, d, x) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: mixHex(NAVY, NAVY_950, 0.9) }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.001, 0);
      world.add(m);
    }

    // Quay: a faint dot grid, with darker pads under the stack and the truck lane
    var dots = [];
    for (var gx = -4.4; gx <= 4.41; gx += 0.3) {
      for (var gz = -2.1; gz <= 2.11; gz += 0.3) dots.push(gx, 0, gz);
    }
    var count = dots.length / 3;
    var dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
    dotGeo.setAttribute('aDelay', new THREE.Float32BufferAttribute(new Array(count).fill(0), 1));
    dotGeo.setAttribute('aShade', new THREE.Float32BufferAttribute(new Array(count).fill(1), 1));
    dotGeo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(new Array(count).fill(1), 1));
    var dotUniforms = {
      uTime: { value: 100 }, uSize: { value: 0.02 }, uHalfHeight: { value: 300 }, uRise: { value: 0 },
      uColor: { value: srgb(THREE, mixHex(NAVY, CYAN, 0.3)) }, uOpacity: { value: 1 }
    };
    world.add(new THREE.Points(dotGeo, new THREE.ShaderMaterial({
      uniforms: dotUniforms, vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT, transparent: true, depthWrite: false
    })));
    pad(L * 2 + GAP + 0.36, W + 0.5, STACK_X);
    pad(L + 0.6, W + 0.5, PICK_X);

    // 3D port crane steel rails, sleepers, dockside logistics shed, silos and quay bollards
    var railMat = face(mixHex(NAVY_700, SOFT, 0.38));
    [-1, 1].forEach(function (sz) {
      block(LEG_X * 2 + 1.1, 0.036, 0.06, 0, 0.018, sz * LEG_Z, railMat);
    });
    for (var rx = -LEG_X - 0.3; rx <= LEG_X + 0.31; rx += 0.65) {
      block(0.08, 0.018, LEG_Z * 2 + 0.22, rx, 0.009, 0, railMat);
    }
    var horizonMat = face(mixHex(NAVY_950, NAVY_700, 0.42));
    var shedEdge = new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0.22 });
    var shedMesh = block(2.6, 0.85, 0.8, -1.35, 0.425, -1.62, horizonMat);
    shedMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.6, 0.85, 0.8), 20), shedEdge));
    [1.15, 1.85].forEach(function (sx) {
      var siloM = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.15, 20), horizonMat);
      siloM.position.set(sx, 0.575, -1.62);
      siloM.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.26, 0.26, 1.15, 20), 24), shedEdge));
      world.add(siloM);
    });
    block(8.4, 0.05, 0.14, 0, 0.025, 1.68, railMat);
    [-2.8, -0.9, 1.0, 2.9].forEach(function (bx) {
      var bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.13, 12), railMat);
      bollard.position.set(bx, 0.065, 1.68);
      world.add(bollard);
    });
    // 3D Harbor Floodlight Towers flanking the terminal back edge
    var lampMat = new THREE.MeshBasicMaterial({ color: ACCENT });
    [-3.75, 3.75].forEach(function (tx) {
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.048, 3.85, 10), railMat);
      mast.position.set(tx, 1.925, -1.68);
      var lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.12), lampMat);
      lamp.position.set(tx, 3.88, -1.62);
      world.add(mast, lamp);
    });

    // Gantry crane: two portal frames joined by girders. The moving parts, trolley and spreader, are amber.
    var steel = face(mixHex(NAVY_700, SOFT, 0.55));
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) { block(0.14, LEG_H, 0.14, sx * LEG_X, LEG_H / 2, sz * LEG_Z, steel); });
      block(0.18, 0.12, LEG_Z * 2 + 0.2, sx * LEG_X, 0.06, 0, steel);
      block(0.18, 0.18, LEG_Z * 2 + 0.2, sx * LEG_X, LEG_H, 0, steel);
    });
    [-1, 1].forEach(function (sz) { block(LEG_X * 2 + 0.34, 0.2, 0.14, 0, LEG_H + 0.02, sz * LEG_Z, steel); });
    var amber = face(ACCENT);
    var trolley = block(0.6, 0.22, LEG_Z * 2 + 0.34, PICK_X, LEG_H + 0.22, 0, amber);
    var spreader = block(L * 0.96, 0.07, W * 0.96, PICK_X, REST_Y, 0, amber);
    var cablePos = new Float32Array(12);
    var cableGeo = new THREE.BufferGeometry();
    cableGeo.setAttribute('position', new THREE.BufferAttribute(cablePos, 3));
    var cables = new THREE.LineSegments(cableGeo, new THREE.LineBasicMaterial({ color: mixHex(NAVY, SOFT, 0.65) }));
    cables.frustumCulled = false;
    world.add(cables);

    // Truck chassis on the lane, where each container arrives
    var chassis = face(mixHex(NAVY_950, NAVY_700, 0.5));
    block(L + 0.24, 0.12, W + 0.04, PICK_X, 0.34, 0, chassis);
    [-0.52, 0, 0.52].forEach(function (dx) {
      [-1, 1].forEach(function (sz) { block(0.24, 0.24, 0.08, PICK_X + dx, 0.14, sz * (W / 2 - 0.02), chassis); });
    });

    // Containers, each painted with its tool's name in the page's typeface
    var labelW = L * 0.84, labelH = H * 0.6;
    function labelTexture(text, ink) {
      var c = document.createElement('canvas');
      c.width = 1024;
      c.height = Math.round(1024 * labelH / labelW);
      var ctx = c.getContext('2d');
      var family = window.getComputedStyle(root).getPropertyValue('--font-display').trim() || 'Arial, sans-serif';
      var size = Math.round(c.height * 0.62);
      ctx.font = '700 ' + size + 'px ' + family;
      while (ctx.measureText(text).width > c.width * 0.9 && size > 40) {
        size -= 6;
        ctx.font = '700 ' + size + 'px ' + family;
      }
      ctx.fillStyle = '#' + ('00000' + ink.toString(16)).slice(-6);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, c.width / 2, c.height / 2 + size * 0.04);
      var tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, stage.renderer.capabilities.getMaxAnisotropy());
      return tex;
    }
    var boxGeo = new THREE.BoxGeometry(L, H, W);
    var edgeGeo = new THREE.EdgesGeometry(boxGeo, 20);
    var labelGeo = new THREE.PlaneGeometry(labelW, labelH);
    var containers = YARD_TOOLS.map(function (name, i) {
      var livery = LIVERY[i];
      var mesh = new THREE.Mesh(boxGeo, face(livery[0], 16));
      mesh.material.userData.keepTone = true; // paint is paint in both themes
      mesh.add(new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: mixHex(livery[0], NAVY, 0.6) })));
      var label = new THREE.Mesh(labelGeo, new THREE.MeshBasicMaterial({
        map: labelTexture(name, livery[1]), transparent: true, depthWrite: false
      }));
      label.material.userData.keepTone = true; // lettering keeps its ink in both themes
      label.position.z = W / 2 + 0.004;
      mesh.add(label);
      mesh.visible = false;
      world.add(mesh);
      var col = i % 2, tier = Math.floor(i / 2);
      return { mesh: mesh, x: STACK_X + (col - 0.5) * (L + GAP), y: H / 2 + tier * (H + 0.02) };
    });

    // One lift per container: arrive on the truck, spreader down, lift, carry, lower into the slot,
    // release and return. p runs 0 → 1 across all eight; returns how many have landed.
    function phase(u, a, b) { return easeInOut(clamp((u - a) / (b - a), 0, 1)); }
    function pose(p) {
      var sx = PICK_X, sy = REST_Y, placed = 0, n = containers.length;
      containers.forEach(function (ct, i) {
        var u = clamp(p * n - i, 0, 1);
        if (u <= 0) { ct.mesh.visible = false; return; }
        ct.mesh.visible = true;
        var x, y;
        if (u < 0.26) {
          x = lerp(PICK_X + 4.2, PICK_X, phase(u, 0, 0.14));
          y = TRUCK_Y;
        } else {
          var travel = phase(u, 0.4, 0.66);
          x = lerp(PICK_X, ct.x, travel);
          y = travel < 1 ? lerp(TRUCK_Y, CARRY_Y, phase(u, 0.26, 0.4)) : lerp(CARRY_Y, ct.y, phase(u, 0.66, 0.86));
        }
        ct.mesh.position.set(x, y, 0);
        if (u >= 0.86) placed++;
        if (u < 1) {
          // This container is on the hook, so the spreader follows it
          if (u < 0.14) { sx = PICK_X; sy = REST_Y; }
          else if (u < 0.26) { sx = PICK_X; sy = lerp(REST_Y, TRUCK_Y + GRIP, phase(u, 0.14, 0.26)); }
          else if (u < 0.86) { sx = x; sy = y + GRIP; }
          else { sx = lerp(ct.x, PICK_X, phase(u, 0.93, 1)); sy = lerp(ct.y + GRIP, REST_Y, phase(u, 0.86, 0.93)); }
        }
      });
      spreader.position.set(sx, sy, 0);
      trolley.position.x = sx;
      var top = LEG_H + 0.1, bottom = sy + 0.035;
      cablePos[0] = sx; cablePos[1] = top; cablePos[2] = -0.2;
      cablePos[3] = sx; cablePos[4] = bottom; cablePos[5] = -0.2;
      cablePos[6] = sx; cablePos[7] = top; cablePos[8] = 0.2;
      cablePos[9] = sx; cablePos[10] = bottom; cablePos[11] = 0.2;
      cableGeo.attributes.position.needsUpdate = true;
      return placed;
    }

    // Camera: a low three-quarter view from the lane side, framed to the stage's shape
    var view = { az: 0, el: 0, dist: 12, target: new THREE.Vector3() };
    var fitPoints = [];
    [-LEG_X - 0.2, LEG_X + 0.2].forEach(function (x) {
      [0, LEG_H + 0.35].forEach(function (y) {
        [-LEG_Z - 0.3, LEG_Z + 0.3].forEach(function (z) { fitPoints.push(new THREE.Vector3(x, y, z)); });
      });
    });
    function frameView(aspect) {
      var t = clamp((aspect - 0.8) / 0.8, 0, 1);
      view.az = lerp(20, 30, t) * DEG;
      view.el = lerp(15, 11, t) * DEG;
      var dir = new THREE.Vector3(Math.sin(view.az) * Math.cos(view.el), Math.sin(view.el), Math.cos(view.az) * Math.cos(view.el));
      var target = new THREE.Vector3(0, LEG_H / 2, 0), dist = 12, v = new THREE.Vector3();
      var right = new THREE.Vector3(), up = new THREE.Vector3();
      for (var it = 0; it < 10; it++) {
        camera.position.copy(target).addScaledVector(dir, dist);
        camera.lookAt(target);
        camera.updateMatrixWorld();
        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        fitPoints.forEach(function (p) {
          v.copy(p).project(camera);
          minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
          minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
        });
        var halfH = dist * Math.tan(camera.fov * DEG / 2), halfW = halfH * camera.aspect;
        right.setFromMatrixColumn(camera.matrixWorld, 0);
        up.setFromMatrixColumn(camera.matrixWorld, 1);
        target.addScaledVector(right, (minX + maxX) / 2 * halfW);
        target.addScaledVector(up, (minY + maxY) / 2 * halfH);
        dist *= Math.max((maxX - minX) / 2 / 0.9, (maxY - minY) / 2 / 0.86);
      }
      view.dist = dist;
      view.target.copy(target);
    }

    // Wide screens: progress follows the scroll, from the yard sitting 55% down the screen until
    // the foot of the lists reaches the bottom of the screen, so all eight land while the list is read
    var metrics = { gridTop: 0, gridH: 1 };
    function measure() {
      var gr = grid.getBoundingClientRect();
      metrics.gridTop = gr.top + window.scrollY;
      metrics.gridH = gr.height;
    }
    function scrollTarget(vh) {
      var s0 = metrics.gridTop - vh * 0.55;
      var s1 = metrics.gridTop + metrics.gridH - vh * 1.02;
      if (s1 - s0 < 320) s1 = s0 + 320;
      return clamp((window.scrollY - s0) / (s1 - s0), 0, 1);
    }
    var target = 0, shown = 0, playing = false, landed = -1, clock = 0;
    function markTools(placed) {
      if (placed === landed) return;
      landed = placed;
      chips.forEach(function (chip, i) { chip.classList.toggle('is-stacked', i < placed); });
    }
    function landedAt(p) { return clamp(Math.floor(p * containers.length - 0.86) + 1, 0, containers.length); }
    onScroll(function (vh) {
      if (!wide.matches) return null;
      var t = scrollTarget(vh);
      // Measured in this frame: the visibility observer can lag a fast scroll by a frame
      var r = host.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh) {
        if (t === target) return null;
        return function () { target = t; stage.requestRender(); };
      }
      // Off screen there is nothing to watch: settle on the scroll's state and keep the list in step,
      // even if the eased stack was still catching up when the yard left the screen
      if (t === target && shown === t) return null;
      return function () { target = t; shown = t; markTools(landedAt(t)); };
    });
    // Narrow screens: play once when a third of the yard is in view
    if ('IntersectionObserver' in window) {
      var seen = new IntersectionObserver(function (entries) {
        if (entries[0].intersectionRatio >= 0.35) { playing = true; seen.disconnect(); stage.requestRender(); }
      }, { threshold: [0, 0.35, 0.7] });
      seen.observe(host);
    } else {
      playing = true;
    }
    if (toolList) toolList.classList.add('is-linked');

    // Drag to turn the yard; it eases back to its framed view after a pause
    var turn = dragToTurn(host, stage, { az: 0.4, down: -0.05, up: 0.12 });

    stage.onResize = function (w, h) {
      frameView(w / h);
      dotUniforms.uHalfHeight.value = h * stage.pixelRatio / 2;
      measure();
    };
    window.addEventListener('resize', measure);
    window.addEventListener('load', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

    stage.animating = function () { return !reducedMotion() || turn.moving(); };
    var dir = new THREE.Vector3();
    stage.update = function (dt) {
      var still = reducedMotion();
      clock += dt;
      if (still) shown = 1;
      else if (wide.matches) shown += (target - shown) * (1 - Math.exp(-dt * 5));
      else if (playing) shown = Math.min(1, shown + dt / 9);
      markTools(pose(shown));
      // The view turns a little as the stack grows, with a slow sway, the pointer lean and any
      // drag offset. While turned it pulls back a little so the gantry stays in frame.
      turn.step(dt, still);
      var sway = still ? 0 : 1;
      var az = view.az + shown * 0.12 + turn.az + turn.leanX * 0.03 + sway * 0.025 * Math.sin(clock * 0.21);
      var el = view.el + turn.el + turn.leanY * 0.015 + sway * 0.01 * Math.sin(clock * 0.15);
      var pull = 1 + 0.3 * Math.abs(turn.az) + Math.max(0, turn.el);
      dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      camera.position.copy(view.target).addScaledVector(dir, view.dist * pull);
      camera.lookAt(view.target);
    };

    measure();
    stage.resize();
    host.classList.add('is-ready');
    stage.requestRender();
  }

  /* ==========================================================================
     Strategy operations polyhedron (three.js)
     Architectural 3D model pairing an obsidian octahedron lattice, an amber
     leverage core, four color-coded pillar vertices, and precision gimbal
     rings. Draggable and pointer-responsive; static under reduced motion.
     ========================================================================== */
  function initPrism() {
    var host = document.querySelector('[data-prism]');
    if (!host) return;
    if (!webglAvailable()) { host.classList.add('is-unavailable'); return; }
    var started = false;
    function start() {
      if (started) return;
      started = true;
      loadThree().then(function () { buildPrism(host); }).catch(function (err) {
        host.classList.add('is-unavailable');
        warn('prism', err);
      });
    }
    observeStageStart(host, start);
  }

  function buildPrism(host) {
    var THREE = window.THREE;
    var stage = createStage(host, 28);
    var scene = stage.scene, camera = stage.camera;
    var world = new THREE.Group();
    scene.add(world);

    var outerGeo = new THREE.OctahedronGeometry(1.12, 0);
    world.add(new THREE.Mesh(outerGeo, new THREE.MeshBasicMaterial({
      color: 0x0E2247, transparent: true, opacity: 0.48, depthWrite: false
    })));
    world.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(outerGeo, 10),
      new THREE.LineBasicMaterial({ color: 0x64D2FF, transparent: true, opacity: 0.78 })
    ));

    var coreGeo = new THREE.TetrahedronGeometry(0.56, 0);
    world.add(new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({
      color: 0x1D3B70, transparent: true, opacity: 0.65
    })));
    world.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo, 10),
      new THREE.LineBasicMaterial({ color: 0xFFB648, transparent: true, opacity: 0.92 })
    ));

    var nodeCoords = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]];
    var nodeColors = [0x2997FF, 0x64D2FF, 0x34D399, 0xFFB648];
    var nodeGeo = new THREE.SphereGeometry(0.075, 16, 12);
    var haloGeo = new THREE.RingGeometry(0.105, 0.128, 32);
    var nodeVecs = [], strutPts = [];
    nodeCoords.forEach(function (c, idx) {
      var v = new THREE.Vector3(c[0], c[1], c[2]).normalize().multiplyScalar(1.16);
      nodeVecs.push(v);
      var m = new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: nodeColors[idx] }));
      m.position.copy(v);
      var ring = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({
        color: nodeColors[idx], transparent: true, opacity: 0.45, side: THREE.DoubleSide
      }));
      ring.position.copy(v);
      ring.lookAt(0, 0, 0);
      world.add(m, ring);
      strutPts.push(new THREE.Vector3(0, 0, 0), v);
    });
    for (var ni = 0; ni < nodeVecs.length; ni++) {
      for (var nj = ni + 1; nj < nodeVecs.length; nj++) strutPts.push(nodeVecs[ni], nodeVecs[nj]);
    }
    world.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(strutPts),
      new THREE.LineBasicMaterial({ color: 0x4D8DFF, transparent: true, opacity: 0.55 })
    ));

    var g1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.01, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x4D8DFF, transparent: true, opacity: 0.44 })
    );
    g1.rotation.set(0.45, 0.25, 0);
    var tickGeo = new THREE.BoxGeometry(0.024, 0.055, 0.024);
    var tickMat = new THREE.MeshBasicMaterial({ color: 0x64D2FF, transparent: true, opacity: 0.6 });
    for (var ti = 0; ti < 12; ti++) {
      var ta = (ti * Math.PI * 2) / 12;
      var tick = new THREE.Mesh(tickGeo, tickMat);
      tick.position.set(Math.cos(ta) * 1.4, Math.sin(ta) * 1.4, 0);
      tick.rotation.z = ta;
      g1.add(tick);
    }
    var g2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.008, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x64D2FF, transparent: true, opacity: 0.30 })
    );
    g2.rotation.set(-0.5, 0.7, 0.35);
    var baseDisc = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 1.45, 32, 3),
      new THREE.MeshBasicMaterial({ color: 0x2997FF, wireframe: true, transparent: true, opacity: 0.12 })
    );
    baseDisc.rotation.x = -Math.PI / 2;
    baseDisc.position.y = -1.24;
    world.add(g1, g2, baseDisc);

    var turn = dragToTurn(host, stage, { az: 0.7, down: -0.45, up: 0.45 });
    var baseAz = 28 * DEG, baseEl = 20 * DEG, dist = 6.2;
    stage.animating = function () { return !reducedMotion() || turn.moving(); };

    var clock = 0, dir = new THREE.Vector3();
    stage.update = function (dt) {
      var still = reducedMotion();
      clock += dt;
      turn.step(dt, still);
      var az = baseAz + turn.az + turn.leanX * 0.06 + (still ? 0 : clock * 0.22);
      var el = clamp(baseEl + turn.el + turn.leanY * 0.04, -55 * DEG, 55 * DEG);
      dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      camera.position.copy(dir).multiplyScalar(dist);
      camera.lookAt(0, 0, 0);
    };

    stage.resize();
    host.classList.add('is-ready');
    stage.requestRender();
  }

  /* ==========================================================================
     Industries 3D 4-quadrant supply cluster skyline (three.js)
     Sixteen extruded architectural towers in four sector quadrants resting on
     a blueprint plinth, bridged overhead by curved routing conduits with live
     pulses. Distinct from Strategy; interactive via drag & pointer lean.
     ========================================================================== */
  function initSectors() {
    var host = document.querySelector('[data-sectors]');
    if (!host) return;
    if (!webglAvailable()) { host.classList.add('is-unavailable'); return; }
    var started = false;
    function start() {
      if (started) return;
      started = true;
      loadThree().then(function () { buildSectors(host); }).catch(function (err) {
        host.classList.add('is-unavailable');
        warn('sectors', err);
      });
    }
    observeStageStart(host, start);
  }

  function buildSectors(host) {
    var THREE = window.THREE;
    var stage = createStage(host, 32, { ratio: 1.75 });
    stage.themable = false; // tones itself, below
    var scene = stage.scene, camera = stage.camera;
    var flight = host.closest('.flight');
    var groups = Array.prototype.slice.call(flight.querySelectorAll('.sector-group'));

    // Four districts, one per group, four towers in each: one tower per sector. They sit clockwise so the
    // camera circles the city once, always turning the same way.
    var SPREAD = 1.75, STEP = 0.44;
    var at = [[-SPREAD, -SPREAD], [SPREAD, -SPREAD], [SPREAD, SPREAD], [-SPREAD, SPREAD]];
    var heights = [[0.72, 1.12, 1.72, 1.32], [1.28, 0.7, 1.08, 1.66], [1.6, 1.3, 0.74, 1.1], [1.06, 1.7, 1.26, 0.7]];
    var spots = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    var time = { value: 0 }, light = { value: 0 };

    var VERT = 'varying vec3 vP; varying vec3 vN; varying vec3 vW; uniform float uH; void main(){ vP = position; vN = normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
    // A dark facade with a grid of windows. The windows of the district being read come on, floor by floor.
    var FRAG = [
      'precision highp float; varying vec3 vP; varying vec3 vN; varying vec3 vW;',
      'uniform float uTime, uLight, uOn, uHot, uH, uSeed;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)) + uSeed) * 43758.5453); }',
      'void main(){',
      '  vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW);',
      '  float up = clamp((vP.y + uH * .5) / uH, 0., 1.);',
      '  vec3 dark = mix(vec3(.018,.026,.045), vec3(.06,.085,.14), up) * (.75 + .5 * abs(n.x));',
      '  vec3 pale = mix(vec3(.70,.74,.81), vec3(.93,.95,.98), up) * (.86 + .14 * abs(n.x));',
      '  vec3 col = mix(dark, pale, uLight);',
      '  if (abs(n.y) < .5) {',
      '    vec2 g = vec2(abs(n.x) > .5 ? vP.z : vP.x, vP.y + uH * .5) * vec2(19., 21.);',
      '    vec2 c = floor(g), f = fract(g); float fw = fwidth(g.x) + fwidth(g.y);',
      '    float win = smoothstep(.16 - fw, .16 + fw, f.x) * smoothstep(.84 + fw, .84 - fw, f.x) * smoothstep(.24 - fw, .24 + fw, f.y) * smoothstep(.76 + fw, .76 - fw, f.y);',
      '    win *= 1. - smoothstep(.5, 1.3, fw);',
      '    float h = hash(c), lit = step(.34, h) * (.55 + .45 * sin(uTime * (.4 + h) + h * 40.));',
      '    float rise = smoothstep(0., .18, uOn * 1.25 - up * .95 - h * .12);',
      '    vec3 blue = mix(vec3(.30,.56,1.), vec3(.04,.33,.88), uLight);',
      '    vec3 warm = mix(vec3(.92,.96,1.), vec3(.10,.42,.95), uLight);',
      '    float base = .10 * step(.72, h);',
      '    col = mix(col, mix(blue, warm, step(.8, h)), win * clamp(base + lit * rise * (.72 + .28 * uHot), 0., 1.));',
      '    col += mix(blue, vec3(0.), uLight) * rise * .05;',
      '    col = mix(col, blue, uHot * .22);',
      '  } else { col = mix(col, mix(vec3(.30,.56,1.), vec3(.04,.33,.88), uLight), uOn * .85 + uHot * .15); }',
      '  float rim = pow(1. - max(dot(n, v), 0.), 3.); col += rim * mix(vec3(.10,.18,.34), vec3(0.), uLight) * (.4 + uOn);',
      '  gl_FragColor = vec4(col, 1.);',
      '}'].join('\n');

    var towers = [], labels = [];
    var tray = document.createElement('div'); tray.className = 'city-labels'; host.appendChild(tray);
    groups.forEach(function (g, q) {
      var names = Array.prototype.slice.call(g.querySelectorAll('.industry'));
      spots.forEach(function (sp, i) {
        var h = heights[q][i], w = 0.46;
        var geo = new THREE.BoxGeometry(w, h, w);
        var u = { uTime: time, uLight: light, uOn: { value: 0 }, uHot: { value: 0 }, uH: { value: h }, uSeed: { value: q * 7.3 + i * 3.1 } };
        var m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG }));
        m.position.set(at[q][0] + sp[0] * STEP, h / 2, at[q][1] + sp[1] * STEP);
        scene.add(m);
        var t = { mesh: m, u: u, h: h, q: q, hot: 0, want: 0, top: new THREE.Vector3(m.position.x, h + 0.06, m.position.z) };
        towers.push(t);
        var el = document.createElement('span'); el.textContent = names[i].querySelector('.industry__name').textContent; tray.appendChild(el);
        labels.push({ el: el, w: 0, h: 0, on: false });
        names[i].addEventListener('pointerenter', function () { t.want = 1; });
        names[i].addEventListener('pointerleave', function () { t.want = 0; });
      });
    });

    // Ground: a fine grid that dissolves into the page, and one plate per district that lights with it
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uLight: light, uTime: time, uDist: { value: new THREE.Vector4() } },
      vertexShader: 'varying vec2 vG; void main(){ vG = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: [
        'precision highp float; varying vec2 vG; uniform float uLight, uTime; uniform vec4 uDist;',
        'float line(vec2 g, float w){ vec2 f = abs(fract(g - .5) - .5) / fwidth(g); return 1. - min(min(f.x, f.y) / w, 1.); }',
        'float plate(vec2 c){ vec2 d = abs(vG - c) - vec2(.92); float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.); return s; }',
        'void main(){',
        '  float fade = 1. - smoothstep(2.6, 9., length(vG));',
        '  vec3 blue = mix(vec3(.22,.47,1.), vec3(.04,.33,.88), uLight);',
        '  float a = line(vG * 2., 1.1) * .20 * fade + line(vG * .5, 1.2) * .14 * fade;',
        '  vec2 c[4]; c[0] = vec2(-1.75, 1.75); c[1] = vec2(1.75, 1.75); c[2] = vec2(1.75, -1.75); c[3] = vec2(-1.75, -1.75);',
        '  float on[4]; on[0] = uDist.x; on[1] = uDist.y; on[2] = uDist.z; on[3] = uDist.w;',
        '  for (int i = 0; i < 4; i++) { float s = plate(c[i]); float px = fwidth(s);',
        '    a = max(a, (1. - smoothstep(0., px * 1.6, abs(s))) * (.25 + .75 * on[i]));',
        '    a = max(a, on[i] * .34 * exp(-max(s, 0.) * 1.7) * fade);',
        '    float ring = fract(uTime * .22); a = max(a, on[i] * (1. - smoothstep(0., px * 2.5, abs(s - ring * 1.7))) * (1. - ring) * .7); }',
        '  gl_FragColor = vec4(blue, a * mix(1., .8, uLight));',
        '}'].join('\n')
    }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // Freight between the districts: bright pulses along low arcs
    var pulse = [];
    [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]].forEach(function (pr, i) {
      var A = new THREE.Vector3(at[pr[0]][0], 0.02, at[pr[0]][1]), B = new THREE.Vector3(at[pr[1]][0], 0.02, at[pr[1]][1]);
      var M = A.clone().lerp(B, 0.5); M.y = i > 3 ? 2.5 : 1.35;
      var tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, M, B), 72, 0.011, 6, false), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uTime: time, uLight: light, uO: { value: i * 0.37 } },
        vertexShader: 'varying float vU; void main(){ vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'precision highp float; varying float vU; uniform float uTime, uLight, uO; void main(){ float d = fract(vU - uTime * .16 - uO); float p = pow(d, 14.); vec3 c = mix(vec3(.45,.68,1.), vec3(.04,.33,.88), uLight); gl_FragColor = vec4(c, .10 + p * .9); }'
      }));
      scene.add(tube); pulse.push(tube);
    });

    var turn = dragToTurn(host, stage, { az: 0.5, down: -0.15, up: 0.3 });
    stage.animating = function () { return !reducedMotion() || turn.moving(); };
    // Where the reader is: -1 over the whole city, 0 to 3 in a district, 4 pulled back again
    function reading() {
      var mid = window.innerHeight * 0.5, c = groups.map(function (g) { var r = g.getBoundingClientRect(); return r.top + r.height / 2; });
      if (mid <= c[0]) return clamp(-1 + (mid - (c[0] - window.innerHeight * 0.8)) / (window.innerHeight * 0.8), -1, 0);
      for (var i = 0; i < 3; i++) if (mid < c[i + 1]) return i + (mid - c[i]) / (c[i + 1] - c[i]);
      return clamp(3 + (mid - c[3]) / (window.innerHeight * 0.75), 3, 4);
    }
    // Dwell on each district, travel between them
    function dwell(f) { var i = Math.floor(f), t = f - i; return i + smoothstep(0.22, 0.78, t); }
    var f = reading(), target = new THREE.Vector3(), v = new THREE.Vector3(), lit = [0, 0, 0, 0], narrow = false;
    stage.onResize = function (w, h) {
      narrow = w < 900;
      if (narrow) camera.clearViewOffset(); else camera.setViewOffset(w, h, -w * 0.19, -h * 0.075, w, h);
      labels.forEach(function (l) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; });
    };
    var fonts = document.fonts && document.fonts.ready;
    if (fonts) fonts.then(function () { labels.forEach(function (l) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }); });
    stage.update = function (dt) {
      var still = reducedMotion(), k = still ? 1 : 1 - Math.exp(-dt * 4.2);
      time.value += still ? 0 : dt;
      light.value += ((themeIsLight() ? 1 : 0) - light.value) * (still ? 1 : 1 - Math.exp(-dt * 6));
      turn.step(dt, still);
      f += (reading() - f) * k;
      var g = still ? Math.round(f) : dwell(f), near = clamp(1 - Math.max(0, -g), 0, 1) * clamp(1 - Math.max(0, g - 3), 0, 1);
      var gi = clamp(g, 0, 3), i0 = Math.floor(gi), i1 = Math.min(3, i0 + 1), t = gi - i0, hop = Math.sin(Math.PI * t) * near;
      target.set(lerp(at[i0][0], at[i1][0], t) * near * 0.98, 0.66 * near, lerp(at[i0][1], at[i1][1], t) * near * 0.98);
      // District 0 is seen from just past its outer corner, and each next one a quarter turn on
      var az = (-113 - 90 * gi + (1 - near) * 28) * DEG + turn.az + turn.leanX * 0.05 + (still ? 0 : Math.sin(time.value * 0.25) * 0.03);
      var el = (lerp(34, 27, near) + hop * 8) * DEG + turn.el + turn.leanY * 0.03;
      var dist = lerp(11.5, 5.7, near) + hop * 1.9; if (narrow) dist *= 1.28;
      v.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(target);
      camera.position.copy(v); camera.lookAt(target);
      for (var q = 0; q < 4; q++) lit[q] = near * clamp(1 - Math.abs(gi - q) * 1.6, 0, 1);
      ground.material.uniforms.uDist.value.set(lit[0], lit[1], lit[2], lit[3]);
      towers.forEach(function (tw) {
        tw.hot += (tw.want - tw.hot) * (still ? 1 : 1 - Math.exp(-dt * 9));
        tw.u.uOn.value = Math.max(lit[tw.q], (1 - near) * 0.62); tw.u.uHot.value = tw.hot;
        var y = lerp(0.72, 1, Math.max(lit[tw.q], (1 - near) * 0.6)) + tw.hot * 0.08;
        tw.mesh.scale.y = y; tw.mesh.position.y = tw.h * y / 2; tw.top.y = tw.h * y + 0.07;
      });
    };
    stage.afterRender = function () {
      var W = stage.width, Hh = stage.height, placed = [];
      towers.forEach(function (tw, i) {
        var l = labels[i], show = lit[tw.q] > 0.72;
        if (show !== l.on) { l.on = show; l.el.classList.toggle('is-on', show); }
        if (lit[tw.q] < 0.05) return;
        v.copy(tw.top).project(camera);
        var x = clamp((v.x * 0.5 + 0.5) * W - l.w / 2, 10, W - l.w - 10), y = (-v.y * 0.5 + 0.5) * Hh - l.h - 10;
        placed.forEach(function (o) { if (x < o.x + o.w + 6 && x + l.w + 6 > o.x && y < o.y + o.h + 5 && y + l.h + 5 > o.y) y = o.y - l.h - 6; });
        placed.push({ x: x, y: y, w: l.w, h: l.h });
        l.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
        l.el.classList.toggle('is-hot', tw.hot > 0.5);
      });
    };
    window.addEventListener('scroll', function () { if (reducedMotion()) stage.requestRender(); }, { passive: true });
    stage.resize();
    host.classList.add('is-ready');
    stage.requestRender();
  }

  /* ==========================================================================
     Contact ambient 3D geodesic halo (three.js)
     A subtle wireframe geodesic sphere, dual telemetry rings and softly
     drifting points behind the Contact panel, reactive to mouse position.
     ========================================================================== */
  function initSignal() {
    var host = document.querySelector('[data-signal]');
    if (!host) return;
    if (!webglAvailable()) { host.classList.add('is-unavailable'); return; }
    var started = false;
    function start() {
      if (started) return;
      started = true;
      loadThree().then(function () { buildSignal(host); }).catch(function (err) {
        host.classList.add('is-unavailable');
        warn('signal', err);
      });
    }
    observeStageStart(host, start);
  }

  function buildSignal(host) {
    var THREE = window.THREE;
    var stage = createStage(host, 30);
    stage.themable = false; // already a faint backdrop drawn for both themes
    var scene = stage.scene, camera = stage.camera;
    camera.position.set(0, 0, 5.2);

    var panel = host.closest('.contact__grid') || host;
    var world = new THREE.Group();
    world.position.set(-0.45, -0.05, 0);
    scene.add(world);

    var geoSphere = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.45, 2),
      new THREE.MeshBasicMaterial({ color: 0x2997FF, wireframe: true, transparent: true, opacity: 0.13 })
    );
    var rA = new THREE.Mesh(
      new THREE.TorusGeometry(1.78, 0.008, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x64D2FF, transparent: true, opacity: 0.24 })
    );
    rA.rotation.set(0.55, 0.2, 0.1);
    var rB = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.006, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x2997FF, transparent: true, opacity: 0.16 })
    );
    rB.rotation.set(-0.6, -0.35, 0.45);
    world.add(geoSphere, rA, rB);

    var rand = seeded(909);
    var pCount = 110, pPos = [];
    for (var i = 0; i < pCount; i++) {
      var u = rand(), v = rand();
      var theta = u * Math.PI * 2;
      var phi = Math.acos(2 * v - 1);
      var rad = 1.6 + rand() * 0.85;
      pPos.push(
        rad * Math.sin(phi) * Math.cos(theta),
        rad * Math.cos(phi),
        rad * Math.sin(phi) * Math.sin(theta)
      );
    }
    var ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
    world.add(new THREE.Points(ptGeo, new THREE.PointsMaterial({
      color: 0x64D2FF, size: 0.032, transparent: true, opacity: 0.45, depthWrite: false
    })));

    var lean = { x: 0, y: 0, tx: 0, ty: 0 };
    panel.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || !finePointer()) return;
      var r = panel.getBoundingClientRect();
      lean.tx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
      lean.ty = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
    });
    panel.addEventListener('pointerleave', function () { lean.tx = 0; lean.ty = 0; });

    stage.animating = function () { return !reducedMotion(); };
    var clock = 0;
    stage.update = function (dt) {
      var still = reducedMotion();
      if (!still) clock += dt;
      var k = 1 - Math.exp(-dt * 3);
      lean.x += ((still ? 0 : lean.tx) - lean.x) * k;
      lean.y += ((still ? 0 : lean.ty) - lean.y) * k;
      geoSphere.rotation.y = (still ? 0.3 : clock * 0.1) + lean.x * 0.14;
      geoSphere.rotation.x = 0.25 + lean.y * 0.1;
      rA.rotation.z = still ? 0.1 : clock * 0.14;
      rB.rotation.z = still ? 0.45 : -clock * 0.09;
    };

    stage.resize();
    host.classList.add('is-ready');
    stage.requestRender();
  }

  /* ---------- Flow: "supply chains drift, I bring them into line" ----------
     The pinned stage after the hero. Freight containers float in zero gravity, collide, and can be pushed
     with the pointer; as the page scrolls they leave the drift one by one and lock into a perfect stack.
     The type sits behind the canvas, so containers pass in front of the words. Progress (0 to 1) comes only
     from the scroll position, so it runs backwards just as well. Reduced motion shows the finished stack. */
  var flowState = { target: 0 };
  function initFlow() {
    var section = document.querySelector('.flow');
    if (!section) return;
    var pin = section.querySelector('.flow__pin');
    var panel = section.querySelector('.flow__stage');
    var host = section.querySelector('[data-flow]');
    var beats = Array.prototype.map.call(section.querySelectorAll('.flow__beat'), function (b) {
      return { el: b, from: parseFloat(b.getAttribute('data-from')), to: parseFloat(b.getAttribute('data-to')),
        lines: Array.prototype.slice.call(b.querySelectorAll('.flow__line > span')) };
    });
    var hint = section.querySelector('.flow__hint');

    onScroll(function (vh) {
      if (reducedMotion()) return function () {
        flowState.target = 1;
        panel.style.clipPath = '';
        beats.forEach(function (b) { b.lines.forEach(function (l) { l.style.transform = ''; }); });
      };
      var r = section.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) return null;
      var w = pin.clientWidth;
      var travel = Math.max(1, r.height - vh);
      var p = clamp(-r.top / travel, 0, 1);
      // The panel arrives as an inset card, opens to the full screen, and closes to a card again as it leaves
      var open = smoothstep(vh * 0.75, 0, r.top) * smoothstep(vh * 0.35, vh, r.bottom);
      var side = (1 - open) * clamp(w * 0.05, 14, 72), radius = lerp(36, 0, open);
      return function () {
        flowState.target = p;
        panel.style.clipPath = 'inset(' + (side * 0.35).toFixed(1) + 'px ' + side.toFixed(1) + 'px round ' + radius.toFixed(1) + 'px)';
        beats.forEach(function (b, bi) {
          b.lines.forEach(function (l, i) {
            var d = i * 0.022;
            var up = bi === 0 ? 1 : smoothstep(b.from + d, b.from + 0.075 + d, p);
            var out = b.to >= 1 ? 0 : smoothstep(b.to + d, b.to + 0.075 + d, p);
            l.style.transform = 'translate3d(0,' + ((1 - up) * 112 - out * 112).toFixed(2) + '%,0)';
          });
        });
        if (hint) hint.style.opacity = String(1 - smoothstep(0.1, 0.2, p));
      };
    });

    if (!webglAvailable()) { host.classList.add('is-unavailable'); return; }
    observeStageStart(host, function () {
      loadThree().then(function () {
        return document.fonts && document.fonts.load ? document.fonts.load('700 120px "Geist"').catch(function () {}) : null;
      }).then(function () { buildFlow(host, panel); }).catch(function (err) {
        host.classList.add('is-unavailable');
        warn('flow', err);
      });
    });
  }

  /** One 20-foot container, about 1,300 triangles: corrugated walls and roof, chamfered frame, corner
      castings, and a door end with locking bars. Centred on the origin, long side on x. */
  function containerGeometry(THREE, L, H, W) {
    var pos = [];
    function tri(a, b, c, dir) {
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var d = (uy * vz - uz * vy) * dir[0] + (uz * vx - ux * vz) * dir[1] + (ux * vy - uy * vx) * dir[2];
      if (d < 0) { var t = b; b = c; c = t; }
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    }
    function quad(a, b, c, d, dir) { tri(a, b, c, dir); tri(a, c, d, dir); }
    // A box with chamfered edges, so every beam catches a line of light
    function beam(cx, cy, cz, w, h, d, ch) {
      var hx = w / 2, hy = h / 2, hz = d / 2;
      function v(sx, sy, sz, axis) {
        return [cx + sx * (axis === 0 ? hx : hx - ch), cy + sy * (axis === 1 ? hy : hy - ch), cz + sz * (axis === 2 ? hz : hz - ch)];
      }
      [-1, 1].forEach(function (s) {
        quad(v(s, -1, -1, 0), v(s, 1, -1, 0), v(s, 1, 1, 0), v(s, -1, 1, 0), [s, 0, 0]);
        quad(v(-1, s, -1, 1), v(1, s, -1, 1), v(1, s, 1, 1), v(-1, s, 1, 1), [0, s, 0]);
        quad(v(-1, -1, s, 2), v(1, -1, s, 2), v(1, 1, s, 2), v(-1, 1, s, 2), [0, 0, s]);
        [-1, 1].forEach(function (t) {
          quad(v(s, t, -1, 0), v(s, t, 1, 0), v(s, t, 1, 1), v(s, t, -1, 1), [s, t, 0]);
          quad(v(s, -1, t, 0), v(s, 1, t, 0), v(s, 1, t, 2), v(s, -1, t, 2), [s, 0, t]);
          quad(v(-1, s, t, 1), v(1, s, t, 1), v(1, s, t, 2), v(-1, s, t, 2), [0, s, t]);
          [-1, 1].forEach(function (q) { tri(v(s, t, q, 0), v(s, t, q, 1), v(s, t, q, 2), [s, t, q]); });
        });
      });
    }
    // Trapezoidal corrugation: runs along u from u0 to u1; point(u, depth, v) places it
    function ribs(u0, u1, n, depth, v0, v1, point, dir) {
      var step = (u1 - u0) / n, prof = [[0, 0], [0.3, 0], [0.42, 1], [0.88, 1], [1, 0]];
      for (var i = 0; i < n; i++) for (var k = 0; k < 4; k++) {
        var a = u0 + (i + prof[k][0]) * step, b = u0 + (i + prof[k + 1][0]) * step;
        var da = -prof[k][1] * depth, db = -prof[k + 1][1] * depth;
        quad(point(a, da, v0), point(b, db, v0), point(b, db, v1), point(a, da, v1), dir);
      }
    }
    var x = L / 2, y = H / 2, z = W / 2, f = 0.075, c = 0.014, in_ = 0.022;
    [-1, 1].forEach(function (s) {
      ribs(-x + f, x - f, 15, 0.045, -y + f, y - f, function (u, d, v) { return [u, v, s * (z - in_ + d)]; }, [0, 0, s]);
      [-1, 1].forEach(function (t) {
        beam(0, s * (y - f / 2), t * (z - f / 2), L - 0.2, f, f, c);
        beam(s * (x - f / 2), 0, t * (z - f / 2), f, H - 0.2, f, c);
        beam(s * (x - f / 2), t * (y - f / 2), 0, f, f, W - 0.2, c);
        [-1, 1].forEach(function (q) { beam(s * (x - 0.058), t * (y - 0.055), q * (z - 0.052), 0.128, 0.122, 0.116, 0.016); });
      });
    });
    ribs(-x + f, x - f, 15, 0.018, -z + f, z - f, function (u, d, v) { return [u, y - 0.016 + d, v]; }, [0, 1, 0]);
    ribs(-x + f, x - f, 11, 0.06, -z + f, z - f, function (u, d, v) { return [u, -y + 0.012 - d, v]; }, [0, -1, 0]); // floor beams
    ribs(-z + f, z - f, 6, 0.04, -y + f, y - f, function (u, d, v) { return [-x + in_ - d, v, u]; }, [-1, 0, 0]);
    // The door end: two leaves, a centre gap, four locking bars with handles
    [-1, 1].forEach(function (s) {
      beam(x - 0.045, 0, s * (z - f) / 2, 0.04, H - f * 2 - 0.01, z - f - 0.012, 0.01);
      [0.13, 0.31].forEach(function (o) {
        beam(x - 0.012, 0, s * o, 0.024, H - 0.12, 0.024, 0.006);
        beam(x - 0.004, -0.1, s * (o + 0.045), 0.018, 0.022, 0.11, 0.005);
        beam(x - 0.008, y * 0.62, s * o, 0.034, 0.035, 0.055, 0.006);
        beam(x - 0.008, -y * 0.62, s * o, 0.034, 0.035, 0.055, 0.006);
      });
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }

  /** A small photo studio, baked once into a reflection map: an overhead softbox, two strip lights and a
      cool rim. This is what makes painted steel look like painted steel. */
  function studioEnvironment(THREE, renderer) {
    var room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: 0x15181E, side: THREE.BackSide })));
    function light(w, h, x, y, z, r, g, b) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      m.material.color.setRGB(r, g, b);
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      room.add(m);
    }
    light(12, 7, 1, 10, 2, 7, 7, 7.2);
    light(2.2, 12, -10, 1.5, 4, 6, 6.2, 6.6);
    light(1.4, 10, 10, 1, 5, 4.5, 4.6, 4.8);
    light(10, 1.2, 0, -1, -11, 1.4, 2.4, 5);
    light(16, 5, 0, 3, 14, 0.7, 0.72, 0.78);
    var pmrem = new THREE.PMREMGenerator(renderer);
    var tex = pmrem.fromScene(room, 0.025).texture;
    pmrem.dispose();
    room.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return tex;
  }

  function buildFlow(host, panel) {
    var THREE = window.THREE;
    var small = window.matchMedia('(max-width: 767.98px)').matches;
    var stage = createStage(host, small ? 34 : 28, { ratio: 1.5, minRatio: 1.25, antialias: true });
    stage.themable = false; // lit by its own studio in both themes
    var renderer = stage.renderer, scene = stage.scene, camera = stage.camera;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene.environment = studioEnvironment(THREE, renderer);

    var L = 2.5, H = 1.06, W = 1.0;
    var cols = small ? 1 : 3, rows = small ? 5 : 3, deep = 3;
    var N = cols * rows * deep;
    var rnd = seeded(29);

    var key = new THREE.DirectionalLight(0xFFFFFF, 1.55);
    key.position.set(-3.5, 12, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(small ? 1024 : 1536, small ? 1024 : 1536);
    var sc = key.shadow.camera; sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 32;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
    scene.add(key);

    var paint = new THREE.MeshPhysicalMaterial({ color: 0xFFFFFF, roughness: 0.4, metalness: 0.12, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 0.62 });
    var boxes = new THREE.InstancedMesh(containerGeometry(THREE, L, H, W), paint, N);
    boxes.castShadow = boxes.receiveShadow = true;
    boxes.frustumCulled = false;
    boxes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(boxes);

    // Markings on both long sides. The nine boxes at the front of the finished stack carry results from my
    // roles; every other face carries a discipline and its stage in the value chain.
    var RESULTS = [
      ['95%+', 'Stock availability', 'Decathlon'], ['−30%', 'Inbound delays', 'Decathlon'], ['−35%', 'Order errors', 'Decathlon'],
      ['70 → 30', 'DSO in days, projected', 'DHL'], ['−40%', 'KPI analysis time', 'Decathlon'], ['−15%', 'Vendor costs', 'BWF event'],
      ['96%', 'Customer satisfaction', 'Decathlon'], ['480+', 'Participants moved', 'BWF event'], ['95%', 'On-time transport', 'BWF event']
    ];
    var FIELDS = [
      ['S&OP', 'Plan'], ['Strategic|sourcing', 'Source'], ['Lean|Six Sigma', 'Make'], ['Logistics', 'Deliver'], ['Working|capital', 'Enable'],
      ['Demand|forecasting', 'Plan'], ['Procurement', 'Source'], ['Trade|compliance', 'Deliver'], ['Inventory', 'Plan'],
      ['Traceability', 'Enable'], ['Vendor|negotiation', 'Source'], ['Warehousing', 'Deliver']
    ];
    var ACROSS = 3, DOWN = 8, cw = 682, ch = 256;
    var cv = document.createElement('canvas'); cv.width = cv.height = 2048;
    var cx = cv.getContext('2d');
    function type(text, weight, size, x, y, max, align, alpha) {
      cx.font = weight + ' ' + size + 'px "Geist", Arial, sans-serif';
      while (cx.measureText(text).width > max && size > 20) { size -= 3; cx.font = weight + ' ' + size + 'px "Geist", Arial, sans-serif'; }
      cx.textAlign = align; cx.globalAlpha = alpha; cx.fillText(text, x, y);
    }
    cx.fillStyle = '#fff'; cx.textBaseline = 'alphabetic';
    if ('letterSpacing' in cx) cx.letterSpacing = '-2px';
    RESULTS.concat(FIELDS).forEach(function (l, k) {
      var ox = (k % ACROSS) * cw + 34, oy = Math.floor(k / ACROSS) * ch, wide = cw - 68;
      if (k < RESULTS.length) {
        type(l[0], 700, 136, ox, oy + 134, wide * 0.72, 'left', 1);
        type(l[2], 600, 36, ox + wide, oy + 70, wide * 0.3, 'right', 0.82);
        type(l[1], 600, 52, ox, oy + 212, wide, 'left', 0.95);
      } else {
        var lines = l[0].split('|');
        if (lines.length > 1) { type(lines[0], 700, 92, ox, oy + 104, wide * 0.76, 'left', 1); type(lines[1], 700, 92, ox, oy + 196, wide, 'left', 1); }
        else type(lines[0], 700, 116, ox, oy + 164, wide, 'left', 1);
        type(l[1], 600, 36, ox + wide, oy + 60, wide * 0.24, 'right', 0.82);
      }
    });
    var markTex = new THREE.CanvasTexture(cv);
    markTex.colorSpace = THREE.SRGBColorSpace;
    markTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    var plate = new THREE.PlaneGeometry(2.2, 0.826);
    var back = plate.clone().rotateY(Math.PI).translate(0, 0, -W / 2 + 0.014);
    plate.translate(0, 0, W / 2 - 0.014);
    var nv = plate.attributes.position.count, idx = [];
    var mp = new Float32Array(nv * 6), mn = new Float32Array(nv * 6), mu = new Float32Array(nv * 4), ms = new Float32Array(nv * 2);
    [plate, back].forEach(function (g, o) {
      mp.set(g.attributes.position.array, o * nv * 3); mn.set(g.attributes.normal.array, o * nv * 3); mu.set(g.attributes.uv.array, o * nv * 2);
      for (var q = 0; q < nv; q++) ms[o * nv + q] = o;
      Array.prototype.forEach.call(g.index.array, function (n) { idx.push(n + o * nv); });
    });
    var markGeo = new THREE.BufferGeometry();
    markGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    markGeo.setAttribute('normal', new THREE.BufferAttribute(mn, 3));
    markGeo.setAttribute('uv', new THREE.BufferAttribute(mu, 2));
    markGeo.setAttribute('aSide', new THREE.BufferAttribute(ms, 1));
    var cells = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); // front (u, v), back (u, v)
    markGeo.setAttribute('aCell', cells);
    markGeo.setIndex(idx);
    function cell(k) { return [(k % ACROSS) * cw / 2048, 1 - (Math.floor(k / ACROSS) + 1) * ch / 2048]; }
    // Lit like the steel beneath it, so the lettering reads as paint rather than a sticker
    var ink = new THREE.MeshStandardMaterial({ map: markTex, transparent: true, depthWrite: false, roughness: 0.55, metalness: 0, envMapIntensity: 0.9 });
    ink.onBeforeCompile = function (shader) {
      shader.vertexShader = 'attribute vec4 aCell;\nattribute float aSide;\n' + shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nvMapUv = uv * vec2(' + (cw / 2048).toFixed(6) + ', ' + (ch / 2048).toFixed(6) + ') + mix(aCell.xy, aCell.zw, aSide);');
    };
    var marks = new THREE.InstancedMesh(markGeo, ink, N);
    marks.receiveShadow = true;
    marks.frustumCulled = false;
    marks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(marks);

    // The quay appears as the stack forms: only its shadow is ever drawn
    var floorY = -(rows * H) / 2 - 0.05;
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = floorY;
    floor.receiveShadow = true;
    scene.add(floor);

    var GRAPHITE = 0x16191F, WHITE = 0xD3D8E0, STEEL = 0x5E6673, BLUE = 0x0A55E0, SIGNAL = 0xFF5F14;
    var body = [], colour = new THREE.Color();
    // Colours in even shares, shuffled, so the finished stack reads as a mixed yard rather than stripes
    var pattern = [];
    for (var pi = 0; pi < N; pi++) pattern.push([WHITE, GRAPHITE, BLUE, WHITE, pi % 12 < 6 ? SIGNAL : STEEL, GRAPHITE][pi % 6]);
    for (var pj = N - 1; pj > 0; pj--) { var pk = Math.floor(rnd() * (pj + 1)), pt = pattern[pj]; pattern[pj] = pattern[pk]; pattern[pk] = pt; }
    var i = 0;
    for (var r = 0; r < rows; r++) for (var d = 0; d < deep; d++) for (var c = 0; c < cols; c++) {
      var a = rnd() * Math.PI * 2, u = rnd() * 2 - 1, rad = 5 + rnd() * 5, sq = Math.sqrt(1 - u * u);
      var hex = i === N - 1 ? SIGNAL : pattern[i];
      body.push({
        p: new THREE.Vector3(Math.cos(a) * sq * rad, u * rad * 0.8, Math.sin(a) * sq * rad),
        v: new THREE.Vector3(), w: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3)),
        slot: new THREE.Vector3((c - (cols - 1) / 2) * (L + 0.05), floorY + H / 2 + r * (H + 0.012), (d - (deep - 1) / 2) * (W + 0.06)),
        // Bottom rows first, back to front; the last one is held for the closing beat
        delay: i === N - 1 ? 0.86 : (i / N) * 0.62 + rnd() * 0.05,
        s: 0, ax: new THREE.Vector3()
      });
      boxes.setColorAt(i, colour.set(hex));
      marks.setColorAt(i, colour.set(hex === WHITE ? 0x15181D : 0xF4F6F9));
      // Read from the top left of the finished stack, as a page is
      var place9 = (rows - 1 - r) * cols + c, front = d === deep - 1 && place9 < RESULTS.length ? place9 : RESULTS.length + i % FIELDS.length;
      var cf = cell(front), cb = cell(RESULTS.length + (i + 5) % FIELDS.length);
      cells.setXYZW(i, cf[0], cf[1], cb[0], cb[1]);
      i++;
    }
    var slotQ = new THREE.Quaternion();

    // Three spheres stand in for each container: cheap to test, and close enough for a slow drift
    var OFF = [-0.78, 0, 0.78], R = 0.71;
    var t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3(), dq = new THREE.Quaternion();
    var mouse = { x: 0, y: 0, lx: 0, ly: 0, on: false, hit: new THREE.Vector3(0, 0, 99), prev: new THREE.Vector3(), burst: 0 };
    var ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), nrm = new THREE.Vector3();

    function push(b, at, fx, fy, fz) { // impulse at an offset from the centre
      b.v.x += fx; b.v.y += fy; b.v.z += fz;
      b.w.x += (at.y * fz - at.z * fy) * 0.55; b.w.y += (at.z * fx - at.x * fz) * 0.55; b.w.z += (at.x * fy - at.y * fx) * 0.55;
    }
    var clock = 0;
    function drift(dt) {
      clock += dt;
      var spread = small ? [1.9, 1.05, 1.9] : [0.95, 1.5, 1.35];
      for (var i = 0; i < N; i++) {
        var b = body[i];
        if (b.s > 0.001) { b.v.multiplyScalar(0.9); b.w.multiplyScalar(0.9); continue; }
        var g = 1.5 * dt;
        b.v.x -= b.p.x * g * spread[0]; b.v.y -= b.p.y * g * spread[1]; b.v.z -= b.p.z * g * spread[2];
        // A slow swirl keeps the mass alive when nobody touches it
        b.v.x += -b.p.z * 0.16 * dt; b.v.z += b.p.x * 0.16 * dt;
        b.w.x += Math.sin(clock * 0.5 + i) * 0.12 * dt; b.w.y += Math.cos(clock * 0.4 + i * 1.7) * 0.12 * dt;
        b.ax.set(1, 0, 0).applyQuaternion(b.q);
      }
      for (var m = 0; m < N; m++) {
        var A = body[m]; if (A.s > 0.001) continue;
        for (var n = m + 1; n < N; n++) {
          var B = body[n]; if (B.s > 0.001) continue;
          if (A.p.distanceToSquared(B.p) > 8.2) continue;
          for (var e = 0; e < 3; e++) for (var h = 0; h < 3; h++) {
            t1.copy(A.ax).multiplyScalar(OFF[e]); t2.copy(B.ax).multiplyScalar(OFF[h]);
            t3.copy(A.p).add(t1).sub(B.p).sub(t2);
            var dist = t3.length(), over = R * 2 - dist;
            if (over <= 0 || dist < 1e-4) continue;
            t3.multiplyScalar(1 / dist);
            var rel = (A.v.x - B.v.x) * t3.x + (A.v.y - B.v.y) * t3.y + (A.v.z - B.v.z) * t3.z;
            var j = (over * 34 * dt - Math.min(0, rel) * 0.35) * 0.5;
            push(A, t1, t3.x * j, t3.y * j, t3.z * j);
            push(B, t2, -t3.x * j, -t3.y * j, -t3.z * j);
          }
        }
        if (mouse.on) {
          for (var k = 0; k < 3; k++) {
            t1.copy(A.ax).multiplyScalar(OFF[k]);
            t3.copy(A.p).add(t1).sub(mouse.hit);
            var md = t3.length(), reach = 1.9;
            if (md < reach) { t3.multiplyScalar((reach - md) * 11 * dt / (md || 1)); push(A, t1, t3.x, t3.y, t3.z); }
          }
        }
        if (mouse.burst > 0) { t3.copy(A.p).sub(mouse.hit); var bl = Math.max(0.8, t3.length()); t3.multiplyScalar(9 / (bl * bl)); push(A, A.ax, t3.x, t3.y, t3.z); }
      }
      mouse.burst = 0;
      var damp = Math.exp(-dt * 1.5), spin = Math.exp(-dt * 1.1);
      for (var o = 0; o < N; o++) {
        var C = body[o]; if (C.s > 0.001) continue;
        C.v.multiplyScalar(damp).clampLength(0, 9); C.w.multiplyScalar(spin).clampLength(0, 4);
        C.p.addScaledVector(C.v, dt);
        dq.set(C.w.x * dt / 2, C.w.y * dt / 2, C.w.z * dt / 2, 0).multiply(C.q);
        C.q.set(C.q.x + dq.x, C.q.y + dq.y, C.q.z + dq.z, C.q.w + dq.w).normalize();
      }
    }

    var cur = flowState.target, mat = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    function place() {
      var q = smoothstep(0.2, 0.78, cur) * 0.5 + clamp((cur - 0.2) / 0.58, 0, 1) * 0.5;
      for (var i = 0; i < N; i++) {
        var b = body[i], s = clamp((q - b.delay) / (i === N - 1 ? 0.14 : 0.3), 0, 1);
        b.s = s;
        if (s <= 0) { P.copy(b.p); Q.copy(b.q); }
        else {
          // Turn and travel first, then come straight down into the slot
          var move = smoothstep(0, 0.72, s), fall = smoothstep(0.5, 1, s);
          P.set(lerp(b.p.x, b.slot.x, move), 0, lerp(b.p.z, b.slot.z, move));
          var hover = Math.max(b.slot.y + 1.5, b.p.y * 0.4);
          P.y = lerp(lerp(b.p.y, hover, smoothstep(0, 0.55, s)), b.slot.y, fall);
          Q.copy(b.q).slerp(slotQ, smoothstep(0, 0.66, s));
        }
        mat.compose(P, Q, one);
        boxes.setMatrixAt(i, mat); marks.setMatrixAt(i, mat);
      }
      boxes.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = true;
      floor.material.opacity = 0.4 * smoothstep(0.25, 0.8, q);
      return q;
    }

    if (finePointer()) {
      panel.addEventListener('pointermove', function (e) {
        var r = host.getBoundingClientRect();
        mouse.x = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
        mouse.y = -(((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1);
        mouse.on = true;
      }, { passive: true });
      panel.addEventListener('pointerleave', function () { mouse.on = false; });
    }
    panel.addEventListener('click', function (e) {
      var r = host.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      mouse.y = -(((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1);
      aim(); mouse.burst = 1;
    });
    function aim() {
      ray.setFromCamera(ndc.set(mouse.x, mouse.y), camera);
      camera.getWorldDirection(nrm).negate();
      plane.setFromNormalAndCoplanarPoint(nrm, t1.copy(nrm).multiplyScalar(1.1));
      ray.ray.intersectPlane(plane, mouse.hit);
    }

    var base = 17, settled = false;
    stage.onResize = function (w, h) {
      // Keep the whole stack in frame on any shape of screen
      var tan = Math.tan(camera.fov * Math.PI / 360), wide = small ? 5.0 : 13.4, tall = small ? 10.4 : 9.2;
      base = Math.max(tall / 2 / tan, wide / 2 / tan / (w / h));
    };
    function shoot(q) {
      var yaw = lerp(-0.42, small ? 0.72 : 0.56, smoothstep(0.05, 1, cur)) + mouse.lx * 0.09;
      var pitch = lerp(0.06, 0.33, q) - mouse.ly * 0.05;
      var dist = base * lerp(0.94, 1.06, q);
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
      camera.lookAt(0, lerp(0.3, 0, q), 0);
      camera.updateMatrixWorld();
    }

    stage.animating = function () { return !reducedMotion(); };
    stage.update = function (dt) {
      var still = reducedMotion();
      cur = still ? 1 : cur + (flowState.target - cur) * (1 - Math.exp(-dt * 7));
      mouse.lx += ((still ? 0 : mouse.x) - mouse.lx) * (1 - Math.exp(-dt * 3));
      mouse.ly += ((still ? 0 : mouse.y) - mouse.ly) * (1 - Math.exp(-dt * 3));
      var q = place();
      shoot(q);
      // Once the stack stands still its shadow does too
      renderer.shadowMap.autoUpdate = q < 0.999 || !settled;
      settled = q >= 0.999;
      if (!still && q < 0.9) { if (mouse.on) aim(); drift(Math.min(dt, 1 / 30)); }
    };
    // Settle the drift before anyone sees it
    for (var w = 0; w < 150; w++) drift(1 / 40);
    stage.resize();
    host.classList.add('is-ready');
    stage.requestRender();
  }

  /* ---------- Light theme: the header and the rail switch to their dark glass while a dark panel is behind them ---------- */
  function initChromeTone() {
    var panels = Array.prototype.slice.call(document.querySelectorAll('.flow, [data-panel]'));
    if (!panels.length) return;
    var head = null, rail = null;
    onScroll(function (vh) {
      var h = false, r = false;
      panels.forEach(function (el) {
        // The calm stage stays an inset card, so it never sits behind the rail
        if (reducedMotion() && el.classList.contains('flow')) return;
        var b = el.getBoundingClientRect();
        if (b.top < 24 && b.bottom > 48) h = true;
        if (b.top < vh * 0.15 && b.bottom > vh * 0.8) r = true;
      });
      if (h === head && r === rail) return null;
      return function () {
        head = h; rail = r;
        root.classList.toggle('head-on-dark', h);
        root.classList.toggle('rail-on-dark', r);
      };
    });
  }

  /* ---------- The marquee answers the scroll: it runs faster, and the other way, with the page ---------- */
  function initMarqueeSpeed() {
    var box = document.querySelector('.marquee');
    var tracks = box && box.querySelectorAll('.marquee__track');
    if (!tracks || !tracks.length || !tracks[0].getAnimations) return;
    var last = window.scrollY, rate = 1, raf = 0, kick = 0;
    function step() {
      raf = 0;
      rate += (1 + kick - rate) * 0.12;
      kick *= 0.9;
      Array.prototype.forEach.call(tracks, function (t) {
        t.getAnimations().forEach(function (a) { a.playbackRate = rate; });
      });
      if (Math.abs(rate - 1) > 0.02 || Math.abs(kick) > 0.02) raf = window.requestAnimationFrame(step);
    }
    onScroll(function (vh) {
      var y = window.scrollY, dy = y - last; last = y;
      var r = box.getBoundingClientRect();
      if (reducedMotion() || r.bottom < 0 || r.top > vh) return null;
      return function () { kick = clamp(kick + dy * 0.05, -7, 7); if (!raf) raf = window.requestAnimationFrame(step); };
    });
  }

  /* ---------- Panels: an inset card that opens to the full width as it arrives. Projects open a backdrop
     behind their cards; Contact ("self") opens itself. Only the one element is written, never a custom
     property that would restyle everything inside it. ---------- */
  function initPanels() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-panel]'), function (el) {
      var self = el.getAttribute('data-panel') === 'self', face = el;
      if (!self) {
        face = document.createElement('span');
        face.className = 'panel-face';
        face.setAttribute('aria-hidden', 'true');
        el.insertBefore(face, el.firstChild);
        el.classList.add('has-face');
      }
      onScroll(function (vh) {
        var r = el.getBoundingClientRect();
        if (r.bottom < -vh * 0.5 || r.top > vh * 1.2) return null;
        var open = reducedMotion() ? 1 : smoothstep(vh, vh * 0.12, r.top) * (self ? 1 : smoothstep(vh * 0.2, vh * 0.9, r.bottom));
        var side = (1 - open) * clamp(r.width * 0.05, 14, 72);
        return function () {
          face.style.clipPath = open > 0.999 ? 'none' : 'inset(0 ' + side.toFixed(1) + 'px round ' + ((1 - open) * 36).toFixed(1) + 'px)';
        };
      });
    });
  }

  /* ---------- Projects: each dashboard is a sheet that bends as it rises into view, flexes with the speed
     of the scroll and ripples under the pointer, then lies perfectly flat. One hidden WebGL canvas draws
     every sheet and is copied into the cards on screen; a card at rest shows its ordinary image, so the
     picture is crisp, works without WebGL and costs nothing. ---------- */
  function initSheets() {
    var medias = Array.prototype.slice.call(document.querySelectorAll('.project__media'));
    if (!medias.length) return;
    var glc = document.createElement('canvas');
    var gl = glc.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) { root.classList.add('no-sheets'); return; }
    var COLS = 28, ROWS = 20;
    var VS = [
      '#version 300 es', 'in vec2 p;', 'uniform vec2 uSize, uView; uniform float uIn, uOut, uVel, uSide, uHover, uTime; uniform vec2 uPt;', 'out vec2 vQ; out float vShade;',
      'void main(){',
      '  vQ = p; vec2 c = p - .5; vec2 P = c * uSize;',
      '  float arch = .25 - c.x * c.x;',                                  // 0 at the sides, .25 in the middle
      '  float up = 1. - p.y;',                                             // 1 at the top edge
      '  P.x *= 1. - uIn * (.07 + .13 * up) - uOut * (.02 + .07 * p.y);',
      '  P.y += uIn * uSize.y * (.10 - .42 * arch * (.45 + .55 * up) + uSide * .10 * c.x * (.4 + up));',
      '  P.y -= uOut * uSize.y * .16 * arch * p.y;',
      '  P.y += uVel * uSize.y * .30 * (.12 - arch);',                     // the middle trails the scroll
      '  P.x *= 1. + abs(uVel) * .05 * (uVel > 0. ? c.y : -c.y);',
      '  float d = distance(p * vec2(uSize.x / uSize.y, 1.), uPt * vec2(uSize.x / uSize.y, 1.));',
      '  P.y += uHover * sin(d * 11. - uTime * 3.2) * exp(-d * 2.6) * uSize.y * .011;',
      '  vShade = 1. - uIn * .20 * (p.y * .8 + abs(c.x) * .5) - uOut * .10 * up;',
      '  gl_Position = vec4(P.x / uView.x * 2., -P.y / uView.y * 2., 0., 1.);',
      '}'].join('\n');
    var FS = [
      '#version 300 es', 'precision highp float;', 'in vec2 vQ; in float vShade; out vec4 o;',
      'uniform sampler2D uTex; uniform vec2 uSize, uPt; uniform vec3 uPaint; uniform float uHover, uTime, uR, uAa;',
      'float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }',
      'void main(){',
      '  vec2 px = (vQ - .5) * uSize;',
      '  float outer = 1. - smoothstep(-uAa, uAa, box(px, uSize * .5, uR));',
      '  float asp = uSize.x / uSize.y; vec2 to = (vQ - uPt) * vec2(asp, 1.); float d = length(to) + 1e-4;',
      '  vec2 win = vec2(uSize.x * .84, uSize.x * .84 * .625) * (1. + uHover * .035);',
      '  vec2 t = px / win + .5;',
      '  t += (to / d) * sin(d * 26. - uTime * 5.) * exp(-d * 5.) * uHover * .0075;',   // the ripple in the picture itself
      '  float inner = 1. - smoothstep(-uAa, uAa, box(px, win * .5, 10. * uSize.x / 600.));',
      '  vec3 col = mix(uPaint, texture(uTex, clamp(t, 0., 1.)).rgb, inner) * vShade;',
      '  o = vec4(col * outer, outer);',
      '}'].join('\n');
    function shader(type, src) {
      var sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog); gl.useProgram(prog);
    var U = {}; ['uSize', 'uView', 'uIn', 'uOut', 'uVel', 'uSide', 'uHover', 'uTime', 'uPt', 'uPaint', 'uR', 'uAa'].forEach(function (k) { U[k] = gl.getUniformLocation(prog, k); });
    var verts = [], idx = [];
    for (var y = 0; y <= ROWS; y++) for (var x = 0; x <= COLS; x++) verts.push(x / COLS, y / ROWS);
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) { var q = y * (COLS + 1) + x; idx.push(q, q + 1, q + COLS + 1, q + 1, q + COLS + 2, q + COLS + 1); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.clearColor(0, 0, 0, 0);
    var aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    var lost = false;
    glc.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; cards.forEach(rest); root.classList.add('no-sheets'); });

    var cards = medias.map(function (media, i) {
      var cv = document.createElement('canvas');
      cv.className = 'project__sheet'; cv.setAttribute('aria-hidden', 'true');
      media.appendChild(cv);
      var card = { media: media, cv: cv, ctx: cv.getContext('2d'), img: media.querySelector('img'), tex: null, side: i % 2 ? 1 : -1, on: false, w: 0, h: 0, bleed: 0, hover: 0, want: 0, px: 0.5, py: 0.5, tx: 0.5, ty: 0.5 };
      media.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && !reducedMotion()) { card.want = 1; aim(card, e); card.px = card.tx; card.py = card.ty; wake(); } });
      media.addEventListener('pointermove', function (e) { if (card.want) aim(card, e); });
      media.addEventListener('pointerleave', function () { card.want = 0; wake(); });
      return card;
    });
    function aim(card, e) { var r = card.media.getBoundingClientRect(); card.tx = clamp((e.clientX - r.left) / r.width, 0, 1); card.ty = clamp((e.clientY - r.top) / r.height, 0, 1); }
    function rest(card) { if (card.on) { card.on = false; card.media.classList.remove('is-bending'); } }
    function measure() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2), mw = 1, mh = 1;
      // Room for the bend, never past the edge of the page
      var a = medias[0].getBoundingClientRect(), z = medias[medias.length - 1].getBoundingClientRect();
      var room = Math.min(a.left, document.documentElement.clientWidth - z.right) - 2;
      cards.forEach(function (c) {
        c.w = c.media.clientWidth; c.h = c.media.clientHeight;
        c.bleed = Math.round(clamp(room, 4, 84));
        c.paint = window.getComputedStyle(c.media).getPropertyValue('--paint').trim();
        c.cv.width = Math.round((c.w + c.bleed * 2) * dpr); c.cv.height = Math.round((c.h + c.bleed * 2) * dpr);
        c.cv.style.inset = -c.bleed + 'px'; c.cv.style.width = (c.w + c.bleed * 2) + 'px'; c.cv.style.height = (c.h + c.bleed * 2) + 'px';
        c.dpr = dpr; c.radius = parseFloat(window.getComputedStyle(c.media).borderTopLeftRadius) || 0;
        mw = Math.max(mw, c.cv.width); mh = Math.max(mh, c.cv.height);
      });
      if (glc.width !== mw || glc.height !== mh) { glc.width = mw; glc.height = mh; }
    }
    function texture(c) {
      if (c.tex || !c.img.complete || !c.img.naturalWidth) return !!c.tex;
      c.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, c.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c.img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      return true;
    }
    function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
    function draw(c, bend, leave, vel, time) {
      var W = c.cv.width, Hh = c.cv.height, d = c.dpr, k = rgb(c.paint);
      gl.viewport(0, 0, W, Hh); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindTexture(gl.TEXTURE_2D, c.tex);
      gl.uniform2f(U.uSize, c.w * d, c.h * d); gl.uniform2f(U.uView, W, Hh);
      gl.uniform1f(U.uIn, bend); gl.uniform1f(U.uOut, leave); gl.uniform1f(U.uVel, vel); gl.uniform1f(U.uSide, c.side);
      gl.uniform1f(U.uHover, c.hover); gl.uniform1f(U.uTime, time / 1000); gl.uniform2f(U.uPt, c.px, c.py);
      gl.uniform3f(U.uPaint, k[0], k[1], k[2]); gl.uniform1f(U.uR, c.radius * d); gl.uniform1f(U.uAa, 0.7);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      c.ctx.clearRect(0, 0, W, Hh);
      c.ctx.drawImage(glc, 0, glc.height - Hh, W, Hh, 0, 0, W, Hh);
      if (!c.on) { c.on = true; c.media.classList.add('is-bending'); }
    }
    var vel = 0, lastY = window.scrollY, lastT = 0, raf = 0;
    function step(time) {
      raf = 0;
      if (lost) return;
      var vh = window.innerHeight, dt = lastT ? clamp(time - lastT, 1, 64) : 16.7;
      if (lastT && time - lastT < 1) return; // already drawn for this frame
      lastT = time;
      var y = window.scrollY, still = reducedMotion();
      vel += (clamp((y - lastY) / dt / 3.2, -1, 1) - vel) * (1 - Math.exp(-dt / 90));
      lastY = y;
      if (Math.abs(vel) < 0.003) vel = 0;
      var busy = vel !== 0;
      var rects = cards.map(function (c) { return c.media.getBoundingClientRect(); });
      cards.forEach(function (c, i) {
        var r = rects[i];
        if (!c.w || !r.width) { rest(c); return; } // the liquid screen is showing the pictures instead
        if (r.bottom < -120 || r.top > vh + 160) { rest(c); return; }
        c.hover += (c.want - c.hover) * (1 - Math.exp(-dt / 160));
        if (!c.want && c.hover < 0.004) c.hover = 0;
        c.px += (c.tx - c.px) * (1 - Math.exp(-dt / 110)); c.py += (c.ty - c.py) * (1 - Math.exp(-dt / 110));
        if (c.hover) busy = true;
        var bend = still ? 0 : 1 - smoothstep(vh * 1.04, vh * 0.5, r.top), leave = still ? 0 : smoothstep(vh * 0.04, -r.height * 0.75, r.top);
        if (still || (bend < 0.002 && leave < 0.002 && !vel && !c.hover) || !texture(c)) { rest(c); return; }
        draw(c, bend, leave, vel, time);
      });
      if (busy) wake(); else lastT = 0;
    }
    function wake() { if (!raf) raf = window.requestAnimationFrame(step); }
    measure();
    if ('ResizeObserver' in window) { var ro = new ResizeObserver(function () { measure(); wake(); }); ro.observe(medias[0]); }
    window.addEventListener('resize', function () { measure(); wake(); });
    window.addEventListener('motionchange', wake);
    window.addEventListener('themechange', function () { measure(); wake(); });
    // Fetched and handed to the graphics card while the reader is still at the top, one at a time, so no
    // card arrives half-loaded and no upload lands in the middle of a scroll
    var idle = window.requestIdleCallback || function (fn) { return window.setTimeout(fn, 100); };
    cards.forEach(function (c) {
      function ready() { c.media.classList.add('is-loaded'); idle(function () { if (!lost && c.w) texture(c); wake(); }); }
      c.media.classList.add('is-waiting');
      if (c.img.complete && c.img.naturalWidth) ready(); else c.img.addEventListener('load', ready, { once: true });
    });
    function fetchAhead() { cards.forEach(function (c, i) { window.setTimeout(function () { c.img.loading = 'eager'; }, i * 150); }); }
    if (document.readyState === 'complete') window.setTimeout(fetchAhead, 600); else window.addEventListener('load', function () { window.setTimeout(fetchAhead, 600); });
    // Drawn in the same frame as the page moves
    onScroll(function (vh) {
      var a = medias[0].getBoundingClientRect(), b = medias[medias.length - 1].getBoundingClientRect();
      if (a.top > vh + 200 || b.bottom < -200) return null;
      return function () { if (raf) { window.cancelAnimationFrame(raf); raf = 0; } step(window.performance.now()); };
    });
  }

  /* ---------- Projects on a computer: one large curved screen holds still while the page moves, and each
     dashboard flows into the next like liquid, led by the scroll. The picture throws its own light on the
     page around it. The six projects stay ordinary list items beside it; phones and browsers without WebGL
     show each project's own picture instead. ---------- */
  function initScreen() {
    var flow = document.querySelector('[data-screen]');
    if (!flow) return;
    var items = Array.prototype.slice.call(flow.querySelectorAll('.project'));
    var imgs = items.map(function (i) { return i.querySelector('img'); });
    var wide = window.matchMedia('(min-width: 1024px) and (min-height: 560px)');
    var cv = document.createElement('canvas');
    var gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance' });
    if (!gl) return;
    var box = document.createElement('div');
    box.className = 'screen'; box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<div class="screen__hold"><div class="screen__hit"></div><div class="screen__hud"><span class="screen__count"><b>1</b> / 6</span><span class="screen__bars">' + items.map(function () { return '<i><u></u></i>'; }).join('') + '</span></div></div>';
    var hold = box.firstChild, hit = box.querySelector('.screen__hit'), num = box.querySelector('b'), bars = Array.prototype.slice.call(box.querySelectorAll('u'));
    hold.insertBefore(cv, hold.firstChild);
    flow.insertBefore(box, flow.firstChild);

    var NOISE = 'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); } float fbm(vec2 p){ return ns(p) * .6 + ns(p * 2.1 + 7.) * .28 + ns(p * 4.3 + 3.) * .12; }';
    var VS = [
      '#version 300 es', 'in vec2 p; uniform vec2 uSize, uView; uniform float uIn, uVel, uGlow, uTime, uHover; uniform vec2 uLean, uPt; out vec2 vQ; out vec2 vPx; out float vS;',
      'void main(){',
      '  if (uGlow > .5) { vPx = (p - .5) * uView; vQ = vPx / uSize + .5; vS = 1.; gl_Position = vec4((p.x - .5) * 2., (.5 - p.y) * 2., 0., 1.); return; }',
      '  vec2 c = p - .5; vec2 P = c * uSize; float arch = .25 - c.x * c.x;',
      '  P.y *= 1. + (.25 - arch) * .16;',                                           // a gently curved display: taller at the sides
      '  float z = 1. + dot(c, uLean * vec2(.07, .06)); P *= z;',                     // and it turns a little toward the pointer
      '  P.x *= 1. - uIn * (.10 + .14 * (1. - p.y)); P.y += uIn * uSize.y * (.12 - .5 * arch * (1.05 - .55 * p.y));',
      '  P.y += uVel * uSize.y * .16 * (.125 - arch);',
      '  float d = distance(p * vec2(1.6, 1.), uPt * vec2(1.6, 1.)); P.y += uHover * sin(d * 10. - uTime * 3.) * exp(-d * 3.) * uSize.y * .006;',
      '  vQ = p; vPx = P; vS = 1. - uIn * .25 * p.y; gl_Position = vec4(P.x / uView.x * 2., -P.y / uView.y * 2., 0., 1.);',
      '}'].join('\n');
    var FS = [
      '#version 300 es', 'precision highp float; in vec2 vQ; in vec2 vPx; in float vS; out vec4 o;',
      'uniform sampler2D uA, uB; uniform vec2 uSize, uView, uPt; uniform float uMix, uTime, uR, uGlow, uLight, uHover, uLod, uIn, uPad;', NOISE,
      'float bx(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }',
      'void main(){',
      '  if (uGlow > .5) {',
      '    float d = max(bx(vPx, uSize * .5, uR), 0.); vec2 q = clamp(vQ, .03, .97);',
      '    vec3 g = mix(textureLod(uA, q, uLod).rgb, textureLod(uB, q, uLod).rgb, uMix);',
      '    vec2 e = (uView * .5 - abs(vPx)) / uPad; float edge = smoothstep(0., 1., clamp(min(e.x, e.y), 0., 1.));',
      '    float a = exp(-d / (uPad * .42)) * edge * (1. - uIn);',
      '    float lum = dot(g, vec3(.3, .6, .1)); g = mix(g, vec3(.32, .55, 1.) * (lum + .12), .55);',
      '    if (uLight > .5) { o = vec4(vec3(.05, .13, .32) * a * .26, a * .26); } else { a *= .34; o = vec4(g * a, a * .6); }',
      '    return;',
      '  }',
      '  vec2 px = (vQ - .5) * uSize; float mask = 1. - smoothstep(-.8, .8, bx(px, uSize * .5, uR));',
      '  vec2 to = (vQ - uPt) * vec2(1.6, 1.); float pd = length(to) + 1e-4; vec2 rip = to / pd * sin(pd * 24. - uTime * 5.) * exp(-pd * 5.5) * uHover * .006;',
      '  float n = fbm(vQ * vec2(2.6, 1.7) + vec2(uTime * .06, -uTime * .04));',
      '  float front = mix(-.42, 1.42, uMix), y = 1. - vQ.y + (n - .5) * .62;',            // the new picture rises from below behind a liquid edge
      '  float k = 1. - smoothstep(front - .13, front + .13, y); float live = step(.0005, uMix) * step(uMix, .9995);',
      '  float w = 4. * k * (1. - k) * live;',
      '  vec2 grad = vec2(fbm(vQ * vec2(2.6, 1.7) + vec2(.05, 0.)) - n, .10 + (fbm(vQ * vec2(2.6, 1.7) + vec2(0., .05)) - n)) * w;',
      '  vec2 qa = vQ + rip - vec2(0., .10 * uMix * live) + grad * vec2(1.3, 1.1), qb = vQ + rip + vec2(0., .10 * (1. - uMix) * live) - grad * vec2(1.3, 1.1);',
      '  float ca = w * .010; vec3 A = vec3(texture(uA, qa + vec2(ca, 0.)).r, texture(uA, qa).g, texture(uA, qa - vec2(ca, 0.)).b);',
      '  vec3 B = vec3(texture(uB, qb + vec2(ca, 0.)).r, texture(uB, qb).g, texture(uB, qb - vec2(ca, 0.)).b);',
      '  if (uMix < .0005) A = texture(uA, vQ + rip).rgb;',
      '  vec3 col = mix(A, B, k); col += vec3(.16, .38, 1.) * pow(w, 5.) * .42; col *= vS;',
      '  col += (1. - smoothstep(0., 2.5, -bx(px, uSize * .5, uR))) * .16 * (1. - uLight);',
      '  o = vec4(col * mask, mask);',
      '}'].join('\n');
    function sh(t, src) { var x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; }
    var prog = gl.createProgram();
    try { gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); }
    catch (e) { box.remove(); warn('screen', e); return; }
    gl.useProgram(prog);
    var U = {}; 'uSize uView uIn uVel uGlow uTime uHover uLean uPt uA uB uMix uR uLight uLod uPad'.split(' ').forEach(function (k) { U[k] = gl.getUniformLocation(prog, k); });
    var CX = 40, CY = 26, vs = [], ix = [];
    for (var y = 0; y <= CY; y++) for (var x = 0; x <= CX; x++) vs.push(x / CX, y / CY);
    for (y = 0; y < CY; y++) for (x = 0; x < CX; x++) { var q = y * (CX + 1) + x; ix.push(q, q + 1, q + CX + 1, q + 1, q + CX + 2, q + CX + 1); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vs), gl.STATIC_DRAW);
    var pl = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(pl); gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1);
    var aniso = gl.getExtension('EXT_texture_filter_anisotropic'), tex = [], lost = false, on = false;
    function load(i) {
      var im = imgs[i];
      if (tex[i] || lost || !im.complete || !im.naturalWidth) return;
      tex[i] = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      tex[i].w = im.naturalWidth; wake();
    }
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; mode(); });
    var W = 0, SH = 0, CW = 0, CH = 0, PAD = 0, dpr = 1;
    function measure() {
      if (!on) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = hit.clientWidth; SH = hit.clientHeight; PAD = Math.round(Math.min(190, W * 0.24));
      CW = W + PAD * 2; CH = SH + PAD * 2;
      cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr);
      cv.style.width = CW + 'px'; cv.style.height = CH + 'px'; cv.style.left = -PAD + 'px'; cv.style.top = -PAD + 'px';
      wake();
    }
    function mode() {
      var next = wide.matches && !lost;
      if (next === on) return;
      on = next;
      flow.classList.toggle('is-screen', on);
      if (on) { measure(); imgs.forEach(function (im, i) { im.loading = 'eager'; if (im.complete) load(i); }); }
      window.dispatchEvent(new Event('resize'));
    }
    var raf = 0, lastT = 0, lastY = window.scrollY, vel = 0, at = 0, seen = -1, hover = 0, want = 0, px = 0.5, py = 0.5, tx = 0.5, ty = 0.5, lx = 0, ly = 0, idleT = 0, dirty = true;
    function progress(vh) {
      var mid = vh * 0.5, c = items.map(function (i) { var r = i.getBoundingClientRect(); return r.top + r.height / 2; });
      if (mid <= c[0]) return 0;
      for (var i = 0; i < c.length - 1; i++) if (mid < c[i + 1]) return i + (mid - c[i]) / (c[i + 1] - c[i]);
      return c.length - 1;
    }
    function step(t) {
      raf = 0;
      if (!on || lost) return;
      var vh = window.innerHeight, r = flow.getBoundingClientRect();
      if (r.top > vh + 200 || r.bottom < -200) { lastT = 0; return; }
      if (lastT && t - lastT < 1) return;
      var dt = lastT ? clamp(t - lastT, 1, 64) : 16.7; lastT = t;
      var still = reducedMotion(), yy = window.scrollY;
      vel += (clamp((yy - lastY) / dt / 3.4, -1, 1) - vel) * (1 - Math.exp(-dt / 110)); lastY = yy;
      if (Math.abs(vel) < 0.002 || still) vel = 0;
      var goal = progress(vh);
      at += (goal - at) * (still ? 1 : 1 - Math.exp(-dt / 95)); if (Math.abs(goal - at) < 0.0004) at = goal;
      hover += (want - hover) * (1 - Math.exp(-dt / 170)); if (!want && hover < 0.004) hover = 0;
      var e1 = 1 - Math.exp(-dt / 130); px += (tx - px) * e1; py += (ty - py) * e1;
      lx += ((want ? (tx - 0.5) * 2 : 0) - lx) * e1; ly += ((want ? (ty - 0.5) * 2 : 0) - ly) * e1; if (Math.abs(lx) + Math.abs(ly) < 0.002 && !want) lx = ly = 0;
      var i = Math.min(items.length - 1, Math.floor(at)), j = Math.min(items.length - 1, i + 1), frac = at - i;
      var mix = still ? (frac < 0.5 ? 0 : 1) : smoothstep(0.24, 0.76, frac);
      if (!tex[i]) { load(i); if (!tex[i]) return; }
      if (!tex[j]) { load(j); if (!tex[j]) { mix = 0; j = i; } }
      var enter = still ? 0 : 1 - smoothstep(vh * 0.98, vh * 0.34, hold.getBoundingClientRect().top);
      gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[j]);
      gl.uniform2f(U.uSize, W * dpr, SH * dpr); gl.uniform2f(U.uView, cv.width, cv.height); gl.uniform1f(U.uMix, mix); gl.uniform1f(U.uIn, enter); gl.uniform1f(U.uVel, vel);
      gl.uniform1f(U.uTime, t / 1000); gl.uniform1f(U.uHover, hover); gl.uniform2f(U.uLean, lx, ly); gl.uniform2f(U.uPt, px, py); gl.uniform1f(U.uR, 16 * dpr);
      gl.uniform1f(U.uLight, themeIsLight() ? 1 : 0); gl.uniform1f(U.uLod, Math.log(tex[i].w / 14) / Math.LN2); gl.uniform1f(U.uPad, PAD * dpr);
      gl.uniform1f(U.uGlow, 1); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
      gl.uniform1f(U.uGlow, 0); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
      var near = Math.round(at);
      if (near !== seen) { seen = near; num.textContent = String(near + 1); box.setAttribute('data-at', String(near)); items.forEach(function (it, n) { it.classList.toggle('is-current', n === near); }); }
      bars.forEach(function (b, n) { b.style.transform = 'scaleX(' + clamp(at - n + 1, 0, 1).toFixed(3) + ')'; });
      if (vel || hover || lx || ly || at !== goal || (mix > 0.0005 && mix < 0.9995)) wake(); else lastT = 0;
    }
    function wake() { if (!raf) raf = window.requestAnimationFrame(step); }
    hit.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'mouse' || reducedMotion()) return; aim(e); px = tx; py = ty; want = 1; wake(); });
    hit.addEventListener('pointermove', function (e) { if (want) aim(e); });
    hit.addEventListener('pointerleave', function () { want = 0; wake(); });
    function aim(e) { var r = hit.getBoundingClientRect(); tx = clamp((e.clientX - r.left) / r.width, 0, 1); ty = clamp((e.clientY - r.top) / r.height, 0, 1); }
    onScroll(function (vh) {
      if (!on) return null;
      var r = flow.getBoundingClientRect(); if (r.top > vh + 200 || r.bottom < -200) return null;
      return function () { if (raf) { window.cancelAnimationFrame(raf); raf = 0; } step(window.performance.now()); };
    });
    window.addEventListener('motionchange', wake); window.addEventListener('themechange', wake);
    if (wide.addEventListener) wide.addEventListener('change', mode);
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(hit);
    var idle = window.requestIdleCallback || function (fn) { return window.setTimeout(fn, 100); };
    imgs.forEach(function (im, i) { im.addEventListener('load', function () { idle(function () { if (on) load(i); }); }); });
    mode();
  }

  /* ---------- Experience: each result is built as a small working scene, a model of the operation behind it.
     One set of parts (blocks, discs, figures) rebuilds itself from scene to scene as the reader moves down the
     results. Counts are true to the figure beside them and the caption says what one piece stands for. Orange
     marks what changed. One WebGL stage serves all three roles: it moves to the role being
     read and leaves a still picture behind in the one it left. ---------- */
  function initOperations() {
    var lists = Array.prototype.slice.call(document.querySelectorAll('[data-operations]'));
    if (!lists.length || !webglAvailable()) return;
    var host = document.createElement('div'); host.className = 'field__stage';
    var roles = lists.map(function (list) {
      var role = list.closest('.role'), box = document.createElement('div');
      box.className = 'field'; box.setAttribute('aria-hidden', 'true');
      box.innerHTML = '<div class="field__hold"><div class="field__view"><canvas class="field__still"></canvas></div><p class="field__key"></p></div>';
      list.parentNode.insertBefore(box, list);
      role.classList.add('has-field');
      return { list: list, rows: Array.prototype.slice.call(list.querySelectorAll('[data-scene]')), view: box.querySelector('.field__view'), still: box.querySelector('canvas'), key: box.querySelector('p'), row: -1 };
    });
    var here = 0, model = null, started = false;
    roles[0].view.appendChild(host);

    function choose(r, k) {
      if (r.row === k) return;
      r.row = k;
      r.key.classList.remove('is-in'); void r.key.offsetWidth;
      r.key.textContent = r.rows[k].getAttribute('data-unit'); r.key.classList.add('is-in');
      r.rows.forEach(function (el, i) { el.classList.toggle('is-current', i === k); });
    }
    function show(instant) { if (model) model.show(roles[here].rows[roles[here].row].getAttribute('data-scene'), instant); }
    function moveTo(i) {
      if (i === here) return;
      if (model) model.still(roles[here].still);
      here = i; roles[i].view.appendChild(host);
      if (model) model.arrive();
    }
    onScroll(function (vh) {
      var line = vh * (window.innerWidth < 900 ? 0.62 : 0.5), near = here, best = 1e9, rows = [], any = false;
      roles.forEach(function (r, i) {
        var b = r.list.getBoundingClientRect(), v = r.view.getBoundingClientRect(), k = 0;
        if (v.top < vh * 1.4 && v.bottom > -vh * 0.4) any = true;
        var d = Math.abs(v.top + v.height / 2 - vh / 2); if (d < best) { best = d; near = i; }
        if (b.top < vh * 1.4) r.rows.forEach(function (el, j) { if (el.getBoundingClientRect().top <= line) k = j; });
        rows.push(k);
      });
      if (!any && roles[0].row >= 0) return null;
      if (near === here && rows.every(function (k, i) { return k === roles[i].row; })) return null;
      return function () {
        roles.forEach(function (r, i) { choose(r, rows[i]); });
        moveTo(near); show(reducedMotion());
      };
    });
    roles.forEach(function (r) { choose(r, 0); });
    function unavailable(err) {
      roles.forEach(function (r) { r.list.closest('.role').classList.remove('has-field'); r.view.closest('.field').remove(); });
      warn('operations', err);
    }
    function start() {
      if (started) return; started = true;
      loadThree().then(function () { model = buildOperations(host); show(reducedMotion()); }).catch(unavailable);
    }
    roles.forEach(function (r, i) { if (i) new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) start(); }, { rootMargin: '1100px 0px' }).observe(r.view); });
    observeStageStart(roles[0].view, start);
    window.addEventListener('motionchange', function () { show(true); });
  }

  function buildOperations(host) {
    var THREE = window.THREE;
    var stage = createStage(host, 26, { ratio: 1.75, minRatio: 1.25, antialias: true });
    stage.themable = false; // tones itself, below
    var scene = stage.scene, camera = stage.camera, renderer = stage.renderer;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene.environment = studioEnvironment(THREE, renderer);
    var key = new THREE.DirectionalLight(0xFFFFFF, 2.1);
    key.position.set(-4.5, 9, 5.5); key.castShadow = true; key.shadow.mapSize.set(1536, 1536);
    var sc = key.shadow.camera; sc.left = -6.4; sc.right = 6.4; sc.top = 6; sc.bottom = -6; sc.near = 1; sc.far = 24;
    key.shadow.bias = -0.0005; key.shadow.normalBias = 0.025; key.shadow.radius = 4;
    scene.add(key);

    // A warm light from behind on the right answers the page's own warm light
    var warm = new THREE.DirectionalLight(0xFF8442, 0.9); warm.position.set(8, 1.1, -3.5); scene.add(warm);

    // The base every scene stands on
    var PW = 9.6, PD = 6.6, r = 0.55, sh = new THREE.Shape(), a = PW / 2, b = PD / 2;
    sh.moveTo(-a + r, -b); sh.lineTo(a - r, -b); sh.quadraticCurveTo(a, -b, a, -b + r); sh.lineTo(a, b - r); sh.quadraticCurveTo(a, b, a - r, b); sh.lineTo(-a + r, b); sh.quadraticCurveTo(-a, b, -a, b - r); sh.lineTo(-a, -b + r); sh.quadraticCurveTo(-a, -b, -a + r, -b);
    var baseGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.26, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 12 });
    baseGeo.rotateX(-Math.PI / 2); baseGeo.translate(0, -0.31, 0);
    var baseMat = new THREE.MeshPhysicalMaterial({ roughness: 0.62, metalness: 0.05, clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.5 });
    var base = new THREE.Mesh(baseGeo, baseMat); base.receiveShadow = true; scene.add(base);

    /* Parts. The block keeps the same fine bevel at every size: its vertices carry the corner and the inset
       apart, and the shader works the bevel out from the size of each instance. */
    function blockGeometry() {
      var corner = [], inset = [], normal = [];
      function put(list, n) {
        // Winding is judged on slightly inset corners, so the thin bevel faces have an area too
        var q = list.map(function (v) { return [v[0][0] - v[1][0] * 0.1, v[0][1] - v[1][1] * 0.1, v[0][2] - v[1][2] * 0.1]; });
        var u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], w = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
        var d = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
        var o = d < 0 ? [0, 2, 1] : [0, 1, 2], l = Math.hypot(n[0], n[1], n[2]);
        o.forEach(function (i) { corner.push(list[i][0][0] / 2, list[i][0][1] / 2, list[i][0][2] / 2); inset.push.apply(inset, list[i][1]); normal.push(n[0] / l, n[1] / l, n[2] / l); });
      }
      function v(x, y, z, axis) { return [[x, y, z], [axis === 0 ? 0 : x, axis === 1 ? 0 : y, axis === 2 ? 0 : z]]; }
      function quad(p, q, s, t, n) { put([p, q, s], n); put([p, s, t], n); }
      [-1, 1].forEach(function (s) {
        quad(v(s, -1, -1, 0), v(s, 1, -1, 0), v(s, 1, 1, 0), v(s, -1, 1, 0), [s, 0, 0]);
        quad(v(-1, s, -1, 1), v(1, s, -1, 1), v(1, s, 1, 1), v(-1, s, 1, 1), [0, s, 0]);
        quad(v(-1, -1, s, 2), v(1, -1, s, 2), v(1, 1, s, 2), v(-1, 1, s, 2), [0, 0, s]);
        [-1, 1].forEach(function (t) {
          quad(v(s, t, -1, 0), v(s, t, 1, 0), v(s, t, 1, 1), v(s, t, -1, 1), [s, t, 0]);
          quad(v(s, -1, t, 0), v(s, 1, t, 0), v(s, 1, t, 2), v(s, -1, t, 2), [s, 0, t]);
          quad(v(-1, s, t, 1), v(1, s, t, 1), v(1, s, t, 2), v(-1, s, t, 2), [0, s, t]);
          [-1, 1].forEach(function (q) { put([v(s, t, q, 0), v(s, t, q, 1), v(s, t, q, 2)], [s, t, q]); });
        });
      });
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(corner, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      g.setAttribute('aInset', new THREE.Float32BufferAttribute(inset, 3));
      return g;
    }
    function paint() { return new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.06, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.6 }); }
    var blockMat = paint();
    blockMat.onBeforeCompile = function (s) {
      s.vertexShader = 'attribute vec3 aInset; attribute float aKind; varying vec3 vUnit; varying vec3 vSize; varying vec3 vFace; varying float vKind;\n' + s.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 iS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) + 1e-5; vFace = objectNormal; objectNormal *= iS;')
        .replace('#include <begin_vertex>', 'float bevel = min(0.022, min(iS.x, min(iS.y, iS.z)) * 0.3); vec3 transformed = position - aInset * bevel / iS; vUnit = position; vSize = iS; vKind = aKind;');
      // Cartons carry a strip of tape, containers are ribbed
      s.fragmentShader = 'varying vec3 vUnit; varying vec3 vSize; varying vec3 vFace; varying float vKind;\n' + s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (vKind > 0.5 && vKind < 1.5) { float t = 1. - smoothstep(0.052, 0.062, abs(vUnit.x)); t *= max(step(0.5, vFace.y), step(0.5, abs(vFace.z)) * step(0.22, vUnit.y)); diffuseColor.rgb *= 1. - 0.30 * t; }' +
          'else if (vKind > 1.5) { float w = step(0.5, abs(vFace.x)) * vUnit.z * vSize.z + step(0.5, abs(vFace.z)) * vUnit.x * vSize.x; float side = step(0.5, abs(vFace.x) + abs(vFace.z)) * step(abs(vUnit.y), 0.42); diffuseColor.rgb *= 1. - 0.24 * side * smoothstep(-0.2, 0.5, sin(w * 52.)); }');
    };
    var figure = new THREE.LatheGeometry([[0, 0], [0.17, 0], [0.18, 0.03], [0.165, 0.2], [0.12, 0.42], [0.075, 0.5], [0.06, 0.52], [0.11, 0.56], [0.135, 0.635], [0.11, 0.71], [0.055, 0.755], [0, 0.765]].map(function (p) { return new THREE.Vector2(p[0], p[1] - 0.38); }), 20);
    var disc = new THREE.LatheGeometry([[0, -0.5], [0.46, -0.5], [0.5, -0.38], [0.5, 0.38], [0.46, 0.5], [0.40, 0.5], [0.385, 0.36], [0, 0.36]].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 36);

    var STRIDE = 12; // x y z, sx sy sz, ry, rx, r g b, (spare)
    function pool(geo, mat, n) {
      var m = new THREE.InstancedMesh(geo, mat, n);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return { mesh: m, n: n, now: new Float32Array(n * STRIDE), from: new Float32Array(n * STRIDE), to: new Float32Array(n * STRIDE), wait: new Float32Array(n), live: [], used: 0, was: 0 };
    }
    var blocks = pool(blockGeometry(), blockMat, 520), discs = pool(disc, paint(), 100), people = pool(figure, paint(), 100);
    var kind = new THREE.InstancedBufferAttribute(new Float32Array(520), 1); blocks.mesh.geometry.setAttribute('aKind', kind);
    var pools = [blocks, discs, people];

    var C = {};
    function tone() {
      var light = themeIsLight();
      function c(d, l) { return new THREE.Color(light ? l : d); }
      C.blue = c(0x1763F5, 0x0A55E0); C.hot = c(0xFF5F14, 0xFF5A0A); C.pale = c(0xD3D9E3, 0xF4F6FA); C.steel = c(0x5C6675, 0x8D97A6); C.dark = c(0x12151B, 0x2A303A); C.frame = c(0x8390A3, 0x59636F); C.mark = c(0x39414E, 0xB4BCC8);
      baseMat.color.copy(c(0x161D2B, 0xCFCDC9));
      key.intensity = light ? 1.9 : 1.45; warm.intensity = light ? 0.35 : 0.9;
    }
    tone();

    /* ----- Scene writing: every call adds one part to the list being built ----- */
    var out;
    function block(x, z, w, h, d, col, y, k, ry) { var p = { x: x, y: (y || 0) + h / 2, z: z, w: w, h: h, d: d, ry: ry || 0, rx: 0, c: col, k: k || 0 }; out[0].push(p); return p; }
    function round(x, z, dia, h, col, y, rx) { var p = { x: x, y: rx ? y : (y || 0) + h / 2, z: z, w: dia, h: h, d: dia, ry: 0, rx: rx || 0, c: col, k: 0 }; out[1].push(p); return p; }
    function person(x, z, s, col) { var p = { x: x, y: 0.38 * s, z: z, w: s, h: s, d: s, ry: 0, rx: 0, c: col, k: 0 }; out[2].push(p); return p; }
    function group(fn, live) { var n = out.map(function (l) { return l.length; }); fn(); out.forEach(function (l, i) { for (var j = n[i]; j < l.length; j++) l[j].live = live; }); }
    // A lorry along x or z; dir turns it round. Parts are given in its own length (u) and width (v)
    function vehicle(x, z, along, dir, col, coach) {
      var L = coach ? 1.75 : 2.3, W = 0.66;
      function put(u, w, h, d, c, y, k) { return along === 'x' ? block(x + u * dir, z, w, h, d, c, y, k) : block(x, z + u * dir, d, h, w, c, y, k); }
      function wheel(u, v) { return along === 'x' ? round(x + u * dir, z + v, 0.24, 0.1, C.dark, 0.13, Math.PI / 2) : round(x + v, z + u * dir, 0.24, 0.1, C.dark, 0.13, Math.PI / 2); }
      if (coach) { put(0, L, 0.6, W, col, 0.14); put(-0.05, L - 0.24, 0.2, W + 0.03, C.dark, 0.44); put(L / 2 - 0.02, 0.06, 0.3, W - 0.1, C.dark, 0.36); }
      else { put(-0.24, 1.72, 0.74, W, col, 0.22, 2); put(L / 2 - 0.24, 0.46, 0.62, W - 0.04, C.steel, 0.14); put(L / 2 - 0.04, 0.09, 0.24, W - 0.12, C.dark, 0.44); put(-0.05, 2.05, 0.09, W - 0.16, C.dark, 0.13); }
      [-1, 1].forEach(function (s) { wheel(L * 0.31, s * W * 0.45); wheel(-L * 0.31, s * W * 0.45); });
      if (along === 'z') out[1].slice(-4).forEach(function (w) { w.turn = true; });
    }
    function belt(x, z, w) { block(x, z, w, 0.12, 0.74, C.dark, 0.3); block(x, z - 0.39, w, 0.18, 0.05, C.frame, 0.27); block(x, z + 0.39, w, 0.18, 0.05, C.frame, 0.27); for (var i = 0; i < 5; i++) block(x + (i - 2) * w * 0.23, z, 0.08, 0.3, 0.66, C.steel); }
    // Things that travel on a line leave at one end and come in at the other, small at both
    function along(span, speed) { return function (o, p, t) { var u = ((p.x + t * speed) % span + span * 1.5) % span - span / 2; o.x = u; var e = smoothstep(span / 2, span / 2 - 0.3, Math.abs(u)); o.w *= e; o.h *= e; o.d *= e; }; }

    var SCENES = {
      // Seven stations on one line: two stand complete, five are open frames with a low fill
      stages: function (gap, total) {
        belt(0, 1.75, 9);
        for (var i = 0; i < total; i++) {
          var x = (i - (total - 1) / 2) * 1.28, done = i < total - gap;
          block(x, -0.7, 1.02, 0.1, 1.5, C.mark);
          if (done) { block(x, -0.7, 0.9, 1.2, 1.36, C.pale, 0.1, 2); block(x, -0.7, 0.98, 0.1, 1.44, C.frame, 1.3); block(x, -0.7, 0.5, 0.3, 0.7, C.steel, 1.4); }
          else { [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { block(x + s * 0.44, -0.7 + t * 0.67, 0.055, 1.6, 0.055, C.hot, 0.1); }); block(x, -0.7 + s * 0.67, 0.88, 0.055, 0.055, C.hot, 1.67); block(x + s * 0.44, -0.7, 0.055, 0.055, 1.34, C.hot, 1.67); }); block(x, -0.7, 0.74, 0.16 + (i % 3) * 0.13, 1.2, C.hot, 0.1); }
        }
        for (i = 0; i < 7; i++) block(i * 1.28, 1.75, 0.5, 0.4, 0.5, C.pale, 0.42, 1).live = along(8.96, 0.42);
      },
      // Seventy days as tiles; those taken out of the cycle lie flat and blue
      days: function (left, total) {
        for (var i = 0; i < total; i++) { var c = i % 10, w = Math.floor(i / 10), on = i < left, p = block((c - 4.5) * 0.84, (w - 3) * 0.84, 0.7, on ? 0.78 : 0.09, 0.7, on ? C.pale : C.hot); if (on) p.live = function (o, q, t) { var h = q.h * (1 + 0.10 * Math.sin(t * 1.3 - q.x * 0.7 - q.z * 0.5)); o.h = h; o.y = h / 2; }; }
      },
      coins: function (n) {
        var piles = [[-2.5, 0.35, 6], [-0.85, -0.5, 9], [0.95, -0.15, 11], [2.7, 0.55, 7]];
        piles.forEach(function (s, j) { block(s[0], s[1], 1.75, 0.08, 1.75, C.mark); for (var i = 0; i < s[2]; i++) round(s[0] + Math.sin(i * 2.4 + j) * 0.025, s[1] + Math.cos(i * 3.1 + j) * 0.025, 1.45, 0.19, C.blue, 0.08 + i * 0.2); });
      },
      // Two racks of fifty places with a stacker crane in the aisle
      racks: function (lit) {
        var empty = { 7: 1, 23: 1, 41: 1, 68: 1, 86: 1 }, n = 0;
        [-1.75, 0.95].forEach(function (z, q) {
          for (var p = 0; p < 6; p++) [-1, 1].forEach(function (s) { block((p - 2.5) * 1.62, z + s * 0.36, 0.07, 2.95, 0.07, C.frame); });
          for (var l = 0; l < 5; l++) { block(0, z, 8.2, 0.055, 0.74, C.frame, 0.14 + l * 0.58); for (var c = 0; c < 10; c++) { if (!empty[n]) block((c - 4.5) * 0.81, z, 0.58, 0.4 - ((c * 7 + l * 3 + q) % 3) * 0.045, 0.56, C.blue, 0.195 + l * 0.58, 1); n++; } }
        });
        var ride = function (o, p, t) { o.x = p.x + Math.sin(t * 0.55) * 3.4; if (p.k === 1 || p.lift) o.y = p.y + (0.5 + 0.5 * Math.sin(t * 0.83 + 1)) * 2.1; };
        block(0, -0.4, 0.62, 0.12, 0.34, C.dark, 0.02).live = ride; block(0, -0.4, 0.1, 3.3, 0.1, C.hot, 0.1).live = ride;
        var f = block(0, -0.4, 0.7, 0.07, 0.5, C.pale, 0.2); f.lift = true; f.live = ride; block(0, -0.4, 0.5, 0.36, 0.44, C.hot, 0.27, 1).live = ride;
        block(0, -0.4, 8.6, 0.025, 0.1, C.mark);
      },
      // One full pallet for each month on target
      pallets: function (n) {
        for (var i = 0; i < n; i++) {
          var x = (i % 4 - 1.5) * 2.15, z = (Math.floor(i / 4) - 0.5) * 2.75;
          block(x, z, 1.5, 0.07, 1.5, C.frame, 0.14); [-1, 0, 1].forEach(function (s) { block(x + s * 0.62, z, 0.16, 0.13, 1.5, C.steel); });
          for (var l = 0; l < 3; l++) for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) block(x + (a - 0.5) * 0.7, z + (b - 0.5) * 0.7, 0.67, 0.5, 0.67, C.blue, 0.21 + l * 0.52, 1);
        }
      },
      // Ten late lorries at the dock; three have gone and their bays are clear
      lorries: function (gone) {
        var away = { 2: 1, 5: 1, 9: 1 };
        for (var i = 0; i < 10; i++) {
          var x = (i % 5 - 2) * 1.72, z = i < 5 ? -1.55 : 1.55;
          block(x, z, 1.12, 0.03, 2.7, away[i] ? C.hot : C.mark);
          if (!away[i]) vehicle(x, z, 'z', 1, C.pale);
        }
      },
      // Twenty wrong orders on two belts through a scanner; seven places run empty
      orders: function (gone) {
        var away = { 1: 1, 4: 1, 8: 1, 11: 1, 13: 1, 16: 1, 18: 1 };
        [-1.35, 1.35].forEach(function (z, q) {
          belt(0, z, 9);
          for (var i = 0; i < 10; i++) { var no = away[q * 10 + i]; block(i * 0.9, z, 0.6, no ? 0.05 : 0.5, 0.52, no ? C.hot : C.pale, 0.42, no ? 0 : 1).live = along(9, q ? -0.42 : 0.42); }
          [-1, 1].forEach(function (s) { block(0, z + s * 0.62, 0.42, 1.55, 0.16, C.frame); }); block(0, z, 0.42, 0.2, 1.4, C.frame, 1.55); block(0, z, 0.08, 0.04, 1.06, C.hot, 1.51);
        });
      },
      // An hour as sixty blocks: thirty-six are still needed, twenty-four are free
      hour: function (saved) {
        for (var i = 0; i < 60; i++) { var g = i / 60 * Math.PI * 2, on = i < 60 - saved, R = 2.55; block(Math.sin(g) * R, -Math.cos(g) * R, 0.17, on ? 0.85 : 0.1, 0.62, on ? C.pale : C.hot, 0, 0, -g); }
        round(0, 0, 0.62, 0.3, C.frame, 0);
        block(0, 0, 0.09, 0.09, 1.75, C.hot, 0.33).live = function (o, p, t) { var u = t * 0.16 % 1, g = Math.min(1, u / 0.86) * (60 - saved) / 60 * Math.PI * 2; if (u > 0.86) { u = (u - 0.86) / 0.14; g *= 1 - u * u * (3 - 2 * u); } o.x = Math.sin(g) * 0.78; o.z = -Math.cos(g) * 0.78; o.ry = -g; };
      },
      people: function (lit) {
        for (var i = 0; i < 100; i++) { var c = i % 14, q = Math.floor(i / 14), off = q % 2 * 0.31; person((c - 6.5) * 0.62 + off - 0.15, (q - 3.5) * 0.72, 1.12, i === 18 || i === 47 || i === 66 || i === 93 ? C.pale : C.blue).live = function (o, p, t) { var s = Math.sin(t * 1.5 - p.x * 0.55 - p.z * 0.4); o.y = p.y + (s > 0.72 ? (s - 0.72) * 0.75 : 0); }; }
      },
      // Eight months, each a tenth higher than the one before
      growth: function (n) {
        for (var c = 0; c < n; c++) { var t = Math.round(10 * Math.pow(1.1, c)), col = C.pale.clone().lerp(C.blue, c / (n - 1)); block((c - (n - 1) / 2) * 1.12, 0, 1, 0.04, 2.1, C.mark); for (var i = 0; i < t; i++) block((c - (n - 1) / 2) * 1.12, 0, 0.78, 0.155, 1.7, col, 0.04 + i * 0.17); }
      },
      coaches: function (n) {
        [-2.1, 0, 2.1].forEach(function (z, q) {
          block(0, z, 9.3, 0.02, 1.55, C.dark); for (var i = 0; i < 9; i++) block((i - 4) * 1.04, z + 0.58, 0.5, 0.01, 0.05, C.pale, 0.02);
          for (i = 0; i < n / 3; i++) (function (cx, dir) {
            var ride = along(9.2, dir * (0.55 + q * 0.12));
            // All the parts of one coach follow its centre, so it shrinks at the ends as one
            group(function () { vehicle(cx, z - 0.05, 'x', dir, (i + q) % 3 ? C.blue : C.pale, true); }, function (o, p, t) { var m = { x: 0, w: 1, h: 1, d: 1 }; ride(m, { x: cx }, t); o.x = m.x + (p.x - cx) * m.w; o.y = p.y * m.w; o.z = z + (p.z - z) * m.w; o.w *= m.w; o.h *= m.w; o.d *= m.w; });
          })(i * 2.3 + q * 0.7, q === 1 ? -1 : 1);
        });
      },
      // Twenty coaches due at their bays: nineteen are in, one is still on its way
      bays: function () {
        for (var i = 0; i < 20; i++) { var x = (i % 10 - 4.5) * 0.92, q = i < 10 ? -1 : 1, late = i === 16; block(x, q * 1.75, 0.8, 0.03, 1.95, late ? C.pale : C.mark); if (late) group(function () { vehicle(x, 1.75, 'z', -1, C.pale, true); }, function (o, p, t) { o.z = p.z + 0.78 + Math.sin(t * 0.9) * 0.12; }); else vehicle(x, q * 1.75, 'z', -q, C.blue, true); }
        block(0, 0, 9, 0.02, 0.06, C.pale);
      },
      // Twelve hotels; each lit window is one guest
      hotels: function (guests, n) {
        for (var i = 0, k = 0; i < n; i++) {
          var x = (i % 6 - 2.5) * 1.5, z = i < 6 ? -1.6 : 1.35, h = [1.9, 2.5, 2.1, 2.7, 2.0, 2.35, 1.5, 1.85, 1.6, 1.95, 1.45, 1.75][i], rooms = Math.floor(guests / n) + (i < guests % n ? 1 : 0), f = (h - 0.25) / 5;
          block(x, z, 1.02, h, 1.02, C.steel); block(x, z, 1.1, 0.07, 1.1, C.frame, h);
          for (var w = 0; w < rooms; w++) { var side = w >= 20, m = side ? w - 20 : w, u = (m % 4 - 1.5) * 0.225, y = 0.14 + Math.floor(m / 4) * f; block(x + (side ? 0.515 : u), z + (side ? -u : 0.515), side ? 0.03 : 0.14, f * 0.62, side ? 0.14 : 0.03, C.lit, y); k++; }
        }
      },
      // A hundred rooms: ninety-seven lit
      rooms: function (lit) {
        block(-0.2, -0.5, 6, 3.05, 2.9, C.steel, 0.12); block(-0.2, -0.5, 6.2, 0.1, 3.1, C.frame, 3.17); block(0, -0.3, 8.2, 0.12, 4.6, C.mark); block(-0.2, 1.45, 1.7, 0.09, 1, C.frame, 0.72); [-1, 1].forEach(function (s) { block(-0.2 + s * 0.75, 1.85, 0.07, 0.6, 0.07, C.frame, 0.12); });
        for (var i = 0; i < 100; i++) { var side = i >= 70, m = side ? i - 70 : i, cols = side ? 5 : 10, c = m % cols, l = Math.floor(m / cols), off = i === 23 || i === 56 || i === 84; block(side ? 2.815 : -0.2 + (c - 4.5) * 0.57, side ? -0.5 - (c - 2) * 0.55 : 0.965, side ? 0.03 : 0.36, 0.27, side ? 0.36 : 0.03, off ? C.dark : C.lit, 0.3 + (side ? l + 1 : l) * 0.405); }
      },
      // Twenty parts of the spend: seventeen stay, three are saved
      spend: function (saved, total) {
        block(-1.5, -0.2, 2.6, 0.08, 2.6, C.mark); block(2.3, 0.6, 2.6, 0.08, 2.6, C.mark);
        for (var i = 0; i < total; i++) { var off = i >= total - saved; round(off ? 2.3 : -1.5, off ? 0.6 : -0.2, 2.1, 0.155, off ? C.hot : C.pale, 0.08 + (off ? i - total + saved : i) * 0.165); }
      }
    };

    /* ----- Moving from one scene to the next ----- */
    var clock = 0, born = -9, name = '', view = { az: 0 }, still = false, SPAN = 1.15;
    function write(arr, i, p) { var o = i * STRIDE; arr[o] = p.x; arr[o + 1] = p.y; arr[o + 2] = p.z; arr[o + 3] = p.w; arr[o + 4] = p.h; arr[o + 5] = p.d; arr[o + 6] = p.ry; arr[o + 7] = p.rx; arr[o + 8] = p.c.r; arr[o + 9] = p.c.g; arr[o + 10] = p.c.b; arr[o + 11] = p.turn ? 1 : 0; }
    function show(spec, instant) {
      if (spec === name && !instant) return;
      name = spec; out = [[], [], []];
      C.lit = themeIsLight() ? C.blue.clone().multiplyScalar(1.4) : new THREE.Color(0x8DB8FF).multiplyScalar(2.2);
      var a = spec.split(' '); SCENES[a[0]](Number(a[1]), Number(a[2]));
      pools.forEach(function (P, q) {
        var list = out[q]; P.list = list; P.from.set(P.now); P.was = P.used;
        for (var i = 0; i < P.n; i++) {
          var o = i * STRIDE, p = list[i];
          if (p) {
            write(P.to, i, p); if (q === 0) kind.array[i] = p.k;
            if (P.from[o + 3] < 0.002) { for (var j = 0; j < STRIDE; j++) P.from[o + j] = P.to[o + j]; P.from[o + 1] += 1.6; P.from[o + 3] = P.from[o + 4] = P.from[o + 5] = 0; }
            P.wait[i] = 0.34 * (p.x + 4.8) / 9.6 + 0.10 * (p.z + 3) / 6 + 0.10 * Math.min(1, p.y / 3);
          } else { for (j = 0; j < STRIDE; j++) P.to[o + j] = P.from[o + j]; P.to[o + 1] = 0; P.to[o + 3] = P.to[o + 4] = P.to[o + 5] = 0; P.wait[i] = 0.2 * (i % 17) / 17; }
        }
        P.settled = false; P.used = list.length; P.mesh.count = Math.max(P.was, P.used);
      });
      kind.needsUpdate = true;
      born = instant ? clock - 9 : clock;
      stage.requestRender();
    }
    var o = { x: 0, y: 0, z: 0, w: 0, h: 0, d: 0, ry: 0 }, mat = new THREE.Matrix4(), rot = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3();
    var WHEEL = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
    function place() {
      var age = clock - born;
      pools.forEach(function (P) {
        var m = P.mesh, col = m.instanceColor.array, moving = age < SPAN + 0.7;
        if (!moving && P.was > P.used) { P.was = 0; m.count = P.used; }
        for (var i = 0; i < m.count; i++) {
          var k = i * STRIDE, T = P.to, F = P.from, N = P.now, p = P.list[i];
          if (!moving && !(p && p.live) && P.settled) continue;
          o.x = T[k]; o.y = T[k + 1]; o.z = T[k + 2]; o.w = T[k + 3]; o.h = T[k + 4]; o.d = T[k + 5]; o.ry = T[k + 6];
          if (p && p.live) p.live(o, p, still ? 1.2 : clock);
          var t = clamp((age - P.wait[i]) / SPAN, 0, 1), e = t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
          var lift = Math.sin(Math.PI * e) * (p && F[k + 3] > 0.002 ? 0.7 : 0);
          N[k] = lerp(F[k], o.x, e); N[k + 1] = lerp(F[k + 1], o.y, e) + lift; N[k + 2] = lerp(F[k + 2], o.z, e);
          N[k + 3] = lerp(F[k + 3], o.w, e); N[k + 4] = lerp(F[k + 4], o.h, e); N[k + 5] = lerp(F[k + 5], o.d, e); N[k + 6] = lerp(F[k + 6], o.ry, e); N[k + 7] = lerp(F[k + 7], T[k + 7], e);
          for (var j = 8; j < 11; j++) { N[k + j] = lerp(F[k + j], T[k + j], e); col[i * 3 + j - 8] = N[k + j]; }
          N[k + 11] = T[k + 11];
          pos.set(N[k], N[k + 1], N[k + 2]); size.set(Math.max(1e-4, N[k + 3]), Math.max(1e-4, N[k + 4]), Math.max(1e-4, N[k + 5]));
          if (N[k + 11] && N[k + 7] > 1.5) quat.copy(WHEEL); else quat.setFromEuler(rot.set(N[k + 7], N[k + 6], 0));
          m.setMatrixAt(i, mat.compose(pos, quat, size));
        }
        P.settled = !moving;
        m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
      });
    }

    var turn = dragToTurn(host, stage, { az: 0.7, down: -0.25, up: 0.45 });
    stage.update = function (dt) {
      still = reducedMotion(); if (!still) clock += dt;
      turn.step(dt, still); place();
      var az = 0.5 + turn.az + (still ? 0 : Math.sin(clock * 0.22) * 0.07 + turn.leanX * 0.10), el = 0.56 + turn.el + (still ? 0 : turn.leanY * 0.05);
      var asp = camera.aspect, dist = Math.max(20.5, 26.4 / Math.max(0.5, asp));
      camera.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist + 0.65, Math.cos(az) * Math.cos(el) * dist); camera.lookAt(0, 0.65, 0);
    };
    stage.animating = function () { return !reducedMotion() || clock - born < 0; };
    stage.resize();
    window.addEventListener('themechange', function () { tone(); var n = name; name = ''; show(n, true); });
    host.classList.add('is-ready');
    return {
      show: show,
      arrive: function () { stage.resize(); stage.requestRender(); },
      // Leaves a picture of the current scene in a plain canvas
      still: function (cv) { var g = renderer.domElement; cv.width = g.width; cv.height = g.height; renderer.render(scene, camera); cv.getContext('2d').drawImage(g, 0, 0); }
    };
  }

  /* ---------- Projects: titles roll letter by letter, a small label follows the pointer over a dashboard,
     and a click on the picture opens it (the visible link stays the keyboard and screen-reader route) ---------- */
  function initProjectCards() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.project'));
    if (!items.length) return;
    items.forEach(function (item) {
      var title = item.querySelector('.project__title'), text = title.textContent.trim(), n = 0;
      var said = document.createElement('span'); said.className = 'visually-hidden'; said.textContent = text;
      var shown = document.createElement('span'); shown.className = 'roll'; shown.setAttribute('aria-hidden', 'true');
      text.split(' ').forEach(function (w, i) {
        if (i) shown.appendChild(document.createTextNode(' '));
        var word = document.createElement('span'); word.className = 'roll__word';
        w.split('').forEach(function (ch) {
          var l = document.createElement('span'); l.className = 'roll__ch'; l.setAttribute('data-ch', ch); l.textContent = ch;
          l.style.setProperty('--d', String(n++ * 11)); word.appendChild(l);
        });
        shown.appendChild(word);
      });
      title.textContent = ''; title.appendChild(said); title.appendChild(shown);
      title.insertAdjacentHTML('beforeend', '<svg class="icon project__go" aria-hidden="true"><use href="#i-arrow"/></svg>');
      var media = item.querySelector('.project__media'), link = item.querySelector('.project__links a');
      if (link) media.addEventListener('click', function () { link.click(); });
    });
    var screen = document.querySelector('.screen');
    if (screen) screen.addEventListener('click', function () { var on = items[Number(screen.getAttribute('data-at')) || 0].querySelector('.project__links a'); if (on) on.click(); });
    if (!finePointerQuery) return;
    var chip = document.createElement('span');
    chip.className = 'cursor-chip'; chip.setAttribute('aria-hidden', 'true');
    chip.innerHTML = '<span>Open dashboard</span>';
    document.body.appendChild(chip);
    var x = 0, y = 0, tx = 0, ty = 0, raf = 0, last = 0, on = false;
    function frame(t) {
      raf = 0;
      var k = 1 - Math.exp(-(last ? Math.min(60, t - last) : 16.7) / 85); last = t;
      x += (tx - x) * k; y += (ty - y) * k;
      chip.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      if (on || Math.abs(tx - x) + Math.abs(ty - y) > 0.3) raf = window.requestAnimationFrame(frame); else last = 0;
    }
    function off() { on = false; chip.classList.remove('is-on'); }
    items.map(function (item) { return item.querySelector('.project__media'); }).concat(screen ? [screen.querySelector('.screen__hit')] : []).forEach(function (media) {
      media.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'mouse' || !finePointer()) return; tx = x = e.clientX; ty = y = e.clientY; on = true; chip.classList.add('is-on'); if (!raf) raf = window.requestAnimationFrame(frame); });
      media.addEventListener('pointermove', function (e) { tx = e.clientX; ty = e.clientY; });
      media.addEventListener('pointerleave', off);
    });
  }

  /* ---------- Experience: a panel unfolds from a small, tilted, curved sheet to its full size as it
     arrives. Only its own transform and outline are written, and both are cleared once it is open. ---------- */
  function initUnfold() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-unfold]'), function (el) {
      var soft = el.getAttribute('data-unfold') === 'soft', open = false;
      onScroll(function (vh) {
        var box = el.parentElement, r = box.getBoundingClientRect();
        if (r.top > vh * 1.3 || r.bottom < -vh * 0.3) return null;
        var top = r.top + (soft ? el.offsetTop - box.offsetTop : 0);
        var q = reducedMotion() ? 0 : 1 - smoothstep(vh * 1.02, vh * (soft ? 0.55 : 0.32), top);
        if (q < 0.002) { if (open) return null; return function () { open = true; el.style.transform = el.style.clipPath = ''; }; }
        var w = el.offsetWidth, h = el.offsetHeight;
        return function () {
          open = false;
          el.style.transform = soft
            ? 'perspective(1200px) translate3d(0,' + (60 * q).toFixed(1) + 'px,0) rotateX(' + (-26 * q).toFixed(2) + 'deg) rotateZ(' + (-3 * q).toFixed(2) + 'deg) scale(' + (1 - 0.14 * q).toFixed(4) + ')'
            : 'perspective(1600px) translate3d(' + (w * 0.16 * q).toFixed(1) + 'px,' + (30 * q).toFixed(1) + 'px,0) rotateX(' + (-24 * q).toFixed(2) + 'deg) rotateZ(' + (-7 * q).toFixed(2) + 'deg) scale(' + (1 - 0.52 * q).toFixed(4) + ')';
          var s = h * (soft ? 0.07 : 0.13) * q, a = [w * 0.05 * q, s], b = [w, s * 0.35], c = [w * (1 - 0.09 * q), h - s * 0.4], d = [w * 0.015 * q, h - s], R = 20;
          el.style.clipPath = 'path("M' + (a[0] + R) + ' ' + a[1] + ' Q' + w * 0.5 + ' ' + (-s * 0.6) + ' ' + (b[0] - R) + ' ' + b[1] + ' Q' + b[0] + ' ' + b[1] + ' ' + b[0] + ' ' + (b[1] + R) +
            ' L' + c[0] + ' ' + (c[1] - R) + ' Q' + c[0] + ' ' + c[1] + ' ' + (c[0] - R) + ' ' + c[1] + ' Q' + w * 0.5 + ' ' + (h - s * 1.5 * q) + ' ' + (d[0] + R) + ' ' + d[1] + ' Q' + d[0] + ' ' + d[1] + ' ' + d[0] + ' ' + (d[1] - R) +
            ' L' + a[0] + ' ' + (a[1] + R) + ' Q' + a[0] + ' ' + a[1] + ' ' + (a[0] + R) + ' ' + a[1] + ' Z")';
        };
      });
    });
  }

  /* ---------- About: a freight route runs down the value chain. The line winds past the five stages and a
     container travels its leading edge with the scroll. The drawn part is revealed by sliding a window over
     a finished line (two transforms), so nothing is repainted while the page moves. ---------- */
  function initRoute() {
    var chain = document.querySelector('.chain');
    if (!chain) return;
    var stops = Array.prototype.slice.call(chain.children);
    var NS = 'http://www.w3.org/2000/svg';
    var layer = document.createElement('li');
    layer.className = 'route';
    layer.setAttribute('role', 'presentation');
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = '<svg class="route__track" focusable="false"><path/></svg><div class="route__window"><svg class="route__line" focusable="false"><path/><g></g></svg></div><span class="route__box"><i></i></span>';
    chain.appendChild(layer);
    var svgs = layer.querySelectorAll('svg'), paths = layer.querySelectorAll('path'), dots = layer.querySelector('g');
    var win = layer.querySelector('.route__window'), line = layer.querySelector('.route__line'), box = layer.querySelector('.route__box');
    var table = [], H = 1;
    function build() {
      var W = chain.clientWidth; H = chain.offsetHeight;
      var narrow = W < 760;
      var pts = stops.map(function (s, i) { return [narrow ? 15 : W * (i % 2 ? 0.2 : 0.8), s.offsetTop + s.offsetHeight / 2]; });
      var d = 'M' + pts[0][0] + ' 0 L' + pts[0][0] + ' ' + pts[0][1];
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i], m = (a[1] + b[1]) / 2;
        d += ' C' + a[0] + ' ' + m + ' ' + b[0] + ' ' + m + ' ' + b[0] + ' ' + b[1];
      }
      d += ' L' + pts[pts.length - 1][0] + ' ' + H;
      Array.prototype.forEach.call(svgs, function (s) { s.setAttribute('viewBox', '0 0 ' + W + ' ' + H); s.setAttribute('width', W); s.setAttribute('height', H); });
      Array.prototype.forEach.call(paths, function (p) { p.setAttribute('d', d); });
      dots.textContent = '';
      pts.forEach(function (p) { var c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', narrow ? 4 : 7); dots.appendChild(c); });
      // Height → place and heading along the line, worked out once
      table = [];
      var len = paths[0].getTotalLength(), n = 420, prev = paths[0].getPointAtLength(0);
      for (var k = 0; k <= n; k++) {
        var q = paths[0].getPointAtLength(len * k / n);
        table.push([q.y, q.x, k ? Math.atan2(q.y - prev.y, q.x - prev.x) : Math.PI / 2]);
        prev = q;
      }
      requestScrollFrame();
    }
    function at(y) {
      var lo = 0, hi = table.length - 1;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (table[mid][0] < y) lo = mid; else hi = mid; }
      var a = table[lo], b = table[hi], t = clamp((y - a[0]) / Math.max(0.001, b[0] - a[0]), 0, 1);
      return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    }
    build();
    if ('ResizeObserver' in window) new ResizeObserver(function () { if (Math.abs(chain.offsetHeight - H) > 1 || Number(svgs[0].getAttribute('width')) !== chain.clientWidth) build(); }).observe(chain);
    var reached = -1;
    onScroll(function (vh) {
      var r = chain.getBoundingClientRect();
      if (!table.length || r.bottom < -vh * 0.5 || r.top > vh * 1.5) return null;
      var y = reducedMotion() ? H : clamp(vh * 0.62 - r.top, 0, H), p = at(y);
      var n = stops.filter(function (s) { return s.offsetTop + s.offsetHeight / 2 <= y + 1; }).length;
      return function () {
        win.style.transform = 'translate3d(0,' + (y - H).toFixed(1) + 'px,0)';
        line.style.transform = 'translate3d(0,' + (H - y).toFixed(1) + 'px,0)';
        box.style.transform = 'translate3d(' + p[0].toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + p[1].toFixed(3) + 'rad)';
        if (n !== reached) { reached = n; stops.forEach(function (s, i) { s.classList.toggle('is-served', i < n); }); }
      };
    });
  }

  /* ---------- Strategy: the four themes stack like cards; each one settles back as the next covers it ---------- */
  function initStack() {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.themes > .theme'));
    if (cards.length < 2) return;
    onScroll(function (vh) {
      var tops = cards.map(function (c) { return c.getBoundingClientRect().top; });
      if (tops[0] > vh || tops[cards.length - 1] < -vh) return null;
      var flat = reducedMotion() || window.getComputedStyle(cards[0]).position !== 'sticky';
      return function () {
        cards.forEach(function (c, i) {
          var over = flat || i === cards.length - 1 ? 0 : smoothstep(vh, tops[i] + 20, tops[i + 1]);
          c.style.scale = over ? (1 - over * 0.05).toFixed(4) : '';
        });
      };
    });
  }

  /* ---------- The name closes the page, each letter rising with the scroll ---------- */
  function initGiantName() {
    var el = document.querySelector('[data-giant]');
    if (!el) return;
    var letters = [];
    var text = el.textContent; el.textContent = '';
    text.split('').forEach(function (ch) {
      var o = document.createElement('span'), s = document.createElement('span');
      s.textContent = ch === ' ' ? '\u00a0' : ch;
      o.appendChild(s); el.appendChild(o); letters.push(s);
    });
    onScroll(function (vh) {
      var r = el.getBoundingClientRect();
      if (r.top > vh * 1.1) return null;
      var end = document.documentElement.scrollHeight - vh - window.scrollY; // distance left to the page's foot
      var p = reducedMotion() ? 1 : clamp(1 - end / (r.height * 1.25 + 60), 0, 1);
      return function () {
        letters.forEach(function (s, i) {
          var t = smoothstep(i * 0.028, 0.5 + i * 0.028, p);
          s.style.transform = 'translate3d(0,' + ((1 - t) * 105).toFixed(1) + '%,0)';
        });
      };
    });
  }

  /* ---------- Boot ---------- */
  safely('theme', initThemeToggle);
  safely('ambient light', initAmbient);
  safely('smooth scroll', initSmoothScroll);
  safely('header', initHeader);
  safely('menu', initMenu);
  safely('scroll spy', initScrollSpy);
  safely('rail', initRail);
  safely('liquid glass', initLiquidGlass);
  safely('quick menu', initPalette);
  safely('split text', initSplitText);
  safely('reveal', initReveal);
  safely('counters', initCounters);
  safely('word light', initWordLight);
  safely('spine', initSpine);
  safely('float windows', initFloatWindows);
  safely('showcase', initShowcase);
  safely('service-level model', initTradeoff);
  safely('lean', initLean);
  safely('magnetic', initMagnetic);
  safely('motion toggle', initMotionToggle);
  safely('motion note', initMotionNote);
  safely('idle animations', initIdleAnimations);
  safely('copy', initCopy);
  safely('year', initYear);
  safely('globe', initGlobe);
  safely('roadmap', initRoadmap);
  safely('yard', initYard);
  safely('prism', initPrism);
  safely('sectors', initSectors);
  safely('signal', initSignal);
  safely('flow', initFlow);
  safely('marquee speed', initMarqueeSpeed);
  safely('panels', initPanels);
  safely('liquid screen', initScreen);
  safely('project cards', initProjectCards);
  safely('sheets', initSheets);
  safely('operations', initOperations);
  safely('unfold', initUnfold);
  safely('route', initRoute);
  safely('stack', initStack);
  safely('chrome tone', initChromeTone);
  safely('giant name', initGiantName);
  if (document.readyState === 'complete') buildAhead(); else window.addEventListener('load', buildAhead);
})();
