// Runs before first paint (loaded in <head>) so the saved theme never flashes.
(function () {
  var t = null; try { t = localStorage.getItem('kc_theme'); } catch (e) { /* storage blocked */ }
  if (!t) t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
})();
