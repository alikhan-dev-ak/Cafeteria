// Build-your-own meal: pick from categories, live price + combo discount (3+ categories), add all to cart.
(async () => {
  const stepsEl = $('#steps'); const sum = $('#combo-sum');
  stepsEl.innerHTML = '<div class="skeleton" style="height:200px"></div>';
  let cats = []; let items = [];
  const picked = new Map(); // category_id -> item
  try {
    const [c, m] = await Promise.all([api('/categories'), api('/menu')]);
    cats = c.categories; items = m.items;
  } catch (e) { stepsEl.innerHTML = emptyState('⚠️', 'Could not load the menu', e.message); return; }

  const PERCENT = 15; // display only – the server applies the real combo discount from .env
  function renderSteps() {
    stepsEl.innerHTML = cats.map((c) => {
      const list = items.filter((i) => i.category_id === c.id);
      return `<div class="card"><h3>${esc(c.emoji)} ${esc(c.name)} <span class="muted" style="font-size:.8rem;font-family:var(--body)">pick one (optional)</span></h3>
        <div class="pick-grid">${list.map((i) => `<button class="pick ${picked.get(c.id)?.id === i.id ? 'selected' : ''}" data-pick="${i.id}" data-cat="${c.id}" ${i.is_available ? '' : 'disabled'} aria-pressed="${picked.get(c.id)?.id === i.id}"><span class="e">${esc(i.emoji)}</span><b>${esc(i.name)}</b>${money(i.final_price)}${i.is_available ? '' : '<br><small>Sold out</small>'}</button>`).join('')}</div></div>`;
    }).join('');
  }
  function renderSum() {
    const list = [...picked.values()]; const subtotal = list.reduce((s, i) => s + i.final_price, 0); const ok = picked.size >= 3;
    const disc = ok ? Math.round(subtotal * PERCENT) / 100 : 0;
    sum.innerHTML = list.length ? `${list.map((i) => `<div class="sum-row"><span>${esc(i.emoji)} ${esc(i.name)}</span><span>${money(i.final_price)}</span></div>`).join('')}
      <div class="sum-row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
      ${ok ? `<div class="sum-row save"><span>Combo discount (${PERCENT}%)</span><span>−${money(disc)}</span></div>` : `<div class="notice" style="margin:.6rem 0">Pick from ${3 - picked.size} more categor${3 - picked.size === 1 ? 'y' : 'ies'} to unlock ${PERCENT}% off.</div>`}
      <div class="sum-row total"><span>Combo total</span><span>${money(subtotal - disc)}</span></div>
      <p class="muted" style="font-size:.8rem">Tax is added at checkout.</p>
      <button class="btn btn-primary btn-block" id="add-combo">Add combo to cart</button><button class="btn btn-ghost btn-block" id="clear-combo" style="margin-top:.5rem">Clear selection</button>`
      : '<p class="muted">Pick a dish from any category to start building your meal.</p>';
  }
  stepsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]'); if (!b || b.disabled) return;
    const cat = Number(b.dataset.cat); const item = items.find((i) => i.id === Number(b.dataset.pick));
    if (picked.get(cat)?.id === item.id) picked.delete(cat); else picked.set(cat, item);
    renderSteps(); renderSum();
  });
  sum.addEventListener('click', (e) => {
    if (e.target.id === 'clear-combo') { picked.clear(); renderSteps(); renderSum(); }
    if (e.target.id === 'add-combo') { [...picked.values()].forEach((i) => Cart.add(i, 1, picked.size >= 3)); toast('Combo added to your cart', 'success'); location.href = '/cart.html'; }
  });
  renderSteps(); renderSum();
})();
