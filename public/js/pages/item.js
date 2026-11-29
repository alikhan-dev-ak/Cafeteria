// Item detail: description, ingredients, quantity selector, reviews and related dishes.
(async () => {
  const id = Number(qs('id'));
  const root = $('#detail');
  if (!id) { root.innerHTML = emptyState('🤷', 'No dish selected', 'Pick a dish from the menu.', '<a class="btn btn-primary" href="/menu.html">Go to menu</a>'); return; }
  let qty = 1;

  async function load() {
    let data;
    try { [data] = await Promise.all([api('/menu/' + id), Favs.load()]); } catch (e) {
      root.innerHTML = emptyState('😕', e.status === 404 ? 'Dish not found' : 'Could not load this dish', e.message, '<a class="btn btn-primary" href="/menu.html">Back to menu</a>'); return;
    }
    const it = data.item;
    document.title = `${it.name} | Kettle & Crumb Cafeteria`;
    const ing = (it.ingredients || '').split(',').map((s) => s.trim()).filter(Boolean);
    root.innerHTML = `<div class="detail"><div class="gallery">${foodArt(it)}</div>
      <div><div class="row"><span class="veg-dot ${it.is_veg ? 'veg' : 'nonveg'}"></span><span class="badge">${esc(it.category_emoji)} ${esc(it.category_name)}</span>${it.deal_percent ? `<span class="badge red">${it.deal_percent}% off today</span>` : ''}${it.is_available ? '' : '<span class="badge red">Sold out</span>'}</div>
        <h1 style="font-size:clamp(1.9rem,4vw,2.6rem);margin-top:.6rem">${esc(it.name)}</h1>
        <div class="muted">${it.rating_count ? `<span style="color:var(--gold)">${stars(it.rating_avg)}</span> ${Number(it.rating_avg).toFixed(1)} · ${it.rating_count} reviews` : 'No reviews yet'}</div>
        <p style="margin-top:1rem">${esc(it.description || '')}</p>
        <div class="facts"><span class="badge">⏱ ${it.prep_minutes} min prep</span>${it.calories ? `<span class="badge">🔥 ${it.calories} kcal</span>` : ''}<span class="badge">${it.is_veg ? '🌱 Vegetarian' : '🍖 Contains meat / egg'}</span></div>
        ${ing.length ? `<h4 style="font-family:var(--body);margin:1rem 0 .4rem">Ingredients</h4><div class="chips">${ing.map((i) => `<span class="badge">${esc(i)}</span>`).join('')}</div>` : ''}
        <div class="price-big" style="margin:1.4rem 0 .8rem">${priceHtml(it)}</div>
        <div class="row"><div class="qty" role="group" aria-label="Quantity"><button id="q-minus" aria-label="Decrease quantity">−</button><output id="q-val">1</output><button id="q-plus" aria-label="Increase quantity">+</button></div>
          <button class="btn btn-primary btn-lg" id="add-btn" ${addAttrs(it)} data-qty="1" ${it.is_available ? '' : 'disabled'}>Add to cart</button>
          <button class="btn btn-outline btn-lg" id="buy-btn" ${it.is_available ? '' : 'disabled'}>Order now</button>
          <button class="icon-btn fav-btn ${Favs.has(it.id) ? 'active' : ''}" style="position:static;background:var(--card)" data-fav="${it.id}" aria-label="Toggle favorite">♥</button></div></div></div>`;

    const setQty = (n) => { qty = Math.max(1, Math.min(20, n)); $('#q-val').textContent = qty; $('#add-btn').dataset.qty = qty; $('#add-btn').textContent = `Add ${qty} to cart · ${money(it.final_price * qty)}`; };
    $('#q-minus').onclick = () => setQty(qty - 1); $('#q-plus').onclick = () => setQty(qty + 1); setQty(qty);
    $('#buy-btn').onclick = () => { Cart.add(it, qty); location.href = '/cart.html'; };

    $('#reviews').innerHTML = data.reviews.length ? data.reviews.map((r) => `<div class="review"><div class="row spread"><b>${esc(r.user_name)}</b><small class="muted">${fmtDate(r.created_at)}</small></div><div class="stars">${stars(r.rating)}</div><p style="margin:.3rem 0 0">${esc(r.comment || '')}</p></div>`).join('') : emptyState('💬', 'No reviews yet', 'Tried this dish? Tell others what you think.');
    renderReviewForm();
    $('#related-wrap').classList.toggle('hidden', !data.related.length);
    $('#related').innerHTML = data.related.map(itemCard).join('');
  }

  function renderReviewForm() {
    const wrap = $('#review-form-wrap');
    if (!Auth.token()) { wrap.innerHTML = `<div class="card"><h3>Share your thoughts</h3><p class="muted">Sign in to rate this dish.</p><a class="btn btn-primary" href="/login.html?next=${encodeURIComponent(location.pathname + location.search)}">Sign in</a></div>`; return; }
    wrap.innerHTML = `<div class="card"><h3>Write a review</h3><form id="rv-form" novalidate>
      <div class="field"><label>Your rating</label><div class="star-input">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" id="s${n}" value="${n}"><label for="s${n}" title="${n} stars">★</label>`).join('')}</div><div class="field-error"></div></div>
      <div class="field"><label for="rv-c">Comment (optional)</label><textarea id="rv-c" name="comment" maxlength="500" placeholder="What did you like?"></textarea></div>
      <button class="btn btn-primary" type="submit">Post review</button></form></div>`;
    $('#rv-form').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target; clearErrors(f); const v = formValues(f);
      if (!v.rating) { const fe = $('.field-error', f); fe.textContent = 'Choose a star rating'; return; }
      const btn = $('button[type=submit]', f); setBusy(btn, true, 'Posting…');
      try { const r = await api(`/menu/${id}/reviews`, { method: 'POST', body: { rating: Number(v.rating), comment: v.comment } }); toast(r.message, 'success'); await load(); }
      catch (err) { toast(err.message, 'error'); setBusy(btn, false); }
    });
  }
  load();
})();
