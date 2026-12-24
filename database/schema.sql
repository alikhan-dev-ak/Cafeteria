-- =====================================================================
--  Kettle & Crumb Cafeteria – MySQL schema (MySQL 8.0+)
--  WARNING: running this file drops and recreates every table.
-- =====================================================================
CREATE DATABASE IF NOT EXISTS cafeteria_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE cafeteria_db;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS notifications, contact_messages,
  favorites, reviews, order_items, orders, cafe_tables, deals, menu_items, categories, users;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name             VARCHAR(80)  NOT NULL,
  email            VARCHAR(160) NOT NULL,
  phone            VARCHAR(20)  NULL,
  password_hash    VARCHAR(100) NOT NULL,
  role             ENUM('customer','staff','admin') NOT NULL DEFAULT 'customer',
  is_active        TINYINT(1)   NOT NULL DEFAULT 1,
  reset_token_hash CHAR(64)     NULL,
  reset_expires    DATETIME     NULL,
  created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role),
  KEY idx_users_reset (reset_token_hash)
) ENGINE=InnoDB;

CREATE TABLE categories (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(60)  NOT NULL,
  slug        VARCHAR(60)  NOT NULL,
  emoji       VARCHAR(8)   NOT NULL DEFAULT '🍽️',
  description VARCHAR(255) NULL,
  sort_order  INT          NOT NULL DEFAULT 0,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_name (name),
  UNIQUE KEY uq_categories_slug (slug)
) ENGINE=InnoDB;

CREATE TABLE menu_items (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id   INT UNSIGNED NOT NULL,
  name          VARCHAR(120) NOT NULL,
  description   TEXT         NULL,
  ingredients   TEXT         NULL,
  price         DECIMAL(8,2) NOT NULL,
  image_url     VARCHAR(255) NULL,
  emoji         VARCHAR(8)   NOT NULL DEFAULT '🍽️',
  is_veg        TINYINT(1)   NOT NULL DEFAULT 1,
  is_available  TINYINT(1)   NOT NULL DEFAULT 1,
  is_featured   TINYINT(1)   NOT NULL DEFAULT 0,
  prep_minutes  SMALLINT UNSIGNED NOT NULL DEFAULT 5,
  calories      SMALLINT UNSIGNED NULL,
  rating_avg    DECIMAL(2,1) NOT NULL DEFAULT 0.0,
  rating_count  INT UNSIGNED NOT NULL DEFAULT 0,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_menu_category (category_id),
  KEY idx_menu_available (is_available),
  KEY idx_menu_featured (is_featured),
  KEY idx_menu_price (price),
  KEY idx_menu_rating (rating_avg),
  CONSTRAINT fk_menu_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE deals (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title            VARCHAR(120) NOT NULL,
  description      VARCHAR(255) NULL,
  menu_item_id     INT UNSIGNED NOT NULL,
  discount_percent TINYINT UNSIGNED NOT NULL,
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_deals_dates (is_active, start_date, end_date),
  KEY idx_deals_item (menu_item_id),
  CONSTRAINT fk_deals_item FOREIGN KEY (menu_item_id) REFERENCES menu_items (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- The 12 dining tables a customer can pick when ordering.
CREATE TABLE cafe_tables (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  table_number SMALLINT UNSIGNED NOT NULL,
  label        VARCHAR(20) NOT NULL,
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_table_number (table_number)
) ENGINE=InnoDB;

CREATE TABLE orders (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_number    VARCHAR(24)  NOT NULL,
  queue_date      DATE         NOT NULL,
  queue_number    INT UNSIGNED NOT NULL,
  user_id         INT UNSIGNED NULL,
  table_id        INT UNSIGNED NOT NULL,
  status          ENUM('pending','preparing','ready','completed','cancelled') NOT NULL DEFAULT 'pending',
  subtotal        DECIMAL(10,2) NOT NULL,
  combo_discount  DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  tax             DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total           DECIMAL(10,2) NOT NULL,
  payment_method  ENUM('cash','card','jazzcash','easypaisa') NOT NULL DEFAULT 'cash',
  payment_channel ENUM('bank_transfer','easypaisa','jazzcash') NULL,
  payer_number    VARCHAR(20)  NULL,
  transaction_id  VARCHAR(40)  NULL,
  payment_status  ENUM('pending','paid','refunded') NOT NULL DEFAULT 'pending',
  pickup_code     CHAR(12)     NOT NULL,
  notes           VARCHAR(255) NULL,
  completed_at    DATETIME NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_number (order_number),
  UNIQUE KEY uq_orders_queue (queue_date, queue_number),
  UNIQUE KEY uq_orders_pickup (pickup_code),
  KEY idx_orders_user (user_id, created_at),
  KEY idx_orders_status (status),
  KEY idx_orders_created (created_at),
  KEY idx_orders_table (table_id),
  CONSTRAINT fk_orders_user   FOREIGN KEY (user_id)   REFERENCES users (id)       ON DELETE SET NULL,
  CONSTRAINT fk_orders_table  FOREIGN KEY (table_id)  REFERENCES cafe_tables (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE order_items (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id     INT UNSIGNED NOT NULL,
  menu_item_id INT UNSIGNED NULL,
  name         VARCHAR(120) NOT NULL,
  unit_price   DECIMAL(8,2) NOT NULL,
  quantity     SMALLINT UNSIGNED NOT NULL,
  line_total   DECIMAL(10,2) NOT NULL,
  combo_group  VARCHAR(20) NULL,
  PRIMARY KEY (id),
  KEY idx_oi_order (order_id),
  KEY idx_oi_item (menu_item_id),
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id)     REFERENCES orders (id)     ON DELETE CASCADE,
  CONSTRAINT fk_oi_item  FOREIGN KEY (menu_item_id) REFERENCES menu_items (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE reviews (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NOT NULL,
  menu_item_id INT UNSIGNED NOT NULL,
  rating       TINYINT UNSIGNED NOT NULL,
  comment      VARCHAR(500) NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_review (user_id, menu_item_id),
  KEY idx_reviews_item (menu_item_id),
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id)      REFERENCES users (id)      ON DELETE CASCADE,
  CONSTRAINT fk_reviews_item FOREIGN KEY (menu_item_id) REFERENCES menu_items (id) ON DELETE CASCADE,
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

CREATE TABLE favorites (
  user_id      INT UNSIGNED NOT NULL,
  menu_item_id INT UNSIGNED NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, menu_item_id),
  KEY idx_fav_item (menu_item_id),
  CONSTRAINT fk_fav_user FOREIGN KEY (user_id)      REFERENCES users (id)      ON DELETE CASCADE,
  CONSTRAINT fk_fav_item FOREIGN KEY (menu_item_id) REFERENCES menu_items (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE contact_messages (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NULL,
  name       VARCHAR(80)  NOT NULL,
  email      VARCHAR(160) NOT NULL,
  subject    VARCHAR(120) NOT NULL,
  message    TEXT NOT NULL,
  is_read    TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_contact_read (is_read, created_at),
  CONSTRAINT fk_contact_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NOT NULL,
  order_id   INT UNSIGNED NULL,
  type       ENUM('order','reward','system') NOT NULL DEFAULT 'order',
  title      VARCHAR(120) NOT NULL,
  body       VARCHAR(255) NULL,
  is_read    TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notif_user (user_id, is_read, created_at),
  CONSTRAINT fk_notif_user  FOREIGN KEY (user_id)  REFERENCES users (id)  ON DELETE CASCADE,
  CONSTRAINT fk_notif_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL
) ENGINE=InnoDB;
