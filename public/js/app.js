/* Kettle & Crumb – shared front-end core (loaded on every page):
   api(), Auth, Cart, Favs, toast(), modals, header/footer, theme, notifications, realtime, form helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Pakistani Rupees – whole rupees with thousands separators, e.g. Rs 1,250
// Readable payment text, e.g. "Card · JazzCash"
const PAY_NAME = { cash: 'Cash', card: 'Card', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', bank_transfer: 'Bank Transfer' };
const payText = (o) => (o.payment_method === 'card' ? `Card · ${PAY_NAME[o.payment_channel] || ''}` : PAY_NAME[o.payment_method] || o.payment_method);
const money = (n) => 'Rs ' + Math.round(Number(n || 0)).toLocaleString('en-PK');
const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDateTime = (d) => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const stars = (n) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/');
const qs = (k) => new URLSearchParams(location.search).get(k);
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } } };

/* ---- Auth ---- */
const Auth = {
  token: () => store.get('kc_token'),
  user() { try { return JSON.parse(store.get('kc_user') || 'null'); } catch (e) { return null; } },
  save(token, user) { store.set('kc_token', token); store.set('kc_user', JSON.stringify(user)); },
  setUser(user) { store.set('kc_user', JSON.stringify(user)); },
  clear() { store.del('kc_token'); store.del('kc_user'); },
  isStaff() { const u = Auth.user(); return !!u && (u.role === 'staff' || u.role === 'admin'); },
  require() { if (Auth.token()) return true; location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search); return false; },
  logout() { Auth.clear(); location.href = '/'; },
  async refresh() { if (!Auth.token()) return; try { const r = await api('/auth/me'); Auth.setUser(r.user); } catch (e) { /* 401 clears the session */ } },
};

/* ---- API ---- */
async function api(path, { method = 'GET', body, form, raw } = {}) {
  const headers = {};
  const t = Auth.token();
  if (t) headers.Authorization = 'Bearer ' + t;
  let payload;
  if (form) payload = form; else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch('/api' + path, { method, headers, body: payload }); } catch (e) { throw new Error('Cannot reach the server. Check your connection and try again.'); }
  if (raw && res.ok) return res;
  let data = null;
  if ((res.headers.get('content-type') || '').includes('json')) data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && t) { Auth.clear(); if (document.body.dataset.auth) Auth.require(); }
    const err = new Error((data && data.message) || 'Something went wrong. Please try again.');
    err.status = res.status; err.errors = (data && data.errors) || {};
    throw err;
  }
  return data;
}

/* ---- Toast & modal ---- */
function toast(msg, type = 'info', ms = 3800) {
  let root = $('#toast-root');
  if (!root) { root = document.createElement('div'); root.id = 'toast-root'; root.setAttribute('aria-live', 'polite'); document.body.appendChild(root); }
  const el = document.createElement('div');
  el.className = 'toast ' + type; el.setAttribute('role', 'status');
  el.innerHTML = `<span>${type === 'success' ? '✔' : type === 'error' ? '⚠' : 'ℹ'}</span><span>${esc(msg)}</span>`;
  root.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, ms);
}
function openModal(html, { onClose } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); if (onClose) onClose(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  const first = $('input,select,textarea,button', back); if (first) first.focus();
  return { el: $('.modal', back), close };
}
function confirmBox({ title = 'Are you sure?', message = '', confirmText = 'Confirm', danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const m = openModal(`<h3>${esc(title)}</h3><p class="muted">${esc(message)}</p>
      <div class="row" style="justify-content:flex-end"><button class="btn btn-ghost" data-no>Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${esc(confirmText)}</button></div>`, { onClose: () => { if (!answered) resolve(false); } });
    $('[data-no]', m.el).onclick = () => m.close();
    $('[data-yes]', m.el).onclick = () => { answered = true; resolve(true); m.close(); };
  });
}

/* ---- Cart (kept in localStorage; the server re-prices everything at checkout) ---- */
const Cart = {
  _get() { try { const c = JSON.parse(store.get('kc_cart')); if (Array.isArray(c)) return c; } catch (e) { /* ignore */ } return []; },
  _set(items) { store.set('kc_cart', JSON.stringify(items)); Cart.badge(); document.dispatchEvent(new CustomEvent('cart:change')); },
  items() { return Cart._get(); },
  add(item, qty = 1, combo = false) {
    const items = Cart._get();
    const ex = items.find((i) => i.id === item.id);
    if (ex) { ex.qty = Math.min(20, ex.qty + qty); ex.combo = ex.combo || combo; }
    else items.push({ id: item.id, name: item.name, price: item.final_price ?? item.price, emoji: item.emoji, image_url: item.image_url, category_id: item.category_id, is_veg: item.is_veg, qty, combo });
    Cart._set(items);
  },
  setQty(id, qty) { Cart._set(Cart._get().map((i) => (i.id === id ? { ...i, qty: Math.max(1, Math.min(20, qty)) } : i))); },
  remove(id) { Cart._set(Cart._get().filter((i) => i.id !== id)); },
  clear() { Cart._set([]); },
  replace(items) { Cart._set(items); },
  count() { return Cart._get().reduce((s, i) => s + i.qty, 0); },
  badge(bump) { const n = Cart.count(); $$('.cart-count').forEach((el) => { el.textContent = n; el.classList.toggle('hidden', n === 0); }); if (bump) { const l = $('.cart-link'); if (l) { l.classList.remove('bump'); void l.offsetWidth; l.classList.add('bump'); } } },
};

/* ---- Favorites ---- */
const Favs = {
  ids: new Set(), loaded: null,
  load() { if (!Auth.token()) return Promise.resolve(); if (!Favs.loaded) Favs.loaded = api('/favorites').then((r) => { Favs.ids = new Set(r.ids); }).catch(() => {}); return Favs.loaded; },
  has: (id) => Favs.ids.has(id),
};

/* ---- Item rendering ---- */
const catClass = (id) => 'cat-' + (id ? ((id - 1) % 5) + 1 : 0);
function foodArt(it) {
  return `<div class="food-art ${catClass(it.category_id)} ${it.image_url ? 'has-img' : ''}">${it.image_url ? `<img loading="lazy" src="${esc(it.image_url)}" alt="${esc(it.name)}">` : ''}<span aria-hidden="true">${esc(it.emoji || '🍽️')}</span></div>`;
}
function priceHtml(it) { const fp = it.final_price ?? it.price; return `${money(fp)}${fp < it.price ? `<small>${money(it.price)}</small>` : ''}`; }
const addAttrs = (it) => `data-add="${it.id}" data-name="${esc(it.name)}" data-price="${it.final_price ?? it.price}" data-emoji="${esc(it.emoji || '')}" data-img="${esc(it.image_url || '')}" data-veg="${it.is_veg}" data-cat="${it.category_id}"`;
function itemCard(it, i = 0) {
  const oos = !it.is_available;
  return `<article class="item-card fade-up" style="animation-delay:${Math.min(i, 10) * 45}ms">
    <a href="/item.html?id=${it.id}" aria-label="${esc(it.name)}" style="display:block;position:relative">${foodArt(it)}
      ${it.deal_percent ? `<span class="ribbon">${it.deal_percent}% off</span>` : ''}${oos ? '<span class="oos">Sold out</span>' : ''}</a>
    <button class="fav-btn ${Favs.has(it.id) ? 'active' : ''}" data-fav="${it.id}" aria-label="Save ${esc(it.name)} to favorites" title="Favorite">♥</button>
    <div class="item-body">
      <div class="item-meta"><span class="veg-dot ${it.is_veg ? 'veg' : 'nonveg'}" title="${it.is_veg ? 'Vegetarian' : 'Non-vegetarian'}"></span><span class="muted">${esc(it.category_name || '')}</span>
        ${it.rating_count ? `<span class="rating">★ ${Number(it.rating_avg).toFixed(1)} <span>(${it.rating_count})</span></span>` : ''}</div>
      <h3><a href="/item.html?id=${it.id}">${esc(it.name)}</a></h3>
      <p class="clamp-2">${esc(it.description || '')}</p>
      <div class="item-foot"><div class="price">${priceHtml(it)}</div>
        <button class="btn btn-primary btn-sm" ${addAttrs(it)} ${oos ? 'disabled' : ''}>${oos ? 'Sold out' : 'Add to cart'}</button></div>
    </div></article>`;
}
const skeletonCards = (n = 6) => Array.from({ length: n }, () => '<div class="sk-card"><div class="skeleton"></div><div><div class="skeleton" style="height:14px;width:60%"></div><div class="skeleton" style="height:12px"></div><div class="skeleton" style="height:32px;width:45%"></div></div></div>').join('');
const emptyState = (emoji, title, text, action = '') => `<div class="empty"><div class="big">${emoji}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;

function flyToCart(fromEl, emoji) {
  const target = $('.cart-link'); if (!fromEl || !target || matchMedia('(prefers-reduced-motion: reduce)').matches) { Cart.badge(true); return; }
  const a = fromEl.getBoundingClientRect(); const b = target.getBoundingClientRect();
  const f = document.createElement('div'); f.className = 'fly'; f.textContent = emoji || '🛒';
  f.style.left = a.left + a.width / 2 - 16 + 'px'; f.style.top = a.top + 'px';
  document.body.appendChild(f);
  const anim = f.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(.3)`, opacity: .4 }], { duration: 750, easing: 'cubic-bezier(.5,-0.2,.7,.4)' });
  anim.onfinish = () => { f.remove(); Cart.badge(true); };
}

/* Delegated handlers for every "Add to cart" and ♥ button on the site */
document.addEventListener('click', async (e) => {
  const add = e.target.closest('[data-add]');
  if (add && !add.disabled) {
    const d = add.dataset;
    Cart.add({ id: Number(d.add), name: d.name, final_price: Number(d.price), emoji: d.emoji, image_url: d.img || null, category_id: Number(d.cat), is_veg: Number(d.veg) }, Number(d.qty || 1));
    flyToCart(add, d.emoji); toast(`${d.name} added to your cart`, 'success', 2200);
    return;
  }
  const fav = e.target.closest('[data-fav]');
  if (fav) {
    if (!Auth.token()) { toast('Sign in to save favorites', 'info'); return; }
    try {
      const id = Number(fav.dataset.fav);
      const r = await api('/favorites/' + id, { method: 'POST' });
      if (r.favorite) Favs.ids.add(id); else Favs.ids.delete(id);
      $$(`[data-fav="${id}"]`).forEach((b) => b.classList.toggle('active', r.favorite));
      toast(r.favorite ? 'Saved to favorites' : 'Removed from favorites', 'success', 1800);
      document.dispatchEvent(new CustomEvent('favs:change', { detail: { id, favorite: r.favorite } }));
    } catch (err) { toast(err.message, 'error'); }
  }
});

/* ---- Sound + browser notification ---- */
let audioCtx;
function chime() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [659, 880, 1175].forEach((f, i) => {
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination);
      const t = audioCtx.currentTime + i * 0.22;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.start(t); o.stop(t + 0.55);
    });
  } catch (e) { /* audio not available */ }
}
function browserNotify(title, body) { if ('Notification' in window && Notification.permission === 'granted') { try { new Notification(title, { body, icon: '/img/favicon.svg' }); } catch (e) { /* ignore */ } } }
async function askNotifyPermission() { if (!('Notification' in window)) return 'unsupported'; if (Notification.permission === 'default') return Notification.requestPermission(); return Notification.permission; }

/* ---- Realtime (Socket.io) ---- */
const Realtime = {
  socket: null, handlers: {},
  on(ev, fn) { (Realtime.handlers[ev] = Realtime.handlers[ev] || []).push(fn); },
  connect() {
    if (Realtime.socket || !window.io || !Auth.token()) return;
    Realtime.socket = window.io({ auth: { token: Auth.token() } });
    ['order:update', 'order:new', 'order:updated', 'notification'].forEach((ev) => Realtime.socket.on(ev, (d) => (Realtime.handlers[ev] || []).forEach((f) => f(d))));
  },
};
Realtime.on('order:update', (d) => {
  const label = { preparing: 'is being prepared 👩‍🍳', ready: 'is READY – coming to your table! 🎉', completed: 'was served', cancelled: 'was cancelled', pending: 'was placed' }[d.status];
  if (!label) return;
  toast(`Order #${d.queue_number} ${label}`, d.status === 'cancelled' ? 'error' : 'success', 6000);
  if (d.status === 'ready') { chime(); browserNotify('Your order is ready! 🎉', `Order #${d.queue_number} is ready – we are bringing it to your table.`); }
});

/* ---- Header / footer ---- */
const NAV = [['/', 'Home'], ['/menu.html', 'Menu'], ['/combo.html', 'Build a combo'], ['/about.html', 'About'], ['/contact.html', 'Contact'], ['/faq.html', 'FAQ']];

function renderChrome() {
  const u = Auth.user();
  const path = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  const links = NAV.map(([h, t]) => `<a href="${h}" class="${(h.replace(/\.html$/, '') || '/') === path ? 'active' : ''}">${t}</a>`).join('');
  const initials = u ? u.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() : '';
  const header = $('#site-header');
  if (header) header.outerHTML = `<header class="site-header" id="site-header"><div class="container nav">
    <button class="icon-btn burger" id="burger" aria-label="Open menu" aria-expanded="false">☰</button>
    <a href="/" class="brand">☕ Kettle <b>&amp;</b> Crumb</a>
    <nav class="nav-links" id="nav-links" aria-label="Main">${links}</nav>
    <div class="nav-actions">
      <button class="icon-btn" id="theme-toggle" aria-label="Toggle dark mode" title="Dark / light mode">🌓</button>
      ${u ? `<div class="dropdown" id="bell-dd"><button class="icon-btn" id="bell" aria-label="Notifications">🔔<span class="bell-count hidden">0</span></button><div class="dropdown-menu notif-list" id="notif-list"></div></div>` : ''}
      <a href="/cart.html" class="icon-btn cart-link" aria-label="Cart">🛒<span class="cart-count hidden">0</span></a>
      ${u ? `<div class="dropdown" id="user-dd"><button class="avatar" id="avatar" aria-label="Account menu">${esc(initials)}</button>
        <div class="dropdown-menu"><div style="padding:.5rem .8rem"><b>${esc(u.name)}</b><br><small class="muted">${esc(u.email)}</small></div>
          <a href="/profile.html">My profile</a><a href="/profile.html#orders">My orders</a><a href="/track.html">Track order</a>
          ${Auth.isStaff() ? '<a href="/admin/">Admin panel</a>' : ''}<button id="logout">Sign out</button></div></div>`
      : '<a href="/login.html" class="btn btn-primary btn-sm">Sign in</a>'}
    </div></div></header>`;
  const footer = $('#site-footer');
  if (footer) footer.outerHTML = `<footer class="site-footer" id="site-footer"><div class="container"><div class="cols">
    <div><div class="brand">☕ Kettle <b>&amp;</b> Crumb</div><p>Order ahead, pick your table and skip the queue. Fresh food, good coffee, zero waiting.</p></div>
    <div><h4>Explore</h4><a href="/menu.html">Menu</a><a href="/combo.html">Build a combo</a><a href="/track.html">Track order</a></div>
    <div><h4>Help</h4><a href="/about.html">About us</a><a href="/faq.html">FAQ</a><a href="/contact.html">Contact</a><a href="/login.html">Account</a></div>
    <div><h4>Opening hours</h4><p>Mon – Sat: 8:00 AM – 8:00 PM<br>Sunday: 9:00 AM – 5:00 PM</p><p><a href="mailto:alikhangb22@gmail.com">alikhangb22@gmail.com</a></p></div>
    </div><div class="copy">© ${new Date().getFullYear()} Kettle &amp; Crumb Cafeteria.</div></div></footer>`;

  $('#burger')?.addEventListener('click', (e) => { const o = $('#nav-links').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); });
  $('#theme-toggle')?.addEventListener('click', () => {
    const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t); store.set('kc_theme', t);
  });
  $('#logout')?.addEventListener('click', Auth.logout);
  $$('.dropdown > button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const dd = b.parentElement; $$('.dropdown.open').forEach((o) => o !== dd && o.classList.remove('open')); dd.classList.toggle('open'); }));
  document.addEventListener('click', (e) => { if (!e.target.closest('.dropdown')) $$('.dropdown.open').forEach((o) => o.classList.remove('open')); });
  Cart.badge();
  if (u) initNotifications();
}

async function loadNotifications(markRead) {
  try {
    const r = await api('/me/notifications');
    const c = $('.bell-count'); if (c) { c.textContent = r.unread; c.classList.toggle('hidden', !r.unread); }
    const list = $('#notif-list');
    if (list) list.innerHTML = r.items.length ? r.items.map((n) => `<div class="notif ${n.is_read ? '' : 'unread'}"><b>${esc(n.title)}</b><small>${esc(n.body || '')}</small><small>${fmtDateTime(n.created_at)}</small></div>`).join('') : '<div class="notif muted">No notifications yet.</div>';
    if (markRead && r.unread) { await api('/me/notifications/read', { method: 'POST' }); if (c) c.classList.add('hidden'); }
  } catch (e) { /* ignore */ }
}
function initNotifications() {
  loadNotifications(false);
  $('#bell')?.addEventListener('click', () => { if ($('#bell-dd').classList.contains('open')) loadNotifications(true); });
  Realtime.on('notification', () => loadNotifications(false));
}

/* ---- Page-level behaviours ---- */
function pageTransitions() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank' || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
    e.preventDefault(); document.body.classList.add('page-out'); setTimeout(() => { location.href = url.href; }, 190);
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted) document.body.classList.remove('page-out'); });
}
function initCounters(root = document) {
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return; io.unobserve(en.target);
    const el = en.target; const end = parseFloat(el.dataset.counter) || 0; const dec = Number(el.dataset.decimals || 0); const t0 = performance.now();
    const tick = (t) => { const p = Math.min(1, (t - t0) / 1300); el.textContent = (end * (1 - Math.pow(1 - p, 3))).toFixed(dec) + (el.dataset.suffix || ''); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { threshold: 0.4 });
  $$('[data-counter]', root).forEach((el) => io.observe(el));
}
function splitTitle() { $$('[data-split]').forEach((el) => { el.innerHTML = el.textContent.trim().split(/\s+/).map((w, i) => `<span class="word" style="animation-delay:${0.15 + i * 0.09}s">${esc(w)}</span>`).join(' '); }); }
function initReveal() { if (window.AOS) window.AOS.init({ duration: 650, once: true, offset: 50 }); else $$('[data-aos]').forEach((el) => el.classList.add('aos-animate')); }
const refreshReveal = () => { if (window.AOS) window.AOS.refreshHard(); };

/* ---- Form helpers ---- */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function clearErrors(form) { $$('.field', form).forEach((f) => { f.classList.remove('has-error'); const e = $('.field-error', f); if (e) e.textContent = ''; }); }
function showErrors(form, errors) {
  Object.entries(errors).forEach(([k, msg]) => { const inp = form.elements[k]; const f = inp && inp.closest && inp.closest('.field'); if (f) { f.classList.add('has-error'); const e = $('.field-error', f); if (e) e.textContent = msg; } });
  const first = $('.has-error input,.has-error textarea,.has-error select', form); if (first) first.focus();
}
function setBusy(btn, busy, text) { if (busy) { btn.dataset.t = btn.textContent; btn.textContent = text || 'Please wait…'; } else if (btn.dataset.t) btn.textContent = btn.dataset.t; btn.disabled = busy; }
const formValues = (form) => Object.fromEntries(new FormData(form).entries());
function showAlert(el, msg, type = 'error') { el.innerHTML = msg ? `<div class="alert alert-${type === 'error' ? 'error' : type === 'ok' ? 'ok' : 'info'}" role="alert">${msg}</div>` : ''; }
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-pw]');
  if (t) { const i = t.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; t.textContent = i.type === 'password' ? 'Show' : 'Hide'; }
});

document.addEventListener('DOMContentLoaded', () => {
  renderChrome(); pageTransitions(); splitTitle(); initReveal(); initCounters();
  Realtime.connect();
  Auth.refresh();
});
