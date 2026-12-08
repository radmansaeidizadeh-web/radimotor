/* Kavir Motor — local demo state (front-end only, no backend) */
(function () {
  'use strict';

  /* Demonstration state is kept in memory for the current page. No browser
     storage is used, so the page also works inside sandboxed preview frames
     where persistent storage is blocked. */
  var PREFIX = 'km.demo.';
  var memory = {};

  var canStore = false;

  function read(key, fallback) {
    return key in memory ? memory[key] : fallback;
  }

  function write(key, value) {
    memory[key] = value;
  }

  var D = window.KV_DATA;
  var listeners = [];

  var defaults = {
    products: null,
    reviews: null,
    requests: null,
    content: {
      address: 'نشانی نمایشگاه — جای‌نگهدار قابل ویرایش',
      hours: 'شنبه تا پنجشنبه، ۱۰:۰۰ تا ۲۰:۰۰ — جای‌نگهدار',
      phone: '۰۲۱ — ۰۰۰ ۰۰ ۰۰ (جای‌نگهدار)',
      email: 'info@example.com — جای‌نگهدار',
      intro: D.site.intro,
      story: D.site.about.story
    },
    user: null,
    orders: [],
    newsletter: [],
    preferences: { theme: 'brand', notify: true, reducedMotion: false, compact: false }
  };

  var state = {
    products: read('products', null),
    reviews: read('reviews', null),
    requests: read('requests', null),
    content: read('content', defaults.content),
    cart: read('cart', []),
    favorites: read('favorites', []),
    user: read('user', null),
    orders: read('orders', []),
    newsletter: read('newsletter', []),
    preferences: read('preferences', defaults.preferences)
  };

  if (!Array.isArray(state.products) || !state.products.length) {
    state.products = JSON.parse(JSON.stringify(D.products));
    write('products', state.products);
  }
  if (!Array.isArray(state.reviews) || !state.reviews.length) {
    state.reviews = JSON.parse(JSON.stringify(D.seedReviews));
    write('reviews', state.reviews);
  }
  if (!Array.isArray(state.requests) || !state.requests.length) {
    state.requests = JSON.parse(JSON.stringify(D.seedRequests));
    write('requests', state.requests);
  }

  function emit(type, detail) {
    listeners.forEach(function (fn) {
      try {
        fn(type, detail);
      } catch (e) {
        /* keep other listeners alive */
      }
    });
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (l) {
        return l !== fn;
      });
    };
  }

  var store = {
    data: D,
    storageMode: function () {
      return 'memory';
    },
    subscribe: subscribe,
    emit: emit,

    /* ---------------- products ---------------- */
    products: function () {
      return state.products;
    },
    productById: function (id) {
      return state.products.find(function (p) {
        return p.id === id;
      });
    },
    productBySlug: function (slug) {
      return state.products.find(function (p) {
        return p.slug === slug;
      });
    },
    saveProduct: function (product) {
      var idx = state.products.findIndex(function (p) {
        return p.id === product.id;
      });
      if (idx >= 0) state.products[idx] = Object.assign({}, state.products[idx], product);
      else state.products.unshift(product);
      write('products', state.products);
      emit('products');
    },
    removeProduct: function (id) {
      state.products = state.products.filter(function (p) {
        return p.id !== id;
      });
      state.cart = state.cart.filter(function (l) {
        return l.id !== id;
      });
      write('products', state.products);
      write('cart', state.cart);
      emit('products');
      emit('cart');
    },

    /* ---------------- cart ---------------- */
    cart: function () {
      return state.cart.map(function (line) {
        var p = store.productById(line.id);
        return { line: line, product: p, qty: line.qty, total: p ? p.price * line.qty : 0 };
      }).filter(function (l) {
        return l.product;
      });
    },
    cartCount: function () {
      return state.cart.reduce(function (n, l) {
        return n + l.qty;
      }, 0);
    },
    cartTotal: function () {
      return store.cart().reduce(function (n, l) {
        return n + l.total;
      }, 0);
    },
    addToCart: function (id, qty) {
      var line = state.cart.find(function (l) {
        return l.id === id;
      });
      if (line) line.qty = Math.min(5, line.qty + (qty || 1));
      else state.cart.push({ id: id, qty: qty || 1 });
      write('cart', state.cart);
      emit('cart');
    },
    setQty: function (id, qty) {
      var line = state.cart.find(function (l) {
        return l.id === id;
      });
      if (!line) return;
      line.qty = Math.max(1, Math.min(5, qty));
      write('cart', state.cart);
      emit('cart');
    },
    removeFromCart: function (id) {
      state.cart = state.cart.filter(function (l) {
        return l.id !== id;
      });
      write('cart', state.cart);
      emit('cart');
    },
    clearCart: function () {
      state.cart = [];
      write('cart', state.cart);
      emit('cart');
    },

    /* ---------------- favorites ---------------- */
    favorites: function () {
      return state.favorites.slice();
    },
    isFavorite: function (id) {
      return state.favorites.indexOf(id) >= 0;
    },
    toggleFavorite: function (id) {
      var i = state.favorites.indexOf(id);
      if (i >= 0) state.favorites.splice(i, 1);
      else state.favorites.push(id);
      write('favorites', state.favorites);
      emit('favorites', { id: id, on: i < 0 });
      return i < 0;
    },

    /* ---------------- reviews ---------------- */
    reviews: function (status) {
      var list = state.reviews.slice();
      if (status) list = list.filter(function (r) {
        return r.status === status;
      });
      return list;
    },
    reviewsFor: function (productId) {
      return state.reviews.filter(function (r) {
        return r.productId === productId && r.status === 'approved';
      });
    },
    addReview: function (review) {
      state.reviews.unshift(Object.assign({ id: window.KV.uid('rev'), date: new Date().toISOString().slice(0, 10), status: 'pending', isDemo: true }, review));
      write('reviews', state.reviews);
      emit('reviews');
    },
    updateReview: function (id, patch) {
      var r = state.reviews.find(function (x) {
        return x.id === id;
      });
      if (!r) return;
      Object.assign(r, patch);
      write('reviews', state.reviews);
      emit('reviews');
    },
    removeReview: function (id) {
      state.reviews = state.reviews.filter(function (r) {
        return r.id !== id;
      });
      write('reviews', state.reviews);
      emit('reviews');
    },

    /* ---------------- requests ---------------- */
    requests: function () {
      return state.requests.slice();
    },
    addRequest: function (req) {
      state.requests.unshift(Object.assign({ id: window.KV.uid('req'), date: new Date().toISOString().slice(0, 10), status: 'new' }, req));
      write('requests', state.requests);
      emit('requests');
    },
    updateRequest: function (id, patch) {
      var r = state.requests.find(function (x) {
        return x.id === id;
      });
      if (!r) return;
      Object.assign(r, patch);
      write('requests', state.requests);
      emit('requests');
    },
    removeRequest: function (id) {
      state.requests = state.requests.filter(function (r) {
        return r.id !== id;
      });
      write('requests', state.requests);
      emit('requests');
    },

    /* ---------------- content ---------------- */
    content: function () {
      return state.content;
    },
    saveContent: function (patch) {
      state.content = Object.assign({}, state.content, patch);
      write('content', state.content);
      emit('content');
    },

    /* ---------------- auth (demo only) ---------------- */
    user: function () {
      return state.user;
    },
    login: function (email, password) {
      var accounts = [
        { email: 'demo@kavirmotor.demo', password: 'demo1234', name: 'کاربر نمایشی', role: 'customer' },
        { email: 'admin@kavirmotor.demo', password: 'demo1234', name: 'مدیر نمایشی', role: 'admin' }
      ];
      var found = accounts.find(function (a) {
        return a.email === email.trim().toLowerCase();
      });
      if (!found || found.password !== password) return { ok: false, error: 'ایمیل یا گذرواژهٔ نمایشی درست نیست.' };
      state.user = { name: found.name, email: found.email, role: found.role, demo: true };
      write('user', state.user);
      emit('user');
      return { ok: true, user: state.user };
    },
    register: function (name, email) {
      state.user = { name: name, email: email, role: 'customer', demo: true };
      write('user', state.user);
      emit('user');
      return { ok: true, user: state.user };
    },
    logout: function () {
      state.user = null;
      write('user', null);
      emit('user');
    },

    /* ---------------- orders ---------------- */
    orders: function () {
      return state.orders.slice();
    },
    addOrder: function (order) {
      var id = 'KV-' + Math.floor(1000 + Math.random() * 8999) + '-' + Math.floor(10 + Math.random() * 89);
      var rec = Object.assign({ id: id, ref: id, date: new Date().toISOString(), status: 'ثبت نمایشی' }, order);
      state.orders.unshift(rec);
      write('orders', state.orders);
      emit('orders');
      return rec;
    },

    /* ---------------- newsletter ---------------- */
    subscribeNewsletter: function (email) {
      var e = String(email || '').trim().toLowerCase();
      if (state.newsletter.indexOf(e) >= 0) return { ok: false, error: 'این نشانی پیش‌تر ثبت شده است.' };
      state.newsletter.push(e);
      write('newsletter', state.newsletter);
      return { ok: true };
    },

    /* ---------------- preferences ---------------- */
    preferences: function () {
      return state.preferences;
    },
    savePreferences: function (patch) {
      state.preferences = Object.assign({}, state.preferences, patch);
      write('preferences', state.preferences);
      emit('preferences');
    },

    resetDemoData: function () {
      state.products = JSON.parse(JSON.stringify(D.products));
      state.reviews = JSON.parse(JSON.stringify(D.seedReviews));
      state.requests = JSON.parse(JSON.stringify(D.seedRequests));
      state.cart = [];
      state.favorites = [];
      state.orders = [];
      state.content = Object.assign({}, defaults.content);
      write('products', state.products);
      write('reviews', state.reviews);
      write('requests', state.requests);
      write('cart', state.cart);
      write('favorites', state.favorites);
      write('orders', state.orders);
      write('content', state.content);
      emit('reset');
    }
  };

  window.KVStore = store;
})();
