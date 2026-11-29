// Choose a new password using the ?token= from the reset link.
(() => {
  const form = $('#reset-form'); const token = qs('token');
  if (!token) { showAlert($('#alert'), 'This reset link is incomplete. Please request a new one from the sign-in page.'); form.classList.add('hidden'); return; }
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); clearErrors(form); const v = formValues(form); const errs = {};
    if (v.password.length < 8 || !/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) errs.password = 'Use 8+ characters with a letter and a number';
    if (v.confirm !== v.password) errs.confirm = 'Passwords do not match';
    if (Object.keys(errs).length) { showErrors(form, errs); return; }
    const btn = $('button[type=submit]', form); setBusy(btn, true, 'Updating…');
    try { const r = await api('/auth/reset', { method: 'POST', body: { token, password: v.password } }); showAlert($('#alert'), esc(r.message) + ' <a href="/login.html" style="text-decoration:underline">Sign in</a>', 'ok'); form.classList.add('hidden'); }
    catch (err) { showAlert($('#alert'), esc(err.message)); setBusy(btn, false); }
  });
})();
