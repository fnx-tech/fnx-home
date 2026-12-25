-- MySQL 5.7+/MariaDB 10.3+. Run once. Nothing here holds an IP address or a plain email.

-- S3: DB-IP Lite, filled by visitor/import.php. Addresses are 16 bytes (IPv4 as ::ffff:a.b.c.d).
CREATE TABLE IF NOT EXISTS dbip_city (
  ip_start VARBINARY(16) NOT NULL,
  ip_end   VARBINARY(16) NOT NULL,
  country  CHAR(2)       NOT NULL,
  city     VARCHAR(128)  NOT NULL,
  PRIMARY KEY (ip_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dbip_asn (
  ip_start VARBINARY(16) NOT NULL,
  ip_end   VARBINARY(16) NOT NULL,
  provider VARCHAR(255)  NOT NULL,
  PRIMARY KEY (ip_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- S7: an account is only a keyed hash of the email; the email itself is never stored.
CREATE TABLE IF NOT EXISTS backup_accounts (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email_hash CHAR(64) NOT NULL UNIQUE,
  created_at INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=ascii;

CREATE TABLE IF NOT EXISTS backup_codes (
  email_hash CHAR(64) NOT NULL PRIMARY KEY,
  code_hash  CHAR(64) NOT NULL,
  expires_at INT UNSIGNED NOT NULL,
  attempts   TINYINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=ascii;

CREATE TABLE IF NOT EXISTS backup_sessions (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  account_id BIGINT UNSIGNED NOT NULL,
  expires_at INT UNSIGNED NOT NULL,
  KEY (account_id)
) ENGINE=InnoDB DEFAULT CHARSET=ascii;

CREATE TABLE IF NOT EXISTS backup_snapshots (
  id         CHAR(32) NOT NULL PRIMARY KEY,
  account_id BIGINT UNSIGNED NOT NULL,
  created_at INT UNSIGNED NOT NULL,
  bytes      INT UNSIGNED NOT NULL,
  KEY (account_id)
) ENGINE=InnoDB DEFAULT CHARSET=ascii;

-- S2: prices. State of the cron job (latest readings, top coins, 30 days of history) and the published answer.
CREATE TABLE IF NOT EXISTS prices_latest (
  id             TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  updated_ms     BIGINT UNSIGNED NOT NULL,
  dollar         DOUBLE NULL,
  dollar_sources TEXT NULL,
  dollar_at_ms   BIGINT UNSIGNED NULL,
  k21            DOUBLE NULL,
  k21_sources    TEXT NULL,
  k21_at_ms      BIGINT UNSIGNED NULL,
  k18            DOUBLE NULL,
  k18_sources    TEXT NULL,
  k18_at_ms      BIGINT UNSIGNED NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS prices_coins (
  position  TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  coin_id   VARCHAR(64)  NOT NULL,
  symbol    VARCHAR(32)  NOT NULL,
  name      VARCHAR(128) NOT NULL,
  usd       DOUBLE NOT NULL,
  change24h DOUBLE NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- series: 'dollar', 'k21' or 'coin:<id>'. One point per 3 hours, none older than 30 days.
CREATE TABLE IF NOT EXISTS prices_history (
  series VARCHAR(80)     NOT NULL,
  t_ms   BIGINT UNSIGNED NOT NULL,
  value  DOUBLE          NOT NULL,
  PRIMARY KEY (series, t_ms)
) ENGINE=InnoDB DEFAULT CHARSET=ascii;

-- One row: the exact body GET /prices serves.
CREATE TABLE IF NOT EXISTS prices_published (
  id         TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  body       MEDIUMTEXT NOT NULL,
  made_at_ms BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Rate limit: the key is an HMAC of caller and bucket, never an address. Expired rows are deleted on write.
CREATE TABLE IF NOT EXISTS rate_limits (
  key_hash   CHAR(64)     NOT NULL PRIMARY KEY,
  hits       INT UNSIGNED NOT NULL,
  expires_at INT UNSIGNED NOT NULL,
  KEY (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=ascii;

-- Admin page: the one live sign-in code (row id 1, only its hash, with the tries used) and the sessions it opens (only the token's hash).
CREATE TABLE IF NOT EXISTS admin_codes (
  id         TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  code_hash  CHAR(64) NOT NULL,
  expires_at INT UNSIGNED NOT NULL,
  attempts   INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=ascii;

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  expires_at INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=ascii;

-- One row per prices cron run; prices/cron.php keeps the newest 100.
CREATE TABLE IF NOT EXISTS prices_cron_runs (
  id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ran_at_ms BIGINT UNSIGNED NOT NULL,
  ok        TINYINT UNSIGNED NOT NULL,
  error     VARCHAR(500) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
