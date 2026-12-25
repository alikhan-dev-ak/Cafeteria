-- =====================================================================
--  Seed data.  Run AFTER schema.sql.
--  Demo logins (change them before going live!):
--    admin@cafeteria.com    / Admin@123      (admin)
--    manager@cafeteria.com  / Admin@123      (admin)
--    staff@cafeteria.com    / Staff@123      (staff – orders & QR pickup only)
--    alice@example.com      / Customer@123   (customer)  bob@ / carol@ likewise
--  `npm run db:setup` re-hashes these passwords with bcryptjs after import, so they always work.
-- =====================================================================
USE cafeteria_db;
SET NAMES utf8mb4;

INSERT INTO users (id, name, email, phone, password_hash, role) VALUES
(1, 'Cafe Admin',   'admin@cafeteria.com',   '0300-0000101', '$2b$10$rfXd4dhvLN0qXNi.aNOw5.lHOmpa29GvMfb/luhSiRA90P90U6SGq', 'admin'),
(2, 'Maya Manager', 'manager@cafeteria.com', '0300-0000102', '$2b$10$rfXd4dhvLN0qXNi.aNOw5.lHOmpa29GvMfb/luhSiRA90P90U6SGq', 'admin'),
(3, 'Sam Counter',  'staff@cafeteria.com',   '0300-0000103', '$2b$10$sm6NwC/k6ffsGNfPE5j1luy2x890nO0Tdu.Ok744qujATXOoaSIM.', 'staff'),
(4, 'Alice Johnson','alice@example.com',     '0300-0000201', '$2b$10$JYOA/gKMNFvdeQ1aDfFn6uYBa.epsbZNOrePftdD8.yKEPXWhdvZS', 'customer'),
(5, 'Bob Martinez', 'bob@example.com',       '0300-0000202', '$2b$10$JYOA/gKMNFvdeQ1aDfFn6uYBa.epsbZNOrePftdD8.yKEPXWhdvZS', 'customer'),
(6, 'Carol Singh',  'carol@example.com',     '0300-0000203', '$2b$10$JYOA/gKMNFvdeQ1aDfFn6uYBa.epsbZNOrePftdD8.yKEPXWhdvZS', 'customer');

INSERT INTO cafe_tables (table_number, label) VALUES
(1, 'Table 1'),
(2, 'Table 2'),
(3, 'Table 3'),
(4, 'Table 4'),
(5, 'Table 5'),
(6, 'Table 6'),
(7, 'Table 7'),
(8, 'Table 8'),
(9, 'Table 9'),
(10, 'Table 10'),
(11, 'Table 11'),
(12, 'Table 12'),
(13, 'Table 13'),
(14, 'Table 14'),
(15, 'Table 15'),
(16, 'Table 16'),
(17, 'Table 17'),
(18, 'Table 18'),
(19, 'Table 19'),
(20, 'Table 20');

INSERT INTO categories (id, name, slug, emoji, description, sort_order) VALUES
(1, 'Breakfast', 'breakfast', '🍳', 'Served all day – start it right.', 1),
(2, 'Lunch',     'lunch',     '🍛', 'Hearty plates and bowls.',          2),
(3, 'Snacks',    'snacks',    '🍟', 'Crispy, cheesy, shareable.',        3),
(4, 'Drinks',    'drinks',    '☕', 'Coffee, chai, juices & smoothies.', 4),
(5, 'Desserts',  'desserts',  '🍰', 'Something sweet to finish.',        5);

-- id, category, name, description, ingredients, price, emoji, veg, featured, prep, calories
INSERT INTO menu_items (id, category_id, name, description, ingredients, price, emoji, is_veg, is_featured, prep_minutes, calories) VALUES
(1, 1, 'Classic Egg Muffin',      'Soft-scrambled egg and melted cheddar on a toasted English muffin.', 'Egg, cheddar, English muffin, butter, chives', 450, '🥚', 0, 1, 5, 320),
(2, 1, 'Smashed Avocado Toast',   'Sourdough piled with lemony avocado, chilli flakes and seeds.', 'Sourdough, avocado, lemon, chilli flakes, pumpkin seeds', 630, '🥑', 1, 1, 5, 290),
(3, 1, 'Blueberry Pancakes',      'Three fluffy pancakes with blueberry compote and maple syrup.', 'Flour, milk, egg, blueberries, maple syrup, butter', 680, '🥞', 1, 0, 8, 520),
(4, 1, 'Fruit & Granola Parfait', 'Greek yoghurt layered with crunchy granola and seasonal fruit.', 'Greek yoghurt, granola, honey, strawberries, banana', 500, '🍓', 1, 0, 3, 310),
(5, 1, 'Veggie Breakfast Burrito','Black beans, peppers, scrambled eggs and salsa in a warm tortilla.', 'Tortilla, egg, black beans, bell pepper, salsa, cheese', 650, '🌯', 1, 0, 7, 480),
(6, 1, 'Bacon & Cheese Bagel',    'Toasted bagel with smoked bacon, fried egg and cream cheese.', 'Bagel, bacon, egg, cream cheese', 700, '🥯', 0, 0, 7, 560),
(7, 2, 'Grilled Chicken Wrap',    'Herb-grilled chicken, crunchy slaw and garlic mayo in a wrap.', 'Chicken breast, tortilla, cabbage slaw, garlic mayo, lettuce', 850, '🌯', 0, 1, 10, 540),
(8, 2, 'Paneer Tikka Rice Bowl',  'Smoky paneer tikka over jeera rice with mint chutney.', 'Paneer, basmati rice, yoghurt marinade, mint chutney, onion', 900, '🍛', 1, 1, 12, 610),
(9, 2, 'Chicken Biryani',         'Slow-cooked basmati rice layered with spiced chicken and raita.', 'Basmati rice, chicken, saffron, spices, fried onion, raita', 950, '🍗', 0, 1, 12, 690),
(10,2, 'Veggie Buddha Bowl',      'Quinoa, roasted veg, chickpeas and tahini dressing.', 'Quinoa, sweet potato, chickpeas, kale, tahini', 830, '🥗', 1, 0, 8, 430),
(11,2, 'Penne Arrabbiata',        'Penne tossed in a fiery tomato and garlic sauce with basil.', 'Penne, tomato, garlic, chilli, basil, parmesan', 800, '🍝', 1, 0, 10, 520),
(12,2, 'Classic Club Sandwich',   'Triple-decker with turkey, bacon, tomato, lettuce and mayo.', 'Bread, turkey, bacon, tomato, lettuce, mayo', 880, '🥪', 0, 0, 8, 610),
(13,2, 'Garden Veggie Burger',    'Crispy veg patty, cheese, pickles and tangy sauce in a brioche bun.', 'Veg patty, brioche bun, cheese, pickles, lettuce, sauce', 800, '🍔', 1, 0, 9, 580),
(14,3, 'Crispy French Fries',     'Skin-on fries, salted and served hot.', 'Potato, sea salt, vegetable oil', 350, '🍟', 1, 1, 6, 365),
(15,3, 'Chicken Nuggets (6 pc)',  'Golden crumbed nuggets with a smoky dip.', 'Chicken, breadcrumbs, smoky BBQ dip', 500, '🍗', 0, 0, 7, 410),
(16,3, 'Veg Samosa (2 pc)',       'Flaky pastry filled with spiced potato and peas, with tamarind chutney.', 'Potato, peas, pastry, cumin, tamarind chutney', 330, '🥟', 1, 0, 5, 260),
(17,3, 'Loaded Nachos',           'Corn chips with melted cheese, jalapenos, salsa and sour cream.', 'Tortilla chips, cheddar, jalapeno, salsa, sour cream', 600, '🧀', 1, 0, 6, 520),
(18,3, 'Garlic Bread',            'Toasted baguette brushed with garlic and herb butter.', 'Baguette, garlic, parsley, butter', 380, '🥖', 1, 0, 5, 280),
(19,3, 'Crispy Spring Rolls',     'Vegetable spring rolls with sweet chilli sauce.', 'Cabbage, carrot, glass noodles, spring roll wrapper', 430, '🥠', 1, 0, 6, 300),
(20,4, 'Espresso',                'A double shot, rich and syrupy.', 'Arabica espresso blend', 250, '☕', 1, 0, 2, 5),
(21,4, 'Cappuccino',              'Espresso with steamed milk and a deep layer of foam.', 'Espresso, whole milk', 380, '☕', 1, 1, 3, 120),
(22,4, 'Iced Latte',              'Chilled espresso and cold milk over ice.', 'Espresso, milk, ice', 430, '🧋', 1, 0, 3, 140),
(23,4, 'Cold Brew',               'Steeped for 18 hours – smooth, low acidity.', 'Coarse-ground coffee, filtered water', 450, '🥤', 1, 1, 2, 10),
(24,4, 'Fresh Orange Juice',      'Pressed to order, nothing added.', 'Oranges', 400, '🍊', 1, 0, 3, 110),
(25,4, 'Mango Smoothie',          'Alphonso mango blended with yoghurt and a little honey.', 'Mango, yoghurt, honey, ice', 500, '🥭', 1, 0, 4, 230),
(26,4, 'Masala Chai',             'Black tea simmered with ginger, cardamom and milk.', 'Black tea, milk, ginger, cardamom, sugar', 300, '🍵', 1, 0, 4, 90),
(27,5, 'Chocolate Brownie',       'Fudgy dark chocolate brownie with a crackly top.', 'Dark chocolate, butter, egg, flour, sugar', 400, '🍫', 1, 1, 2, 380),
(28,5, 'New York Cheesecake',     'Creamy baked cheesecake on a biscuit base.', 'Cream cheese, biscuit base, egg, vanilla', 530, '🍰', 1, 0, 2, 450),
(29,5, 'Tiramisu Cup',            'Coffee-soaked sponge, mascarpone cream and cocoa.', 'Mascarpone, espresso, sponge fingers, cocoa', 550, '🍮', 1, 0, 2, 410),
(30,5, 'Glazed Donut',            'Pillowy ring donut with a sugar glaze.', 'Flour, yeast, sugar glaze', 280, '🍩', 1, 0, 2, 260),
(31,5, 'Vanilla Ice Cream Sundae','Two scoops with chocolate sauce and toasted nuts.', 'Vanilla ice cream, chocolate sauce, nuts', 500, '🍨', 1, 0, 3, 340);

-- Deals run from yesterday for a year so "Today's deals" is never empty in a fresh install
INSERT INTO deals (title, description, menu_item_id, discount_percent, start_date, end_date) VALUES
('Coffee Break',      'Cappuccino for less, all day.',   21, 20, CURDATE() - INTERVAL 1 DAY, CURDATE() + INTERVAL 365 DAY),
('Lunch Rush Special','Paneer bowl at a friendly price.', 8, 15, CURDATE() - INTERVAL 1 DAY, CURDATE() + INTERVAL 365 DAY),
('Sweet Finish',      'Brownies are 25% off today.',     27, 25, CURDATE() - INTERVAL 1 DAY, CURDATE() + INTERVAL 365 DAY),
('Snack Attack',      'Loaded nachos to share.',         17, 10, CURDATE() - INTERVAL 1 DAY, CURDATE() + INTERVAL 365 DAY);

-- One review per customer per item, with a deterministic spread of 3-5 stars
INSERT INTO reviews (user_id, menu_item_id, rating, comment)
SELECT t.uid, t.mid, t.rating,
  CASE t.rating
    WHEN 5 THEN 'Absolutely delicious – fresh, hot and worth every rupee.'
    WHEN 4 THEN 'Really good. Would order again.'
    ELSE 'Decent, though I have had better.'
  END
FROM (
  SELECT u.id AS uid, m.id AS mid, 3 + MOD(m.id * u.id + m.id, 3) AS rating
  FROM users u CROSS JOIN menu_items m
  WHERE u.role = 'customer'
) t;

UPDATE menu_items m SET
  rating_avg   = COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.menu_item_id = m.id), 0),
  rating_count = (SELECT COUNT(*) FROM reviews r WHERE r.menu_item_id = m.id)
WHERE m.id > 0; -- key-column WHERE keeps MySQL Workbench 'safe update mode' (error 1175) happy

INSERT INTO notifications (user_id, type, title, body) VALUES
(4, 'system', 'Welcome to Kettle & Crumb', 'Choose your table, order ahead and skip the queue.'),
(5, 'system', 'Welcome to Kettle & Crumb', 'Choose your table, order ahead and skip the queue.'),
(6, 'system', 'Welcome to Kettle & Crumb', 'Choose your table, order ahead and skip the queue.');
