# Kettle & Crumb – Cafeteria Management System

A full-stack cafeteria website: customer ordering site + admin/staff panel.
**Stack:** HTML/CSS/vanilla JS · Node.js + Express · MySQL (mysql2, prepared statements) · JWT + bcrypt · Socket.io · AOS/CSS animations.

## Features
**Customer:** home (animated hero, deals, featured dishes, testimonials) · menu with category tabs, search, veg/non-veg, price and rating filters · item details with reviews and quantity selector · cart & checkout (pickup slot, Cash/Card/Wallet) · live order tracking · login / register / forgot password · profile (order history, reorder, favorites, wallet, settings) · About, Contact (saved in DB), FAQ · dark/light mode.

**Admin / staff:** dashboard charts (daily sales, top sellers, peak hours, status) · kitchen order board (Pending → Preparing → Ready → Completed, live via Socket.io) · QR pickup desk (type or camera-scan a code) · menu items (add/edit/delete, image upload, out-of-stock switch) · categories · users · deals · slot capacities · messages · reviews · CSV/PDF reports.
Roles: `customer`, `staff` (orders, QR pickup, stock) and `admin` (everything).

**Three signature features**
1. **Smart pre-order with time slots + QR pickup** – 15-minute slots with capacity limits (checked inside a DB transaction with row locks); each order gets a unique 12-character code rendered as a QR; staff scan/enter it to hand over.
2. **Live order tracker** – queue number, ETA, progress bar, Socket.io push, browser notification + sound when the order is Ready.
3. **Combo builder** – build-your-own-meal with live price and an automatic combo discount (3+ categories).

## Requirements
Node.js 18+ and MySQL 8.0+ (MariaDB 10.5+ should also work).

## Setup
```bash
# 1. install dependencies
npm install

# 2. configure the environment
cp .env.example .env        # (a .env is already included – just edit the DB_* values)
#    set DB_PASSWORD to your MySQL root/user password; set a long random JWT_SECRET

# 3. create the database, tables and sample data
npm run db:setup            # runs database/schema.sql + database/seed.sql
#    ...or manually:
#    mysql -u root -p < database/schema.sql
#    mysql -u root -p < database/seed.sql

# 4. (optional) add 14 days of fake orders so the dashboard charts are populated
npm run demo-data

# 5. start the server
npm start                   # http://localhost:3000   (npm run dev = auto-reload)
```
Admin panel: **http://localhost:3000/admin/**

> `schema.sql` DROPS and recreates all tables. Never run it against real data.

## Demo logins
| Role | Email | Password |
|---|---|---|
| Admin | admin@cafeteria.com | Admin@123 |
| Admin | manager@cafeteria.com | Admin@123 |
| Staff | staff@cafeteria.com | Staff@123 |
| Customer | alice@example.com | Customer@123 |

`npm run db:setup` re-hashes these with bcryptjs so they are guaranteed to work. **Change them before going live.**
All prices are in Pakistani Rupees (PKR / Rs). Demo card: `4242 4242 4242 4242`, any future expiry, any CVV.

## Try the full flow
1. Sign in as Alice → add items → choose a slot → place the order (you land on the tracker with a QR code).
2. In another window sign in as staff → **Orders** → *Start preparing* → *Mark ready* – Alice's page updates instantly, plays a sound and (if allowed) shows a notification.
3. Staff → **QR pickup** → enter the code under Alice's QR → *Confirm hand-over*.

## Project structure
```
server.js              Express + Socket.io entry
config/                config.js (env), db.js (mysql2 pool, tx helper)
middleware/            auth (JWT + roles), validate, sanitize (XSS), errors, upload (multer)
routes/                auth, public, orders, admin
controllers/           request handlers
models/                menuModel, orderModel (read queries)
services/              pricing (server-side totals), orders (lifecycle), slots, realtime
scripts/               setup-db.js, demo-data.js
database/              schema.sql, seed.sql
public/                customer site (HTML, css/, js/, js/pages/), admin/ panel, uploads/
```

## Security notes
- Prepared statements everywhere (`pool.execute`); dynamic SQL only uses whitelisted fragments.
- Passwords hashed with bcrypt; JWT auth re-checks the user in the DB on every request (deactivated users are locked out immediately).
- Prices, deals, combo discount, tax and totals are **recomputed on the server** – the browser only sends item ids and quantities.
- Helmet + strict CSP (no inline scripts), CORS allow-list, rate limits on login/register/orders/contact, request size limits, HTML stripped from all input and all output escaped, upload type/size checks, CSV formula-injection guard.
- Card payments are **simulated** (no gateway; card data never leaves the browser). The password-reset link is printed to the server console (and shown on the page in development) because no mail server is bundled – plug in nodemailer in `authController.forgot` for production.

## Configuration (.env)
Opening hours, slot length/capacity, tax rate and combo discount are all environment variables – see `.env.example`.
For production set `NODE_ENV=production`, a 32+ character `JWT_SECRET`, `TRUST_PROXY=1` behind a proxy, and serve over HTTPS.

## Troubleshooting
- **“Cannot connect to MySQL”** – check `DB_*` in `.env` and that MySQL is running. For `ER_NOT_SUPPORTED_AUTH_MODE` use a user with `mysql_native_password` or `caching_sha2_password` (mysql2 supports both over TCP).
- **Charts empty** – run `npm run demo-data` or place some orders.
- **Fonts/charts/animations missing offline** – Google Fonts, AOS and Chart.js load from CDNs; the site still works without them.
