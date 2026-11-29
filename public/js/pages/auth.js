// Login / register / forgot-password tabs.
(() => {
  const forms = { login: $('#login-form'), register: $('#register-form'), forgot: $('#forgot-form') };
  const alertEl = $('#alert');
  const next = safeNext(qs('next'));
  if (Auth.token()) { location.replace(next); return; }

  function show(tab) {
    Object.entries(forms).forEach(([k, f]) => f.classList.toggle('hidden', k !== tab));
    $$('#auth-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $('#auth-tabs').classList.toggle('hidden', tab === 'forgot'); showAlert(alertEl, '');
  }
  show(qs('tab') === 'register' ? 'register' : 'login');
  $('#auth-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.tab); });
  $('#to-forgot').addEventListener('click', (e) => { e.preventDefault(); show('forgot'); });
  $('#to-login').addEventListener('click', (e) => { e.preventDefault(); show('login'); });

  $('#r-pass').addEventListener('input', (e) => {
    const v = e.target.value; let s = 0;
    if (v.length >= 8) s += 1; if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s += 1; if (/\d/.test(v)) s += 1; if (/[^A-Za-z0-9]/.test(v) || v.length >= 12) s += 1;
    const bar = $('#strength'); bar.style.width = s * 25 + '%'; bar.style.background = ['#A33B3B', '#A33B3B', '#E3A72F', '#6FB09D', '#2F5D50'][s];
  });

  function done(r) {
    Auth.save(r.token, r.user);
    location.href = next !== '/' ? next : (r.user.role === 'customer' ? '/' : '/admin/');
  }

  forms.login.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = forms.login; clearErrors(f); showAlert(alertEl, '');
    const v = formValues(f); const errs = {};
    if (!EMAIL_RE.test(v.email.trim())) errs.email = 'Enter a valid email address';
    if (!v.password) errs.password = 'Enter your password';
    if (Object.keys(errs).length) { showErrors(f, errs); return; }
    const btn = $('button[type=submit]', f); setBusy(btn, true, 'Signing in…');
    try { done(await api('/auth/login', { method: 'POST', body: { email: v.email.trim(), password: v.password } })); }
    catch (err) { showAlert(alertEl, esc(err.message)); setBusy(btn, false); }
  });

  forms.register.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = forms.register; clearErrors(f); showAlert(alertEl, '');
    const v = formValues(f); const errs = {};
    if (v.name.trim().length < 2) errs.name = 'Enter your full name';
    if (!EMAIL_RE.test(v.email.trim())) errs.email = 'Enter a valid email address';
    if (v.phone && !/^[0-9+()\-\s]{6,20}$/.test(v.phone)) errs.phone = 'Enter a valid phone number';
    if (v.password.length < 8 || !/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) errs.password = 'Use 8+ characters with a letter and a number';
    if (v.confirm !== v.password) errs.confirm = 'Passwords do not match';
    if (Object.keys(errs).length) { showErrors(f, errs); return; }
    const btn = $('button[type=submit]', f); setBusy(btn, true, 'Creating account…');
    try { done(await api('/auth/register', { method: 'POST', body: { name: v.name, email: v.email, phone: v.phone, password: v.password } })); }
    catch (err) { if (err.errors) showErrors(f, err.errors); showAlert(alertEl, esc(err.message)); setBusy(btn, false); }
  });

  forms.forgot.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = forms.forgot; clearErrors(f); showAlert(alertEl, '');
    const v = formValues(f);
    if (!EMAIL_RE.test(v.email.trim())) { showErrors(f, { email: 'Enter a valid email address' }); return; }
    const btn = $('button[type=submit]', f); setBusy(btn, true, 'Sending…');
    try {
      const r = await api('/auth/forgot', { method: 'POST', body: { email: v.email.trim() } });
      // No e-mail server in this demo: in development the API returns the link so you can click it.
      showAlert(alertEl, esc(r.message) + (r.dev_reset_link ? `<br><br><b>Development mode:</b> <a href="${esc(r.dev_reset_link)}" style="text-decoration:underline">open your reset link</a>` : ''), 'ok');
    } catch (err) { showAlert(alertEl, esc(err.message)); }
    finally { setBusy(btn, false); }
  });
})();
