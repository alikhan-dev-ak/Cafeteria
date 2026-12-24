# Mobile responsive update – where to paste

Only **two files** need new code. Nothing else changes (no HTML or JS edits).

## 1. `public/css/style.css`  (the website pages)
1. Open `public/css/style.css` in VS Code.
2. Press Ctrl+End to jump to the very last line.
3. Press Enter once to leave a blank line.
4. Paste the entire contents of `PASTE-1-end-of-style.css.txt` there.
5. Save with Ctrl+S.

## 2. `public/admin/admin.css`  (the admin panel)
1. Open `public/admin/admin.css`, press Ctrl+End.
2. Press Enter once, then paste the entire contents of `PASTE-2-end-of-admin.css.txt`.
3. Save with Ctrl+S.

The block must stay at the **end** of each file so it overrides the older rules above it.

## 3. See it on your phone
- Restart is not needed (CSS only), but the browser caches CSS: on the PC press Ctrl+F5; on the phone clear the page cache or open it in a private tab.
- To check on the PC: open Chrome, press F12, click the phone/tablet icon (Ctrl+Shift+M) and pick "iPhone 12 Pro" or "Galaxy S20".

## What was wrong
The top bar (logo + buttons) was about 433 px wide on guests and 462 px when signed in, wider than a phone screen (360–412 px). That made the whole page wider than the phone, so the phone browser zoomed out and the site looked like the desktop version. The footer email also overflowed, and the admin content area let wide tables stretch the page.

## What the new code does
- Shrinks the logo and round buttons on phones so the whole top bar fits (also on 360 px and 320 px screens).
- Opens the account and notification menus as a full-width panel under the top bar instead of running off the left edge.
- Footer turns into one column; long emails wrap.
- Menu filters stack in one column; the Veg / Non-veg switch stays on one line.
- Input text is 16 px so iPhones do not zoom in when you tap a field.
- Admin: tighter header, one-column order board, tables scroll sideways inside their own box, sidebar fits small screens.
- A safety rule stops the page from ever scrolling sideways.
