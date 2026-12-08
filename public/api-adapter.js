/* RAMIR MOTOR — bridge between the existing storefront and the D1 API.
   It never changes layout or styling: it only hydrates the data the
   storefront already reads, mirrors user actions to the server and exposes
   the real authentication / administration calls used by app.js. */
(function () {
  'use strict';

  var API = '/api';
  var KEYS = {
    products: 'ramir.products.v1',
    reviews: 'ramir.reviews.v1',
    content: 'ramir.content.v1',
    cart: 'ramir.cart.v1',
    favorites: 'ramir.favorites.v1',
    orders: 'ramir.orders.v1',
    requests: 'ramir.requests.v1',
    user: 'ramir.user.v1',
    session: 'ramir.session.v1'
  };

  var authenticated = false;
  var mirroredOrders = {};
  var mirroredReviews = {};
  var mirroredRequests = {};

  function rawSync(method, path) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open(method, API + path, false);
      xhr.withCredentials = true;
      xhr.send(null);
      var body = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch (error) {
        body = null;
      }
      return { status: xhr.status, body: body };
    } catch (error) {
      return { status: 0, body: null };
    }
  }

  function requestAsync(method, path, body, headers) {
    try {
      return fetch(API + path, {
        method: method,
        credentials: 'same-origin',
        headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}),
        body: body === undefined ? undefined : JSON.stringify(body)
      }).catch(function () {
        return null;
      });
    } catch (error) {
      return null;
    }
  }

  function api(method, path, body) {
    return requestAsync(method, path, body).then(function (response) {
      if (!response) {
        throw new Error('ارتباط با سرور برقرار نشد. اتصال اینترنت یا وضعیت سرور را بررسی کنید.');
      }
      return response
        .json()
        .catch(function () {
          return null;
        })
        .then(function (payload) {
          if (!response.ok || !payload || payload.ok === false) {
            var message =
              payload && payload.error && payload.error.message
                ? payload.error.message
                : response.status === 401
                  ? 'برای این کار باید وارد حساب خود شوید.'
                  : response.status === 403
                    ? 'دسترسی لازم برای این عملیات را ندارید.'
                    : 'خطای سرور رخ داد. دوباره تلاش کنید.';
            var error = new Error(message);
            error.status = response.status;
            throw error;
          }
          return payload.data;
        });
    });
  }

  function readKey(key) {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null');
    } catch (error) {
      return null;
    }
  }

  function writeKey(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* storage can be blocked in sandboxed frames; the site keeps working */
    }
  }

  function removeKey(key) {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      /* ignore */
    }
  }

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100);
  }

  function toSession(user) {
    if (!user || !user.email) return null;
    return {
      name: user.name || user.email,
      email: user.email,
      role: user.role === 'admin' ? 'admin' : 'rider'
    };
  }

  function storeSession(user) {
    var session = toSession(user);
    if (!session) {
      removeKey(KEYS.session);
      removeKey(KEYS.user);
      authenticated = false;
      return null;
    }
    writeKey(KEYS.session, session);
    writeKey(KEYS.user, {
      name: session.name,
      email: session.email,
      firstName: user.firstName || '',
      lastName: user.lastName || ''
    });
    authenticated = true;
    return session;
  }

  function hydrateOrders() {
    return api('GET', '/orders')
      .then(function (data) {
        var orders = data && Array.isArray(data.orders) ? data.orders : [];
        writeKey(KEYS.orders, orders);
        return orders;
      })
      .catch(function () {
        return [];
      });
  }

  function hydrateCartAndFavorites() {
    return api('GET', '/cart')
      .then(function (data) {
        if (data && Array.isArray(data.items)) {
          writeKey(
            KEYS.cart,
            data.items.map(function (item) {
              return { productId: item.productId, qty: item.qty };
            })
          );
        }
      })
      .catch(function () {})
      .then(function () {
        return api('GET', '/favorites');
      })
      .then(function (data) {
        if (data && Array.isArray(data.productIds)) writeKey(KEYS.favorites, data.productIds);
      })
      .catch(function () {});
  }

  function productPayload(source) {
    var availability = source.availability || 'Available';
    var stock = Number(source.stock);
    return {
      slug: source.slug || slugify((source.brand || '') + ' ' + (source.model || '')),
      brand: String(source.brand || '').trim(),
      brandSlug: source.brandSlug || slugify(source.brand || ''),
      model: String(source.model || '').trim(),
      year: Number(source.year) || new Date().getFullYear(),
      category: source.category || 'sport',
      price: Math.max(0, Math.round(Number(source.price) || 0)),
      stock: Number.isFinite(stock) ? Math.max(0, Math.round(stock)) : availability === 'Sold' ? 0 : 1,
      condition: source.condition || 'New',
      color: String(source.color || '').trim() || '—',
      colorGroup: source.colorGroup || 'Black',
      availability: availability,
      images: Array.isArray(source.images) ? source.images.slice(0, 10) : [],
      description: String(source.description || ''),
      highlights: Array.isArray(source.highlights) ? source.highlights.slice(0, 12) : [],
      featured: Boolean(source.featured),
      ref: String(source.ref || '').trim()
    };
  }

  function listAdminProducts() {
    return api('GET', '/admin/products').then(function (data) {
      return (data && data.products) || [];
    });
  }

  /* ---------- hydrate the storefront from D1 before it boots ---------- */
  var bootstrap = rawSync('GET', '/bootstrap');
  if (bootstrap.body && bootstrap.body.ok && bootstrap.body.data) {
    writeKey(KEYS.products, bootstrap.body.data.products);
    writeKey(KEYS.reviews, bootstrap.body.data.reviews);
    writeKey(KEYS.content, bootstrap.body.data.content);
  }

  var me = rawSync('GET', '/auth/me');
  if (me.status === 200 && me.body && me.body.ok && me.body.data && me.body.data.user) {
    storeSession(me.body.data.user);
  } else if (me.status === 401) {
    authenticated = false;
    removeKey(KEYS.session);
  }

  /* ---------- mirror storefront actions to the server ---------- */
  function markMirrored(store, list) {
    for (var i = 0; i < list.length; i += 1) store[list[i]] = true;
  }

  function syncCart(value) {
    var items = Array.isArray(value) ? value : [];
    requestAsync('PUT', '/cart', {
      items: items
        .filter(function (line) {
          return line && line.productId;
        })
        .map(function (line) {
          return { productId: line.productId, qty: Math.max(1, Math.min(20, Number(line.qty) || 1)) };
        })
    });
  }

  function syncFavorites(value) {
    var ids = Array.isArray(value)
      ? value.filter(function (id) {
          return typeof id === 'string';
        })
      : [];
    requestAsync('PUT', '/favorites', { productIds: ids });
  }

  function syncOrders(value) {
    if (!Array.isArray(value)) return;
    for (var i = 0; i < value.length; i += 1) {
      var order = value[i];
      if (!order || !order.reference || mirroredOrders[order.reference]) continue;
      mirroredOrders[order.reference] = true;
      var items = (order.lines || []).map(function (line) {
        return { productId: line.productId, qty: Math.max(1, Math.min(20, Number(line.qty) || 1)) };
      });
      if (!items.length) continue;
      requestAsync('POST', '/orders', { items: items, plan: order.plan }, { 'Idempotency-Key': order.reference });
    }
  }

  function syncReviews(value) {
    if (!Array.isArray(value)) return;
    for (var i = 0; i < value.length; i += 1) {
      var review = value[i];
      if (!review || !review.id || mirroredReviews[review.id]) continue;
      mirroredReviews[review.id] = true;
      if (!review.productId || !review.text) continue;
      var product = null;
      var products = readKey(KEYS.products) || [];
      for (var p = 0; p < products.length; p += 1) {
        if (products[p].id === review.productId) {
          product = products[p];
          break;
        }
      }
      if (!product) continue;
      requestAsync('POST', '/products/' + encodeURIComponent(product.slug || product.id) + '/reviews', {
        rating: Math.max(1, Math.min(5, Number(review.rating) || 5)),
        text: String(review.text).slice(0, 2000),
        author: String(review.author || '').slice(0, 60) || undefined
      });
    }
  }

  function syncRequests(value) {
    if (!Array.isArray(value)) return;
    for (var i = 0; i < value.length; i += 1) {
      var item = value[i];
      if (!item || !item.id || mirroredRequests[item.id]) continue;
      mirroredRequests[item.id] = true;
      if (!item.email || !item.subject) continue;
      requestAsync('POST', '/requests', {
        name: String(item.name || 'کاربر').slice(0, 80),
        email: String(item.email),
        phone: String(item.phone || '').slice(0, 30),
        subject: String(item.subject).slice(0, 120),
        message: String(item.message || '').slice(0, 4000) || 'بدون توضیح'
      });
    }
  }

  var timers = {};
  function schedule(key, raw) {
    if (!authenticated) return;
    if (timers[key]) clearTimeout(timers[key]);
    timers[key] = setTimeout(function () {
      var value = null;
      try {
        value = JSON.parse(raw);
      } catch (error) {
        return;
      }
      if (key === KEYS.cart) syncCart(value);
      else if (key === KEYS.favorites) syncFavorites(value);
      else if (key === KEYS.orders) syncOrders(value);
      else if (key === KEYS.reviews) syncReviews(value);
      else if (key === KEYS.requests) syncRequests(value);
    }, 350);
  }

  var originalSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    originalSetItem.call(this, key, value);
    if (this !== window.localStorage) return;
    if (key === KEYS.cart || key === KEYS.favorites || key === KEYS.orders || key === KEYS.reviews || key === KEYS.requests) {
      schedule(key, value);
    }
  };

  window.RAMIR_API = {
    base: API,
    isAuthenticated: function () {
      return authenticated;
    },
    login: function (email, password) {
      return api('POST', '/auth/login', { email: email, password: password }).then(function (data) {
        var session = storeSession(data.user);
        mirroredOrders = {};
        mirroredReviews = {};
        mirroredRequests = {};
        return hydrateOrders().then(function (orders) {
          return hydrateCartAndFavorites().then(function () {
            return { session: session, user: data.user, orderList: orders };
          });
        });
      });
    },
    register: function (name, email, password) {
      return api('POST', '/auth/register', { name: name, email: email, password: password }).then(function (data) {
        var session = storeSession(data.user);
        return { session: session, user: data.user };
      });
    },
    logout: function () {
      return api('POST', '/auth/logout')
        .catch(function () {})
        .then(function () {
          authenticated = false;
          removeKey(KEYS.session);
          removeKey(KEYS.user);
        });
    },
    me: function () {
      return api('GET', '/auth/me').then(function (data) {
        return data.user;
      });
    },
    refreshProducts: function () {
      return api('GET', '/products?limit=100').then(function (data) {
        return (data && data.products) || [];
      });
    },
    orders: function () {
      return api('GET', '/orders').then(function (data) {
        return (data && data.orders) || [];
      });
    },
    admin: {
      stats: function () {
        return api('GET', '/admin/stats');
      },
      products: {
        list: listAdminProducts,
        create: function (product) {
          return api('POST', '/admin/products', productPayload(product)).then(listAdminProducts);
        },
        update: function (id, patch) {
          return api('PATCH', '/admin/products/' + encodeURIComponent(id), productPayload(patch)).then(listAdminProducts);
        },
        remove: function (id) {
          return api('DELETE', '/admin/products/' + encodeURIComponent(id)).then(listAdminProducts);
        }
      },
      orders: {
        list: function () {
          return api('GET', '/admin/orders').then(function (data) {
            return (data && data.orders) || [];
          });
        },
        status: function (id, status) {
          return api('PATCH', '/admin/orders/' + encodeURIComponent(id), { status: status });
        }
      },
      users: {
        list: function () {
          return api('GET', '/admin/users').then(function (data) {
            return (data && data.users) || [];
          });
        },
        update: function (id, patch) {
          return api('PATCH', '/admin/users/' + encodeURIComponent(id), patch);
        }
      },
      reviews: {
        list: function () {
          return api('GET', '/admin/reviews').then(function (data) {
            return (data && data.reviews) || [];
          });
        },
        status: function (id, status) {
          return api('PATCH', '/admin/reviews/' + encodeURIComponent(id), { status: status });
        },
        reply: function (id, reply) {
          return api('PATCH', '/admin/reviews/' + encodeURIComponent(id) + '/reply', { reply: reply });
        },
        remove: function (id) {
          return api('DELETE', '/admin/reviews/' + encodeURIComponent(id));
        }
      },
      requests: {
        list: function () {
          return api('GET', '/admin/requests').then(function (data) {
            var rows = (data && data.requests) || [];
            return rows.map(function (row) {
              return {
                id: row.id,
                name: row.name || '',
                email: row.email || '',
                subject: row.subject || '',
                message: row.message || '',
                status: row.status || 'new',
                notes: row.notes || '',
                date: String(row.created_at || '').slice(0, 10)
              };
            });
          });
        },
        status: function (id, status) {
          return api('PATCH', '/admin/requests/' + encodeURIComponent(id), { status: status });
        },
        notes: function (id, notes) {
          return api('PATCH', '/admin/requests/' + encodeURIComponent(id) + '/notes', { notes: notes });
        }
      },
      content: {
        update: function (key, value) {
          return api('PUT', '/admin/content', { key: key, value: value });
        }
      }
    }
  };
})();
