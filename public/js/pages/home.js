// Home page: live stats, today's deals, featured dishes, testimonials.
(async () => {
  $('#featured').innerHTML = skeletonCards(4);
  $('#deals').innerHTML = '<div class="skeleton" style="height:110px"></div><div class="skeleton" style="height:110px"></div>';
  const [stats, deals, featured, reviews] = await Promise.allSettled([api('/stats/public'), api('/deals'), api('/menu?featured=1&limit=8'), api('/reviews/featured')]);
  await Favs.load();

  if (stats.status === 'fulfilled') {
    const s = stats.value;
    [['st-orders', s.orders_served], ['st-items', s.menu_items], ['st-rating', s.avg_rating]].forEach(([id, v]) => { const el = $('#' + id); el.dataset.counter = v; el.textContent = '0'; });
    initCounters($('.hero-stats'));
  }
  const dealsEl = $('#deals');
  if (deals.status === 'fulfilled' && deals.value.deals.length) {
    dealsEl.innerHTML = deals.value.deals.map((d) => `<div class="deal-card fade-up">
      <a href="/item.html?id=${d.item_id}">${foodArt({ emoji: d.emoji, image_url: d.image_url, category_id: d.category_id, name: d.name })}</a>
      <div style="flex:1"><span class="badge red">${d.discount_percent}% off</span><h3 style="margin:.3rem 0 0;font-size:1.05rem">${esc(d.title)}</h3>
        <div class="muted" style="font-size:.85rem">${esc(d.name)}</div>
        <div class="row spread" style="margin-top:.4rem"><span class="price">${money(d.final_price)}<small>${money(d.price)}</small></span>
        <button class="btn btn-primary btn-sm" data-add="${d.item_id}" data-name="${esc(d.name)}" data-price="${d.final_price}" data-emoji="${esc(d.emoji)}" data-img="${esc(d.image_url || '')}" data-veg="${d.is_veg}" data-cat="${d.category_id}" ${d.is_available ? '' : 'disabled'}>Add</button></div></div></div>`).join('');
  } else dealsEl.innerHTML = emptyState('🏷️', 'No deals right now', 'Check back soon – new offers appear here every day.');

  $('#featured').innerHTML = featured.status === 'fulfilled' && featured.value.items.length ? featured.value.items.map(itemCard).join('') : emptyState('🍽️', 'Menu coming soon', 'We are updating our dishes.');

  const rev = $('#reviews');
  if (reviews.status === 'fulfilled' && reviews.value.reviews.length) {
    rev.innerHTML = reviews.value.reviews.slice(0, 3).map((r, i) => `<div class="quote" data-aos="fade-up" data-aos-delay="${i * 100}"><span class="stars" aria-label="${r.rating} stars">${stars(r.rating)}</span>
      <p>“${esc(r.comment)}”</p><small class="muted">${esc(r.user_name)} on ${esc(r.emoji)} ${esc(r.item_name)}</small></div>`).join('');
    refreshReveal();
  } else rev.innerHTML = emptyState('💬', 'No reviews yet', 'Be the first to review a dish after your order.');
})();
