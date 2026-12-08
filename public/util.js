/* Kavir Motor — utilities */
(function () {
  'use strict';

  var FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

  function toFa(value) {
    return String(value).replace(/\d/g, function (d) {
      return FA_DIGITS[+d];
    });
  }

  function formatNumber(n) {
    var s = Math.round(Number(n) || 0).toLocaleString('en-US');
    return toFa(s.replace(/,/g, '٬'));
  }

  function formatPrice(n) {
    return formatNumber(n) + ' تومان';
  }

  function shortPrice(n) {
    var v = Number(n) || 0;
    if (v >= 1000000000) return toFa((v / 1000000000).toFixed(2)) + ' میلیارد تومان';
    if (v >= 1000000) return toFa(Math.round(v / 1000000)) + ' میلیون تومان';
    return formatPrice(v);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function el(sel, root) {
    return (root || document).querySelector(sel);
  }

  function els(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function on(target, type, sel, handler) {
    if (typeof sel === 'function') {
      target.addEventListener(type, sel);
      return;
    }
    target.addEventListener(type, function (e) {
      var m = e.target.closest(sel);
      if (m && target.contains(m)) handler(e, m);
    });
  }

  function debounce(fn, wait) {
    var t;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(self, args);
      }, wait || 160);
    };
  }

  function uid(prefix) {
    return (prefix || 'id') + '-' + Math.random().toString(36).slice(2, 8);
  }

  function faDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return iso;
    try {
      return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    } catch (e) {
      return toFa(iso);
    }
  }

  function prefersReduced() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function stars(rating) {
    var out = '';
    var full = Math.round(Number(rating) || 0);
    for (var i = 0; i < 5; i++) {
      out += '<span class="' + (i < full ? 'on' : 'off') + '">' + window.KVIcon('star', 13) + '</span>';
    }
    return out;
  }

  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
  }

  function validPhone(v) {
    return /^0?9\d{9}$/.test(String(v || '').replace(/[\s-]/g, ''));
  }

  window.KV = {
    toFa: toFa,
    formatNumber: formatNumber,
    formatPrice: formatPrice,
    shortPrice: shortPrice,
    esc: esc,
    clamp: clamp,
    el: el,
    els: els,
    on: on,
    debounce: debounce,
    uid: uid,
    faDate: faDate,
    prefersReduced: prefersReduced,
    stars: stars,
    validEmail: validEmail,
    validPhone: validPhone
  };
})();
