// FAQ accordion + live search.
$$('.faq-item').forEach((item) => {
  const btn = $('button', item); const ans = $('.ans', item);
  btn.addEventListener('click', () => { const open = btn.getAttribute('aria-expanded') === 'true'; btn.setAttribute('aria-expanded', !open); ans.style.maxHeight = open ? 0 : ans.scrollHeight + 'px'; });
});
$('#faq-search').addEventListener('input', debounce((e) => {
  const q = e.target.value.trim().toLowerCase(); let shown = 0;
  $$('.faq-item').forEach((i) => { const hit = !q || i.textContent.toLowerCase().includes(q); i.classList.toggle('hidden', !hit); if (hit) shown += 1; });
  $('#faq-empty').classList.toggle('hidden', shown > 0);
}, 150));
