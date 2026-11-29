// Contact form -> saved in the contact_messages table.
(() => {
  const form = $('#contact-form'); const u = Auth.user();
  const prefill = () => { if (u) { form.elements.name.value = u.name; form.elements.email.value = u.email; } };
  prefill();
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); clearErrors(form); showAlert($('#alert'), '');
    const v = formValues(form); const errs = {};
    if (v.name.trim().length < 2) errs.name = 'Please enter your name';
    if (!EMAIL_RE.test(v.email.trim())) errs.email = 'Enter a valid email address';
    if (v.subject.trim().length < 3) errs.subject = 'Please add a subject';
    if (v.message.trim().length < 10) errs.message = 'Your message should be at least 10 characters';
    if (Object.keys(errs).length) { showErrors(form, errs); return; }
    const btn = $('button[type=submit]', form); setBusy(btn, true, 'Sending…');
    try { const r = await api('/contact', { method: 'POST', body: v }); showAlert($('#alert'), esc(r.message), 'ok'); form.reset(); prefill(); toast('Message sent', 'success'); }
    catch (err) { if (err.errors) showErrors(form, err.errors); showAlert($('#alert'), esc(err.message)); }
    finally { setBusy(btn, false); }
  });
})();
