/* Kavir Motor — تنها صفحهٔ سایت: صحنهٔ سینمایی موتورسیکلت‌ها */
(function () {
  'use strict';

  var D = window.KV_DATA;
  var K = window.KV;
  var I = window.KVIcon;

  var AUTO_MS = 3000;
  var hero = { index: 0, timer: null, paused: false, bound: false };

  function bikes() {
    return D.heroBikes;
  }

  function startIndex() {
    var i = typeof D.startIndex === 'number' ? D.startIndex : 0;
    return i >= 0 && i < bikes().length ? i : 0;
  }

  function heroHTML() {
    var first = bikes()[startIndex()];
    return (
      '<section class="hero" id="hero" aria-roledescription="اسلایدر" aria-label="نمایشگاه سینمایی موتورسیکلت">' +
      '<div class="hero-bg" aria-hidden="true">' +
      Object.keys(D.palettes)
        .map(function (k) {
          return '<div class="theme-layer" data-k="' + k + '"></div>';
        })
        .join('') +
      '</div>' +
      '<div class="hero-grid-lines" aria-hidden="true"></div>' +
      '<div class="hero-word" aria-hidden="true" id="hero-word">' + K.esc(first.model) + '</div>' +
      '<div class="shell hero-shell">' +
      '<h1 class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">کویر موتور — نمایشگاه سینمایی موتورسیکلت</h1>' +
      '<div class="hero-inner">' +
      '<div class="hero-copy" id="hero-copy">' +
      '<span class="hero-badge"><i></i><span id="hero-accent-label">' + K.esc(first.accentLabel) + '</span></span>' +
      '<div class="hero-meta"><span class="hero-brandline" id="hero-brand">' + K.esc(first.brand) + '</span>' +
      '<span class="badge">نمایشی</span></div>' +
      '<h2 class="hero-title" id="hero-title">' + K.esc(first.model) +
      '<span class="fa" id="hero-title-fa">' + K.esc(first.tagline) + '</span></h2>' +
      '<p class="hero-tagline" id="hero-tagline">' + K.esc(first.intro) + '</p>' +
      '<div class="hero-stats" id="hero-stats">' + statsHTML(first) + '</div>' +
      '<div class="hero-cta">' +
      '<button class="btn btn--primary" type="button" data-hero="details" id="hero-cta-primary">مشاهدهٔ این موتورسیکلت' + I('arrowLeft') + '</button>' +
      '<div class="hero-arrows">' +
      '<button class="hero-arrow" type="button" data-hero="prev" aria-label="موتورسیکلت قبلی">' + I('chevronRight') + '</button>' +
      '<button class="hero-arrow" type="button" data-hero="next" aria-label="موتورسیکلت بعدی">' + I('chevronLeft') + '</button>' +
      '</div></div></div>' +
      '<div class="hero-stage" id="hero-stage">' +
      bikes()
        .map(function (b, i) {
          return (
            '<figure class="hero-bike' + (i === startIndex() ? ' is-active' : '') + '" data-bike="' + b.id + '" data-i="' + i + '">' +
            '<img src="' + b.image + '" alt="' + K.esc(b.brandFa + ' ' + b.model) + '" ' +
            (i === startIndex() ? 'fetchpriority="high"' : 'loading="lazy"') + ' decoding="async" draggable="false" /></figure>'
          );
        })
        .join('') +
      '<div class="hero-floor" aria-hidden="true"></div>' +
      '</div></div>' +
      '<div class="shell hero-select">' +
      '<div class="hero-select-head"><span class="dot"></span><span>انتخاب موتورسیکلت</span>' +
      '<span class="auto"><span id="hero-auto-label">تعویض خودکار هر ۳ ثانیه</span>' +
      '<button type="button" data-hero="pause" id="hero-pause">توقف</button></span></div>' +
      '<div class="bike-picker" role="tablist" aria-label="موتورسیکلت‌های نمایشگاه">' +
      bikes()
        .map(function (b, i) {
          return (
            '<button class="bike-pick' + (i === startIndex() ? ' is-active' : '') + '" type="button" role="tab" ' +
            'aria-selected="' + (i === startIndex()) + '" data-pick="' + i + '" aria-label="' + K.esc(b.brandFa + ' ' + b.model) + '">' +
            '<span class="bike-pick-thumb"><img src="' + b.image + '" alt="" loading="lazy" /></span>' +
            '<span class="bike-pick-text"><span class="bike-pick-brand">' + K.esc(b.brand) + '</span>' +
            '<span class="bike-pick-model">' + K.esc(b.model) + '</span></span>' +
            '<span class="bike-pick-progress"><span></span></span></button>'
          );
        })
        .join('') +
      '</div></div>' +
      '</section>'
    );
  }

  function statsHTML(b) {
    return (
      '<span class="hero-stat"><b>' + K.esc(b.brandFa) + '</b> برند</span>' +
      '<span class="hero-stat"><b>' + K.esc(b.tagline) + '</b> خانواده</span>' +
      '<span class="hero-stat"><b>' + K.esc(b.accentLabel) + '</b> رنگ نمایشی</span>'
    );
  }

  function layoutStage(activeIndex) {
    var stage = document.getElementById('hero-stage');
    if (!stage) return;
    var list = bikes();
    var n = list.length;
    var sw = stage.getBoundingClientRect().width;
    var step = sw < 420 ? 58 : sw < 600 ? 54 : 46;
    stage.querySelectorAll('.hero-bike').forEach(function (node) {
      var i = Number(node.getAttribute('data-i'));
      var d = i - activeIndex;
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      var a = Math.abs(d);
      var scale = a === 0 ? 1 : a === 1 ? 0.58 : 0.4;
      var opacity = a === 0 ? 1 : a === 1 ? 0.62 : 0.2;
      node.style.setProperty('--tx', (d * step) + '%');
      node.style.setProperty('--ty', (a === 0 ? 0 : a === 1 ? 3 : 6) + '%');
      node.style.setProperty('--s', String(scale));
      node.style.setProperty('--o', String(opacity));
      node.style.setProperty('--blur', a === 0 ? '0px' : a === 1 ? '1.5px' : '4px');
      node.style.setProperty('--z', String(10 - a));
      node.classList.toggle('is-active', d === 0);
      node.setAttribute('aria-hidden', d === 0 ? 'false' : 'true');
      node.setAttribute('tabindex', d === 0 ? '-1' : '0');
    });
  }

  function applyBike(i, dir) {
    var list = bikes();
    var bike = list[i];
    var stage = document.getElementById('hero-stage');
    if (!stage || !bike) return;

    layoutStage(i);

    var rootEl = document.getElementById('km-hero') || document.documentElement;
    rootEl.dataset.theme = bike.theme;
    document.querySelectorAll('.theme-layer').forEach(function (l) {
      l.classList.toggle('is-on', l.getAttribute('data-k') === bike.theme);
    });

    var word = document.getElementById('hero-word');
    if (word) {
      word.style.opacity = '0';
      word.style.transform = 'translateX(-50%) translateY(' + (dir >= 0 ? '14px' : '-14px') + ')';
      setTimeout(function () {
        word.textContent = bike.model;
        word.style.opacity = '1';
        word.style.transform = 'translateX(-50%)';
      }, 220);
    }

    var copy = document.getElementById('hero-copy');
    if (copy) {
      copy.classList.add('is-fading');
      setTimeout(function () {
        var set = function (id, html) {
          var n = document.getElementById(id);
          if (n) n.innerHTML = html;
        };
        set('hero-brand', K.esc(bike.brand));
        set('hero-accent-label', K.esc(bike.accentLabel));
        set('hero-title', K.esc(bike.model) + '<span class="fa" id="hero-title-fa">' + K.esc(bike.tagline) + '</span>');
        set('hero-tagline', K.esc(bike.intro));
        set('hero-stats', statsHTML(bike));
        copy.classList.remove('is-fading');
      }, 260);
    }

    document.querySelectorAll('[data-pick]').forEach(function (b) {
      var on = Number(b.getAttribute('data-pick')) === i;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      var bar = b.querySelector('.bike-pick-progress span');
      if (bar) {
        if (on) {
          bar.style.transition = 'none';
          bar.style.width = '0%';
          void bar.offsetWidth;
          bar.style.transition = 'width ' + AUTO_MS + 'ms linear';
          bar.style.width = '100%';
        } else {
          bar.style.transition = 'width .3s ease';
          bar.style.width = '0%';
        }
      }
    });

    hero.index = i;
    restartTimer();
  }

  function select(i, dir) {
    var list = bikes();
    var next = ((i % list.length) + list.length) % list.length;
    var direction = dir != null ? dir : next > hero.index ? 1 : -1;
    applyBike(next, direction);
  }

  function restartTimer() {
    clearInterval(hero.timer);
    if (hero.paused) return;
    hero.timer = setInterval(function () {
      if (document.hidden) return;
      select(hero.index + 1, 1);
    }, AUTO_MS);
  }

  function setPaused(p) {
    hero.paused = p;
    var btn = document.getElementById('hero-pause');
    if (btn) btn.textContent = p ? 'ادامه' : 'توقف';
    var label = document.getElementById('hero-auto-label');
    if (label) label.textContent = p ? 'تعویض خودکار متوقف شد' : 'تعویض خودکار هر ۳ ثانیه';
    if (p) {
      clearInterval(hero.timer);
      var bar = document.querySelector('.bike-pick.is-active .bike-pick-progress span');
      if (bar) {
        var w = bar.getBoundingClientRect().width;
        bar.style.transition = 'none';
        bar.style.width = w + 'px';
      }
    } else {
      applyBike(hero.index, 1);
    }
  }

  function details() {
    var bike = bikes()[hero.index];
    if (!bike || !window.KVUI) return;
    window.KVUI.modal(
      '<div class="modal-head"><h3>' + K.esc(bike.brandFa + ' ' + bike.model) + '</h3>' +
      '<button class="icon-btn" type="button" data-modal-close aria-label="بستن">' + I('x') + '</button></div>' +
      '<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">' +
      '<img src="' + bike.image + '" alt="' + K.esc(bike.brandFa + ' ' + bike.model) + '" style="width:min(340px,60%);height:auto" />' +
      '<div style="flex:1;min-width:200px">' +
      '<p style="font-size:13px;line-height:2;color:var(--bone-muted)">' + K.esc(bike.intro) + '</p>' +
      '<ul class="hero-stats" style="margin-top:14px">' + statsHTML(bike) + '</ul>' +
      '<p class="note" style="margin-top:14px">این کارت یک نمایش مفهومی است؛ هیچ مشخصات فنی تأییدشدهٔ سازنده، قیمت واقعی یا سفارش واقعی در آن وجود ندارد.</p>' +
      '</div></div>'
    );
  }

  function bindHero() {
    var section = document.getElementById('hero');
    if (!section) return;

    section.addEventListener('click', function (e) {
      var side = e.target.closest('[data-bike]');
      if (side && !side.classList.contains('is-active')) {
        select(Number(side.getAttribute('data-i')), 1);
        return;
      }
      var pick = e.target.closest('[data-pick]');
      if (pick) {
        var i = Number(pick.getAttribute('data-pick'));
        if (i !== hero.index) select(i, i > hero.index ? 1 : -1);
        return;
      }
      var act = e.target.closest('[data-hero]');
      if (!act) return;
      var kind = act.getAttribute('data-hero');
      if (kind === 'next') select(hero.index + 1, 1);
      if (kind === 'prev') select(hero.index - 1, -1);
      if (kind === 'pause') setPaused(!hero.paused);
      if (kind === 'details') details();
    });

    var stage = document.getElementById('hero-stage');
    if (!hero.resizeBound) {
      window.addEventListener('resize', K.debounce(function () {
        if (document.getElementById('hero-stage')) layoutStage(hero.index);
      }, 150));
      hero.resizeBound = true;
    }

    var sx = null;
    stage.addEventListener('touchstart', function (e) {
      sx = e.touches[0].clientX;
    }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      if (sx == null) return;
      var dx = e.changedTouches[0].clientX - sx;
      sx = null;
      if (Math.abs(dx) > 42) select(hero.index + (dx > 0 ? 1 : -1), dx > 0 ? 1 : -1);
    });

    var picker = section.querySelector('.hero-select');
    picker.addEventListener('mouseenter', function () {
      clearInterval(hero.timer);
    });
    picker.addEventListener('mouseleave', function () {
      if (!hero.paused) restartTimer();
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !hero.paused) restartTimer();
    });

    if (!hero.bound) {
      document.addEventListener('keydown', function (e) {
        if (!document.getElementById('hero')) return;
        if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          select(hero.index + (e.key === 'ArrowLeft' ? 1 : -1), e.key === 'ArrowLeft' ? 1 : -1);
        }
      });
      hero.bound = true;
    }

    applyBike(startIndex(), 1);
    setPaused(false);
  }

  function mount(root) {
    root.innerHTML = heroHTML();
    bindHero();
  }

  function unmount() {
    clearInterval(hero.timer);
  }

  window.KVHome = { mount: mount, unmount: unmount };
})();
