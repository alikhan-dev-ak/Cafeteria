exports.round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
exports.pad = (n, len = 2) => String(n).padStart(len, '0');
exports.ymd = (d = new Date()) => `${d.getFullYear()}-${exports.pad(d.getMonth() + 1)}-${exports.pad(d.getDate())}`;
exports.placeholders = (arr) => arr.map(() => '?').join(',');
exports.formatCode = (code) => String(code).match(/.{1,4}/g).join('-'); // ABCD1234EF56 -> ABCD-1234-EF56
exports.normalizeCode = (code) => String(code || '').toUpperCase().replace(/[^A-F0-9]/g, '');
exports.addDays = (dateStr, n) => { const [y, m, d] = dateStr.split('-').map(Number); return exports.ymd(new Date(y, m - 1, d + n)); };
exports.fmt12 = (t) => { const [h, m] = String(t).split(':').map(Number); return `${h % 12 || 12}:${exports.pad(m)} ${h >= 12 ? 'PM' : 'AM'}`; };
exports.timeToMinutes = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
exports.like = (s) => `%${String(s).replace(/[\\%_]/g, '\\$&')}%`;
exports.str = (v) => (typeof v === 'string' ? v.trim() : '');
exports.csvCell = (v) => { if (v === null || v === undefined) return ''; let s = String(v); if (typeof v !== 'number' && /^[=+\-@]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
