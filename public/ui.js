/* Kavir Motor — shared UI: header, footer, widget, overlays */
(function () {
  'use strict';

  var S = window.KVStore;
  var D = window.KV_DATA;
  var K = window.KV;
  var I = window.KVIcon;

  var navItems = [
    { label: 'صفحه اصلی', to: '#/', match: '/' },
    { label: 'فروشگاه', to: '#/shop', match: '/shop' },
    { label: 'دسته‌بندی‌ها', to: '#/categories', match: '/categories' },
    { label: 'درباره کویر موتور', to: '#/about', match: '/about' }
  ];

  var currentPath = '/';

  /* ---------------------------------------------------------------- header */

  function headerHTML() {
    return (
      '<div class="shell header-inner">' +
      '<a class="brand" href="index.html" aria-label="کویر موتور — صفحه اصلی">' +
      '<img src="' + D.site.logo + '" alt="لوگوی رسمی کویر موتور" width="292" height="131" />' +
      '<span class="brand-text"><strong>کویر موتور</strong><span>KAVIR MOTOR</span></span>' +
      '</a>' +
      '<span class="badge">نمایشی</span>' +
      '</div>'
    );
  }

  function mountHeader() {
    var host = document.getElementById('site-header');
    if (!host) return;
    host.innerHTML = headerHTML();
    window.addEventListener(
      'scroll',
      function () {
        host.classList.toggle('is-scrolled', window.scrollY > 24);
      },
      { passive: true }
    );
    host.classList.toggle('is-scrolled', window.scrollY > 24);
    updateCounters();
  }

  function toggleMobileNav(open) {
    var mn = document.getElementById('mobile-nav');
    if (!mn) return;
    mn.classList.toggle('is-open', open);
    mn.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle('no-scroll', open);
    var burger = document.querySelector('[data-action="menu"]');
    if (burger) burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      var first = mn.querySelector('a, button');
      if (first) setTimeout(function () { first.focus(); }, 60);
    }
  }

  function setActiveNav(path) {
    currentPath = path;
    var header = document.getElementById('site-header');
    if (!header) return;
    header.querySelectorAll('[data-nav]').forEach(function (a) {
      a.classList.toggle('is-active', a.getAttribute('data-nav') === path);
    });
    header.querySelectorAll('[data-nav-m]').forEach(function (a) {
      a.classList.toggle('is-active', a.getAttribute('data-nav-m') === path);
    });
    positionIndicator();
  }

  function positionIndicator() {
    var nav = document.querySelector('.nav');
    if (!nav) return;
    var ind = nav.querySelector('.nav-indicator');
    var active = nav.querySelector('a.is-active');
    if (!active || window.innerWidth < 1200) {
      ind.classList.remove('is-on');
      return;
    }
    var nr = nav.getBoundingClientRect();
    var ar = active.getBoundingClientRect();
    ind.style.width = ar.width + 'px';
    ind.style.transform = 'translateX(' + (ar.left - nr.left - 5) + 'px)';
    ind.classList.add('is-on');
  }

  function updateCounters() {
    var cart = S.cartCount();
    var favs = S.favorites().length;
    document.querySelectorAll('[data-count]').forEach(function (n) {
      var key = n.getAttribute('data-count');
      var v = key === 'cart' ? cart : favs;
      var prev = Number(n.getAttribute('data-v') || 0);
      n.textContent = K.toFa(v);
      n.classList.toggle('is-on', v > 0);
      if (v > prev) {
        n.classList.add('is-bump');
        setTimeout(function () { n.classList.remove('is-bump'); }, 460);
      }
      n.setAttribute('data-v', v);
    });
  }

  /* ---------------------------------------------------------------- footer */

  function mountFooter() {
    var host = document.getElementById('site-footer');
    if (!host) return;
    host.innerHTML =
      '<div class="shell"><div class="footer-bottom">' +
      '<p>© ' + K.toFa(new Date().getFullYear()) + ' کویر موتور — این صفحه یک نمونهٔ مفهومی و نمایشی است و وب‌سایت رسمی شرکت نیست.</p>' +
      '</div></div>';
  }

  /* ---------------------------------------------------------------- toast */

  function toast(message) {
    var root = document.getElementById('toast-root');
    var node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    root.appendChild(node);
    setTimeout(function () {
      node.classList.add('is-out');
      setTimeout(function () { node.remove(); }, 320);
    }, 2600);
  }

  /* ---------------------------------------------------------------- reveal */

  var revealObserver = null;
  function initReveal() {
    if (revealObserver) revealObserver.disconnect();
    var items = K.els('.reveal:not(.is-in)');
    if (!items.length) return;
    if (!('IntersectionObserver' in window) || K.prefersReduced()) {
      items.forEach(function (i) { i.classList.add('is-in'); });
      return;
    }
    revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add('is-in');
            revealObserver.unobserve(en.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    items.forEach(function (i) { revealObserver.observe(i); });
  }

  /* ---------------------------------------------------------------- search overlay */

  function openSearch() {
    var ov = document.getElementById('search-overlay');
    ov.hidden = false;
    ov.classList.add('is-open');
    ov.innerHTML =
      '<div class="inner">' +
      '<div class="searchbar">' + I('search') +
      '<input type="search" placeholder="نام مدل یا برند را بنویسید…" aria-label="جستجوی محصول" autocomplete="off" />' +
      '</div>' +
      '<div class="search-results" role="listbox" aria-label="نتایج جستجو"></div>' +
      '<p class="note">جستجو روی دادهٔ نمایشی انجام می‌شود. برای بستن، Esc را بزنید.</p>' +
      '</div>';
    var input = ov.querySelector('input');
    var results = ov.querySelector('.search-results');
    var run = function () {
      var q = input.value.trim().toLowerCase();
      if (!q) { results.innerHTML = ''; return; }
      var hits = S.products().filter(function (p) {
        return (p.model + ' ' + p.modelFa + ' ' + p.brandFa + ' ' + p.model).toLowerCase().indexOf(q) >= 0;
      }).slice(0, 6);
      results.innerHTML = hits.length
        ? hits
            .map(function (p) {
              return (
                '<a href="#/product/' + p.slug + '" data-close-search>' +
                '<img src="' + p.image + '" alt="" />' +
                '<span>' + K.esc(p.brandFa) + ' ' + K.esc(p.model) + '</span>' +
                '<small>' + K.shortPrice(p.price) + '</small></a>'
              );
            })
            .join('')
        : '<p class="note">نتیجه‌ای برای این عبارت پیدا نشد.</p>';
    };
    input.addEventListener('input', K.debounce(run, 180));
    setTimeout(function () { input.focus(); }, 40);
    function close() {
      ov.classList.remove('is-open');
      ov.hidden = true;
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', function (e) {
      if (e.target === ov) close();
      if (e.target.closest('[data-close-search]')) close();
    });
  }

  /* ---------------------------------------------------------------- product card */

  function productCard(p) {
    var fav = S.isFavorite(p.id);
    var status = D.availabilityLabel[p.availability] || '';
    var badgeCls = p.availability === 'in-stock' ? 'badge--ok' : p.availability === 'soon' ? 'badge--warn' : 'badge--off';
    return (
      '<article class="product-card reveal">' +
      '<a class="product-media" href="#/product/' + p.slug + '" aria-label="' + K.esc(p.brandFa + ' ' + p.model) + '">' +
      '<img src="' + p.image + '" alt="' + K.esc(p.brandFa + ' ' + p.model) + '" loading="lazy" decoding="async" />' +
      '</a>' +
      '<button class="fav-btn' + (fav ? ' is-on' : '') + '" type="button" data-fav="' + p.id + '" aria-pressed="' + fav + '" aria-label="افزودن به علاقه‌مندی‌ها">' +
      I('heart', 16) +
      '</button>' +
      '<span class="product-tag"><span class="badge ' + badgeCls + '">' + status + '</span></span>' +
      '<div class="product-body">' +
      '<span class="product-brandline">' + K.esc(p.brand) + ' · ' + K.toFa(p.year) + '</span>' +
      '<h3 class="product-name"><a href="#/product/' + p.slug + '">' + K.esc(p.model) + '</a></h3>' +
      '<p class="product-tagline">' + K.esc(p.tagline) + '</p>' +
      '<div class="product-chips"><span>' + K.esc(p.color) + '</span><span>·</span><span>' +
      (D.conditionLabel[p.condition] || '') + '</span></div>' +
      '<div class="product-foot"><div><span class="price">' + K.shortPrice(p.price) + '</span>' +
      (p.oldPrice ? '<span class="price-old">' + K.shortPrice(p.oldPrice) + '</span>' : '') +
      '</div><div class="product-actions">' +
      '<button class="btn btn--primary btn--sm" type="button" data-add="' + p.id + '" aria-label="افزودن ' + K.esc(p.model) + ' به سبد خرید">' + I('cart', 14) + 'افزودن</button>' +
      '<a class="btn btn--ghost btn--sm" href="#/product/' + p.slug + '">مشاهده</a></div></div>' +
      '</div></article>'
    );
  }

  function bindProductActions(root) {
    root.querySelectorAll('[data-add]').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        S.addToCart(btn.getAttribute('data-add'));
        toast('به سبد خرید نمایشی اضافه شد.');
      });
    });
    root.querySelectorAll('[data-fav]').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var id = btn.getAttribute('data-fav');
        var on = S.toggleFavorite(id);
        btn.classList.toggle('is-on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        toast(on ? 'به علاقه‌مندی‌ها اضافه شد.' : 'از علاقه‌مندی‌ها حذف شد.');
      });
    });
  }

  /* ---------------------------------------------------------------- modal */

  var modalEl = null;
  function modal(html, opts) {
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.className = 'modal';
      modalEl.setAttribute('role', 'dialog');
      modalEl.setAttribute('aria-modal', 'true');
      document.body.appendChild(modalEl);
      modalEl.addEventListener('click', function (e) {
        if (e.target === modalEl || e.target.closest('[data-modal-close]')) closeModal();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modalEl.classList.contains('is-open')) closeModal();
      });
    }
    modalEl.innerHTML = '<div class="modal-card">' + html + '</div>';
    modalEl.classList.add('is-open');
    document.body.classList.add('no-scroll');
    if (opts && opts.onOpen) opts.onOpen(modalEl);
  }
  function closeModal() {
    if (!modalEl) return;
    modalEl.classList.remove('is-open');
    document.body.classList.remove('no-scroll');
  }

  /* ---------------------------------------------------------------- chat widget */

  var CHAT_QUESTIONS = [
    'چگونه موتورسیکلت مورد نظرم را پیدا کنم؟',
    'چطور محصولات را به علاقه‌مندی‌ها اضافه کنم؟',
    'اطلاعات محصولات را از کجا ببینم؟',
    'اطلاعات نمایشگاه‌ها کجاست؟',
    'سبد خرید آزمایشی چطور کار می‌کند؟'
  ];

  var ANSWERS = [
    ['پیدا کردن موتورسیکلت', 'از صفحهٔ «فروشگاه» استفاده کنید: جستجو، فیلتر برند، دسته‌بندی، سال، رنگ و بازهٔ قیمت نمایشی در همان صفحه در دسترس است و نتیجه بلافاصله به‌روز می‌شود.'],
    ['علاقه‌مندی', 'روی هر کارت محصول یا صفحهٔ جزئیات، دکمهٔ قلب را بزنید. فهرست علاقه‌مندی‌ها در صفحهٔ «علاقه‌مندی‌ها» و شمارندهٔ هدر نمایش داده می‌شود.'],
    ['اطلاعات محصول', 'هر محصول یک صفحهٔ اختصاصی با گالری تصاویر و چهار زبانهٔ «معرفی محصول»، «تصاویر»، «اطلاعات کلی» و «نظرات» دارد. مشخصات فنی این نسخه نمایشی است و باید با اطلاعات رسمی سازنده جایگزین شود.'],
    ['اطلاعات نمایشگاه', 'نشانی، ساعات کاری و راه‌های تماس در پایین همهٔ صفحه‌ها و در صفحهٔ «درباره کویر موتور» آمده است. این اطلاعات در این نسخه جای‌نگهدار و قابل ویرایش است.'],
    ['سبد خرید', 'صفحهٔ سبد خرید یک صفحهٔ کامل است: تعداد را تغییر دهید، آیتم حذف کنید و سپس از دکمهٔ «ادامهٔ فرآیند نمایشی» به تسویه‌حساب بروید. هیچ پرداخت واقعی انجام نمی‌شود.']
  ];

  function mountChat() {
    /* در این نسخه فقط صحنهٔ اول نمایش داده می‌شود؛ ویجت گفتگو حذف شده است. */
  }

  function initDemoBar() {
    var bar = document.getElementById('demo-bar');
    var close = document.getElementById('demo-bar-close');
    if (close) {
      close.addEventListener('click', function () {
        bar.hidden = true;
      });
    }
  }

  window.KVUI = {
    mountHeader: mountHeader,
    mountFooter: mountFooter,
    setActiveNav: setActiveNav,
    positionIndicator: positionIndicator,
    updateCounters: updateCounters,
    toast: toast,
    initReveal: initReveal,
    productCard: productCard,
    bindProductActions: bindProductActions,
    modal: modal,
    closeModal: closeModal,
    mountChat: mountChat,
    initDemoBar: initDemoBar,
    toggleMobileNav: toggleMobileNav
  };
})();
