CREATE TABLE shop_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  shop_name TEXT NOT NULL CHECK (length(shop_name) BETWEEN 1 AND 40),
  chip_name TEXT NOT NULL CHECK (length(chip_name) BETWEEN 1 AND 24),
  started_at TEXT NOT NULL
) STRICT;
INSERT INTO shop_settings VALUES (1, '店舗名', 'チップ', strftime('%Y-%m-%dT%H:%M:%fZ','now'));

-- The version insert and its data changes always commit together in one D1 batch.
CREATE TABLE shop_changes (
  revision INTEGER PRIMARY KEY CHECK (revision > 0),
  request_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  recorded_at TEXT NOT NULL
) STRICT;

CREATE TABLE customers (
  id INTEGER PRIMARY KEY CHECK (id >= 0),
  nickname TEXT NOT NULL CHECK (length(nickname) BETWEEN 1 AND 40),
  notes TEXT NOT NULL DEFAULT '',
  registered_at TEXT NOT NULL,
  balance INTEGER NOT NULL DEFAULT 0 CHECK (balance BETWEEN 0 AND 9007199254740991),
  visiting INTEGER NOT NULL DEFAULT 0 CHECK (visiting IN (0,1)),
  visit_revision INTEGER
) STRICT;

CREATE TABLE chip_transactions (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  previous_balance INTEGER NOT NULL CHECK (previous_balance >= 0),
  balance INTEGER NOT NULL CHECK (balance BETWEEN 0 AND 9007199254740991 AND balance <> previous_balance),
  recorded_at TEXT NOT NULL
) STRICT;
CREATE INDEX chips_customer_time ON chip_transactions(customer_id, recorded_at);
CREATE INDEX chips_time ON chip_transactions(recorded_at);

CREATE TABLE visits (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  visiting INTEGER NOT NULL CHECK (visiting IN (0,1)),
  recorded_at TEXT NOT NULL,
  undone_at TEXT
) STRICT;
CREATE INDEX visits_customer_time ON visits(customer_id, recorded_at);

CREATE TABLE tournament_presets (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  stack INTEGER NOT NULL CHECK (stack > 0),
  levels TEXT NOT NULL CHECK (json_valid(levels) AND json_array_length(levels) > 0)
) STRICT;
INSERT INTO tournament_presets VALUES
  (1, '通常', 10000, '[{"kind":"blind","minutes":15,"small":100,"big":200,"ante":0},{"kind":"blind","minutes":15,"small":200,"big":400,"ante":50},{"kind":"break","minutes":5},{"kind":"blind","minutes":15,"small":300,"big":600,"ante":100},{"kind":"blind","minutes":15,"small":400,"big":800,"ante":100}]'),
  (2, 'ショート', 5000, '[{"kind":"blind","minutes":8,"small":50,"big":100,"ante":0},{"kind":"blind","minutes":8,"small":100,"big":200,"ante":25},{"kind":"break","minutes":3},{"kind":"blind","minutes":8,"small":200,"big":400,"ante":50}]');

CREATE TABLE sales_categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  retired INTEGER NOT NULL DEFAULT 0 CHECK (retired IN (0,1))
) STRICT;
INSERT INTO sales_categories(id,name) VALUES (1,'入場料'),(2,'チップ購入'),(3,'トナメ参加費'),(4,'飲食');

CREATE TABLE sales (
  id INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES sales_categories(id),
  category_name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  tax INTEGER NOT NULL CHECK (tax >= 0),
  tax_rate INTEGER NOT NULL CHECK (tax_rate IN (0,10)),
  recorded_at TEXT NOT NULL,
  voided_at TEXT
) STRICT;
CREATE INDEX sales_time ON sales(recorded_at);
