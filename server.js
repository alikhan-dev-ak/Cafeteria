// Kettle & Crumb Cafeteria – Express + Socket.io server. Serves the REST API and the static website.
const path = require('path');
const http = require('http');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const config = require('./config/config');
const db = require('./config/db');
const realtime = require('./services/realtime');
const { sanitizeBody } = require('./middleware/sanitize');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();
const server = http.createServer(app);
// On Vercel (serverless) there is no long-running server, so live sockets are skipped and pages poll instead.
const SERVERLESS = !!process.env.VERCEL;
if (!SERVERLESS) realtime.init(server);

if (config.trustProxy) app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers. Inline scripts are NOT allowed – every page loads its code from /js.
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"], baseUri: ["'self'"], formAction: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'self'"],
      scriptSrc: ["'self'", 'https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'], mediaSrc: ["'self'", 'blob:', 'data:'],
      connectSrc: ["'self'", 'ws:', 'wss:'],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// CORS: same-origin requests always work; extra origins can be added with CLIENT_ORIGIN in .env
app.use('/api', cors((req, cb) => {
  const origin = req.header('Origin');
  let ok = !origin || config.clientOrigins.includes(origin);
  try { if (origin && new URL(origin).host === req.headers.host) ok = true; } catch (e) { ok = false; }
  cb(null, { origin: ok, credentials: true });
}));

app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 1500, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests. Please slow down.' } }));
app.use(express.json({ limit: '100kb' }));
app.use(sanitizeBody);

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));
app.use('/api', (req, res, next) => require('./services/schema').ensure().then(() => next(), next)); // upgrade old databases once
app.use('/api', require('./routes'));

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], maxAge: config.env === 'production' ? '1h' : 0 }));
app.use(notFound);
app.use(errorHandler);

async function start() {
  try { await db.query('SELECT 1'); } catch (e) {
    console.error('\n✖ Cannot connect to MySQL:', e.code || e.message);
    console.error('  Check DB_HOST / DB_USER / DB_PASSWORD / DB_NAME in your .env file and that the schema has been imported (npm run db:setup).\n');
    process.exit(1);
  }
  server.listen(config.port, () => console.log(`\n☕ Kettle & Crumb running at http://localhost:${config.port}\n   Admin panel:  http://localhost:${config.port}/admin/\n`));
}
if (SERVERLESS) module.exports = app; // Vercel calls the Express app directly
else start();
