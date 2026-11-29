// Profile: overview, order history (+ reorder / cancel), favorites, settings (profile, password, wallet).
(async () => {
  if (!Auth.require()) return;
  const panel = $('#panel');
  const sections = ['overview', 'orders', 'favorites', 'settings'];
  let current = sections.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  const badge = (s) => `<span class="badge ${s === 'cancelled' ? 'red' : s === 'completed' || s === 'ready' ? 'green' : 'amber'}">${esc(s)}</span>`;

  async function overview() {
    const { orders } = await api('/orders/mine'); await Auth.refresh();
    const u = Auth.user(); const spent = orders.filter((o) => o.status === 'completed').reduce((s, o) => s + o.total, 0);
    const active = orders.find((o) => ['pending', 'preparing', 'ready'].includes(o.status));
    panel.innerHTML = `<h2>Hi, ${esc(u.name.split(' ')[0])} 👋</h2>
      <div class="stat-cards"><div class="stat"><b>${money(u.wallet_balance)}</b><span>wallet balance</span></div>
        <div class="stat"><b>${orders.length}</b><span>orders placed</span></div><div class="stat"><b>${money(spent)}</b><span>spent on collected orders</span></div></div>
      ${active ? `<div class="card" style="margin-bottom:1rem"><div class="row spread"><div><b>Order #${active.queue_number}</b> is ${esc(active.status)}</div><a class="btn btn-primary btn-sm" href="/track.html?id=${active.id}">Track it</a></div></div>` : ''}
      <div class="row"><a class="btn btn-primary" href="/menu.html">Order now</a><a class="btn btn-outline" href="/combo.html">Build a combo</a></div>`;
  }

  async function orders() {
    panel.innerHTML = '<h2>Order history</h2><div class="skeleton" style="height:120px"></div>';
    const { orders: list } = await api('/orders/mine');
    panel.innerHTML = '<h2>Order history</h2>' + (list.length ? list.map((o) => `<div class="order-card"><div class="row spread"><b>#${o.queue_number} · ${esc(o.order_number)}</b>${badge(o.status)}</div>
      <div class="muted" style="font-size:.85rem">${fmtDateTime(o.created_at)} · pickup ${esc(o.queue_date)} ${esc(o.slot_label)}</div>
      <ul>${o.items.map((i) => `<li>${i.quantity} × ${esc(i.name)}</li>`).join('')}</ul>
      <div class="row spread"><b>${money(o.total)}</b><div class="row"><button class="btn btn-outline btn-sm" data-reorder="${o.id}">Reorder</button>
        ${['pending', 'preparing', 'ready'].includes(o.status) ? `<a class="btn btn-ghost btn-sm" href="/track.html?id=${o.id}">Track</a>` : ''}
        ${o.status === 'pending' ? `<button class="btn btn-ghost btn-sm" data-cancel="${o.id}">Cancel</button>` : ''}</div></div></div>`).join('')
      : emptyState('🧾', 'No orders yet', 'Your past orders will show up here.', '<a class="btn btn-primary" href="/menu.html">Browse the menu</a>'));
  }

  async function favorites() {
    panel.innerHTML = '<h2>Favorites</h2><div class="grid-cards">' + skeletonCards(3) + '</div>';
    const { items, ids } = await api('/favorites'); Favs.ids = new Set(ids);
    panel.innerHTML = '<h2>Favorites</h2>' + (items.length ? `<div class="grid-cards">${items.map(itemCard).join('')}</div>` : emptyState('💛', 'No favorites yet', 'Tap the heart on any dish to save it here.', '<a class="btn btn-primary" href="/menu.html">Find dishes</a>'));
  }

  function settings() {
    const u = Auth.user();
    panel.innerHTML = `<h2>Settings</h2>
      <div class="card"><h3>Profile</h3><form id="pf" novalidate><div class="form-row"><div class="field"><label for="pf-n">Name</label><input id="pf-n" name="name" value="${esc(u.name)}" required><div class="field-error"></div></div>
        <div class="field"><label for="pf-p">Phone</label><input id="pf-p" name="phone" value="${esc(u.phone || '')}"><div class="field-error"></div></div></div>
        <div class="field"><label>Email</label><input value="${esc(u.email)}" disabled></div><button class="btn btn-primary" type="submit">Save changes</button></form></div>
      <div class="card" style="margin-top:1.2rem"><h3>Change password</h3><form id="pw" novalidate><div class="field"><label for="pw-c">Current password</label><input id="pw-c" name="current_password" type="password" autocomplete="current-password"><div class="field-error"></div></div>
        <div class="field"><label for="pw-n">New password</label><input id="pw-n" name="new_password" type="password" autocomplete="new-password"><div class="field-error"></div></div><button class="btn btn-primary" type="submit">Update password</button></form></div>
      <div class="card" style="margin-top:1.2rem"><h3>Wallet · ${money(u.wallet_balance)}</h3><p class="muted">Demo top-up – no real payment is taken.</p><div class="row">${[500, 1000, 2000, 5000].map((a) => `<button class="btn btn-outline btn-sm" data-topup="${a}">+ ${money(a)}</button>`).join('')}</div></div>`;
    $('#pf').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target; clearErrors(f); const v = formValues(f);
      if (v.name.trim().length < 2) { showErrors(f, { name: 'Enter your name' }); return; }
      if (v.phone && !/^[0-9+()\-\s]{6,20}$/.test(v.phone)) { showErrors(f, { phone: 'Enter a valid phone number' }); return; }
      try { const r = await api('/me', { method: 'PUT', body: v }); Auth.setUser(r.user); toast('Profile updated', 'success'); } catch (err) { if (err.errors) showErrors(f, err.errors); toast(err.message, 'error'); }
    });
    $('#pw').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target; clearErrors(f); const v = formValues(f); const errs = {};
      if (!v.current_password) errs.current_password = 'Enter your current password';
      if (v.new_password.length < 8 || !/[A-Za-z]/.test(v.new_password) || !/\d/.test(v.new_password)) errs.new_password = 'Use 8+ characters with a letter and a number';
      if (Object.keys(errs).length) { showErrors(f, errs); return; }
      try { await api('/me/password', { method: 'PUT', body: v }); toast('Password changed', 'success'); f.reset(); } catch (err) { if (err.errors) showErrors(f, err.errors); toast(err.message, 'error'); }
    });
  }

  const views = { overview, orders, favorites, settings };
  async function show(name) {
    current = name; history.replaceState(null, '', '#' + name);
    $$('#side-nav button').forEach((b) => b.classList.toggle('active', b.dataset.s === name));
    try { await views[name](); } catch (e) { panel.innerHTML = emptyState('⚠️', 'Could not load this section', e.message, '<button class="btn btn-primary" id="retry">Try again</button>'); $('#retry').onclick = () => show(name); }
  }

  $('#side-nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.s); });
  panel.addEventListener('click', async (e) => {
    const t = e.target;
    const re = t.closest('[data-reorder]'); const ca = t.closest('[data-cancel]'); const tu = t.closest('[data-topup]');
    try {
      if (re) {
        const { items, skipped } = await api(`/orders/${re.dataset.reorder}/reorder`);
        items.forEach((i) => Cart.add(i, i.qty));
        if (skipped.length) toast(`Skipped (unavailable): ${skipped.join(', ')}`, 'info', 6000);
        if (items.length) { toast('Items added to your cart', 'success'); location.href = '/cart.html'; }
      } else if (ca) {
        if (await confirmBox({ title: 'Cancel this order?', message: 'Any payment will be returned.', confirmText: 'Cancel order', danger: true })) { await api(`/orders/${ca.dataset.cancel}/cancel`, { method: 'POST' }); toast('Order cancelled', 'success'); show('orders'); }
      } else if (tu) {
        const r = await api('/me/wallet/topup', { method: 'POST', body: { amount: Number(tu.dataset.topup) } }); Auth.setUser(r.user); toast(r.message, 'success'); settings();
      }
    } catch (err) { toast(err.message, 'error'); }
  });
  document.addEventListener('favs:change', () => { if (current === 'favorites') favorites(); });
  show(current);
})();
