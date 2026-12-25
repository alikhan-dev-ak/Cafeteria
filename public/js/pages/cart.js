// Cart + checkout: quantities, table selection, payment (Cash / Card / JazzCash / Easypaisa), place order.
(async () => {
  const root = $('#cart-root');
  const S = { tableId: Number(store.get('kc_table')) || null, tables: [], pay: 'cash', channel: 'bank_transfer', info: {}, quote: null, busy: false };
  const CHANNEL_NAME = { bank_transfer: 'Bank Transfer', easypaisa: 'Easypaisa', jazzcash: 'JazzCash' };
  const effChannel = () => (S.pay === 'card' ? S.channel : S.pay);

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
  async function loadTables() {
    try { S.tables = (await api('/tables')).tables; } catch (e) { S.tables = []; toast(e.message, 'error'); }
    if (!S.tables.some((t) => t.id === S.tableId && !t.busy)) S.tableId = null;
    try { S.info = await api('/payment-info'); } catch (e) { S.info = {}; }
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

  // "Send the money here" box for JazzCash / Easypaisa / Bank Transfer.
  function payDetailsHtml() {
    const ch = effChannel(); const i = S.info || {}; const total = S.quote ? money(S.quote.total) : 'the total';
    const none = '<b>Ask at the counter for the account number.</b>';
    let where;
    if (ch === 'bank_transfer') where = i.bankAccount ? `Bank: <b>${esc(i.bankName)}</b><br>Account title: <b>${esc(i.accountTitle)}</b><br>Account / IBAN: <b>${esc(i.bankAccount)}</b>` : none;
    else { const n = ch === 'jazzcash' ? i.jazzcashNumber : i.easypaisaNumber; where = n ? `${CHANNEL_NAME[ch]} number: <b>${esc(n)}</b>${i.accountTitle ? `<br>Account title: <b>${esc(i.accountTitle)}</b>` : ''}` : none; }
    const needPhone = ch !== 'bank_transfer';
    return `<div id="pay-box" style="margin-top:1rem">
      ${S.pay === 'card' ? `<label style="font-weight:600;font-size:.9rem">Pay with</label><div class="chips" style="margin:.4rem 0 1rem">${['bank_transfer', 'easypaisa', 'jazzcash'].map((c) => `<button type="button" class="chip ${S.channel === c ? 'active' : ''}" data-channel="${c}">${CHANNEL_NAME[c]}</button>`).join('')}</div>` : ''}
      <div class="notice" style="margin-bottom:.9rem">1. Send <b>${total}</b> using ${CHANNEL_NAME[ch]}.<br><span style="display:block;margin:.4rem 0;padding-left:1rem">${where}</span>2. Enter the details below. Our staff check your transaction ID before serving your order.</div>
      ${needPhone ? `<div class="field"><label for="pay-phone">Your ${CHANNEL_NAME[ch]} mobile number</label><input id="pay-phone" inputmode="tel" autocomplete="tel" placeholder="03XX-XXXXXXX" maxlength="15"><div class="field-error"></div></div>` : ''}
      <div class="field"><label for="pay-tid">Transaction ID (TID)</label><input id="pay-tid" autocomplete="off" placeholder="e.g. 4829175302" maxlength="40"><div class="field-error"></div></div></div>`;
  }

  function gridHtml() {
    if (!S.tables.length) return '<p class="muted">No tables are available right now.</p>';
    return S.tables.map((t) => `<button type="button" class="table-btn ${S.tableId === t.id ? 'selected' : ''} ${t.busy ? 'busy' : ''}" data-table="${t.id}" role="radio" aria-checked="${S.tableId === t.id}" ${t.busy ? 'disabled aria-disabled="true" title="This table is occupied right now"' : ''}><span>${t.busy ? '⛔' : '🪑'}</span>${esc(t.label)}${t.busy ? '<small>Occupied</small>' : ''}</button>`).join('');
  }
  function refreshGrid() { const g = $('#tables'); if (g) g.innerHTML = gridHtml(); }

  function checkoutHtml() {
    return `<div class="card" style="margin-top:1.5rem"><h3 class="step-title"><i>1</i> Choose your table</h3>
      <p class="muted" style="margin:-.3rem 0 .9rem">Pick a free table. Occupied tables become available again once that order has been served.</p>
      <div class="table-grid" id="tables" role="radiogroup" aria-label="Table number">${gridHtml()}</div></div>
      <div class="card" style="margin-top:1.2rem"><h3 class="step-title"><i>2</i> Payment method</h3>
        <div class="pay-options">${[['cash', '💵', 'Cash', 'Pay at the counter'], ['card', '💳', 'Card', 'Bank / Easypaisa / JazzCash'], ['jazzcash', '📱', 'JazzCash', 'Mobile account'], ['easypaisa', '📲', 'Easypaisa', 'Mobile account']].map(([v, e, t, sm]) => `<label class="pay-opt"><input type="radio" name="pay" value="${v}" ${S.pay === v ? 'checked' : ''}><b>${e}</b>${t}<br><small>${sm}</small></label>`).join('')}</div>
        ${S.pay === 'cash' ? '' : payDetailsHtml()}</div>
      <div class="card" style="margin-top:1.2rem"><h3 class="step-title"><i>3</i> Notes for the kitchen <span class="muted" style="font-size:.8rem;font-family:var(--body)">(optional)</span></h3>
        <textarea id="notes" maxlength="255" style="min-height:70px" placeholder="Allergies, extra napkins, less spice…"></textarea></div>`;
  }

  async function render() {
    const items = Cart.items();
    if (!items.length) { root.innerHTML = emptyState('🛒', 'Your cart is empty', 'Add something tasty and come back to check out.', '<a class="btn btn-primary" href="/menu.html">Browse the menu</a> <a class="btn btn-ghost" href="/combo.html">Build a combo</a>'); return; }
    const keep = ['#notes', '#pay-phone', '#pay-tid'].map((s) => ($(s) ? $(s).value : ''));
    root.innerHTML = `<div class="cart-layout"><div><div class="card"><div class="row spread"><h3 style="margin:0">Your items (${Cart.count()})</h3><button class="btn btn-ghost btn-sm" id="clear">Clear cart</button></div>${items.map(lineHtml).join('')}</div>${checkoutHtml()}</div><div id="sum">${summaryHtml()}</div></div>`;
    ['#notes', '#pay-phone', '#pay-tid'].forEach((s, i) => { if (keep[i] && $(s)) $(s).value = keep[i]; });
  }
  async function refresh() { await getQuote(); await render(); }

  async function place() {
    if (!Auth.token()) { location.href = '/login.html?next=/cart.html'; return; }
    if (!S.tableId) { toast('Choose your table first', 'error'); $('#tables').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (Cart.items().some((i) => i.available === false)) { toast('Remove sold-out items to continue', 'error'); return; }
    let payer = ''; let tid = '';
    if (S.pay !== 'cash') {
      const errs = {};
      tid = $('#pay-tid').value.trim();
      if (!/^[A-Za-z0-9-]{6,40}$/.test(tid)) errs['pay-tid'] = 'Enter the transaction ID from your payment receipt (6–40 letters or numbers)';
      if (effChannel() !== 'bank_transfer') {
        payer = $('#pay-phone').value.replace(/[\s-]/g, '').replace(/^(\+92|0092|92)/, '0');
        if (!/^03\d{9}$/.test(payer)) errs['pay-phone'] = 'Enter a valid mobile number, e.g. 03XX-XXXXXXX';
      }
      $$('#pay-box .field').forEach((f) => { const k = $('input', f).id; f.classList.toggle('has-error', !!errs[k]); $('.field-error', f).textContent = errs[k] || ''; });
      if (Object.keys(errs).length) return;
    }
    S.busy = true; $('#sum').innerHTML = summaryHtml();
    askNotifyPermission();
    try {
      const { order } = await api('/orders', { method: 'POST', body: { items: Cart.items().map((i) => ({ id: i.id, qty: i.qty, combo: !!i.combo })), table_id: S.tableId, payment_method: S.pay, payment_channel: S.pay === 'card' ? S.channel : undefined, payer_number: payer || undefined, transaction_id: tid || undefined, notes: $('#notes').value.trim() } });
      Cart.clear(); await Auth.refresh();
      location.href = `/track.html?id=${order.id}&new=1`;
    } catch (e) { toast(e.message, 'error', 6000); S.busy = false; if (e.status === 409 || /occupied/i.test(e.message)) { await loadTables(); } await refresh(); }
  }

  root.addEventListener('click', async (e) => {
    const t = e.target; const near = (a) => t.closest(`[${a}]`);
    const idOf = (a) => Number(near(a).getAttribute(a));
    if (near('data-inc')) { const i = Cart.items().find((x) => x.id === idOf('data-inc')); Cart.setQty(i.id, i.qty + 1); await refresh(); }
    else if (near('data-dec')) { const i = Cart.items().find((x) => x.id === idOf('data-dec')); if (i.qty > 1) { Cart.setQty(i.id, i.qty - 1); await refresh(); } }
    else if (near('data-rm')) { Cart.remove(idOf('data-rm')); toast('Item removed', 'info', 1800); await refresh(); }
    else if (t.id === 'clear') { if (await confirmBox({ title: 'Clear your cart?', message: 'All items will be removed.', confirmText: 'Clear cart', danger: true })) { Cart.clear(); render(); } }
    else if (near('data-table')) { S.tableId = idOf('data-table'); store.set('kc_table', S.tableId); $$('.table-btn').forEach((b) => { const on = Number(b.dataset.table) === S.tableId; b.classList.toggle('selected', on); b.setAttribute('aria-checked', on); }); }
    else if (near('data-channel')) { S.channel = near('data-channel').dataset.channel; render(); }
    else if (t.id === 'place') place();
  });
  root.addEventListener('change', (e) => { if (e.target.name === 'pay') { S.pay = e.target.value; render(); } });
  root.addEventListener('input', (e) => { if (e.target.id === 'pay-tid') e.target.value = e.target.value.replace(/[^A-Za-z0-9-]/g, '').slice(0, 40); });

  root.innerHTML = '<div class="skeleton" style="height:300px"></div>';
  await sync(); await Promise.all([loadTables(), Auth.refresh()]); await refresh();
  // keep the table list fresh while the customer is on this page
  setInterval(async () => { if (S.busy || document.hidden) return; try { S.tables = (await api('/tables')).tables; if (!S.tables.some((t) => t.id === S.tableId && !t.busy)) S.tableId = null; refreshGrid(); } catch (e) { /* ignore */ } }, 15000);
})();
