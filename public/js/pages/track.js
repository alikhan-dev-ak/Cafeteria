// Live order tracker: Socket.io updates, queue number, ETA, QR code, browser notification + sound.
(async () => {
  const root = $('#track-root');
  let order = null; let timer;
  const STEPS = [['pending', 'Placed', '📝'], ['preparing', 'Preparing', '👩‍🍳'], ['ready', 'Ready', '🛎️'], ['completed', 'Collected', '✅']];

  async function pickOrder() {
    const id = Number(qs('id'));
    if (id) return (await api('/orders/' + id)).order;
    const { orders } = await api('/orders/mine');
    const active = orders.find((o) => ['pending', 'preparing', 'ready'].includes(o.status)) || orders[0];
    return active ? (await api('/orders/' + active.id)).order : null;
  }

  function render() {
    if (!order) { root.innerHTML = emptyState('🧾', 'No orders to track yet', 'Place an order and its live status will appear here.', '<a class="btn btn-primary" href="/menu.html">Order something</a>'); return; }
    const o = order; const cancelled = o.status === 'cancelled';
    const idx = STEPS.findIndex((s) => s[0] === o.status);
    const pct = cancelled ? 0 : [10, 45, 80, 100][idx];
    root.innerHTML = `${qs('new') ? '<div class="alert alert-ok">🎉 Order placed! Keep this page open – we\'ll alert you the moment it\'s ready.</div>' : ''}
      ${o.status === 'ready' ? '<div class="ready-banner">🎉 Your order is ready! We are bringing it to ${esc(o.table_label)}. Show the QR code to our staff if asked.</div>' : ''}
      ${cancelled ? '<div class="alert alert-error">This order was cancelled. If you paid online, the cafeteria will refund you.</div>' : ''}
      <div class="track-card"><div class="card"><div class="row spread"><div><span class="muted">Your queue number</span><div class="queue-number">#${o.queue_number}</div></div>
        <div class="right"><span class="badge ${cancelled ? 'red' : o.status === 'ready' ? 'green' : 'amber'}" style="font-size:.9rem">${o.status === 'pending' ? 'Waiting to start' : esc(o.status[0].toUpperCase() + o.status.slice(1))}</span><div class="muted" style="margin-top:.4rem">Order ${esc(o.order_number)}</div></div></div>
        ${cancelled ? '' : `<div class="progress-steps" aria-label="Order progress">${STEPS.map((s, i) => `<div class="step ${i < idx ? 'done' : i === idx ? 'current' : ''}"><i>${i < idx ? '✓' : s[2]}</i>${s[1]}</div>`).join('')}</div>
        <div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
        <p style="margin:1rem 0 0;font-size:1.05rem">${o.status === 'completed' ? 'Collected – enjoy your meal! 🍽️' : o.status === 'ready' ? '<b>Ready now.</b>' : `Estimated wait: <b>about ${o.eta_minutes} min</b> · ${o.queue_ahead} ${o.queue_ahead === 1 ? 'order' : 'orders'} ahead of you`}</p>`}
        <hr style="border:0;border-top:1px solid var(--line);margin:1.2rem 0"><div class="row spread"><span>🪑 <b>${esc(o.table_label)}</b></span><span>Payment: <b>${esc(payText(o))}</b> (${esc(o.payment_status)})</span></div>
        <ul style="padding-left:1.1rem;margin:1rem 0">${o.items.map((i) => `<li>${i.quantity} × ${esc(i.name)} <span class="muted">${money(i.line_total)}</span></li>`).join('')}</ul>
        <div class="row spread"><b>Total ${money(o.total)}</b><div class="row">${o.status === 'pending' ? '<button class="btn btn-ghost btn-sm" id="cancel">Cancel order</button>' : ''}${'Notification' in window && Notification.permission === 'default' ? '<button class="btn btn-outline btn-sm" id="notify">🔔 Enable alerts</button>' : ''}<a class="btn btn-ghost btn-sm" href="/profile.html#orders">All orders</a></div></div></div>
        <div>${!cancelled && o.status !== 'completed' ? `<div class="qr-box"><img src="${o.qr}" alt="Order QR code for order ${o.queue_number}"><code>${esc(o.pickup_code_display)}</code><small style="color:#7B6A5D">Show this to our staff</small></div>` : `<div class="card center"><div style="font-size:3rem">${cancelled ? '🚫' : '🎉'}</div><p class="muted">${cancelled ? 'No pickup needed.' : 'Thanks for ordering!'}</p><a class="btn btn-primary" href="/menu.html">Order again</a></div>`}</div></div>`;
    $('#cancel')?.addEventListener('click', async () => {
      if (!(await confirmBox({ title: 'Cancel this order?', message: 'If you paid online, the cafeteria will refund you.', confirmText: 'Cancel order', danger: true }))) return;
      try { await api(`/orders/${o.id}/cancel`, { method: 'POST' }); toast('Order cancelled', 'success'); await load(); } catch (e) { toast(e.message, 'error'); }
    });
    $('#notify')?.addEventListener('click', async () => { const r = await askNotifyPermission(); toast(r === 'granted' ? 'Alerts enabled' : 'Alerts are blocked in your browser settings', r === 'granted' ? 'success' : 'info'); render(); });
  }

  async function load() { try { order = await pickOrder(); } catch (e) { root.innerHTML = emptyState('⚠️', 'Could not load your order', e.message, '<button class="btn btn-primary" id="retry">Try again</button>'); $('#retry').onclick = () => location.reload(); return; } render(); schedule(); }
  // Sockets push changes instantly; this slow poll is only a safety net.
  function schedule() { clearTimeout(timer); if (order && ['pending', 'preparing', 'ready'].includes(order.status)) timer = setTimeout(load, window.io ? 30000 : 8000); }
  Realtime.on('order:update', (d) => { if (order && d.id === order.id) load(); });
  root.innerHTML = '<div class="skeleton" style="height:320px"></div>';
  if (Auth.token()) load();
})();
