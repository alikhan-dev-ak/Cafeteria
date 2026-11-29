// Tiny schema validator.  validate({ name:{type:'string', required:true, min:2} })
// Cleaned values end up in req.valid; only keys present in the request are returned.
const { AppError } = require('./errors');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function check(key, rule, raw) {
  const label = rule.label || key;
  switch (rule.type) {
    case 'string': {
      const v = String(raw).trim();
      if (rule.min && v.length < rule.min) throw new Error(`${label} must be at least ${rule.min} characters`);
      if (rule.max && v.length > rule.max) throw new Error(`${label} must be at most ${rule.max} characters`);
      if (rule.pattern && !rule.pattern.test(v)) throw new Error(rule.patternMessage || `${label} is not valid`);
      return v;
    }
    case 'email': {
      const v = String(raw).trim().toLowerCase();
      if (!EMAIL.test(v) || v.length > 160) throw new Error('Enter a valid email address');
      return v;
    }
    case 'password': {
      const v = String(raw);
      if (v.length < 8) throw new Error('Password must be at least 8 characters');
      if (v.length > 72) throw new Error('Password must be at most 72 characters');
      if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) throw new Error('Password needs at least one letter and one number');
      return v;
    }
    case 'int':
    case 'number': {
      const n = Number(raw);
      if (!Number.isFinite(n)) throw new Error(`${label} must be a number`);
      if (rule.type === 'int' && !Number.isInteger(n)) throw new Error(`${label} must be a whole number`);
      if (rule.min !== undefined && n < rule.min) throw new Error(`${label} must be at least ${rule.min}`);
      if (rule.max !== undefined && n > rule.max) throw new Error(`${label} must be at most ${rule.max}`);
      return n;
    }
    case 'boolean':
      return [true, 'true', 1, '1', 'on'].includes(raw) ? 1 : 0;
    case 'date': {
      const v = String(raw);
      if (!DATE.test(v) || Number.isNaN(Date.parse(v))) throw new Error(`${label} must be a valid date (YYYY-MM-DD)`);
      return v;
    }
    case 'datetime': {
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) throw new Error(`${label} must be a valid date and time`);
      return d;
    }
    case 'enum':
      if (!rule.values.includes(raw)) throw new Error(`${label} must be one of: ${rule.values.join(', ')}`);
      return raw;
    default:
      return raw;
  }
}

exports.validate = (schema) => (req, res, next) => {
  const out = {};
  const errors = {};
  for (const [key, rule] of Object.entries(schema)) {
    const raw = req.body ? req.body[key] : undefined;
    const empty = raw === undefined || raw === null || raw === '';
    if (empty) {
      if (rule.required) errors[key] = `${rule.label || key} is required`;
      else if (rule.nullable && raw !== undefined) out[key] = null;
      else if (rule.default !== undefined) out[key] = rule.default;
      continue;
    }
    try { out[key] = check(key, rule, raw); } catch (e) { errors[key] = e.message; }
  }
  if (Object.keys(errors).length) return next(new AppError(Object.values(errors)[0], 422, errors));
  req.valid = out;
  return next();
};
