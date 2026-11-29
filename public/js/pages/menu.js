// Menu page: category tabs, search, diet / price / rating filters, sorting – state is kept in the URL.
(async () => {
  const grid = $('#grid');
  const p = new URLSearchParams(location.search);
  const state = { category: p.get('category') || '', q: p.get('q') || '', veg: p.get('veg') || '', max: p.get('max') || '2000', rating: p.get('rating') || '', sort: p.get('sort') || '' };
  $('#f-q').value = state.q; $('#f-price').value = state.max; $('#f-rating').value = state.rating; $('#f-sort').value = state.sort;
  $$('#f-veg button').forEach((b) => b.classList.toggle('active', b.dataset.v === state.veg));
  const priceLabel = () => { $('#f-price-v').textContent = Number($('#f-price').value) >= 2000 ? 'Any' : money(Number($('#f-price').value)); };
  priceLabel();

  try {
    const { categories } = await api('/categories');
    $('#cat-tabs').innerHTML = '<button class="tab" data-c="" role="tab">🍽️ All</button>' + categories.map((c) => `<button class="tab" data-c="${esc(c.slug)}" role="tab">${esc(c.emoji)} ${esc(c.name)}</button>`).join('');
  } catch (e) { toast(e.message, 'error'); }
  const markTabs = () => $$('#cat-tabs .tab').forEach((t) => { const on = t.dataset.c === state.category; t.classList.toggle('active', on); t.setAttribute('aria-selected', on); });

  let seq = 0;
  async function load() {
    markTabs();
    const params = new URLSearchParams();
    if (state.category) params.set('category', state.category);
    if (state.q) params.set('q', state.q);
    if (state.veg) params.set('veg', state.veg);
    if (Number(state.max) < 2000) params.set('max', state.max);
    if (state.rating) params.set('rating', state.rating);
    if (state.sort) params.set('sort', state.sort);
    history.replaceState(null, '', params.toString() ? '?' + params : location.pathname);
    const mine = ++seq;
    grid.innerHTML = skeletonCards(8);
    try {
      const [{ items }] = await Promise.all([api('/menu?' + params), Favs.load()]);
      if (mine !== seq) return;
      $('#count').textContent = `${items.length} ${items.length === 1 ? 'dish' : 'dishes'} found`;
      grid.innerHTML = items.length ? items.map(itemCard).join('')
        : `<div style="grid-column:1/-1">${emptyState('🔍', 'Nothing matches your filters', 'Try removing a filter or searching for something else.', '<button class="btn btn-primary" id="empty-reset">Clear all filters</button>')}</div>`;
    } catch (e) { grid.innerHTML = `<div style="grid-column:1/-1">${emptyState('⚠️', 'Could not load the menu', e.message, '<button class="btn btn-primary" id="retry">Try again</button>')}</div>`; }
  }
  const reset = () => { Object.assign(state, { category: '', q: '', veg: '', max: '2000', rating: '', sort: '' }); $('#f-q').value = ''; $('#f-price').value = 2000; $('#f-rating').value = ''; $('#f-sort').value = ''; $$('#f-veg button').forEach((b) => b.classList.toggle('active', !b.dataset.v)); priceLabel(); load(); };

  $('#cat-tabs').addEventListener('click', (e) => { const t = e.target.closest('.tab'); if (t) { state.category = t.dataset.c; load(); } });
  $('#f-q').addEventListener('input', debounce((e) => { state.q = e.target.value.trim(); load(); }, 300));
  $('#f-veg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.veg = b.dataset.v; $$('#f-veg button').forEach((x) => x.classList.toggle('active', x === b)); load(); });
  $('#f-price').addEventListener('input', (e) => { state.max = e.target.value; priceLabel(); });
  $('#f-price').addEventListener('change', load);
  $('#f-rating').addEventListener('change', (e) => { state.rating = e.target.value; load(); });
  $('#f-sort').addEventListener('change', (e) => { state.sort = e.target.value; load(); });
  $('#f-reset').addEventListener('click', reset);
  grid.addEventListener('click', (e) => { if (e.target.id === 'empty-reset') reset(); if (e.target.id === 'retry') load(); });
  load();
})();
