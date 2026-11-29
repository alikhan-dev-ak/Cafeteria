// Cart + checkout: quantities, pickup slot (with capacity), payment, place order.
(async () => {
  const root = $('#cart-root');
  const ymdLocal = (add) => { const d = new Date(); d.setDate(d.getDate() + add); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const S = { date: ymdLocal(0), slotId: null, pay: 'cash', quote: null, slots: [], busy: false };

  // Re-sync the stored cart with current prices / availability from the server.
  async function sync() {
    const items = Cart.items(); if (!items.length) return;
    try {
      const { items: fresh } = await api('/menu/by-ids?ids=' + items.map((i) => i.id).join(','));
      Cart.replace(items.filter((i) => fresh.find((f) => f.id === i.id)).map((i) => {
        const f = fresh.find((x) => x.id === i.id);
        return { ...i, price: f.final_price, name: f.name, emoji: f.emoji, image_url: f.image_url, available: !!f.is_available };
      }));
    } catch (e) { /* offline – keep what we have */ }
  }
  async function getQuote() {
    const items = Cart.items().filter((i) => i.available !== false);
    if (!items.length) { S.quote = null; return; }
    try {
      S.quote = await api('/orders/quote', { method: 'POST', body: { items: items.map((i) => ({ id: i.id, qty: i.qty, combo: !!i.combo })) } });
    } catch (e) { S.quote = null; toast(e.message, 'error'); }
  }
  async function loadSlots() {
    try { S.slots = (await api('/slots?date=' + S.date)).slots; } catch (e) { S.slots = []; toast(e.message, 'error'); }
    const cur = S.slots.find((s) => s.id === S.slotId);
    if (!cur || cur.locked || !cur.available) S.slotId = null;
  }

  const lineHtml = (i) => `<div class="cart-line fade-up">${foodArt(i)}<div><h4>${esc(i.name)} ${i.combo ? '<span class="badge amber">combo</span>' : ''}</h4>
      <div class="muted">${money(i.price)} each${i.available === false ? ' · <b style="color:var(--red)">sold out – remove to continue</b>' : ''}</div>
      <button class="btn btn-ghost btn-sm" data-rm="${i.id}" style="margin-top:.4rem">Remove</button></div>
      <div class="right"><div class="qty" role="group" aria-label="Quantity of ${esc(i.name)}"><button data-dec="${i.id}" aria-label="Decrease">−</button><output>${i.qty}</output><button data-inc="${i.id}" aria-label="Increase">+</button></div>
      <div class="price" style="margin-top:.4rem">${money(i.price * i.qty)}</div></div></div>`;

  function summaryHtml() {
    const q = S.quote; const u = Auth.user();
    const rows = q ? `<div class="sum-row"><span>Subtotal</span><span>${money(q.subtotal)}</span></div>
      ${q.comboDiscount ? `<div class="sum-row save"><span>Combo discount (${q.comboPercent}%)</span><span>−${money(q.comboDiscount)}</span></div>` : ''}
      <div class="sum-row"><span>Tax (${Math.round(q.taxRate * 100)}%)</span><span>${money(q.tax)}</span></div>
      <div class="sum-row total"><span>Total</span><span>${money(q.total)}</span></div>` : '<p class="muted">Add items to see your total.</p>';
    return `<div class="card summary"><h3>Order summary</h3>${rows}
            <button class="btn btn-primary btn-block btn-lg" id="place" style="margin-top:1.2rem" ${S.busy || !q ? 'disabled' : ''}>${u ? (S.busy ? 'Placing order…' : 'Place order' + (q ? ' · ' + money(q.total) : '')) : 'Sign in to place order'}</button></div>`;
  }

  function checkoutHtml() {
    const u = Auth.user();
    const days = [0, 1, 2, 3].map((n) => [ymdLocal(n), ['Today', 'Tomorrow'][n] || new Date(ymdLocal(n) + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })]);
    return `<div class="card" style="margin-top:1.5rem"><h3 class="step-title"><i>1</i> Pick a pickup time</h3>
      <div class="chips" style="margin-bottom:.8rem">${days.map(([d, l]) => `<button class="chip ${d === S.date ? 'active' : ''}" data-day="${d}">${l}</button>`).join('')}</div>
      <div class="slot-grid" id="slots" role="radiogroup" aria-label="Pickup time slots">${S.slots.length ? S.slots.map((s) => {
        const off = s.locked || !s.available;
        return `<button class="slot ${S.slotId === s.id ? 'selected' : ''} ${s.available > 0 && s.available <= 2 ? 'low' : ''}" data-slot="${s.id}" ${off ? 'disabled' : ''} role="radio" aria-checked="${S.slotId === s.id}">${esc(s.start)}–${esc(s.end)}<small>${s.locked ? 'passed' : !s.available ? 'full' : s.available + ' left'}</small></button>`;
      }).join('') : '<p class="muted">No slots available for this day.</p>'}</div></div>
      <div class="card" style="margin-top:1.2rem"><h3 class="step-title"><i>2</i> Payment method</h3>
        <div class="pay-options">${[['cash', '💵', 'Cash', 'Pay at pickup'], ['card', '💳', 'Card', 'Pay now'], ['wallet', '👛', 'Wallet', u ? money(u.wallet_balance) : 'Sign in']].map(([v, e, t, s]) => `<label class="pay-opt"><input type="radio" name="pay" value="${v}" ${S.pay === v ? 'checked' : ''}><b>${e}</b>${t}<br><small>${s}</small></label>`).join('')}</div>
        <div id="card-box" class="${S.pay === 'card' ? '' : 'hidden'}" style="margin-top:1rem"><div class="notice" style="margin-bottom:.8rem">Demo checkout: card details are validated in your browser but never sent or stored.</div>
          <div class="field"><label for="cc-num">Card number</label><input id="cc-num" inputmode="numeric" autocomplete="off" placeholder="4242 4242 4242 4242" maxlength="23"><div class="field-error"></div></div>
          <div class="form-row"><div class="field"><label for="cc-exp">Expiry (MM/YY)</label><input id="cc-exp" autocomplete="off" placeholder="08/29" maxlength="5"><div class="field-error"></div></div>
          <div class="field"><label for="cc-cvv">CVV</label><input id="cc-cvv" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="123"><div class="field-error"></div></div></div></div></div>
      <div class="card" style="margin-top:1.2rem"><h3 class="step-title"><i>3</i> Notes for the kitchen <span class="muted" style="font-size:.8rem;font-family:var(--body)">(optional)</span></h3>
        <textarea id="notes" maxlength="255" style="min-height:70px" placeholder="Allergies, extra napkins, less spice…"></textarea></div>`;
  }

  const luhn = (n) => { let s = 0; n.split('').reverse().forEach((d, i) => { let x = Number(d); if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; }); return s % 10 === 0; };

  async function render() {
    const items = Cart.items();
    if (!items.length) { root.innerHTML = emptyState('🛒', 'Your cart is empty', 'Add something tasty and come back to check out.', '<a class="btn btn-primary" href="/menu.html">Browse the menu</a> <a class="btn btn-ghost" href="/combo.html">Build a combo</a>'); return; }
    const keep = ['#notes', '#cc-num', '#cc-exp', '#cc-cvv'].map((s) => ($(s) ? $(s).value : ''));
    root.innerHTML = `<div class="cart-layout"><div><div class="card"><div class="row spread"><h3 style="margin:0">Your items (${Cart.count()})</h3><button class="btn btn-ghost btn-sm" id="clear">Clear cart</button></div>${items.map(lineHtml).join('')}</div>${checkoutHtml()}</div><div id="sum">${summaryHtml()}</div></div>`;
    ['#notes', '#cc-num', '#cc-exp', '#cc-cvv'].forEach((s, i) => { if (keep[i]) $(s).value = keep[i]; });
  }
  async function refresh() { await getQuote(); await render(); }

  async function place() {
    if (!Auth.token()) { location.href = '/login.html?next=/cart.html'; return; }
    if (!S.slotId) { toast('Choose a pickup time slot first', 'error'); $('#slots').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (Cart.items().some((i) => i.available === false)) { toast('Remove sold-out items to continue', 'error'); return; }
    if (S.pay === 'card') {
      const num = $('#cc-num').value.replace(/\s/g, ''); const exp = $('#cc-exp').value; const cvv = $('#cc-cvv').value; const errs = {};
      const m = /^(\d{2})\/(\d{2})$/.exec(exp);
      if (!/^\d{13,19}$/.test(num) || !luhn(num)) errs['cc-num'] = 'Enter a valid card number (demo: 4242 4242 4242 4242)';
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 12 || new Date(2000 + Number(m[2]), Number(m[1]), 1) <= new Date()) errs['cc-exp'] = 'Enter a future expiry date (MM/YY)';
      if (!/^\d{3,4}$/.test(cvv)) errs['cc-cvv'] = 'Enter the 3 or 4 digit code';
      $$('#card-box .field').forEach((f) => { const k = $('input', f).id; f.classList.toggle('has-error', !!errs[k]); $('.field-error', f).textContent = errs[k] || ''; });
      if (Object.keys(errs).length) return;
    }
    if (S.pay === 'wallet' && S.quote && Auth.user().wallet_balance < S.quote.total) { toast('Your wallet balance is too low – top it up in your profile or pick another method', 'error'); return; }
    S.busy = true; $('#sum').innerHTML = summaryHtml();
    askNotifyPermission();
    try {
      const { order } = await api('/orders', { method: 'POST', body: { items: Cart.items().map((i) => ({ id: i.id, qty: i.qty, combo: !!i.combo })), slot_id: S.slotId, payment_method: S.pay, notes: $('#notes').value.trim() } });
      Cart.clear(); await Auth.refresh();
      location.href = `/track.html?id=${order.id}&new=1`;
    } catch (e) { toast(e.message, 'error', 6000); S.busy = false; if (e.status === 409) await loadSlots(); await refresh(); }
  }

  root.addEventListener('click', async (e) => {
    const t = e.target; const near = (a) => t.closest(`[${a}]`);
    const idOf = (a) => Number(near(a).getAttribute(a));
    if (near('data-inc')) { const i = Cart.items().find((x) => x.id === idOf('data-inc')); Cart.setQty(i.id, i.qty + 1); await refresh(); }
    else if (near('data-dec')) { const i = Cart.items().find((x) => x.id === idOf('data-dec')); if (i.qty > 1) { Cart.setQty(i.id, i.qty - 1); await refresh(); } }
    else if (near('data-rm')) { Cart.remove(idOf('data-rm')); toast('Item removed', 'info', 1800); await refresh(); }
    else if (t.id === 'clear') { if (await confirmBox({ title: 'Clear your cart?', message: 'All items will be removed.', confirmText: 'Clear cart', danger: true })) { Cart.clear(); render(); } }
    else if (near('data-day')) { S.date = near('data-day').dataset.day; S.slotId = null; await loadSlots(); render(); }
    else if (near('data-slot') && !near('data-slot').disabled) { S.slotId = idOf('data-slot'); $$('.slot').forEach((s) => { const on = Number(s.dataset.slot) === S.slotId; s.classList.toggle('selected', on); s.setAttribute('aria-checked', on); }); }
    else if (t.id === 'place') place();
  });
  root.addEventListener('change', (e) => { if (e.target.name === 'pay') { S.pay = e.target.value; $('#card-box').classList.toggle('hidden', S.pay !== 'card'); } });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'cc-num') e.target.value = e.target.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
    if (e.target.id === 'cc-exp') { let v = e.target.value.replace(/\D/g, '').slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + '/' + v.slice(2); e.target.value = v; }
    if (e.target.id === 'cc-cvv') e.target.value = e.target.value.replace(/\D/g, '');
  });

  root.innerHTML = '<div class="skeleton" style="height:300px"></div>';
  await sync(); await Promise.all([loadSlots(), Auth.refresh()]); await refresh();
})();
