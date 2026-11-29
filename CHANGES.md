# Change guide – what changed and where

Everything below is already applied in the new zip. This file is for doing the changes **by hand** in VS Code
(use Ctrl+Shift+F "Search in files" to jump to any text).

---------------------------------------------------------------------
## 1. Footer – remove "Demo Project"
**File:** `public/js/app.js` – search for `Demo project`

Replace
```js
</div><div class="copy">© ${new Date().getFullYear()} Kettle &amp; Crumb Cafeteria. Demo project.</div></div></footer>`;
```
with
```js
</div><div class="copy">© ${new Date().getFullYear()} Kettle &amp; Crumb Cafeteria.</div></div></footer>`;
```

## 2 + 3. Footer – remove the address, change the email
**File:** `public/js/app.js` – search for `12 Campus Road`

Replace
```js
<p>12 Campus Road, Building C<br>hello@kettleandcrumb.test</p>
```
with
```js
<p><a href="mailto:alikhangb22@gmail.com">alikhangb22@gmail.com</a></p>
```

## 7 + 8. Contact page – remove the address, change the email
**File:** `public/contact.html` – search for `Visit or call us`

Delete this whole line (the Address item):
```html
<li><span class="e">📍</span><div><b>Address</b><br>12 Campus Road, Building C, Ground floor</div></li>
```
and replace
```html
<li><span class="e">✉️</span><div><b>Email</b><br>hello@kettleandcrumb.test</div></li>
```
with
```html
<li><span class="e">✉️</span><div><b>Email</b><br><a href="mailto:alikhangb22@gmail.com">alikhangb22@gmail.com</a></div></li>
```
(The heading was also changed from "Visit or call us" to "Get in touch".)
The phone number `(555) 010-2030` is still a placeholder – edit it on the line below if you want your real one.

---------------------------------------------------------------------
## 6. Prices in Pakistani Rupees (PKR)
| File | What changed |
|---|---|
| `public/js/app.js` | `money()` now prints `Rs 1,250` instead of `$12.50` (this one function controls every price on the site and in the admin panel). |
| `database/seed.sql` | Menu prices are now in rupees (e.g. Cappuccino Rs 380, Chicken Biryani Rs 950); wallet balances are in rupees. |
| `services/pricing.js`, `models/menuModel.js`, `controllers/menuController.js` | Deal prices, combo discount and tax are rounded to whole rupees. |
| `routes/auth.js`, `controllers/userController.js`, `public/js/pages/profile.js` | Wallet top-up is Rs 100 – Rs 50,000 with buttons of Rs 500 / 1,000 / 2,000 / 5,000. |
| `public/menu.html`, `public/js/pages/menu.js` | Max-price filter slider is Rs 100 – Rs 2,000. |
| `public/admin/admin.js`, `controllers/adminController.js` | "Price (PKR)" field, "Revenue (PKR)" chart and PKR CSV/PDF report headings. |

The `money()` function, if you only want to change this one place:
```js
const money = (n) => 'Rs ' + Math.round(Number(n || 0)).toLocaleString('en-PK');
```

---------------------------------------------------------------------
## 4 + 5. Spin wheel, loyalty points and coupons removed
**Delete these 3 files**
- `controllers/rewardsController.js`
- `public/rewards.html`
- `public/js/pages/rewards.js`

**Replace these files with the ones from the new zip** (too many small edits to do by hand safely)
- Database: `database/schema.sql`, `database/seed.sql` (tables `coupons`, `spin_rewards`, `spin_history`, `loyalty_transactions` and the points/coupon columns are gone)
- Backend: `services/orders.js`, `services/pricing.js`, `controllers/orderController.js`, `controllers/userController.js`, `controllers/authController.js`, `controllers/adminController.js`, `routes/public.js`, `routes/orders.js`, `routes/auth.js`, `routes/admin.js`, `models/orderModel.js`, `middleware/auth.js`, `config/config.js`, `scripts/demo-data.js`
- Frontend: `public/js/app.js`, `public/js/pages/cart.js`, `public/js/pages/profile.js`, `public/js/pages/track.js`, `public/admin/admin.js`, `public/index.html`, `public/about.html`, `public/faq.html`, `public/login.html`, `public/profile.html`, `public/css/style.css`

**`.env`** – optional: delete the two lines `POINTS_PER_DOLLAR=` and `POINTS_REDEEM_RATE=` (leaving them does no harm). Do **not** overwrite your `.env`, it holds your MySQL password.

---------------------------------------------------------------------
## After changing the files
The database structure changed, so reset it once:
```
npm run db:setup
npm start
```
This recreates `cafeteria_db` (all test data is replaced by the fresh PKR seed data).
Then press Ctrl+F5 in the browser so old cached scripts are not used.
