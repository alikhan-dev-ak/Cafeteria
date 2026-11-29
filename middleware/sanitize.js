// XSS defence in depth: strip HTML tags from every incoming string (passwords are left untouched).
// The frontend additionally escapes every value it renders.
const strip = (s) => s.replace(/<[^>]*>/g, '').replace(/[<>]/g, '');

function walk(value, key) {
  if (typeof value === 'string') return /password/i.test(key || '') ? value : strip(value);
  if (Array.isArray(value)) return value.map((v) => walk(v, key));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = walk(v, k);
    return out;
  }
  return value;
}

exports.sanitizeBody = (req, res, next) => {
  if (req.body && typeof req.body === 'object') req.body = walk(req.body);
  next();
};
