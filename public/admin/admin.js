/* Kettle & Crumb – admin / staff panel (single page, sections rendered by JS). */
(() => {
  if (!Auth.require()) return;
  const me = Auth.user();
  if (!me || me.role === 'customer') { document.body.innerHTML = '<div class="empty" style="padding-top:20vh"><div class="big">🔒</div><h3>Staff only</h3><p>You need a staff or admin account to open this page.</p><a class="btn btn-primary" href="/">Back to the website</a></div>'; return; }
  const isAdmin = me.role === 'admin';
  const view = $('#adm-view'); const title = $('#adm-title');
  $('#adm-user').textContent = `${me.name} · ${me.role}`;

  const SECTIONS = [
    ['dashboard', '📊', 'Dashboard', true], ['orders', '🧾', 'Orders', false], ['pickup', '🔳', 'QR pickup', false], ['menu', '🍽️', 'Menu items', true],
    ['categories', '🗂️', 'Categories', true], ['deals', '🏷️', 'Deals', true], ['slots', '🕐', 'Time slots', true],
    ['users', '👥', 'Users', true], ['messages', '✉️', 'Messages', true], ['reviews', '⭐', 'Reviews', true], ['reports', '📥', 'Reports', true],
  ].filter((s) => isAdmin || !s[3]);
  // staff see the menu list too (stock toggles only)
  if (!isAdmin) SECTIONS.splice(2, 0, ['menu', '🍽️', 'Stock', false]);

  let current = null; let cleanup = null;
  const asNum = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  const toLocalInput = (d) => { if (!d) return ''; const x = new Date(d); const p = (n) => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const statusBadge = (s) => `<span class="badge ${s === 'cancelled' ? 'red' : s === 'completed' || s === 'ready' ? 'green' : 'amber'}">${esc(s)}</span>`;
  const tableOrEmpty = (head, rows, emptyMsg) => rows.length ? `<div class="table-wrap"><table class="tbl"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : emptyState('📭', 'Nothing here yet', emptyMsg);
  const loading = () => { view.innerHTML = '<div class="skeleton" style="height:240px"></div>'; };

  /* Generic form modal. fields: [{name,label,type,options,required,hint,value,full}] */
  function formModal({ title: t, fields, values = {}, submitText = 'Save', onSubmit, multipart }) {
    const input = (f) => {
      const v = values[f.name] ?? f.value ?? '';
      const id = 'fm-' + f.name;
      if (f.type === 'select') return `<select id="${id}" name="${f.name}">${f.options.map(([val, lab]) => `<option value="${esc(val)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
      if (f.type === 'textarea') return `<textarea id="${id}" name="${f.name}" style="min-height:80px">${esc(v)}</textarea>`;
      if (f.type === 'checkbox') return `<label class="row" style="gap:.5rem"><input type="checkbox" id="${id}" name="${f.name}" ${v === '' ? (f.checked ? 'checked' : '') : (Number(v) ? 'checked' : '')}> ${esc(f.hint || '')}</label>`;
      if (f.type === 'file') return `<input type="file" id="${id}" name="${f.name}" accept="image/png,image/jpeg,image/webp">`;
      return `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${f.step ? `step="${f.step}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''}>`;
    };
    const m = openModal(`<h3>${esc(t)}</h3><form id="fm" novalidate><div class="form-row">${fields.map((f) => `<div class="field" style="${f.full ? 'grid-column:1/-1' : ''}"><label for="fm-${f.name}">${esc(f.label)}${f.required ? ' *' : ''}</label>${input(f)}${f.type !== 'checkbox' && f.hint ? `<small class="muted">${esc(f.hint)}</small>` : ''}<div class="field-error"></div></div>`).join('')}</div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-x>Cancel</button><button class="btn btn-primary" type="submit">${esc(submitText)}</button></div></form>`);
    $('[data-x]', m.el).onclick = m.close;
    const form = $('#fm', m.el);
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); clearErrors(form);
      const data = {}; const errs = {};
      fields.forEach((f) => {
        const el = form.elements[f.name];
        if (f.type === 'checkbox') data[f.name] = el.checked ? 1 : 0;
        else if (f.type === 'file') data[f.name] = el.files[0] || null;
        else data[f.name] = el.value.trim();
        if (f.required && f.type !== 'checkbox' && f.type !== 'file' && data[f.name] === '') errs[f.name] = `${f.label} is required`;
      });
      if (Object.keys(errs).length) { showErrors(form, errs); return; }
      const btn = $('button[type=submit]', form); setBusy(btn, true, 'Saving…');
      try { await onSubmit(data); m.close(); } catch (err) { if (err.errors) showErrors(form, err.errors); toast(err.message, 'error'); setBusy(btn, false); }
    });
  }
  const del = async (what, url, reload) => {
    if (!(await confirmBox({ title: `Delete this ${what}?`, message: 'This cannot be undone.', confirmText: 'Delete', danger: true }))) return;
    try { await api(url, { method: 'DELETE' }); toast(`${what[0].toUpperCase() + what.slice(1)} deleted`, 'success'); reload(); } catch (e) { toast(e.message, 'error'); }
  };

  /* ---------------------------------------------------------------- Dashboard */
  const charts = [];
  async function dashboard() {
    loading();
    const s = await api('/admin/stats');
    view.innerHTML = `<div class="kpis"><div class="stat"><b>${money(s.kpi.revenue_today)}</b><span>revenue today</span></div><div class="stat"><b>${s.kpi.orders_today}</b><span>orders today</span></div>
      <div class="stat"><b>${money(s.kpi.revenue_month)}</b><span>revenue this month</span></div><div class="stat"><b>${s.kpi.active_orders}</b><span>active orders</span></div>
      <div class="stat"><b>${s.kpi.customers}</b><span>customers</span></div><div class="stat"><b>${s.kpi.unread_messages}</b><span>unread messages</span></div></div>
      <div class="charts"><div class="chart-box"><h3>Daily sales (last 14 days)</h3><canvas id="c-daily"></canvas></div><div class="chart-box"><h3>Top-selling items</h3><canvas id="c-top"></canvas></div>
      <div class="chart-box"><h3>Peak hours (orders by pickup hour)</h3><canvas id="c-peak"></canvas></div><div class="chart-box"><h3>Orders by status</h3><canvas id="c-status"></canvas></div></div>
      ${!s.top.length ? '<p class="notice" style="margin-top:1rem">No orders yet – place a few orders, or run <code>npm run demo-data</code> to fill these charts with sample data.</p>' : ''}`;
    if (!window.Chart) { view.insertAdjacentHTML('afterbegin', '<div class="alert alert-error">Charts could not load (Chart.js CDN unreachable). Check your internet connection.</div>'); return; }
    const css = getComputedStyle(document.documentElement); const col = (n) => css.getPropertyValue(n).trim();
    Chart.defaults.color = col('--muted'); Chart.defaults.font.family = 'Poppins, sans-serif'; Chart.defaults.borderColor = col('--line');
    const mk = (id, cfg) => { charts.push(new Chart($(id), cfg)); };
    mk('#c-daily', { type: 'line', data: { labels: s.daily.map((d) => d.date.slice(5)), datasets: [{ label: 'Revenue (PKR)', data: s.daily.map((d) => d.revenue), borderColor: col('--primary'), backgroundColor: col('--primary') + '33', fill: true, tension: 0.35 }] }, options: { plugins: { legend: { display: false } } } });
    mk('#c-top', { type: 'bar', data: { labels: s.top.map((t) => t.name), datasets: [{ label: 'Sold', data: s.top.map((t) => t.qty), backgroundColor: col('--green') }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } });
    mk('#c-peak', { type: 'bar', data: { labels: s.peak.map((p) => ((p.hour % 12) || 12) + (p.hour >= 12 ? 'pm' : 'am')), datasets: [{ label: 'Orders', data: s.peak.map((p) => p.orders), backgroundColor: col('--primary') }] }, options: { plugins: { legend: { display: false } } } });
    mk('#c-status', { type: 'doughnut', data: { labels: s.status.map((x) => x.status), datasets: [{ data: s.status.map((x) => x.n), backgroundColor: ['#E3A72F', '#B8641B', '#2F5D50', '#6FB09D', '#A33B3B'] }] } });
  }

  /* ------------------------------------------------------------------ Orders */
  async function orders() {
    const f = { status: 'active', date: today(), q: '' };
    view.innerHTML = `<div class="toolbar"><select id="o-status"><option value="active">Active (pending / preparing / ready)</option><option value="all">All statuses</option><option value="pending">Pending</option><option value="preparing">Preparing</option><option value="ready">Ready</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select>
      <input type="date" id="o-date" value="${f.date}"><button class="btn btn-ghost btn-sm" id="o-all">All dates</button><input type="search" id="o-q" placeholder="Search order #, name, email" class="grow"><button class="btn btn-outline btn-sm" id="o-refresh">Refresh</button></div><div id="o-list"></div>`;
    const NEXT = { pending: ['preparing', 'Start preparing'], preparing: ['ready', 'Mark ready'], ready: ['completed', 'Hand over'] };
    async function load() {
      const list = $('#o-list'); if (!list) return;
      const p = new URLSearchParams({ status: f.status === 'active' ? 'all' : f.status, date: f.date || 'all' }); if (f.q) p.set('q', f.q);
      let { orders: rows } = await api('/orders?' + p);
      if (f.status === 'active') rows = rows.filter((o) => ['pending', 'preparing', 'ready'].includes(o.status));
      list.innerHTML = rows.length ? `<div class="kitchen">${rows.map((o) => `<div class="ticket-card s-${o.status}"><div class="row spread"><span class="num">#${o.queue_number}</span>${statusBadge(o.status)}</div>
        <div class="muted" style="font-size:.82rem">${esc(o.order_number)} · ${esc(o.customer_name || 'Guest')} · pickup ${esc(o.queue_date)} ${esc(o.slot_label)}</div>
        <ul>${o.items.map((i) => `<li>${i.quantity} × ${esc(i.name)}</li>`).join('')}</ul>${o.notes ? `<div class="notice" style="margin-bottom:.5rem">📝 ${esc(o.notes)}</div>` : ''}
        <div class="row spread"><b>${money(o.total)}</b><span class="muted" style="font-size:.8rem">${esc(o.payment_method)} · ${esc(o.payment_status)}</span></div>
        <div class="actions" style="margin-top:.6rem">${NEXT[o.status] ? `<button class="btn btn-primary btn-sm" data-st="${o.id}" data-to="${NEXT[o.status][0]}">${NEXT[o.status][1]}</button>` : ''}${['pending', 'preparing', 'ready'].includes(o.status) ? `<button class="btn btn-ghost btn-sm" data-st="${o.id}" data-to="cancelled">Cancel</button>` : ''}</div></div>`).join('')}</div>` : emptyState('🍽️', 'No orders match', 'New orders appear here instantly.');
    }
    const safeLoad = () => load().catch((e) => toast(e.message, 'error'));
    $('#o-status').onchange = (e) => { f.status = e.target.value; safeLoad(); };
    $('#o-date').onchange = (e) => { f.date = e.target.value; safeLoad(); };
    $('#o-all').onclick = () => { f.date = ''; $('#o-date').value = ''; safeLoad(); };
    $('#o-q').oninput = debounce((e) => { f.q = e.target.value.trim(); safeLoad(); }, 300);
    $('#o-refresh').onclick = safeLoad;
    $('#o-list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-st]'); if (!b) return;
      if (b.dataset.to === 'cancelled' && !(await confirmBox({ title: 'Cancel this order?', message: 'Any payment will be refunded to the customer.', confirmText: 'Cancel order', danger: true }))) return;
      b.disabled = true;
      try { await api(`/orders/${b.dataset.st}/status`, { method: 'PATCH', body: { status: b.dataset.to } }); toast('Order updated', 'success'); } catch (err) { toast(err.message, 'error'); }
      safeLoad();
    });
    const rt = () => { if (current === 'orders') safeLoad(); };
    Realtime.on('order:new', (d) => { if (current === 'orders') { toast(`New order #${d.queue_number}`, 'info'); chime(); rt(); } });
    Realtime.on('order:updated', rt);
    const poll = setInterval(rt, 30000); cleanup = () => clearInterval(poll);
    await load();
  }

  /* ------------------------------------------------------------- QR pickup */
  function pickup() {
    view.innerHTML = `<div class="card scan-box"><h3>Hand over an order</h3><p class="muted">Scan the customer's QR code or type the 12-character code shown under it.</p>
      <form id="pk" class="row" novalidate><input id="pk-code" placeholder="ABCD-1234-EF56" autocomplete="off" style="flex:1;text-transform:uppercase" maxlength="14"><button class="btn btn-primary" type="submit">Look up</button></form>
      <button class="btn btn-outline btn-sm" id="pk-cam" style="margin-top:.7rem">📷 Scan with camera</button><div id="pk-video"></div><div id="pk-result" style="margin-top:1rem"></div></div>`;
    let stream; let scanTimer;
    const stopCam = () => { clearInterval(scanTimer); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; $('#pk-video').innerHTML = ''; };
    cleanup = stopCam;
    async function lookup(code) {
      const res = $('#pk-result');
      try {
        const { order: o } = await api('/orders/pickup/' + encodeURIComponent(code));
        res.innerHTML = `<div class="ticket-card s-${o.status}"><div class="row spread"><span class="num">#${o.queue_number}</span>${statusBadge(o.status)}</div><div class="muted">${esc(o.customer_name || 'Guest')} · pickup ${esc(o.slot_label)}</div>
          <ul>${o.items.map((i) => `<li>${i.quantity} × ${esc(i.name)}</li>`).join('')}</ul><b>${money(o.total)}</b> <span class="muted">(${esc(o.payment_method)} – ${esc(o.payment_status)})</span>
          <div class="actions" style="margin-top:.7rem">${o.status === 'ready' ? `<button class="btn btn-primary" id="pk-ok" data-code="${esc(o.pickup_code)}">Confirm hand-over</button>` : `<div class="alert alert-info" style="margin:0">${o.status === 'completed' ? 'Already handed over.' : o.status === 'cancelled' ? 'This order was cancelled.' : `Not ready yet (status: ${esc(o.status)}). Mark it Ready on the Orders page first.`}</div>`}</div></div>`;
      } catch (e) { res.innerHTML = `<div class="alert alert-error">${esc(e.message)}</div>`; }
    }
    $('#pk').onsubmit = (e) => { e.preventDefault(); const c = $('#pk-code').value.trim(); if (c) lookup(c); };
    $('#pk-result').addEventListener('click', async (e) => {
      if (e.target.id !== 'pk-ok') return;
      try { await api('/orders/pickup', { method: 'POST', body: { code: e.target.dataset.code } }); toast('Order handed over ✔', 'success'); $('#pk-result').innerHTML = '<div class="alert alert-ok">Handed over.</div>'; $('#pk-code').value = ''; $('#pk-code').focus(); } catch (err) { toast(err.message, 'error'); }
    });
    $('#pk-cam').onclick = async () => {
      if (stream) { stopCam(); return; }
      if (!('BarcodeDetector' in window)) { toast('Camera scanning is not supported in this browser – type the code instead (Chrome / Edge support scanning).', 'info', 6000); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        $('#pk-video').innerHTML = '<video autoplay playsinline muted></video>'; const v = $('video', $('#pk-video')); v.srcObject = stream;
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        scanTimer = setInterval(async () => { try { const r = await det.detect(v); if (r.length) { const code = r[0].rawValue; stopCam(); $('#pk-code').value = code; lookup(code); } } catch (err) { /* keep scanning */ } }, 400);
      } catch (err) { toast('Could not open the camera: ' + err.message, 'error'); }
    };
  }

  /* -------------------------------------------------------------- Menu items */
  async function menuItems() {
    loading();
    const [{ items }, { categories }] = await Promise.all([api('/admin/menu'), isAdmin ? api('/admin/categories') : Promise.resolve({ categories: [] })]);
    const catOpts = categories.map((c) => [c.id, `${c.emoji} ${c.name}`]);
    const fields = [
      { name: 'name', label: 'Name', required: true, full: true }, { name: 'category_id', label: 'Category', type: 'select', options: catOpts, required: true },
      { name: 'price', label: 'Price (PKR)', type: 'number', step: '1', min: 1, required: true }, { name: 'emoji', label: 'Emoji (shown if no photo)' },
      { name: 'prep_minutes', label: 'Prep time (min)', type: 'number', min: 1, value: 5 }, { name: 'calories', label: 'Calories', type: 'number', min: 0 },
      { name: 'description', label: 'Description', type: 'textarea', full: true }, { name: 'ingredients', label: 'Ingredients (comma separated)', type: 'textarea', full: true },
      { name: 'image', label: 'Photo (JPG/PNG/WebP, max 2 MB)', type: 'file', full: true },
      { name: 'is_veg', label: 'Diet', type: 'checkbox', hint: 'Vegetarian', checked: true }, { name: 'is_available', label: 'Stock', type: 'checkbox', hint: 'In stock', checked: true }, { name: 'is_featured', label: 'Home page', type: 'checkbox', hint: 'Featured' },
    ];
    const save = (id) => async (d) => {
      const fd = new FormData(); Object.entries(d).forEach(([k, v]) => { if (k === 'image') { if (v) fd.append('image', v); } else fd.append(k, v); });
      await api(id ? `/admin/menu/${id}` : '/admin/menu', { method: id ? 'PUT' : 'POST', form: fd }); toast('Menu item saved', 'success'); menuItems();
    };
    view.innerHTML = `<div class="toolbar">${isAdmin ? '<button class="btn btn-primary" id="mi-add">+ Add menu item</button>' : '<span class="muted">Toggle items out of stock when they run out.</span>'}<input type="search" id="mi-q" placeholder="Filter by name" class="grow"></div><div id="mi-table"></div>`;
    const draw = (q = '') => {
      const rows = items.filter((i) => i.name.toLowerCase().includes(q.toLowerCase())).map((i) => `<tr><td><div class="thumb">${i.image_url ? `<img src="${esc(i.image_url)}" alt="">` : esc(i.emoji)}</div></td><td><b>${esc(i.name)}</b><br><small class="muted">${esc(i.category_name)} · ${i.is_veg ? 'veg' : 'non-veg'}${i.is_featured ? ' · featured' : ''}</small></td>
        <td>${money(i.price)}${i.deal_percent ? `<br><small class="badge red">${i.deal_percent}% deal</small>` : ''}</td><td><label class="switch" title="In stock"><input type="checkbox" data-stock="${i.id}" ${i.is_available ? 'checked' : ''}><span></span></label></td>
        ${isAdmin ? `<td><div class="actions"><button class="btn btn-ghost btn-sm" data-edit="${i.id}">Edit</button><button class="btn btn-ghost btn-sm" data-del="${i.id}">Delete</button></div></td>` : ''}</tr>`);
      $('#mi-table').innerHTML = tableOrEmpty(['', 'Item', 'Price', 'In stock', ...(isAdmin ? ['Actions'] : [])], rows, 'Add your first menu item.');
    };
    draw();
    $('#mi-q').oninput = debounce((e) => draw(e.target.value), 200);
    $('#mi-add')?.addEventListener('click', () => formModal({ title: 'Add menu item', fields, onSubmit: save(null) }));
    $('#mi-table').addEventListener('change', async (e) => {
      const s = e.target.closest('[data-stock]'); if (!s) return;
      try { await api(`/admin/menu/${s.dataset.stock}/stock`, { method: 'PATCH', body: { is_available: s.checked } }); toast(s.checked ? 'Back in stock' : 'Marked out of stock', 'success', 1800); items.find((i) => i.id === Number(s.dataset.stock)).is_available = s.checked ? 1 : 0; } catch (err) { s.checked = !s.checked; toast(err.message, 'error'); }
    });
    $('#mi-table').addEventListener('click', (e) => {
      const ed = e.target.closest('[data-edit]'); const dl = e.target.closest('[data-del]');
      if (ed) { const it = items.find((i) => i.id === Number(ed.dataset.edit)); formModal({ title: `Edit ${it.name}`, fields, values: it, onSubmit: save(it.id) }); }
      if (dl) del('menu item', `/admin/menu/${dl.dataset.del}`, menuItems);
    });
  }

  /* -------------------------------------------------------------- Categories */
  async function categories() {
    loading(); const { categories: rows } = await api('/admin/categories');
    const fields = [{ name: 'name', label: 'Name', required: true }, { name: 'emoji', label: 'Emoji' }, { name: 'sort_order', label: 'Sort order', type: 'number', min: 0, value: 0 }, { name: 'description', label: 'Description', full: true }, { name: 'is_active', label: 'Visibility', type: 'checkbox', hint: 'Show on the website', checked: true }];
    const save = (id) => async (d) => { await api(id ? `/admin/categories/${id}` : '/admin/categories', { method: id ? 'PUT' : 'POST', body: d }); toast('Category saved', 'success'); categories(); };
    view.innerHTML = `<div class="toolbar"><button class="btn btn-primary" id="c-add">+ Add category</button></div>${tableOrEmpty(['Category', 'Items', 'Order', 'Visible', 'Actions'], rows.map((c) => `<tr><td>${esc(c.emoji)} <b>${esc(c.name)}</b><br><small class="muted">${esc(c.description || '')}</small></td><td>${c.item_count}</td><td>${c.sort_order}</td><td>${c.is_active ? '✔' : '—'}</td><td><div class="actions"><button class="btn btn-ghost btn-sm" data-edit="${c.id}">Edit</button><button class="btn btn-ghost btn-sm" data-del="${c.id}">Delete</button></div></td></tr>`), 'Add a category to organise the menu.')}`;
    $('#c-add').onclick = () => formModal({ title: 'Add category', fields, onSubmit: save(null) });
    view.onclick = (e) => { const ed = e.target.closest('[data-edit]'); const dl = e.target.closest('[data-del]'); if (ed) { const c = rows.find((x) => x.id === Number(ed.dataset.edit)); formModal({ title: 'Edit category', fields, values: c, onSubmit: save(c.id) }); } if (dl) del('category', `/admin/categories/${dl.dataset.del}`, categories); };
  }

  /* ------------------------------------------------------------------- Deals */
  async function deals() {
    loading(); const [{ deals: rows }, { items }] = await Promise.all([api('/admin/deals'), api('/admin/menu')]);
    const fields = [{ name: 'title', label: 'Title', required: true, full: true }, { name: 'menu_item_id', label: 'Menu item', type: 'select', options: items.map((i) => [i.id, i.name]), required: true }, { name: 'discount_percent', label: 'Discount %', type: 'number', min: 1, max: 90, required: true },
      { name: 'start_date', label: 'Start date', type: 'date', required: true, value: today() }, { name: 'end_date', label: 'End date', type: 'date', required: true, value: today() }, { name: 'description', label: 'Description', full: true }, { name: 'is_active', label: 'Status', type: 'checkbox', hint: 'Active', checked: true }];
    const save = (id) => async (d) => { await api(id ? `/admin/deals/${id}` : '/admin/deals', { method: id ? 'PUT' : 'POST', body: d }); toast('Deal saved', 'success'); deals(); };
    view.innerHTML = `<div class="toolbar"><button class="btn btn-primary" id="d-add">+ Add deal</button></div>${tableOrEmpty(['Deal', 'Item', 'Discount', 'Runs', 'Active', 'Actions'], rows.map((d) => `<tr><td><b>${esc(d.title)}</b></td><td>${esc(d.emoji)} ${esc(d.item_name)}</td><td>${d.discount_percent}%</td><td>${esc(d.start_date)} → ${esc(d.end_date)}</td><td>${d.is_active ? '✔' : '—'}</td><td><div class="actions"><button class="btn btn-ghost btn-sm" data-edit="${d.id}">Edit</button><button class="btn btn-ghost btn-sm" data-del="${d.id}">Delete</button></div></td></tr>`), 'Create a deal to show it on the home page.')}`;
    $('#d-add').onclick = () => formModal({ title: 'Add deal', fields, onSubmit: save(null) });
    view.onclick = (e) => { const ed = e.target.closest('[data-edit]'); const dl = e.target.closest('[data-del]'); if (ed) { const d = rows.find((x) => x.id === Number(ed.dataset.edit)); formModal({ title: 'Edit deal', fields, values: d, onSubmit: save(d.id) }); } if (dl) del('deal', `/admin/deals/${dl.dataset.del}`, deals); };
  }

  /* --------------------------------------------------------------- Time slots */
  async function slots(date = today()) {
    loading(); const { slots: rows } = await api('/admin/slots?date=' + date);
    view.innerHTML = `<div class="toolbar"><input type="date" id="s-date" value="${date}" min="${today()}"><button class="btn btn-outline btn-sm" id="s-bulk">Set capacity for whole day</button><span class="muted">Slots limit how many orders the kitchen takes per 15 minutes.</span></div>${tableOrEmpty(['Slot', 'Booked', 'Capacity', 'Status', ''], rows.map((s) => `<tr><td><b>${esc(s.start)} – ${esc(s.end)}</b></td><td>${s.booked}</td><td>${s.capacity}</td><td>${s.locked ? '<span class="badge">closed</span>' : s.available ? `<span class="badge green">${s.available} left</span>` : '<span class="badge red">full</span>'}</td><td><button class="btn btn-ghost btn-sm" data-cap="${s.id}" data-v="${s.capacity}" data-b="${s.booked}">Change capacity</button></td></tr>`), 'No slots for this date.')}`;
    $('#s-date').onchange = (e) => { if (e.target.value) slots(e.target.value); };
    $('#s-bulk').onclick = () => formModal({ title: `Capacity for ${date}`, fields: [{ name: 'capacity', label: 'Orders per slot', type: 'number', min: 1, max: 200, required: true, value: rows[0] ? rows[0].capacity : 8 }], onSubmit: async (d) => { const r = await api('/admin/slots/bulk', { method: 'PUT', body: { date, capacity: d.capacity } }); toast(`${r.updated} slots updated (slots with more bookings were kept)`, 'success'); slots(date); } });
    view.onclick = (e) => { const b = e.target.closest('[data-cap]'); if (!b) return; formModal({ title: 'Change slot capacity', fields: [{ name: 'capacity', label: `Capacity (min ${b.dataset.b} already booked)`, type: 'number', min: 1, max: 200, required: true, value: b.dataset.v }], onSubmit: async (d) => { await api(`/admin/slots/${b.dataset.cap}`, { method: 'PUT', body: d }); toast('Capacity updated', 'success'); slots(date); } }); };
  }

  /* ------------------------------------------------------------------- Users */
  async function users(q = '') {
    loading(); const { users: rows } = await api('/admin/users?q=' + encodeURIComponent(q));
    view.innerHTML = `<div class="toolbar"><input type="search" id="u-q" class="grow" placeholder="Search name or email" value="${esc(q)}"></div>${tableOrEmpty(['User', 'Role', 'Orders', 'Wallet', 'Active', 'Actions'], rows.map((u) => `<tr><td><b>${esc(u.name)}</b><br><small class="muted">${esc(u.email)}</small></td><td>${esc(u.role)}</td><td>${u.order_count}</td><td>${money(u.wallet_balance)}</td><td>${u.is_active ? '✔' : '—'}</td><td>${u.id === me.id ? '<span class="muted">you</span>' : `<div class="actions"><button class="btn btn-ghost btn-sm" data-edit="${u.id}">Edit</button><button class="btn btn-ghost btn-sm" data-del="${u.id}">Delete</button></div>`}</td></tr>`), 'No users found.')}`;
    $('#u-q').onchange = (e) => users(e.target.value.trim());
    view.onclick = (e) => {
      const ed = e.target.closest('[data-edit]'); const dl = e.target.closest('[data-del]');
      if (ed) { const u = rows.find((x) => x.id === Number(ed.dataset.edit)); formModal({ title: `Edit ${u.name}`, fields: [{ name: 'role', label: 'Role', type: 'select', options: [['customer', 'Customer'], ['staff', 'Staff'], ['admin', 'Admin']] }, { name: 'is_active', label: 'Account', type: 'checkbox', hint: 'Active (can sign in)' }], values: u, onSubmit: async (d) => { await api(`/admin/users/${u.id}`, { method: 'PUT', body: d }); toast('User updated', 'success'); users(q); } }); }
      if (dl) del('user', `/admin/users/${dl.dataset.del}`, () => users(q));
    };
  }

  /* ----------------------------------------------------- Messages & reviews */
  async function messages() {
    loading(); const { messages: rows } = await api('/admin/messages');
    view.innerHTML = rows.length ? rows.map((m) => `<div class="order-card" style="${m.is_read ? 'opacity:.75' : 'border-left:5px solid var(--primary)'}"><div class="row spread"><b>${esc(m.subject)}</b><small class="muted">${fmtDateTime(m.created_at)}</small></div><div class="muted" style="font-size:.85rem">${esc(m.name)} · <a href="mailto:${esc(m.email)}" style="text-decoration:underline">${esc(m.email)}</a></div><p style="margin:.6rem 0;white-space:pre-wrap">${esc(m.message)}</p>
      <div class="actions"><button class="btn btn-ghost btn-sm" data-read="${m.id}" data-v="${m.is_read ? 0 : 1}">Mark ${m.is_read ? 'unread' : 'read'}</button><a class="btn btn-outline btn-sm" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: ' + m.subject)}">Reply by email</a><button class="btn btn-ghost btn-sm" data-del="${m.id}">Delete</button></div></div>`).join('') : emptyState('📭', 'No messages yet', 'Messages sent from the Contact page land here.');
    view.onclick = async (e) => {
      const r = e.target.closest('[data-read]'); const d = e.target.closest('[data-del]');
      if (r) { try { await api(`/admin/messages/${r.dataset.read}/read`, { method: 'PUT', body: { is_read: Number(r.dataset.v) } }); messages(); } catch (err) { toast(err.message, 'error'); } }
      if (d) del('message', `/admin/messages/${d.dataset.del}`, messages);
    };
  }
  async function reviews() {
    loading(); const { reviews: rows } = await api('/admin/reviews');
    view.innerHTML = tableOrEmpty(['Dish', 'Customer', 'Rating', 'Comment', 'Date', ''], rows.map((r) => `<tr><td><b>${esc(r.item_name)}</b></td><td>${esc(r.user_name)}<br><small class="muted">${esc(r.user_email)}</small></td><td style="color:var(--gold);white-space:nowrap">${stars(r.rating)}</td><td>${esc(r.comment || '')}</td><td>${fmtDate(r.created_at)}</td><td><button class="btn btn-ghost btn-sm" data-del="${r.id}">Delete</button></td></tr>`), 'Customer reviews appear here.');
    view.onclick = (e) => { const d = e.target.closest('[data-del]'); if (d) del('review', `/admin/reviews/${d.dataset.del}`, reviews); };
  }

  /* ----------------------------------------------------------------- Reports */
  function reports() {
    const to = today(); const from = new Date(Date.now() - 29 * 864e5); const fromStr = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
    view.innerHTML = `<div class="card" style="max-width:560px"><h3>Export a report</h3><form id="rp" novalidate>
      <div class="field"><label for="rp-type">Report</label><select id="rp-type" name="type"><option value="orders">Orders (one row per order)</option><option value="items">Items sold (quantity &amp; revenue)</option></select></div>
      <div class="form-row"><div class="field"><label for="rp-from">From</label><input type="date" id="rp-from" name="from" value="${fromStr}"></div><div class="field"><label for="rp-to">To</label><input type="date" id="rp-to" name="to" value="${to}"></div></div>
      <div class="row"><button class="btn btn-primary" type="submit" data-f="csv">Download CSV</button><button class="btn btn-outline" type="submit" data-f="pdf">Download PDF</button></div></form></div>`;
    let fmt = 'csv'; $$('#rp button').forEach((b) => b.addEventListener('click', () => { fmt = b.dataset.f; }));
    $('#rp').onsubmit = async (e) => {
      e.preventDefault(); const v = formValues(e.target);
      if (v.from > v.to) { toast('The start date must be before the end date', 'error'); return; }
      try {
        const res = await api(`/admin/report?type=${v.type}&format=${fmt}&from=${v.from}&to=${v.to}`, { raw: true });
        const url = URL.createObjectURL(await res.blob()); const a = document.createElement('a'); a.href = url; a.download = `${v.type}-report-${v.from}_to_${v.to}.${fmt}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); toast('Report downloaded', 'success');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  /* ------------------------------------------------------------------ Router */
  const VIEWS = { dashboard, orders, pickup, menu: menuItems, categories, deals, slots: () => slots(), users: () => users(), messages, reviews, reports };
  async function go(name) {
    if (!SECTIONS.find((s) => s[0] === name)) name = SECTIONS[0][0];
    if (cleanup) { cleanup(); cleanup = null; }
    charts.splice(0).forEach((c) => c.destroy());
    current = name; view.onclick = null; location.hash = name; $('#adm-side').classList.remove('open');
    $$('#adm-nav button').forEach((b) => b.classList.toggle('active', b.dataset.s === name));
    title.textContent = SECTIONS.find((s) => s[0] === name)[2];
    try { await VIEWS[name](); } catch (e) { view.innerHTML = emptyState('⚠️', 'Could not load this section', e.message, '<button class="btn btn-primary" id="retry">Try again</button>'); $('#retry').onclick = () => go(name); }
  }
  $('#adm-nav').innerHTML = SECTIONS.map((s) => `<button data-s="${s[0]}">${s[1]} ${s[2]}${s[0] === 'messages' ? '<span class="count hidden" id="msg-count"></span>' : ''}</button>`).join('');
  $('#adm-nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.s); });
  $('#adm-logout').onclick = Auth.logout;
  $('#adm-theme').onclick = () => { const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', t); store.set('kc_theme', t); if (current === 'dashboard') go('dashboard'); };
  $('#adm-burger').onclick = () => $('#adm-side').classList.toggle('open');
  window.addEventListener('hashchange', () => { if (location.hash.slice(1) !== current) go(location.hash.slice(1)); });
  if (isAdmin) api('/admin/stats').then((s) => { const c = $('#msg-count'); if (c && s.kpi.unread_messages) { c.textContent = s.kpi.unread_messages; c.classList.remove('hidden'); } }).catch(() => {});
  go(location.hash.slice(1) || SECTIONS[0][0]);
})();
